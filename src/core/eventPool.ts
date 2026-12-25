/** 经营事件原型池（独立文件以控制单文件行数）。 */
export interface EventArchetype {
  id: string;
  name: string;
  art: string;
  weight: number;
  mode: 'auto' | 'choice';
  text: string;
  delta?: { gold?: number; food?: number; materials?: number; prosperity?: number; pop?: number };
  options?: {
    label: string;
    text: string;
    cost?: Record<string, number>;
    delta?: Record<string, number>;
    riskChance?: number;
    riskDelta?: Record<string, number>;
    riskText?: string;
  }[];
  once?: boolean;
}

export const EVENT_POOL: EventArchetype[] = [
  {
    id: 'harvest',
    name: '丰收',
    art: 'whea',
    weight: 8,
    mode: 'auto',
    text: '风调雨顺，粮仓满溢。',
    delta: { food: 5 },
  },
  {
    id: 'merchant',
    name: '行商来访',
    art: 'cart',
    weight: 8,
    mode: 'choice',
    text: '一位行商愿意用低价收购你的物资。',
    options: [
      { label: '出售食物', text: '失去5食物，获得12金币', cost: { food: 5 }, delta: { gold: 12 } },
      { label: '出售材料', text: '失去5材料，获得14金币', cost: { materials: 5 }, delta: { gold: 14 } },
    ],
  },
  {
    id: 'storm',
    name: '风暴来袭',
    art: 'clou',
    weight: 7,
    mode: 'choice',
    text: '乌云压城，修整还是硬抗？',
    options: [
      { label: '花钱加固', text: '支付8金币，平安无事', cost: { gold: 8 } },
      {
        label: '硬抗',
        text: '70%概率损失建筑产出',
        riskChance: 0.7,
        riskDelta: { materials: -6, food: -4 },
        riskText: '损失了部分物资',
      },
    ],
  },
  {
    id: 'migrants',
    name: '流民投奔',
    art: 'pack',
    weight: 7,
    mode: 'auto',
    text: '一群流民希望在定居点落脚。',
    delta: { pop: 2, food: -3 },
  },
  {
    id: 'festival',
    name: '庆典',
    art: 'tent',
    weight: 6,
    mode: 'choice',
    text: '举办庆典可以凝聚人心。',
    options: [
      { label: '大办庆典', text: '花费10金币，繁荣度+3', cost: { gold: 10 }, delta: { prosperity: 3 } },
      { label: '小办一下', text: '花费4金币，繁荣度+1', cost: { gold: 4 }, delta: { prosperity: 1 } },
    ],
  },
  { id: 'blight', name: '病害', art: 'mosq', weight: 6, mode: 'auto', text: '病害在田垄间蔓延。', delta: { food: -6 } },
  {
    id: 'discovery',
    name: '意外发现',
    art: 'gem',
    weight: 5,
    mode: 'auto',
    text: '工人在施工时挖到了一窖藏金。',
    delta: { gold: 15 },
  },
  {
    id: 'tithe',
    name: '上级征税',
    art: 'scrl',
    weight: 5,
    mode: 'auto',
    text: '上级来使收走了赋税。',
    delta: { gold: -10 },
  },
  {
    id: 'quest',
    name: '委托任务',
    art: 'ltr',
    weight: 5,
    mode: 'choice',
    text: '一纸委托悬赏勇敢者。',
    options: [
      {
        label: '接下委托',
        text: '50%概率获得繁荣度+3',
        riskChance: 0.5,
        riskDelta: { prosperity: 3 },
        riskText: '任务成功，声名远扬！',
      },
      { label: '婉拒', text: '安然无恙' },
    ],
  },
  {
    id: 'plague',
    name: '疫病',
    art: 'zomb',
    weight: 4,
    mode: 'choice',
    text: '疫病在人群中传播。',
    options: [
      { label: '隔离治疗', text: '花费12金币，保住人口', cost: { gold: 12 } },
      {
        label: '放任不管',
        text: '60%概率人口-2',
        riskChance: 0.6,
        riskDelta: { pop: -2 },
        riskText: '瘟疫夺走了两条性命',
      },
    ],
  },
  {
    id: 'caravan_rob',
    name: '商队被劫',
    art: 'flag',
    weight: 4,
    mode: 'auto',
    text: '山贼劫走了货款。',
    delta: { gold: -8 },
  },
  {
    id: 'visitor',
    name: '远方的贵客',
    art: 'cast',
    weight: 4,
    mode: 'auto',
    text: '贵客赞赏了你的建设，留下厚礼。',
    delta: { prosperity: 2, gold: 5 },
  },
];

export { DIFFICULTY_PRESETS, enemyName } from './themes';
