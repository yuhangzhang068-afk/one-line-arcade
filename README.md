# 一句话游戏机 · One-Line Arcade

写一句话，机器压出一盒能玩到结算的小游戏。给想随手玩一局、或想把一个点子立刻变成可玩原型的人。纯前端，不用注册，离线可玩。

版本 1.0.1 · 2026-12-26

<p>
  <img src="docs/screenshots/release/lobby-mobile.png" alt="大厅：输入一句话" width="260">
  <img src="docs/screenshots/release/card-game-mobile.png" alt="卡牌玩法进行中" width="260">
</p>

## 打开演示

需要 Node.js 22 或更高版本。

```bash
npm ci && npm run dev -- --open
```

生成可直接分享的单文件版（双击即玩，断网可用）：`node scripts/pack-trial.mjs`，打开 `dist-trial/一句话游戏机.html`。

在线版：<https://yuhangzhang068-afk.github.io/one-line-arcade/>（由 main 分支自动部署）。

## 能做什么

- 六种玩法：卡牌构筑、经营、潜行、骰子、节奏、解谜，关键词可切换规则变体。
- 同一句话加同一个种子得到同一局。
- 分享链接、卡带收藏、导入导出、今日卡带，结算后改一句再玩。
- PWA 离线缓存，适配桌面与手机布局。

## 技术亮点

- React + TypeScript + Vite。一句话经规则解析器得到 `GameConfig`，也可接入 OpenAI 兼容接口。
- 所有配置经 zod 结构校验后才开局，只接受参数，从不执行模型生成的代码。
- 六个玩法内核共用一套配置、分享与结算流程；分享链接经压缩编码。
- 一次 30 句真实模型解析记录：首轮 29/30 通过校验，重试后 30/30（[原始数据](docs/real-model-eval.json)）。

| 目录        | 内容                               |
| ----------- | ---------------------------------- |
| `src/core/` | 解析、配置结构、六个内核、分享编码 |
| `src/ui/`   | 大厅与各玩法界面                   |
| `tests/`    | 单元测试与浏览器测试               |
| `scripts/`  | 检查、批量模拟与打包               |

设计取舍见 [规则变体决定](docs/ADR_001_rule_variants.md)。

## 已通过的检查（2026-12-25）

单元测试 76、浏览器测试 34、30 句自动试玩 30/30、异常输入测试 23/23。复跑：

```bash
npm ci && npx playwright install chromium && make accept
```

## 后续方向

- 面向新玩家的试玩与玩法打磨。
- 规则变体的难度分档校准。
- 对话式修改已生成的游戏。

## 许可

[LICENSE](LICENSE) · [第三方许可](THIRD_PARTY_LICENSES.md)
