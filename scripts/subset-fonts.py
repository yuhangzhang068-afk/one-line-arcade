#!/usr/bin/env python3
"""按 src 中用到的字形重新子集化 Noto Sans SC（需 fonttools + brotli，变量字体源文件位于 /tmp/NotoSansSC-VF.ttf）。
用法：python3 scripts/subset-fonts.py [variable-font.ttf]"""
import glob, os, subprocess, sys, tempfile
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

src = sys.argv[1] if len(sys.argv) > 1 else '/tmp/NotoSansSC-VF.ttf'
if not os.path.exists(src):
    sys.exit(f'缺少变量字体源文件：{src}')
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(root)
chars = set()
for f in glob.glob('src/**/*.ts*', recursive=True) + ['index.html']:
    chars |= set(open(f, encoding='utf-8').read())
chars |= set('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz·—…「」『』：，。！？（）【】+-×/%#')
text = ''.join(sorted(c for c in chars if ord(c) > 31))
with tempfile.TemporaryDirectory() as td:
    txt = os.path.join(td, 'glyphs.txt')
    open(txt, 'w', encoding='utf-8').write(text)
    vf = os.path.join(td, 'sub.woff2')
    subprocess.run(['pyftsubset', src, f'--text-file={txt}', '--flavor=woff2', f'--output-file={vf}'], check=True)
    for w in (400, 700):
        f = TTFont(vf)
        inst = instantiateVariableFont(f, {'wght': w})
        inst.flavor = 'woff2'
        out = f'src/assets/fonts/noto-sans-sc-{w}.woff2'
        inst.save(out)
        print(out, os.path.getsize(out))
