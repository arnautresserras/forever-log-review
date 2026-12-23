#!/usr/bin/env python3
"""Write the table Enhancement's thresholds are set from (plan 013 T04): the sim beside every raid pull.

Usage: python -I oracle/enhancement_table.py <out.md> <sim log> <player> [<log> <player> ...]

The output names pulls by log number and boss, never by player.
"""
import json, subprocess, sys
from pathlib import Path

ORACLE = Path(__file__).resolve().parent / 'reference_metrics.py'
MANA_PCTS = ('10', '20', '30', '40')

def oracle_pulls(log, player):
    run = subprocess.run([sys.executable, '-I', str(ORACLE), log, player, 'enhancement'], stdout=subprocess.PIPE, check=True)
    # A pull in another build holds the shared keys only.
    return [p for p in json.loads(run.stdout)['pulls'] if 'stormstrike_holds' in p]

def held(p, key): return [h['held_s'] for h in p[key]]
def idle_per_min(p, pct): return p['shock_idle_s'][pct] / p['boss_s'] * 60
def mean_and_longest(v): return [f'{sum(v) / len(v):.1f}', f'{max(v):.1f}'] if v else ['—', '—']
def num(v): return '—' if v is None else f'{v:.1f}'

HEADERS = [
    'Pull', 'Length s', 'Boss s', 'Stormstrike', 'SS hold mean', 'SS hold longest', 'Maelstrom hold mean',
    'Maelstrom hold longest', 'Flame Shock %', 'Shocks', *(f'Idle s/min at {m}% mana' for m in MANA_PCTS), 'WF procs',
    'WF longest gap s', 'Fire Nova', 'Lowest mana %', 'Flurry %', 'Imp. Stormstrike %', 'Lightning Shield %',
]

def cells(name, p):
    return [
        name, num(p['duration_s']), num(p['boss_s']),
        f"{p['casts_on_boss'].get('Stormstrike', 0)}/{p['possible']['Stormstrike']}",
        *mean_and_longest(held(p, 'stormstrike_holds')), *mean_and_longest(held(p, 'maelstrom_holds')),
        num(p['uptime_pct']['Flame Shock']), f"{p['shocks']['casts']}/{p['shocks']['possible']}",
        *(num(idle_per_min(p, m)) for m in MANA_PCTS),
        str(p['windfury']['procs']), num(p['windfury']['longest_gap_s']), str(p['casts'].get('Fire Nova', 0)),
        num(p['mana']['min_pct']), *(num(p['self_uptime_pct'][a]) for a in ('Flurry', 'Improved Stormstrike', 'Lightning Shield')),
    ]

# (finding, limits, unit, does a pull fire at the limit)
FINDINGS = [
    ('Stormstrike held, longest hold at least', (3, 5, 8), 's', lambda p, n: max(held(p, 'stormstrike_holds'), default=0) >= n),
    ('Maelstrom held, longest hold at least', (3, 5, 8), 's', lambda p, n: max(held(p, 'maelstrom_holds'), default=0) >= n),
    ('Flame Shock uptime under', (60, 70, 75), '%', lambda p, n: p['uptime_pct']['Flame Shock'] < n),
    *((f'Shock idle at {m}% mana or more, at least', (5, 10, 15), 's/min', lambda p, n, m=m: idle_per_min(p, m) >= n)
      for m in MANA_PCTS),
    ('Windfury gap, longest at least', (45, 60, 90), 's', lambda p, n: p['windfury']['longest_gap_s'] >= n),
]

def md_table(headers, rows):
    return [f"| {' | '.join(r)} |" for r in (headers, ['---'] * len(headers), *rows)]

def main():
    out, *args = sys.argv[1:]
    if not args or len(args) % 2: sys.exit(__doc__)
    logs = [oracle_pulls(log, player) for log, player in zip(args[::2], args[1::2])]
    sim, raid = logs[0], [p for pulls in logs[1:] for p in pulls]
    rows = [cells('Sim', p) for p in sim]
    rows += [cells(f"{i} · {p['encounter']}, pull {p['pull']}{' (kill)' if p['kill'] else ''}", p)
             for i, pulls in enumerate(logs[1:], 1) for p in pulls]
    limits = [[name, f'{n} {unit}', f'{sum(fires(p, n) for p in raid)} of {len(raid)}',
               'yes' if any(fires(p, n) for p in sim) else 'no']
              for name, ns, unit, fires in FINDINGS for n in ns]
    text = ['# Enhancement pulls against the sim', '',
            'Pulls are named by log number, boss and pull number in that log. Holds, idle time and gaps count boss time only.',
            'Stormstrike and shocks are casts/possible, casts on adds left out. Maelstrom holds include one still up at the',
            "pull's end. More casts than possible means the player came back by Reincarnation, which the oracle does not see:",
            'its boss time, holds and idle time stop at the death.', '', *md_table(HEADERS, rows), '',
            '## Where each finding would fire', '', *md_table(['Finding', 'Limit', 'Raid pulls', 'Sim'], limits)]
    Path(out).write_text('\n'.join(text) + '\n', encoding='utf-8')

main()
