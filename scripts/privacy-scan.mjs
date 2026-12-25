#!/usr/bin/env node
// 隐私与素材扫描：扫描将要入库的文件，发现疑似个人信息、密钥、外部资源或二进制素材时以非零状态退出。
// 只用 Node 内置模块，不需要安装依赖。用法：node scripts/privacy-scan.mjs [--show]
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync, existsSync } from 'node:fs';
import { extname } from 'node:path';

const show = process.argv.includes('--show');
const SKIP = new Set(['package-lock.json']);
const ALLOW_EMAILS = [
  /^noreply@doubao\.invalid$/,
  /^noreply@anthropic\.com$/,
  /^[0-9]+\+[A-Za-z0-9-]+@users\.noreply\.github\.com$/,
  /^[A-Za-z0-9._%+-]+@example\.(com|invalid)$/,
];
const ALLOW_URL = [
  /^https?:\/\/example\.invalid(\/|$)/,
  /^https:\/\/api\.openai\.com\//,
  /^https:\/\/vitejs\.dev\//,
  /^https:\/\/reactjs\.org\//,
  /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/,
  /^https?:\/\/www\.w3\.org\//,
  /^https?:\/\/registry\.npmjs\.org\//,
  /^https?:\/\/threejs\.org\//,
  /^https?:\/\/github\.com\//,
  /^https:\/\/yuhangzhang068-afk\.github\.io\//, // 作者自己公开发布的 GitHub Pages 站点
  /^https:\/\/creativecommons\.org\//, // public/sfx/LICENSE.txt 里的 CC0 许可证链接
  /^https:\/\/www\.npmjs\.com\//, // public/sfx/LICENSE.txt 里的 npm 包来源链接
  /^https:\/\/takwolf\.com(\/|$)/, // src/assets/fonts/OFL-fusion-pixel.txt 作者站点
  /^https:\/\/openfontlicense\.org(\/|$)/, // src/assets/fonts/OFL-fusion-pixel.txt OFL 官方 FAQ
];
const ASSET_EXT = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.mp3',
  '.wav',
  '.ogg',
  '.glb',
  '.gltf',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.pdf',
  '.zip',
]);
const RULES = [
  ['abs_path', /\/Users\/[^/\s"'`<>]+|[A-Za-z]:\\Users\\/g],
  ['email', /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g],
  ['phone_cn', /(?<![0-9.])1[3-9]\d{9}(?![0-9])/g],
  [
    'secret',
    /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bsk-[A-Za-z0-9]{20,}\b|\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  ],
  ['url', /https?:\/\/[^\s"'`)<>]+/g],
];
const mask = (s) => (show ? s : s.slice(0, 3) + '*'.repeat(Math.max(0, s.length - 3)));

function listFiles() {
  const out = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' });
  return out.split('\0').filter((f) => f && existsSync(f));
}

let hits = 0;
for (const file of listFiles()) {
  // docs/screenshots/ 下为本项目用 Playwright 实机截取的截图与录屏（自产证据），不算外部素材。
  const SELF_CAPTURED =
    /^(docs\/screenshots(\/[a-z0-9-]+)?|docs\/evidence\/[a-z0-9-]+)\/(?:runs\/)?[A-Za-z0-9_@-]+\.(png|webm)$/;
  // 自托管开源字体（Noto Sans SC / Press Start 2P，OFL 1.1），只保留项目用到的字形子集。
  const SELF_FONT = /^src\/assets\/fonts\/(noto-sans-sc-(400|700)|press-start-2p|fusion-pixel-12px-zh-hans)\.woff2$/;
  // 本项目自己用 Playwright 从 public/icons/icon.svg 渲染出的 PWA 图标。
  const SELF_ICON = /^public\/icons\/icon-(192|512)\.png$/;
  // CC0 1.0 音效采样（SFX Kit by Wyzowl，见 public/sfx/LICENSE.txt），转码为 22.05kHz 单声道 WAV。
  const SELF_AUDIO = /^public\/sfx\/(coin|cart|win|lose|card|build|grid|dice|rhythm|puzzle)\.wav$/;
  const isWhitelistedAsset =
    SELF_CAPTURED.test(file) || SELF_FONT.test(file) || SELF_ICON.test(file) || SELF_AUDIO.test(file);
  if (ASSET_EXT.has(extname(file).toLowerCase()) && !isWhitelistedAsset) {
    console.log(`[asset] ${file}`);
    hits++;
  }
  if (SKIP.has(file)) continue;
  // 二进制素材（截图/录屏/字体）不做文本扫描：把 PNG 当 UTF-8 读会误报邮箱/URL。
  if (ASSET_EXT.has(extname(file).toLowerCase())) continue;
  const info = statSync(file);
  if (info.size > 2 * 1024 * 1024 && !SELF_CAPTURED.test(file)) {
    console.log(`[large] ${file} (${info.size} bytes)`);
    hits++;
    continue;
  }
  const text = readFileSync(file, 'utf8');
  text.split('\n').forEach((line, i) => {
    for (const [id, re] of RULES) {
      for (const m of line.matchAll(re)) {
        const value = m[0];
        if (id === 'email' && ALLOW_EMAILS.some((a) => a.test(value))) continue;
        if (id === 'url' && ALLOW_URL.some((a) => a.test(value))) continue;
        console.log(`[${id}] ${file}:${i + 1}: ${mask(value)}`);
        hits++;
      }
    }
  });
}
if (hits) {
  console.error(`privacy-scan: ${hits} hit(s)`);
  process.exit(1);
}
console.log('privacy-scan: 0 hits');
