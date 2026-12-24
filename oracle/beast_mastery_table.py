#!/usr/bin/env python3
"""Write the table Beast Mastery's thresholds are set from (plan 014 T04): the sim beside every raid pull.

Usage: python -I oracle/beast_mastery_table.py <out.md> <sim log> <player> [<log> <player> ...]

The output names pulls by log number and boss, never by player.
"""
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

# `python -I` leaves the script's folder off sys.path.
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import shared

ORACLE = Path(__file__).resolve().parent / 'reference_metrics.py'
COOLDOWNS = ('Bestial Wrath', 'Rapid Fire')
AIMED_MANA = ('75', '310')

def oracle_pulls(log, player):
    run = subprocess.run([sys.executable, '-I', str(ORACLE), log, player, 'beast-mastery'], stdout=subprocess.PIPE, check=True)
    # A pull in another build holds the shared keys only.
    return [p for p in json.loads(run.stdout)['pulls'] if 'cooldown_holds' in p]

def per_min(p, seconds): return seconds / p['boss_s'] * 60
def longest(gaps): return max((g['gap_s'] for g in gaps), default=None)
def gap_per_min(p): return per_min(p, sum(g['gap_s'] for g in p['auto_shot_gaps']))
def longest_hold(p, spell): return max((h['affordable_s'] for h in p['cooldown_holds'][spell]), default=None)
def num(v): return '—' if v is None else f'{v:.1f}'

def sting_affordable_pct(p):
    # Uptime with the time down that the mana did not cover left out of the pull's time.
    up = p['boss_s'] - p['sting']['down_s']
    judged = up + p['sting']['down_affordable_s']
    return up / judged * 100 if judged else None

def first_use(p, spell):
    # A hold counts boss time only, so walk it over the boss time from the moment the spell was ready.
    first = next(iter(p['cooldown_holds'][spell]), None)
    if not first or not first['used']: return None
    at, left = first['ready_s'], first['held_s']
    for a, b in shared.without([(max(a, at), b) for a, b in p['alive_segments'] if b > at], p['add_segments']):
        if left <= b - a: return a + left
        left -= b - a
        at = b
    return at

HEADERS = [
    'Pull', 'Length s', 'Boss s', 'Auto Shots', 'Auto longest gap s', 'Auto gap s/min', 'Serpent Sting %',
    'Sting affordable down s', 'Sting % judged', *(f'{s} {what} s' for s in COOLDOWNS for what in ('first use', 'longest hold')),
    'Hawk slot idle s/min', 'Aimed top', 'Aimed low', *(f'Aimed idle s/min at {m} mana' for m in AIMED_MANA),
    'Pet deaths', 'Pet longest gap s', 'Pet dmg %', 'Hawk dmg %', 'Lowest mana %', 'Final mana %', 'Mana items',
    "Hunter's Mark %",
]

def cells(name, p):
    return [
        name, num(p['duration_s']), num(p['boss_s']),
        str(p['casts'].get('Auto Shot', 0)), num(longest(p['auto_shot_gaps'])), num(gap_per_min(p)),
        num(p['uptime_pct']['Serpent Sting']), num(p['sting']['down_affordable_s']), num(sting_affordable_pct(p)),
        *(num(f(p, s)) for s in COOLDOWNS for f in (first_use, longest_hold)),
        num(per_min(p, p['hawk_idle_s'])), str(p['aimed']['top']), str(p['aimed']['low']),
        *(num(per_min(p, p['aimed_idle_s'][m])) for m in AIMED_MANA),
        str(len(p['pet']['deaths'])), num(longest(p['pet']['idle_gaps'])), num(p['pet']['damage_pct']),
        num(p['pet']['hawk_damage_pct']), num(p['mana']['min_pct']), num(p['mana']['end_pct']), str(len(p['mana_items'])),
        num(p['support']['hunters_mark_pct']),
    ]

# (finding, limits, unit, does a pull fire at the limit)
FINDINGS = [
    ('Auto Shot gap, longest at least', (5, 8, 12), 's', lambda p, n: (longest(p['auto_shot_gaps']) or 0) >= n),
    ('Auto Shot gap time at least', (5, 10, 15), 's/min', lambda p, n: gap_per_min(p) >= n),
    ('Serpent Sting judged uptime under', (60, 70, 80), '%', lambda p, n: (v := sting_affordable_pct(p)) is not None and v < n),
    ('Bestial Wrath or Rapid Fire, longest affordable hold at least', (10, 20, 30), 's',
     lambda p, n: any((longest_hold(p, s) or 0) >= n for s in COOLDOWNS)),
    ('Hawk slot idle at least', (10, 20, 30), 's/min', lambda p, n: per_min(p, p['hawk_idle_s']) >= n),
    *((f'Aimed Shot idle at {m} mana or more, at least', (10, 20, 30), 's/min',
       lambda p, n, m=m: per_min(p, p['aimed_idle_s'][m]) >= n) for m in AIMED_MANA),
    ('Pet deaths at least', (1,), '', lambda p, n: len(p['pet']['deaths']) >= n),
    ('Pet gap, longest at least', (5, 10, 15), 's', lambda p, n: (longest(p['pet']['idle_gaps']) or 0) >= n),
]

