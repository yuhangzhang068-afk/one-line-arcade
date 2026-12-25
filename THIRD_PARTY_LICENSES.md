# 第三方许可证清单

> 由 `node scripts/licenses.mjs` 读取 `node_modules/*/package.json` 自动生成，请勿手改。
> 全部依赖均为宽松许可证（MIT / ISC / Apache-2.0 / BSD），可商用；本项目未拷贝任何 GPL/AGPL 代码。

## 自托管字体（随仓库分发）

| 字体 | 用途 | 许可证 | 来源 |
|---|---|---|---|
| Noto Sans SC 400/700（字形子集） | 正文 | SIL OFL 1.1 | https://github.com/notofonts/noto-cjk |
| Press Start 2P | 像素数字与英文标签 | SIL OFL 1.1 | https://github.com/google/fonts/tree/main/ofl/pressstart2p |
| Fusion Pixel 12px proportional zh_hans | 中文像素标题/铭牌（`src/assets/fonts/OFL-fusion-pixel.txt`） | SIL OFL 1.1 | https://github.com/TakWolf/fusion-pixel-font |

## 音效

音效由 howler.js 播放 10 个 CC0 采样（`public/sfx/`，许可见 `public/sfx/LICENSE.txt`）与 WebAudio 实时合成兜底；详见 `docs/AUDIO.md`。

## 运行时依赖（会打进浏览器包）

| 包 | 版本 | 许可证 |
|---|---|---|
| boardgame.io | 0.50.2 | MIT |
| howler | 2.2.4 | MIT |
| motion | 15.0.3 | MIT |
| qrcode | 1.5.4 | MIT |
| react | 18.3.1 | MIT |
| react-dom | 18.3.1 | MIT |
| seedrandom | 3.0.5 | MIT |
| tracery-grammar | 2.8.4 | ISC |
| zod | 3.25.76 | MIT |

## 开发依赖（只在构建/测试时使用）

| 包 | 版本 | 许可证 |
|---|---|---|
| @eslint/js | 9.39.5 | MIT |
| @playwright/test | 1.66.0 | Apache-2.0 |
| @size-limit/file | 14.3.0 | MIT |
| @types/howler | 2.2.13 | MIT |
| @types/node | 26.6.6 | MIT |
| @types/qrcode | 1.5.6 | MIT |
| @types/react | 18.3.31 | MIT |
| @types/react-dom | 18.3.7 | MIT |
| @types/seedrandom | 3.0.8 | MIT |
| @vitejs/plugin-react | 4.7.0 | MIT |
| @vitest/coverage-v8 | 2.1.9 | MIT |
| dependency-cruiser | 18.9.1 | MIT |
| eslint | 9.39.4 | MIT |
| eslint-config-prettier | 10.2.0 | MIT |
| globals | 17.15.0 | MIT |
| prettier | 3.10.3 | MIT |
| size-limit | 14.3.0 | MIT |
| tsx | 4.23.15 | MIT |
| typescript | 5.5.4 | Apache-2.0 |
| typescript-eslint | 8.76.0 | MIT |
| vite | 5.4.21 | MIT |
| vitest | 2.1.9 | MIT |
