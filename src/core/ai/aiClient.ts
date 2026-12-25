/**
 * AI 增强生成(可选)：用户自行提供 OpenAI 兼容接口。
 * 安全设计：LLM 只负责「理解创意 → 输出受限参数(JSON)」，实际 GameConfig 仍由本地
 * 确定性生成器产出，再经过 zod Schema 校验 —— 模型代码永远不会被执行，
 * 非法输出会被丢弃并回退到离线解析。
 */
import { z } from 'zod';
import type { GameConfig, GameKind, Difficulty, PerkId } from '../schema';
import { THEME_MAP } from '../content';
import { pickVariant } from '../variants';
import { parseIdea, type ParseOverrides } from '../generator/parser';
import { checkPlayable } from '../generator/playable';
import {
  buildCardConfig,
  buildBuildConfig,
  buildGridConfig,
  buildDiceConfig,
  buildRhythmConfig,
  buildPuzzleConfig,
} from '../generator/builders';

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
  /** 实际向模型发起的次数（含自动重试） */
  attempts?: number;
  /** 每次不合格的原因，按顺序 */
  failures?: string[];
}

const SYSTEM_PROMPT = `你是游戏配置参数提取器。玩家会给你一句游戏创意，你只输出一个 JSON 对象(不要 markdown 代码块、不要解释)，字段如下：
- "kind": "card" | "build" | "grid" | "dice" | "rhythm" | "puzzle"  (卡牌构筑/回合制经营/网格潜行/骰子对决/节奏打击/点灯解谜，选最贴近的)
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
与所选 kind 无关的字段直接省略，不要写 null。
若创意不属于这六类玩法，选最接近的并在 description 里说明转换方式。只输出 JSON。`;

/** 模型原始参数白名单 Schema：任何类型/枚举不合法的字段都会使整次 AI 结果被丢弃并回退离线。 */
const AiParamsSchema = z
  .object({
    kind: z.enum(['card', 'build', 'grid', 'dice', 'rhythm', 'puzzle']).optional(),
    themeId: z.string().max(32).optional(),
    difficulty: z.enum(['easy', 'normal', 'hard']).optional(),
    floors: z.number().finite().optional(),
    turns: z.number().finite().optional(),
    treasures: z.number().finite().optional(),
    sacrificePerFloor: z.boolean().optional(),
    perk: z.enum(['lifesteal', 'thorns', 'berserk', 'regen', 'fortify', 'insight']).nullable().optional(),
    title: z.string().max(80).optional(),
    tagline: z.string().max(160).optional(),
    description: z.string().max(800).optional(),
  })
  .passthrough();

export type AiFetch = typeof fetch;

const MAX_ATTEMPTS = 3;

/** 调用 LLM 提取参数；任何一步失败都回退离线解析。fetcher 可注入，用于录制回放/假提供者测试。 */
export async function aiParseIdea(
  idea: string,
  settings: AiSettings,
  seed: number,
  fetcher: AiFetch = fetch,
  overrides: ParseOverrides = {}
): Promise<AiParseResult> {
  const fallback = parseIdea(idea, overrides, seed);
  const offlineResult: AiParseResult = {
    ok: true,
    config: fallback.config,
    notes: [...fallback.notes, '(已回退到离线解析)'],
    unsupported: fallback.unsupported,
    error: undefined,
  };
  if (!settings.enabled || !settings.apiKey || !settings.baseUrl) return offlineResult;

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: idea },
  ];
  const failures: string[] = [];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let content = '';
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      const resp = await fetcher(`${settings.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${settings.apiKey}` },
        body: JSON.stringify({ model: settings.model, temperature: 0.7, messages }),
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));
      if (!resp.ok) {
        failures.push(`AI 接口返回 ${resp.status}`);
        // 鉴权或请求本身有错，重试没有意义
        if (resp.status < 500 && resp.status !== 429) break;
        continue;
      }
      const data = await resp.json();
      content = data?.choices?.[0]?.message?.content ?? '';
    } catch (e) {
      failures.push(`AI 调用失败(${e instanceof Error ? e.message : '未知错误'})`);
      continue;
    }
    const built = buildFromReply(content, idea, seed, fallback, overrides);
    if (built.config) {
      return {
        ok: true,
        config: built.config,
        notes: [`AI 增强：${built.config.kind}/${built.config.theme}/${built.config.difficulty}`],
        unsupported: [],
        aiUsed: true,
        attempts: attempt,
        failures,
      };
    }
    failures.push(built.reason);
    messages.push(
      { role: 'assistant', content },
      { role: 'user', content: `上一次输出不合格：${built.reason}。请只输出修正后的 JSON 对象。` }
    );
  }
  return {
    ...offlineResult,
    error: `${failures[failures.length - 1]}，已回退离线解析`,
    attempts: failures.length,
    failures,
  };
}

/** 模型回复 → 经过全部确定性校验的配置；不合格返回原因。 */
function buildFromReply(
  content: string,
  idea: string,
  seed: number,
  fallback: ReturnType<typeof parseIdea>,
  overrides: ParseOverrides
): { config: GameConfig; reason?: never } | { config?: never; reason: string } {
  let rawParams: unknown;
  try {
    rawParams = JSON.parse(content.slice(content.indexOf('{'), content.lastIndexOf('}') + 1));
  } catch {
    return { reason: '回复里没有合法 JSON' };
  }
  // 模型常把不适用的字段写成 null，等同于没写
  if (rawParams && typeof rawParams === 'object') {
    rawParams = Object.fromEntries(Object.entries(rawParams).filter(([, v]) => v !== null));
  }
  const parsedParams = AiParamsSchema.safeParse(rawParams);
  if (!parsedParams.success) {
    const fields = parsedParams.error.issues.map((i) => i.path.join('.')).join('、');
    return { reason: `参数未通过 Schema 校验（${fields}）` };
  }
  const chosen = Object.fromEntries(Object.entries(overrides).filter(([, v]) => v !== undefined));
  const params: z.infer<typeof AiParamsSchema> = { ...parsedParams.data, ...chosen };

  // ---- 白名单校验与清洗：模型输出只允许影响这些受限参数 ----
  const kind: GameKind = params.kind ?? fallback.config.kind;
  const themeId: string =
    typeof params.themeId === 'string' && THEME_MAP.has(params.themeId) ? params.themeId : fallback.config.theme;
  const difficulty: Difficulty = params.difficulty ?? 'normal';
  const perk: PerkId | undefined = params.perk ?? undefined;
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
    floors: clampInt(params.floors, 3, 9, 3),
    turns: clampInt(params.turns, 8, 24, 14),
    treasures: clampInt(params.treasures, 1, 5, 3),
    sacrificePerFloor: params.sacrificePerFloor === true,
    perk,
    title,
    variant: pickVariant(kind, idea),
  };
  let config: GameConfig;
  if (kind === 'card') config = buildCardConfig(opts);
  else if (kind === 'build') config = buildBuildConfig(opts);
  else if (kind === 'grid') config = buildGridConfig(opts);
  else if (kind === 'dice') config = buildDiceConfig(opts);
  else if (kind === 'rhythm') config = buildRhythmConfig(opts);
  else config = buildPuzzleConfig(opts);
  if (tagline) config.tagline = tagline;
  if (description) config.description = description;
  const problem = checkPlayable(config);
  return problem ? { reason: `配置未通过可玩性校验（${problem}）` } : { config };
}
