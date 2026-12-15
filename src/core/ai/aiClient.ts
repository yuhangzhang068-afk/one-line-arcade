/**
 * AI 增强生成(可选)：用户自行提供 OpenAI 兼容接口。
 * 安全设计：LLM 只负责「理解创意 → 输出受限参数(JSON)」，实际 GameConfig 仍由本地
 * 确定性生成器产出，再经过 zod Schema 校验 —— 模型代码永远不会被执行，
 * 非法输出会被丢弃并回退到离线解析。
 */
import type { GameConfig, GameKind, Difficulty, PerkId } from '../schema';
import { validateGameConfig } from '../schema';
import { THEME_MAP } from '../content';
import { parseIdea } from '../generator/parser';
import { buildCardConfig, buildBuildConfig, buildGridConfig } from '../generator/builders';

export interface AiSettings {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  enabled: false,
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
};

const AI_KEY = 'ola.ai.settings.v1';

export function loadAiSettings(): AiSettings {
  try {
    const raw = localStorage.getItem(AI_KEY);
    if (!raw) return { ...DEFAULT_AI_SETTINGS };
    return { ...DEFAULT_AI_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_AI_SETTINGS };
  }
}

export function saveAiSettings(s: AiSettings) {
  try {
    localStorage.setItem(AI_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export interface AiParseResult {
  ok: boolean;
  config?: GameConfig;
  notes: string[];
  unsupported: string[];
  error?: string;
  aiUsed?: boolean;
}

const SYSTEM_PROMPT = `你是游戏配置参数提取器。玩家会给你一句游戏创意，你只输出一个 JSON 对象(不要 markdown 代码块、不要解释)，字段如下：
- "kind": "card" | "build" | "grid"  (卡牌构筑/回合制经营/网格潜行，选最贴近的)
- "themeId": 从这些里选一个：dungeon/space/pirate/wuxia/apocalypse/farm/kingdom/cyber/horror/campus/forest/desert
- "difficulty": "easy" | "normal" | "hard"
- "floors": 卡牌关卡层数，3-9 的整数(仅 kind=card)
- "turns": 经营回合数，8-24 的整数(仅 kind=build)
- "treasures": 网格宝物数，1-5 的整数(仅 kind=grid)
- "sacrificePerFloor": 布尔，创意里有「失去/牺牲某物换取成长」类机制时为 true(仅 kind=card)
- "perk": "lifesteal"|"thorns"|"berserk"|"regen"|"fortify"|"insight"|null (仅 kind=card，对应吸血/荆棘/狂暴/再生/护盾/智慧)
- "title": 8字以内的游戏标题
- "tagline": 20字以内的一句话简介
- "description": 60字以内的玩法简介，把玩家的创意要素融进去
若创意不属于这三类玩法，选最接近的并在 description 里说明转换方式。只输出 JSON。`;

/** 调用 LLM 提取参数；任何一步失败都回退离线解析 */
export async function aiParseIdea(idea: string, settings: AiSettings, seed: number): Promise<AiParseResult> {
  const fallback = parseIdea(idea, undefined, seed);
  const offlineResult: AiParseResult = {
    ok: true,
    config: fallback.config,
    notes: [...fallback.notes, '(已回退到离线解析)'],
    unsupported: fallback.unsupported,
    error: undefined,
  };
  if (!settings.enabled || !settings.apiKey || !settings.baseUrl) return offlineResult;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const resp = await fetch(`${settings.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${settings.apiKey}` },
      body: JSON.stringify({
        model: settings.model,
        temperature: 0.7,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: idea },
        ],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) return { ...offlineResult, error: `AI 接口返回 ${resp.status}，已回退离线解析` };
    const data = await resp.json();
    const content: string = data?.choices?.[0]?.message?.content ?? '';
    const jsonStr = content.slice(content.indexOf('{'), content.lastIndexOf('}') + 1);
    const params = JSON.parse(jsonStr);

    // ---- 白名单校验与清洗：模型输出只允许影响这些受限参数 ----
    const kind: GameKind = ['card', 'build', 'grid'].includes(params.kind) ? params.kind : fallback.config.kind;
    const themeId: string = THEME_MAP.has(params.themeId) ? params.themeId : fallback.config.theme;
    const difficulty: Difficulty = ['easy', 'normal', 'hard'].includes(params.difficulty)
      ? params.difficulty
      : 'normal';
    const perk: PerkId | undefined = ['lifesteal', 'thorns', 'berserk', 'regen', 'fortify', 'insight'].includes(
      params.perk
    )
      ? params.perk
      : undefined;
    const clampInt = (v: unknown, min: number, max: number, dflt: number) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(min, v))) : dflt;
    const title = typeof params.title === 'string' ? params.title.slice(0, 24) : undefined;
    const tagline = typeof params.tagline === 'string' ? params.tagline.slice(0, 60) : undefined;
    const description = typeof params.description === 'string' ? params.description.slice(0, 300) : undefined;

    const opts = {
      seed,
      themeId,
      difficulty,
      parsedFrom: idea,
      floors: clampInt(params.floors, 3, 9, 6),
      turns: clampInt(params.turns, 8, 24, 14),
      treasures: clampInt(params.treasures, 1, 5, 3),
      sacrificePerFloor: params.sacrificePerFloor === true,
      perk,
      title,
    };
    let config: GameConfig;
    if (kind === 'card') config = buildCardConfig(opts);
    else if (kind === 'build') config = buildBuildConfig(opts);
    else config = buildGridConfig(opts);
    if (tagline) config.tagline = tagline;
    if (description) config.description = description;
    const v = validateGameConfig(config);
    if (!v.ok) return { ...offlineResult, error: 'AI 参数未通过校验，已回退离线解析' };
    return {
      ok: true,
      config,
      notes: [`AI 增强：${kind}/${themeId}/${difficulty}`],
      unsupported: [],
      aiUsed: true,
    };
  } catch (e) {
    return { ...offlineResult, error: `AI 调用失败(${e instanceof Error ? e.message : '未知错误'})，已回退离线解析` };
  }
}
