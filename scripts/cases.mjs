// 30 句固定输入（A1/A3 共用）。
export const CASES = [
  // ---- 卡牌构筑 ×5 ----
  { id: 'card-1', kind: 'card', idea: '地牢里抽牌打怪，每层一个首领', seed: 1101 },
  { id: 'card-2', kind: 'card', idea: '七层地下城卡牌爬塔，每层都要做出艰难选择', seed: 1102 },
  { id: 'card-3', kind: 'card', idea: '校园考试周，用知识卡牌击败监考 AI', seed: 1103 },
  { id: 'card-4', kind: 'card', idea: '末日废墟斗兽场，抽卡求生，武器会吸血', seed: 1104 },
  { id: 'card-5', kind: 'card', idea: '王国骑士试炼：五层轻松爬塔，每层都有强敌', seed: 1105 },
  // ---- 经营策略 ×4 ----
  { id: 'build-1', kind: 'build', idea: '在中世纪经营一座面包店', seed: 1201 },
  { id: 'build-2', kind: 'build', idea: '末日废土建立营地，种田囤粮', seed: 1202 },
  { id: 'build-3', kind: 'build', idea: '经营赛博朋克街区据点，十四天内把繁荣度做上去', seed: 1203 },
  { id: 'build-4', kind: 'build', idea: '海盗港口经营贸易站，建造仓库和集市', seed: 1204, difficulty: 'hard' },
  // ---- 潜行探索 ×4 ----
  { id: 'grid-1', kind: 'grid', idea: '潜行盗宝，躲开守卫', seed: 1301 },
  { id: 'grid-2', kind: 'grid', idea: '潜入太空残骸，偷走三块稀有矿芯，避开安保无人机', seed: 1302 },
  { id: 'grid-3', kind: 'grid', idea: '海盗孤岛寻宝，躲避巡岛卫兵视野', seed: 1303 },
  { id: 'grid-4', kind: 'grid', idea: '午夜潜入恐怖老宅，收集四件遗物后逃出去', seed: 1304, difficulty: 'hard' },
  // ---- 骰子对决 ×4 ----
  { id: 'dice-1', kind: 'dice', idea: '赛博朋克酒馆里的骰子对决', seed: 1401 },
  { id: 'dice-2', kind: 'dice', idea: '来一场骰子赌局，与地精掷骰子比点数', seed: 1402 },
  { id: 'dice-3', kind: 'dice', idea: '海盗酒馆摇骰子赌局', seed: 1403 },
  { id: 'dice-4', kind: 'dice', idea: '古罗马竞技场骰子对决，困难模式', seed: 1404, difficulty: 'hard' },
  // ---- 节奏打击 ×4 ----
  { id: 'rhythm-1', kind: 'rhythm', idea: '来一场节奏音游，跟着节拍打歌', seed: 1501 },
  { id: 'rhythm-2', kind: 'rhythm', idea: '霓虹赛博音游，跟着鼓点打歌', seed: 1502 },
  { id: 'rhythm-3', kind: 'rhythm', idea: '森林音乐会节奏打击，接住所有节拍', seed: 1503 },
  { id: 'rhythm-4', kind: 'rhythm', idea: '古堡跳舞机节奏挑战，简单一点', seed: 1504, difficulty: 'easy' },
  // ---- 点灯解谜 ×4 ----
  { id: 'puzzle-1', kind: 'puzzle', idea: '地牢里的点灯解谜机关', seed: 1601 },
  { id: 'puzzle-2', kind: 'puzzle', idea: '太空站灯阵解谜，点亮所有灯才能开门', seed: 1602 },
  { id: 'puzzle-3', kind: 'puzzle', idea: '校园密室点灯解谜机关', seed: 1603 },
  { id: 'puzzle-4', kind: 'puzzle', idea: '海盗灯塔点灯解谜，困难一点', seed: 1604, difficulty: 'hard' },
  // ---- 歧义输入 ×5 ----
  { id: 'amb-1', kind: 'any', idea: '随便来个游戏', seed: 1701, ambiguous: true },
  { id: 'amb-2', kind: 'any', idea: '做个超级玛丽那样的游戏', seed: 1702, ambiguous: true },
  { id: 'amb-3', kind: 'any', idea: '我想玩点刺激的', seed: 1703, ambiguous: true },
  { id: 'amb-4', kind: 'any', idea: '来一场射击游戏，很好玩的那种', seed: 1704, ambiguous: true },
  { id: 'amb-5', kind: 'any', idea: '嗯，就是那个，随便吧', seed: 1705, ambiguous: true },
];
