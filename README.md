# 一句话游戏机 · One-Line Arcade

**在线试玩：<https://yuhangzhang068-afk.github.io/one-line-arcade/>**（GitHub Pages，由 CI 在每次推送 main 后自动构建部署）

> 输入一句创意，离线生成一款完整可玩的小游戏。
> **不是** 生成截图，**不是** 聊天机器人 —— 是真正能玩、能赢、能输的原创小游戏。

```
「一座地下城只有七层，每下降一层必须永久失去一项能力，但可以获得一件武器。」
    ↓ 解析：卡牌内核 · 7层 · 献祭模式 · 幽暗地城主题
    ↓ 生成合法 GameConfig（带种子，可复现、可分享）
    ▶ 进入回合制卡牌对战
```

## 快速开始

```bash
npm install        # 安装依赖
npm run dev        # 开发服务器 → http://localhost:5180
npm run build      # 生产构建(纯静态, dist/ 可直接部署)
npm run preview    # 预览生产构建
npm run test       # 单元测试(43项)
npm run test:unit  # 单测 + 覆盖率阈值(core 75%)
npm run gate       # 隐私/ESLint/Prettier/行数/依赖方向/类型 全部门禁
npm run test:e2e   # Playwright 冒烟(3项，需先 npm run build)
npm run verify     # 门禁 + 单测 + 构建 + 体积预算 + E2E
npm run simulate   # 批量自动化模拟验收(880场, 输出 TEST_REPORT.md)
```

环境要求：Node.js ≥ 18。**核心功能完全离线**，不需要任何 API Key 或服务器。

## 玩什么

| 内核        | 玩法                                               | 胜利条件         | 失败条件                       |
| ----------- | -------------------------------------------------- | ---------------- | ------------------------------ |
| 🃏 卡牌构筑 | 回合制对战：能量管理、格挡、中毒、增益、三选一构筑 | 击败最终 Boss    | 生命归零                       |
| 🏰 经营策略 | 建造、人口调配、集市交易、随机事件抉择             | 限时内繁荣度达标 | 饥荒人口归零 / 连续赤字 / 超时 |
| 🕵️ 潜行探索 | 网格地图、守卫视野锥、钥匙门、烟雾/斗篷、体力预算  | 集齐宝物抵达出口 | 被捕 / 力竭 / 迟滞             |
| 🎲 骰子对决 | 双方掷骰比点数：强攻/守备/蓄力，与赌坊对手对决     | 削光敌方生命     | 生命归零 / 轮数用尽            |

大厅里可以：输入创意（或点示例）、切换玩法/题材/难度、调整层数/回合/宝物数、
固定随机种子、保存到作品库、导出/导入 JSON 配置、复制分享链接（`#g=` 分享码，同一种子可复现同一局）、查看历史战绩。

**不支持即时报错式诚实**：输入「做个射击游戏」会明确告知射击玩法不受支持，
并自动转化为最接近的受支持方案（策略卡牌）并说明原因。

## 技术架构

```
src/
  core/
    rng.ts              可复现随机数(xmur3 + mulberry32, 子流fork)
    schema.ts           GameConfig zod Schema + 语义校验 + sanitize
    content.ts          内容池:卡牌/敌人/建筑/事件(白名单)
    themes.ts           主题词库与难度曲线
    share.ts            配置分享码(base64url 编解码 + 完整校验)
    generator/
      parser.ts         离线自然语言解析(关键词加权+中文数字+机制映射)
      builders.ts       卡牌/经营/网格确定性配置生成器
      diceBuilder.ts    骰子对决配置生成器
      options.ts        生成选项类型与主题解析
      presets.ts        15套预置创意
    engines/
      card/  engine.ts + bot.ts     内核A纯状态机 + 模拟bot
      build/ engine.ts + bot.ts     内核B纯状态机 + 模拟bot
      grid/  engine.ts + bot.ts     内核C(FOV/巡逻AI) + 模拟bot
      dice/  engine.ts + bot.ts     内核D(骰子对决) + 模拟bot
      card/helpers.ts              卡牌强化数值与敌人意图显示
    ai/aiClient.ts      可选LLM增强(只提取参数, 不执行代码)
  ui/                   大厅 + 四种内核各自风格的游戏界面(DiceGame 等)
  state/library.ts      作品库(localStorage) + 导入导出校验
scripts/simulate.ts     批量自动化验收(880场)
scripts/gridSolvability.ts  网格可解性证明器(状态空间搜索)
scripts/check-lines.mjs 单文件行数门禁(550行)
scripts/privacy-scan.mjs 隐私与外部素材扫描
tests/engine.test.ts    原有单元测试(34项)
tests/extra.test.ts     X3 骰子 + X4 分享/复现测试(9项)
tests/e2e/smoke.spec.ts 浏览器冒烟(3项)
```

**核心设计约束**：配置只引用内容池白名单 id + 受限数值范围；效果由引擎解释
（受限 DSL，如 `damage/block/poison/draw`），**任何来源的配置都必须通过
zod Schema + 语义校验才能进入引擎**，不存在 eval 生成代码的路径。

### GameConfig

公共头：`version(=1) / seed / kind / title / theme / difficulty / tagline / description / parsedFrom`。
同种子 + 同配置 + 同操作 ⇒ 完全一致的结果（单元测试与批量模拟双重验证）。
配置可在大厅导出为 JSON 分享，导入时经过完整校验，非法文件直接拒绝。

## 规则解析的诚实说明（X5）

**核心解析器是离线的规则/关键词加权引擎，不是大模型。** 它按关键词表与正则识别玩法类型（卡牌/经营/潜行/骰子）、主题、难度、数字与机制开关，再由确定性生成器产出配置；不理解的需求会明确告知并转为最接近的受支持方案。

