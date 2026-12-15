#!/usr/bin/env python3
"""Print every leaf that differs between two oracle outputs.

Usage: python -I oracle/diff_oracle.py <old.json> <new.json>

A report, not a gate: always exits 0.
"""
import json, sys

def show(v): return json.dumps(v, ensure_ascii=False)

def walk(a, b, path, out):
    if isinstance(a, dict) and isinstance(b, dict):
        for k in sorted(a.keys() | b.keys()):
            p = f'{path}.{k}'
            if k not in b: out.append(('removed', p, None))
            elif k not in a: out.append(('added', p, f'{p}: {show(b[k])}'))
            else: walk(a[k], b[k], p, out)
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            out.append(('changed', f'{path}.length', f'{path}.length: {len(a)} -> {len(b)}'))
        for i in range(max(len(a), len(b))):
            p = f'{path}[{i}]'
            if i >= len(b): out.append(('removed', p, None))
            elif i >= len(a): out.append(('added', p, f'{p}: {show(b[i])}'))
            else: walk(a[i], b[i], p, out)
    # type() check keeps True vs 1 and 1 vs 1.0 apart, which == would merge.
    elif a != b or type(a) is not type(b):
        out.append(('changed', path, f'{path}: {show(a)} -> {show(b)}'))

def main():
    # Windows consoles and pipes default to a legacy code page; the count line needs '·'.
    sys.stdout.reconfigure(encoding='utf-8')
    old, new = (json.load(open(p, encoding='utf-8')) for p in sys.argv[1:3])
    out = []
    walk(old, new, '$', out)
    for kind, path, text in out:
        print(f'{kind} {text or path}')
    n = {k: sum(1 for o in out if o[0] == k) for k in ('changed', 'added', 'removed')}
    print(f"{n['changed']} changed · {n['added']} added · {n['removed']} removed")

main()
