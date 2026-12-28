#!/usr/bin/env python3
"""Bundles source/js/*.js and source/wgsl/*.wgsl into a single offline index.html.
Usage: python3 source/build.py [--src DIR] [--out FILE] [--min]
"""
import json
import os
import re
import sys


def strip_wgsl(s: str) -> str:
  s = re.sub(r'//(?! @dyn)[^\n]*', '', s)
  s = re.sub(r'[ \t]+', ' ', s)
  s = re.sub(r'\n\s*\n+', '\n', s)
  s = re.sub(r'^ +', '', s, flags=re.M)
  return s


def strip_js(s: str) -> str:
  lines = []
  for line in s.split('\n'):
    stripped = line.lstrip()
    if stripped and not re.match(r'^//(?!#)', stripped):
      lines.append(stripped)
  return '\n'.join(lines)


def opt(flag: str, default: str) -> str:
  if flag in sys.argv:
    i = sys.argv.index(flag)
    if i + 1 < len(sys.argv):
      return sys.argv[i + 1]
  return default


def main() -> None:
  here = os.path.dirname(os.path.abspath(__file__))
  src = os.path.abspath(opt('--src', here))
  out = os.path.abspath(opt('--out', os.path.join(here, '..', 'index.html')))
  minify = '--min' in sys.argv

  wgsl_dir = os.path.join(src, 'wgsl')
  js_dir = os.path.join(src, 'js')

  wg = 'const WGSL = {};\n'
  for fname in sorted(f for f in os.listdir(wgsl_dir) if f.endswith('.wgsl')):
    with open(os.path.join(wgsl_dir, fname), 'r', encoding='utf-8') as f:
      content = f.read()
    if minify:
      content = strip_wgsl(content)
    if '`' in content or '${' in content:
      raise ValueError(f'wgsl contains backtick or template expression: {fname}')
    name = fname[:-5]
    escaped = content.replace('\\', '\\\\')
    wg += f'WGSL[{json.dumps(name)}] = `{escaped}`;\n'

  js = ''
  for fname in sorted(f for f in os.listdir(js_dir) if f.endswith('.js')):
    with open(os.path.join(js_dir, fname), 'r', encoding='utf-8') as f:
      content = f.read()
    js += f'// ---- {fname}\n{content}\n'

  if minify:
    js = strip_js(js)

  if '</script' in js:
    raise ValueError('source contains </script')

  with open(os.path.join(src, 'shell.html'), 'r', encoding='utf-8') as f:
    html = f.read()

  bundle = f"(()=>{{'use strict';\n{wg}{js}\n}})();"
  if '/*__CODE__*/' not in html:
    raise ValueError('shell.html missing /*__CODE__*/ placeholder')
  html = html.replace('/*__CODE__*/', bundle, 1)

  os.makedirs(os.path.dirname(out), exist_ok=True)
  with open(out, 'w', encoding='utf-8') as f:
    f.write(html)
  print(f'ok {out} {len(html.encode("utf-8")) / 1024:.1f} KiB')


if __name__ == '__main__':
  main()
