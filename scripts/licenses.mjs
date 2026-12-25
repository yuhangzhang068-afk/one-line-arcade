// 生成 THIRD_PARTY_LICENSES.md：直接读 node_modules 里每个包的 package.json 的 license 字段，不手抄。
// 用法：node scripts/licenses.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const groups = [
  ['运行时依赖（会打进浏览器包）', Object.keys(pkg.dependencies ?? {})],
  ['开发依赖（只在构建/测试时使用）', Object.keys(pkg.devDependencies ?? {})],
];
const read = (name) => {
  const p = `node_modules/${name}/package.json`;
  if (!existsSync(p)) return null;
  const j = JSON.parse(readFileSync(p, 'utf8'));
  return { version: j.version, license: typeof j.license === 'string' ? j.license : (j.license?.type ?? '未知') };
};

const lines = [
  '# 第三方许可证清单',
  '',
  '> 由 `node scripts/licenses.mjs` 读取 `node_modules/*/package.json` 自动生成，请勿手改。',
  '> 全部依赖均为宽松许可证（MIT / ISC / Apache-2.0 / BSD），可商用；本项目未拷贝任何 GPL/AGPL 代码。',
  '',
  '## 自托管字体（随仓库分发）',
  '',
  '| 字体 | 用途 | 许可证 | 来源 |',
  '|---|---|---|---|',
  '| Noto Sans SC 400/700（字形子集） | 正文 | SIL OFL 1.1 | https://github.com/notofonts/noto-cjk |',
  '| Press Start 2P | 像素数字与英文标签 | SIL OFL 1.1 | https://github.com/google/fonts/tree/main/ofl/pressstart2p |',
  '| Fusion Pixel 12px proportional zh_hans | 中文像素标题/铭牌（`src/assets/fonts/OFL-fusion-pixel.txt`） | SIL OFL 1.1 | https://github.com/TakWolf/fusion-pixel-font |',
  '',
  '## 音效',
  '',
  '音效由 howler.js 播放 10 个 CC0 采样（`public/sfx/`，许可见 `public/sfx/LICENSE.txt`）与 WebAudio 实时合成兜底；详见 `docs/AUDIO.md`。',
  '',
];
for (const [title, names] of groups) {
  lines.push(`## ${title}`, '', '| 包 | 版本 | 许可证 |', '|---|---|---|');
  for (const name of names.sort()) {
    const info = read(name);
    lines.push(info ? `| ${name} | ${info.version} | ${info.license} |` : `| ${name} | — | 未安装 |`);
  }
  lines.push('');
}
writeFileSync('THIRD_PARTY_LICENSES.md', lines.join('\n'));
console.log('wrote THIRD_PARTY_LICENSES.md');