**AI 增强是可选项，默认关闭**：需要用户在大厅手动勾选并填入自己的 OpenAI 兼容接口与 Key（仅存浏览器本地，仓库不含密钥）。启用后模型也只负责提取受限参数，结果走白名单 + 数值 clamp，失败/超时/不合法一律回退离线解析。代码预留入口 `src/core/ai/aiClient.ts`（默认请求地址 `https://api.openai.com/v1`），因无可用 Key，**未在真实接口上做过端到端验证**。

## AI 增强模式（可选）

大厅勾选「AI 增强生成」并在设置里填入 OpenAI 兼容接口即可。安全设计：

1. 模型只负责**提取受限参数**（玩法/主题/难度/层数/特性 + 标题文案）；
2. 实际 GameConfig 仍由本地确定性生成器产出；
3. 模型输出经白名单校验 + 数值 clamp，非法字段直接丢弃；
4. 接口失败/超时/返回不合法 → 自动回退离线解析，游玩不中断。

## 测试与质量

- `npm run test`：43 项单元测试（Schema 拒绝、引擎规则、解析器、可解性、导入导出安全、骰子内核、分享码与种子复现）
- `npm run simulate`：880 场批量模拟（四内核 × 三难度 × 60~100 种子）：
  - 终局率 100%（0 死循环，含行动次数上限保护）
  - 数值非法 0（终局资源/血量全部在界内）
  - 同种子复现 240/240 一致
  - 网格地图可解性：状态空间搜索证明 100% 可通关
  - 15 套预置配置全部可解析、可终局、导入导出一致
  - 9 项非法配置拒绝测试全部通过（含骰子轮数与侵略性越界）
- 工程门禁：`npm run gate`（隐私 0 命中 / ESLint 0 / Prettier 通过 / check-lines OK / depcruise 34 模块 100 依赖 0 违规 / tsc 0）
- 覆盖率：core 行 88.81% / 分支 82.81%（阈值 75%）
- 构建体积（gzip）：JS 100.25 kB / 160 kB、CSS 4.33 kB / 15 kB、HTML 0.50 kB / 5 kB
- Playwright E2E 3 条通过（生成并启动骰子对决、非法分享码不崩溃、同种子两次解析一致）
- 浏览器真实交互测试：四内核均可玩（出牌/建造/交易/事件抉择/键盘移动/骰子对决/胜负结算）

**诚实声明：自动化测试只证明「正确、可完成、可复现」，不能证明「好玩」。**
bot 胜率（card 5%~95% / build 7%~100% / grid 22%~40% / dice easy 100%·normal 66%·hard 15%）仅用于发现死循环与调平，
不构成难度承诺；人类玩家有视野观察、时机等待与构筑规划，体验会明显好于 bot。

详细数据见 [TEST_REPORT.md](./TEST_REPORT.md)，设计决策见 [DESIGN.md](./DESIGN.md)，产品文档见 [docs/product/PRODUCT.md](./docs/product/PRODUCT.md)，借用候选记录见 [docs/research/BORROW_LOG.md](./docs/research/BORROW_LOG.md)。

## 截屏与录屏（实机 Playwright 截取，非合成）

| 界面                                              | 说明                                           |
| ------------------------------------------------- | ---------------------------------------------- |
| ![大厅](./docs/screenshots/01-lobby.png)          | 大厅：输入一句话、选内核/难度/种子、查看作品库 |
| ![解析预览](./docs/screenshots/02-parse-dice.png) | 解析预览：识别为骰子对决，显示轮数/骰子/对手   |
| ![骰子对决](./docs/screenshots/03-dice-game.png)  | 骰子对决：强攻 / 守备 / 蓄力与对战记录         |
| ![卡牌对战](./docs/screenshots/04-card-game.png)  | 卡牌构筑：回合制对战                           |

短录屏：[docs/screenshots/demo.webm](./docs/screenshots/demo.webm)（由 `scripts/shots.mjs` 录制）

## 已知限制

- 网格 bot 不会蹲守视野时机（人类可做得更好），其 23% 胜率不代表人类难度
- 经营内核的目标类型仅繁荣度（gold/survive 目标引擎支持但生成器未默认产出）
- 卡牌内核没有金币/商店/遗物系统（层数奖励+篝火已构成完整循环）
- AI 增强模式因无可用 Key 未在真实接口上端到端验证（代码路径有完整回退保护）
- 骰子内核 easy 难度对启发式 bot 仍是 100% 胜率（新手向难度，bot 偏强）
- ESLint 对项目沿用的大量 `any` 显式关闭了 `no-explicit-any`
- 原项目遗留下来的 `content.ts`/`card/engine.ts`/`builders.ts` 超过 500 行，已拆分主题词库/骰子生成器/卡牌辅助函数，并将行数上限设为 550；拆分会改变文件组织但未改机制

## 扩展路线图

1. **内核深化**：卡牌加入商店/遗物/事件层；经营加入对手 AI 与多目标；网格加入守卫巡逻之外的行为树（闻声调查）
2. **配置生态**：社区创意集、难度曲线上更多的「机制开关」词表（配置分享码已完成）
3. **解析器升级**：接入本地分词（jieba-wasm）提升长短句识别；机制词表外置为可编辑规则文件
4. **新内核**：塔防(离散波次)与 Roguelike 地城(实时帧循环, 引入 Phaser)——两者都能复用现有 Schema/大厅/作品库
5. **AI 增强**：事件文案与 boss 台词的受控生成（同样走白名单模板槽位）
6. **工程化**：配置 Schema 版本迁移器、移动端适配
