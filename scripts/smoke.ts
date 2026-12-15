/** 冒烟测试：生成三种配置并模拟卡牌内核完整对局 */
import { buildCardConfig, buildBuildConfig, buildGridConfig } from '../src/core/generator/builders';
import { validateGameConfig } from '../src/core/schema';
import { simulateCardRun } from '../src/core/engines/card/bot';

let fails = 0;
function check(name: string, cond: boolean, detail = '') {
  console.log(`${cond ? '✅' : '❌'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!cond) fails++;
}

for (const seed of [1, 42, 2024]) {
  const cfg = buildCardConfig({ seed, themeId: 'dungeon', difficulty: 'normal', floors: 6 });
  const v = validateGameConfig(cfg);
  check(`卡牌配置 seed=${seed} 合法`, v.ok, v.errors.join('; '));
  const r = simulateCardRun(cfg);
  check(
    `卡牌模拟 seed=${seed} 终局`,
    r.finished,
    `outcome=${r.outcome} floors=${r.floorsCleared} actions=${r.actions}`
  );
}

const bc = buildBuildConfig({ seed: 7, themeId: 'farm', difficulty: 'normal', turns: 14 });
check('经营配置合法', validateGameConfig(bc).ok);

const gc = buildGridConfig({ seed: 9, themeId: 'space', difficulty: 'normal' });
const gv = validateGameConfig(gc);
check('网格配置合法', gv.ok, gv.errors.join('; '));
if (gv.ok) {
  console.log(gc.rows.map((r) => r.split('').join(' ')).join('\n'));
  console.log('守卫:', gc.guards.map((g) => `${g.name}@${JSON.stringify(g.path)} 视野${g.visionRange}`).join(' | '));
}

process.exit(fails ? 1 : 0);
