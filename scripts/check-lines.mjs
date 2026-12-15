#!/usr/bin/env node
// 文件行数门禁：src 下每个手写源文件不得超过 MAX_LINES 行（含空行，不含末尾换行）。
// 超过时列出文件并以非零状态退出，提示拆分模块。
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const MAX_LINES = 550;
const ROOT = 'src';

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (full.endsWith('.ts')) out.push(full);
  }
  return out;
}

const offenders = [];
for (const file of walk(ROOT)) {
  const lines = readFileSync(file, 'utf8').split('\n');
  const count = lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;
  if (count > MAX_LINES) offenders.push({ file: relative(process.cwd(), file), count });
}
if (offenders.length) {
  for (const o of offenders) console.error(`[max-lines] ${o.file}: ${o.count} lines (max ${MAX_LINES})`);
  console.error(`check-lines: ${offenders.length} file(s) exceed ${MAX_LINES} lines`);
  process.exit(1);
}
console.log(`check-lines: OK (max ${MAX_LINES} lines per src file)`);
