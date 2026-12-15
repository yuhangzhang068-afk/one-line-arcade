/** 经营内核模拟 bot：保守扩张启发式。 */
import { BuildEngine } from './engine';
import type { BuildAction } from './engine';
import type { BuildConfig } from '../../schema';

export function buildBotDecide(engine: BuildEngine): BuildAction {
  const run = engine.run;
  if (run.phase === 'event') {
    const ev = run.pendingEvent!.spec;
    const options = ev.options ?? [];
    const canAfford = (o: any) =>
      !o.cost || Object.entries(o.cost).every(([k, v]) => (run.res as any)[k] >= (v as number));
    // 选期望最高且买得起的选项
    let best = -1,
      bestScore = -Infinity;
    options.forEach((o, i) => {
      if (!canAfford(o)) return;
      let score = 0;
      const val = (d?: Record<string, number>) => {
        if (!d) return;
        for (const [k, v] of Object.entries(d))
          score += v * (k === 'prosperity' || k === 'pop' ? 2 : k === 'gold' ? 1 : 0.5);
      };
      val(o.delta);
      if (o.riskDelta && o.riskChance !== undefined) {
        const r = { ...o.riskDelta };
        for (const k of Object.keys(r)) (r as any)[k] *= o.riskChance!;
        val(r as Record<string, number>);
      }
      const costTotal = Object.values(o.cost ?? {}).reduce((s, v) => s + (v as number), 0);
      score -= costTotal * 0.4;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    });
    if (best < 0) best = 0; // 都买不起：引擎会自动作罢
    return { t: 'eventChoice', optionIndex: best };
  }
  if (run.phase !== 'plan') return { t: 'endTurn' };

  const res = run.res;
  const foodIncome = foodBalance(engine);
  // 1. 食物赤字 → 建农田或买粮
  if (foodIncome < 0) {
    const farm = engine.spec('farm');
    if (farm && engine.canBuild('farm') === null) return { t: 'build', specId: 'farm' };
    if (res.food < 6) return { t: 'trade', resource: 'food', amount: 8, dir: 'buy' };
  }
  // 2. 人口上限未用 → 居所
  if (res.pop < 4 && engine.canBuild('house') === null) return { t: 'build', specId: 'house' };
  // 3. 攒繁荣：圣地 > 学院
  for (const id of ['shrine', 'academy', 'market', 'lumber', 'caravan', 'watchtower']) {
    if (engine.spec(id) && engine.canBuild(id) === null && res.gold > 24) return { t: 'build', specId: id };
  }
  // 4. 卖多余材料换钱
  if (res.materials > 16) return { t: 'trade', resource: 'materials', amount: 6, dir: 'sell' };
  if (res.food > 20 && foodIncome > 1) return { t: 'trade', resource: 'food', amount: 6, dir: 'sell' };
  return { t: 'endTurn' };
}

function foodBalance(engine: BuildEngine): number {
  const run = engine.run;
  let income = 0;
  for (const b of run.buildings) {
    const spec = engine.spec(b.specId)!;
    if (b.workersFilled < spec.workers) continue;
    income += spec.output.food ?? 0;
    income -= spec.upkeep?.food ?? 0;
  }
  return income - Math.round(run.res.pop);
}

export function simulateBuildRun(cfg: BuildConfig, maxActions = 800) {
  const engine = new BuildEngine(cfg);
  let actions = 0;
  while (engine.run.outcome === null && actions < maxActions) {
    const a = buildBotDecide(engine);
    let ok = false;
    switch (a.t) {
      case 'build':
        ok = engine.build(a.specId);
        break;
      case 'trade':
        ok = engine.trade(a.resource, a.amount, a.dir);
        break;
      case 'endTurn':
        ok = engine.endTurn();
        break;
      case 'eventChoice':
        ok = engine.eventChoice(a.optionIndex);
        break;
    }
    if (!ok && a.t !== 'endTurn') engine.endTurn(); // 被拒绝的动作不改变状态，直接结束回合防止卡死
    actions++;
  }
  const invalid = Object.values(engine.run.res).some((v) => !Number.isFinite(v) || (v < 0 && v > -0.5));
  return {
    finished: engine.run.outcome !== null,
    outcome: engine.run.outcome,
    turn: engine.run.turn,
    prosperity: engine.run.res.prosperity,
    invalidState: invalid,
    engine,
  };
}
