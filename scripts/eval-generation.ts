/**
 * E3.3 生成质量评测：100 句不同输入 → 解析 → 校验 → bot 可通关 → 多样性。
 * 输出 docs/GENERATION_EVAL.md 与 docs/generation-eval.json。
 */
import { writeFileSync } from 'node:fs';
import { parseIdea } from '../src/core/generator/parser';
import { validateGameConfig, type GameConfig } from '../src/core/schema';
import { encodeConfig } from '../src/core/share';
import { simulateCardRun } from '../src/core/engines/card/bot';
import { simulateBuildRun } from '../src/core/engines/build/bot';
import { simulateGridRun } from '../src/core/engines/grid/bot';
import { simulateDiceRun } from '../src/core/engines/dice/bot';
import { simulateRhythmRun } from '../src/core/engines/rhythm/bot';
import { simulatePuzzleRun } from '../src/core/engines/puzzle/bot';

interface Case {
  idea: string;
  expected: string;
  kind: string;
  theme: string;
  valid: boolean;
  finished: boolean;
  outcome: string;
  signature: string;
  error?: string;
}

const THEMES = [
  ['地下城', '地牢'],
  ['太空', '空间站'],
  ['海盗', '孤岛'],
  ['武侠', '江湖'],
  ['末日', '废土'],
  ['农场', '田园'],
  ['王国', '城堡'],
  ['赛博', '霓虹'],
  ['恐怖', '凶宅'],
  ['校园', '考试周'],
  ['森林', '丛林'],
  ['沙漠', '大漠'],
] as const;
const DIFF_WORDS = ['轻松休闲', '标准', '硬核挑战'];
const CARD_VARIANTS = ['卡牌爬塔，抽卡构筑', '卡牌对决，永久失去能力换取武器', '牌组试炼，带吸血'];
const BUILD_VARIANTS = ['经营村庄，种田建造', '经营农场，交易与繁荣', '建立殖民地，管理人口与集市'];
const GRID_VARIANTS = ['潜行潜入，避开守卫偷宝物', '潜入密室，躲开巡逻并撤离', '潜入探索，收集遗物后逃脱'];
const DICE_VARIANTS = ['骰子赌局，掷骰对决', '摇骰对决，判断攻守', '骰子赌坊，点数决胜'];
const RHYTHM_VARIANTS = ['节奏音游，跟着鼓点打歌', '音乐节拍游戏，接住音符', '音游舞台，连击打歌'];
const PUZZLE_VARIANTS = ['点灯解谜，点亮机关灯阵', '机关谜题，翻转灯阵', '灯阵解谜，点亮全部灯火'];

function buildIdeas(): { idea: string; expected: string }[] {
  const out: { idea: string; expected: string }[] = [];
  const push = (expected: string, templates: string[]) => {
    // 12 主题 × 3 模板 = 36 句；每个内核取 17 句 → 6 内核共 102，截断到 100。
    for (const [a, b] of THEMES) {
      for (const t of templates) {
        const diff = DIFF_WORDS[(out.length + a.length) % 3];
        out.push({ expected, idea: `${a}${b}${t}，${diff}` });
      }
    }
  };
  push('card', CARD_VARIANTS);
  push('build', BUILD_VARIANTS);
  push('grid', GRID_VARIANTS);
  push('dice', DICE_VARIANTS);
  push('rhythm', RHYTHM_VARIANTS);
  push('puzzle', PUZZLE_VARIANTS);
  // 按内核各取 17/17/17/17/16/16 句，凑满 100 且保证每种内核都有覆盖
  const picks = [17, 17, 17, 17, 16, 16];
  const selected: { idea: string; expected: string }[] = [];
  for (let k = 0; k < picks.length; k++) selected.push(...out.slice(k * 36, k * 36 + picks[k]));
  return selected;
}

