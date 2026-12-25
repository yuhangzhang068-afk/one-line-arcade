// 陌生人试玩包：把整个游戏打进一个 HTML 文件（双击即玩，不需要服务器和网络）。
// 用法：node scripts/pack-trial.mjs → dist-trial/一句话游戏机.html
import { build } from 'vite';
import { readFileSync, readdirSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';

const OUT = 'dist-trial';
rmSync(OUT, { recursive: true, force: true });
await build({
  logLevel: 'warn',
  publicDir: false,
  build: {
    outDir: `${OUT}/.build`,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
const dir = `${OUT}/.build/assets`;
const read = (ext) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .map((f) => readFileSync(`${dir}/${f}`, 'utf8'))
    .join('\n');
const sfx = Object.fromEntries(
  readdirSync('public/sfx')
    .filter((f) => f.endsWith('.wav'))
    .map((f) => [f.replace('.wav', ''), `data:audio/wav;base64,${readFileSync(`public/sfx/${f}`, 'base64')}`])
);
const js = read('.js').replace(/<\/script/gi, '<\\/script');
const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>一句话游戏机</title>
<style>${read('.css')}</style>
</head>
<body>
<div id="root"></div>
<script>window.__SFX__=${JSON.stringify(sfx)}</script>
<script type="module">${js}</script>
</body>
</html>
`;
mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/一句话游戏机.html`, html);
rmSync(`${OUT}/.build`, { recursive: true, force: true });
console.log(`${OUT}/一句话游戏机.html ${(html.length / 1024 / 1024).toFixed(2)} MB`);
