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
from specs import beast_mastery, deep_sub, enhancement

SPECS = {'deep-sub': deep_sub, 'enhancement': enhancement, 'beast-mastery': beast_mastery}

log_path, player = sys.argv[1], sys.argv[2]
spec_name = sys.argv[3] if len(sys.argv) > 3 else 'deep-sub'
if spec_name not in SPECS: sys.exit(f"unknown spec '{spec_name}'; known specs: {', '.join(SPECS)}")
spec = SPECS[spec_name]
rules = json.load(open(spec.RULES_PATH, encoding='utf-8'))

log = shared.Log(log_path, player)
pulls, left_out = shared.select_pulls(log, rules['pulls']['min_raid_size'])
builds = [shared.pull_build(p) for p in pulls]
own_build = {k: rules[k] for k in ('class', 'tree')}
report = []
for p, build in zip(pulls, builds):
    keys = shared.pull_keys(p, rules)
    # Plan 013 D3: another build gets the shared keys only. A pull with no talents in the log is taken as the spec's.
    if build in (None, own_build): keys |= spec.pull_keys(p, rules)
    report.append({k: keys[k] for k in spec.KEY_ORDER if k in keys})

json.dump(dict(player=player, guid=log.me, pulls=report, left_out=left_out, builds=builds), sys.stdout, indent=1)