function simulate(cfg: GameConfig): { finished: boolean; outcome: string } {
  if (cfg.kind === 'card') {
    const r = simulateCardRun(cfg);
    return { finished: r.finished, outcome: r.outcome ?? 'none' };
  }
  if (cfg.kind === 'build') {
    const r = simulateBuildRun(cfg);
    return { finished: r.finished, outcome: r.outcome ?? 'none' };
  }
  if (cfg.kind === 'grid') {
    const r = simulateGridRun(cfg);
    return { finished: r.finished, outcome: r.outcome ?? 'none' };
  }
  if (cfg.kind === 'dice') {
    const r = simulateDiceRun(cfg);
    return { finished: r.finished, outcome: r.outcome ?? 'none' };
  }
  if (cfg.kind === 'rhythm') {
    const r = simulateRhythmRun(cfg);
    return { finished: r.finished, outcome: r.outcome ?? 'none' };
  }
  const r = simulatePuzzleRun(cfg);
  return { finished: r.finished, outcome: r.outcome ?? 'none' };
}

const ideas = buildIdeas();
const cases: Case[] = ideas.map((item, i) => {
  const seed = 9000 + i * 37;
  try {
    const r = parseIdea(item.idea, {}, seed);
    const v = validateGameConfig(r.config);
    if (!v.ok) {
      return {
        idea: item.idea,
        expected: item.expected,
        kind: r.config.kind,
        theme: r.config.theme,
        valid: false,
        finished: false,
        outcome: 'invalid',
        signature: '',
        error: v.errors.join('; '),
      };
    }
    const sim = simulate(r.config);
    return {
      idea: item.idea,
      expected: item.expected,
      kind: r.config.kind,
      theme: r.config.theme,
      valid: r.config.kind === item.expected,
      finished: sim.finished,
      outcome: sim.outcome,
      signature: encodeConfig({ ...r.config, seed: 0, title: '', parsedFrom: undefined } as GameConfig),
    };
  } catch (e) {
    return {
      idea: item.idea,
      expected: item.expected,
      kind: 'error',
      theme: '',
      valid: false,
      finished: false,
      outcome: 'error',
      signature: '',
      error: e instanceof Error ? e.message : String(e),
    };
  }
});

const total = cases.length;
const valid = cases.filter((c) => c.valid && c.finished).length;
const uniqueSignatures = new Set(cases.map((c) => c.signature).filter(Boolean)).size;
const uniqueIdeas = new Set(cases.map((c) => c.idea)).size;
const variety = uniqueSignatures / total;
const validRate = valid / total;
const pass = total === 100 && uniqueIdeas === 100 && validRate >= 0.95 && variety >= 0.8;

const byKind: Record<string, { total: number; valid: number; finished: number }> = {};
for (const c of cases) {
  byKind[c.kind] ??= { total: 0, valid: 0, finished: 0 };
  byKind[c.kind].total++;
  if (c.valid) byKind[c.kind].valid++;
  if (c.finished) byKind[c.kind].finished++;
}

let md = `# 生成质量评测（E3.3）\n\n`;
md += `> 输入：${total} 句不同创意（唯一 ${uniqueIdeas} 句） · 种子 9000 起步长 37\n\n`;
md +=
  `**结论：${pass ? '通过' : '未通过'}** — 合法且可通关 ${valid}/${total}（${(validRate * 100).toFixed(1)}%），` +
  `唯一配置签名 ${uniqueSignatures}/${total}（variety ${(variety * 100).toFixed(1)}%）\n\n`;
md += `| 内核 | 句数 | 合法且可通关 | 可终局 |\n|---|---|---|---|\n`;
for (const [k, v] of Object.entries(byKind)) md += `| ${k} | ${v.total} | ${v.valid} | ${v.finished} |\n`;
md += `\n## 抽检样例（前 18 句）\n\n| 输入 | 期望内核 | 实际内核 | 合法 | 终局 | 结果 |\n|---|---|---|---|---|---|\n`;
for (const c of cases.slice(0, 18)) {
  md += `| ${c.idea} | ${c.expected} | ${c.kind} | ${c.valid ? '是' : '否'} | ${c.finished ? '是' : '否'} | ${c.outcome} |\n`;
}
const bad = cases.filter((c) => !c.valid || !c.finished);
if (bad.length) {
  md += `\n## 失败明细\n\n`;
  for (const c of bad.slice(0, 30)) md += `- ${c.idea} → ${c.kind}/${c.theme} ${c.error ?? ''}\n`;
}
writeFileSync('docs/GENERATION_EVAL.md', md);
writeFileSync(
  'docs/generation-eval.json',
  JSON.stringify({ pass, total, valid, validRate, uniqueIdeas, uniqueSignatures, variety, byKind, cases }, null, 2)
);
console.log(md);
process.exit(pass ? 0 : 1);
