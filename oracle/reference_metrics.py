#!/usr/bin/env python3
"""Reference implementation (test oracle) for the log reviewer.

Usage: python3 reference_metrics.py WoWCombatLog-xxxx.txt "Karg-Threepeaks-PvP-EU" [spec] > oracle.json

It is a correctness reference for the web app's metrics, not production code. Shared metrics live in
shared.py, a spec's own in specs/.
"""
import json, sys
from pathlib import Path

# `python -I` leaves the script's folder off sys.path.
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import shared
from specs import deep_sub

SPECS = {'deep-sub': deep_sub}

log_path, player = sys.argv[1], sys.argv[2]
spec_name = sys.argv[3] if len(sys.argv) > 3 else 'deep-sub'
if spec_name not in SPECS: sys.exit(f"unknown spec '{spec_name}'; known specs: {', '.join(SPECS)}")
spec = SPECS[spec_name]
rules = json.load(open(spec.RULES_PATH, encoding='utf-8'))

log = shared.Log(log_path, player)
pulls, left_out = shared.select_pulls(log, rules['pulls']['min_raid_size'])
report = []
for p in pulls:
    keys = shared.pull_keys(p, rules) | spec.pull_keys(p, rules)
    report.append({k: keys[k] for k in spec.KEY_ORDER})

builds = [shared.pull_build(p) for p in pulls]
json.dump(dict(player=player, guid=log.me, pulls=report, left_out=left_out, builds=builds), sys.stdout, indent=1)