def pull_name(i, p): return f"{i} · {p['encounter']}, pull {p['pull']}{' (kill)' if p['kill'] else ''}"

def last_hit(log, pull, at_s):
    # The oracle reports when the pet died, not what hit it: find its UNIT_DIED again and look back from there.
    owned = {r[1] for t, r in log.events if r[0] in ('SWING_DAMAGE', 'SPELL_CAST_SUCCESS') and r[1].startswith('Pet-')
             and r[(shared.SWING_ADV if r[0] == 'SWING_DAMAGE' else shared.SPELL_ADV) + 1] == log.me}
    died, unit = next((t, r[5]) for t, r in pull.ev
                      if r[0] == 'UNIT_DIED' and r[5] in owned and round(t - pull.st, 1) == at_s)
    hits = [(t, r) for t, r in pull.ev if r[0] in shared.BOSS_DAMAGE_AT and r[5] == unit and t <= died]
    if not hits: return 'none logged'
    t, r = hits[-1]
    source = 'a player or pet' if r[1].startswith(('Player-', 'Pet-')) else r[2]
    ability = 'Melee' if r[0] == 'SWING_DAMAGE' else r[10]
    return f'{ability} from {source}, {float(r[shared.BOSS_DAMAGE_AT[r[0]]]):.0f}, {died - t:.1f} s before'

def pet_deaths(i, path, player, pulls):
    if not any(p['pet']['deaths'] for p in pulls): return []
    log = shared.Log(path, player)
    rules = json.load(open(Path(__file__).resolve().parents[1] / 'src/specs/beast-mastery/rules.json', encoding='utf-8'))
    by_number = {p.n: p for p in shared.select_pulls(log, rules['pulls']['min_raid_size'])[0]}
    return [[pull_name(i, p), num(d['at_s']), num(d['back_s']), last_hit(log, by_number[p['pull']], d['at_s'])]
            for p in pulls for d in p['pet']['deaths']]

def md_table(headers, rows):
    return [f"| {' | '.join(r)} |" for r in (headers, ['---'] * len(headers), *rows)]

def main():
    out, *args = sys.argv[1:]
    if not args or len(args) % 2: sys.exit(__doc__)
    inputs = list(zip(args[::2], args[1::2]))
    with ThreadPoolExecutor() as pool: logs = list(pool.map(oracle_pulls, *zip(*inputs)))
    sim, raid = logs[0], [p for pulls in logs[1:] for p in pulls]
    rows = [cells('Sim', p) for p in sim]
    rows += [cells(pull_name(i, p), p) for i, pulls in enumerate(logs[1:], 1) for p in pulls]
    limits = [[name, f'{n} {unit}'.strip(), f'{sum(fires(p, n) for p in raid)} of {len(raid)}',
               'yes' if any(fires(p, n) for p in sim) else 'no']
              for name, ns, unit, fires in FINDINGS for n in ns]
    deaths = [d for i, ((path, player), pulls) in enumerate(zip(inputs[1:], logs[1:]), 1)
              for d in pet_deaths(i, path, player, pulls)]
    text = ['# Beast Mastery pulls against the sim', '',
            'Pulls are named by log number, boss and pull number in that log. Gaps, holds and idle time count boss time only.',
            'Holds and idle time count only while the last known mana covers the spell. "Sting % judged" leaves the time down',
            "without the mana for it out of the pull's time; its finding uses that number. Auto Shot gaps under 4 s and pet",
            'gaps under 5 s are not listed or added up: — means none. — under first use means never used in the pull.', '',
            *md_table(HEADERS, rows), '',
            '## Where each finding would fire', '', *md_table(['Finding', 'Limit', 'Raid pulls', 'Sim'], limits), '',
            '## Pet deaths while the hunter is alive', '',
            *md_table(['Pull', 'Died at s', 'Back at s', 'Last hit taken'], deaths)]
    Path(out).write_text('\n'.join(text) + '\n', encoding='utf-8')

main()
