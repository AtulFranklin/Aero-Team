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
  # Preserve newlines for ASI safety while stripping // comments and redundant inline spaces
  out = []
  n = len(s)
  i = 0
  prev_tok = ''  # previous significant char or word ('id', 'num', ')', ']', '++', '--')
  rx_words = {'return', 'case', 'throw', 'typeof', 'void', 'delete', 'in', 'of', 'else', 'yield', 'await', 'export', 'default', 'new', 'do'}
  punct = set('=+-*/<>!&|^%?:,;()[]{}\n.~')

  def is_id(ch: str) -> bool:
    return ch.isalnum() or ch in '_$'

  def skip_tpl(idx: int) -> int:
    # idx points just after opening backtick
    out.append('`')
    while idx < n:
      ch = s[idx]
      if ch == '\\' and idx + 1 < n:
        out.append(s[idx:idx + 2])
        idx += 2
      elif ch == '$' and idx + 1 < n and s[idx + 1] == '{':
        out.append('${')
        idx += 2
        depth = 1
        while idx < n and depth > 0:
          c = s[idx]
          if c == "'" or c == '"':
            q = c
            out.append(c)
            idx += 1
            while idx < n:
              cc = s[idx]
              if cc == '\\' and idx + 1 < n:
                out.append(s[idx:idx + 2])
                idx += 2
              elif cc == q:
                out.append(cc)
                idx += 1
                break
              else:
                out.append(cc)
                idx += 1
          elif c == '`':
            idx = skip_tpl(idx + 1)
          elif c == '{':
            depth += 1
            out.append(c)
            idx += 1
          elif c == '}':
            depth -= 1
            out.append(c)
            idx += 1
          else:
            out.append(c)
            idx += 1
      elif ch == '`':
        out.append('`')
        return idx + 1
      else:
        out.append(ch)
        idx += 1
    return idx

  while i < n:
    ch = s[i]
    if ch in ' \t\r':
      i += 1
      continue
    if ch == '\n':
      if out and out[-1] != '\n':
        out.append('\n')
      i += 1
      continue
    if ch == '/' and i + 1 < n and s[i + 1] == '/':
      j = s.find('\n', i)
      i = n if j < 0 else j
      continue
    if ch == '/' and i + 1 < n and s[i + 1] == '*':
      j = s.find('*/', i + 2)
      i = n if j < 0 else j + 2
      continue
    if ch == "'" or ch == '"':
      q = ch
      out.append(ch)
      i += 1
      while i < n:
        c = s[i]
        if c == '\\' and i + 1 < n:
          out.append(s[i:i + 2])
          i += 2
        elif c == q:
          out.append(c)
          i += 1
          break
        else:
          out.append(c)
          i += 1
      prev_tok = q
      continue
    if ch == '`':
      i = skip_tpl(i + 1)
      prev_tok = '`'
      continue
    if ch == '/' and (prev_tok == '' or (prev_tok not in (')', ']', 'num', '++', '--', "'", '"', '`') and prev_tok != 'id') or prev_tok in rx_words):
      # Regex literal (note: if prev_tok is a keyword like 'return', it's regex; if 'id', it's division)
      out.append('/')
      i += 1
      in_cls = False
      while i < n:
        c = s[i]
        if c == '\\' and i + 1 < n:
          out.append(s[i:i + 2])
          i += 2
        elif c == '[':
          in_cls = True
          out.append(c)
          i += 1
        elif c == ']':
          in_cls = False
          out.append(c)
          i += 1
        elif c == '/' and not in_cls:
          out.append('/')
          i += 1
          while i < n and s[i].isalpha():
            out.append(s[i])
            i += 1
          break
        else:
          out.append(c)
          i += 1
      prev_tok = 'rx'
      continue
    if is_id(ch):
      j = i + 1
      while j < n and is_id(s[j]):
        j += 1
      word = s[i:j]
      if out and (is_id(out[-1][-1]) or out[-1][-1] == '#'):
        out.append(' ')
      out.append(word)
      prev_tok = word if word in rx_words else ('num' if ch.isdigit() else 'id')
      i = j
      continue
    # Punctuator
    if s[i:i + 2] in ('++', '--') and out and out[-1][-1] in ('+', '-'):
      pass
    if ch in ('+', '-') and out and out[-1][-1] == ch:
      out.append(' ')
    out.append(ch)
    if s[i:i + 2] in ('++', '--'):
      out.append(ch)
      prev_tok = s[i:i + 2]
      i += 2
    else:
      prev_tok = ch
      i += 1
  return ''.join(out).strip()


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
