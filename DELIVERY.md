# 一句话游戏机 · 交付说明

版本 1.0.0 · 2026-12-25

在线试玩：<https://yuhangzhang068-afk.github.io/one-line-arcade/>

## 本地打开

```bash
npm ci && npm run dev -- --open
```

单文件版（双击即玩，断网可用）：

```bash
node scripts/pack-trial.mjs
```

生成 `dist-trial/一句话游戏机.html`。

## 能做什么

写一句话或点试机点子，得到一盒能玩到结算的小游戏；六种玩法；同一句话加同一个种子得到同一局；分享、收藏、导入导出、今日卡带。

## 已通过的检查（2026-12-25）

单元测试 76、浏览器测试 34、30 句自动试玩 30/30、异常输入测试 23/23。
