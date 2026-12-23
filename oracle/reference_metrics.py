#!/usr/bin/env python3
"""Reference implementation (test oracle) for the Deep Sub log reviewer.

Usage: python3 reference_metrics.py WoWCombatLog-xxxx.txt "Karg-Threepeaks-PvP-EU" > oracle.json

Prototype written during a manual analysis session. It is a correctness
reference for the web app's metrics, not production code.
"""
import csv, sys, json, statistics as S
from datetime import datetime
from collections import defaultdict, Counter
from pathlib import Path

LOG, PLAYER_NAME = sys.argv[1], sys.argv[2]
FINISHERS_POWER_SEP = '|'
ADV_LEN = 19          # advanced-log block length
SPELL_ADV = 12        # advanced block starts here for SPELL_* events
SWING_ADV = 9         # ... and here for SWING_* events
# Boss-damage events for raid rank (plan D6) -> amount index. SWING_DAMAGE_LANDED is excluded: it duplicates SWING_DAMAGE.
BOSS_DAMAGE_AT = dict.fromkeys(('SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE', 'RANGE_DAMAGE', 'DAMAGE_SHIELD'), SPELL_ADV + ADV_LEN)
BOSS_DAMAGE_AT['SWING_DAMAGE'] = SWING_ADV + ADV_LEN

# Encounter rules (plan D3): encounter ID, or name when the ID is unknown -> {name, abilities: spell ID -> {name, tag},
# guide?: spell name -> {tag, source}, bosses?: [unit name], adds?: [unit name]}. Resolved from the script, not the cwd.
RULES = {}
for f in sorted((Path(__file__).resolve().parent.parent / 'rules' / 'encounters').glob('*.json')):
    for enc_id, enc in json.load(open(f, encoding='utf-8'))['encounters'].items():
        RULES[enc_id] = enc

# Plan 011 D7: by ID first, then by name; `guide` applies only to a spell ID that `abilities` lacks.
def encounter_rules(enc_id, name): return RULES.get(enc_id) or RULES.get(name) or {}
def tag_of(rules, sid, spell):
    a = rules.get('abilities', {}).get(sid) or rules.get('guide', {}).get(spell)
    return a['tag'] if a else None

# Deep Sub constants (plan 003 D3), shared with the TS spec module.
SPEC = json.load(open(Path(__file__).resolve().parent.parent / 'src' / 'specs' / 'deep-sub' / 'rules.json', encoding='utf-8'))
CDS, DEADLY = SPEC['cooldowns_s'], SPEC['deadly']
CRIPPLING = DEADLY['crippling_aura']
DP_AURA, DP_MAX, DP_WIN, DP_GAP = DEADLY['aura'], DEADLY['max_stacks'], DEADLY['swing_window_s'], DEADLY['movement_gap_s']

def ts(s): return datetime.strptime(s, "%m/%d/%Y %H:%M:%S.%f").timestamp()

events = []
for line in open(LOG, encoding='utf-8'):
    t, _, rest = line.rstrip('\n').partition('  ')
    events.append((ts(t), next(csv.reader([rest]))))

ME = next(r[1] for t, r in events if len(r) > 2 and r[2] == PLAYER_NAME)

encs, cur = [], None
for i, (t, r) in enumerate(events):
    if r[0] == 'ENCOUNTER_START': cur = dict(si=i, st=t, name=r[2], id=r[1], size=int(r[4]))
    elif r[0] == 'ENCOUNTER_END' and cur:
        cur.update(ei=i, en=t, success=r[5] == '1'); encs.append(cur); cur = None

def is_finisher(r): return len(r[SPELL_ADV + 10].split('|')) > 1

# CP carries across pulls (plan D1): resetting at ENCOUNTER_START misses pre-pull Premeditation.
cp, cp_at_start = 0, {}
for i, (t, r) in enumerate(events):
    k = r[0]
    if k == 'ENCOUNTER_START': cp_at_start[i] = cp
    elif k == 'UNIT_DIED' and r[5] == ME: cp = 0
    elif r[1] != ME: continue
    elif k == 'SPELL_ENERGIZE' and r[-2] == '4': cp = min(SPEC['cp_cap'], cp + int(float(r[-4])))
    elif k == 'SPELL_CAST_SUCCESS' and is_finisher(r): cp = 0

def alive_segments(ev, st, en):
    segs, s = [], st
    for t, r in ev:
        if r[0] == 'UNIT_DIED' and r[5] == ME and s is not None: segs.append((s, t)); s = None
        if r[0] == 'SPELL_RESURRECT' and r[5] == ME and s is None: s = t
    if s is not None:
        if s != st:  # count a res from the player's first action after it
            s = next((t for t, r in ev if t >= s and r[1] == ME and r[0] == 'SPELL_CAST_SUCCESS'), en)
        segs.append((s, en))
    return segs

def overlap(a, b, segs): return sum(max(0, min(b, y) - max(a, x)) for x, y in segs)

def raid_members(ev): return list(dict.fromkeys(r[1] for t, r in ev if r[0] == 'COMBATANT_INFO'))

NOBODY = '0000000000000000'
def is_creature(guid): return guid.startswith(('Creature-', 'Vehicle-'))
# Plan 011 D9: a hostile hit comes from a creature, or from no unit at all (a ground effect).
def hostile(guid): return is_creature(guid) or guid == NOBODY

def boss_units(ev, names):
    # Plan 011 D1: the first unit of each name; with none, the creature that took the most damage.
    units = {g for g in (next((r[5] for t, r in ev if len(r) > 6 and r[6] == n), None) for n in names) if g}
    if units: return units
    taken = Counter()
    for t, r in ev:
        if r[0] in BOSS_DAMAGE_AT and is_creature(r[5]): taken[r[5]] += float(r[BOSS_DAMAGE_AT[r[0]]])
    return {g for g, _ in taken.most_common(1)}

def add_windows(ev, en, bosses, adds):
    # Plan 011 D3: add time runs from my first swing or cast on a listed add to the next one on a boss
    # unit, or to the pull's end. Half-open, so the hit that ends a window is on boss time.
    wins, units, s = [], [], None
    for t, r in ev:
        if r[1] != ME or r[0] not in ('SWING_DAMAGE', 'SWING_MISSED', 'SPELL_CAST_SUCCESS'): continue
        if r[5] in bosses:
            if s is not None and t > s: wins.append((s, t))
            s = None
        elif r[6] in adds:
            if s is None: s = t
            if r[6] not in units: units.append(r[6])
    if s is not None and en > s: wins.append((s, en))
    return wins, units

def without(segs, wins):
    out = []
    for a, b in segs:
        for x, y in wins:
            if y <= a or x >= b: continue
            if x > a: out.append((a, x))
            a = max(a, y)
        if a < b: out.append((a, b))
    return out

def tank_hits(ev, st, raid, rules):
    # Plan 004 D6: tanks are the other members hit by a tank ability until the first of them dies;
    # freezing the set then keeps out whoever the boss turns to next.
    tanks, frozen, dead, hits = [], False, set(), []
    for t, r in ev:
        k = r[0]
        if k == 'UNIT_DIED':
            if r[5] in tanks: frozen = True
            dead.add(r[5])
        elif k == 'SPELL_RESURRECT': dead.discard(r[5])
        elif k in ('SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE') and hostile(r[1]) and tag_of(rules, r[9], r[10]) == 'tank':
            if r[5] == ME: hits.append((t, r[10], int(r[9]), set(dead)))
            elif r[5] in raid and not frozen and r[5] not in tanks: tanks.append(r[5])
    return [dict(at_s=round(t - st, 1), ability=a, spell_id=sid,
                 tank_alive=any(g not in d for g in tanks) if tanks else None) for t, a, sid, d in hits]

# Plan 009 D1: a log can hold several runs. Only raid pulls the player is in are reviewed; the rest
# are left out with the first reason that applies. `index` counts every encounter of the file.
MIN_RAID = SPEC['pulls']['min_raid_size']
report, left_out = [], []
for index, e in enumerate(encs, 1):
    ev = events[e['si']:e['ei'] + 1]; st, en = e['st'], e['en']
    raid = raid_members(ev)
    reason = ('not-raid' if e['size'] < MIN_RAID else 'no-roster' if not raid
              else 'not-in-roster' if ME not in raid else None)
    if reason:
        left_out.append(dict(index=index, encounter=e['name'], encounter_id=e['id'], reason=reason)); continue
    n = len(report) + 1
    rules = encounter_rules(e['id'], e['name']); tags = rules.get('abilities', {})
    bosses = boss_units(ev, rules.get('bosses', [e['name']]))
    segs = alive_segments(ev, st, en); alive = sum(b - a for a, b in segs)
    adds, add_units = add_windows(ev, en, bosses, rules.get('adds', []))
    # Boss time (D3): alive time minus add time. With no adds it is the alive values themselves.
    bsegs = without(segs, adds) if adds else segs; boss_t = sum(b - a for a, b in bsegs) if adds else alive
    def on_adds(t): return any(a <= t < b for a, b in adds)
    def per_boss_time(x): return x / boss_t if boss_t else 0.0
    applied = {r[10] for t, r in ev if r[0] == 'SPELL_AURA_APPLIED' and r[1] == ME and r[5] in bosses}
    first_death = next((t for t, r in ev if r[0] == 'UNIT_DIED' and r[5] == ME), None)

    dmg_boss = 0.0; by_ability = Counter()
    # Plan 011 D2: an aura is up while any boss unit holds it.
    aura_on = {}; aura_up = defaultdict(float); holders = defaultdict(set); dead_bosses = set()
    casts = []; cp = cp_at_start[e['si']]; cp_timeline = [(st, cp)]; cp_check = dict(matched=0, total=0, misses=[])
    cp_waste = Counter(); energy_waste = 0.0; energy_samples = []
    # Deadly state per boss unit; the pull's stacks at any time are the highest of them.
    swings = defaultdict(list); dp_on = dict.fromkeys(bosses, 0); dp_removed_at = {}
    dp_last, dp_area, dp5, dp_drops = st, 0.0, 0.0, []
    def dp_advance(t):
        global dp_last, dp_area, dp5
        stacks = max(dp_on.values(), default=0); span = overlap(dp_last, t, bsegs)
        dp_area += stacks * span
        if stacks >= DP_MAX: dp5 += span
        dp_last = t
    def aura_off(name, unit, t):
        if unit not in holders[name]: return
        holders[name].discard(unit)
        if not holders[name]: aura_up[name] += overlap(aura_on.pop(name), t, bsegs)
    taken = []; avoid = defaultdict(Counter)

    for t, r in ev:
        k = r[0]
        if k in ('SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE', 'SWING_DAMAGE') and r[1] == ME and r[5] in bosses:
            adv = SWING_ADV if k == 'SWING_DAMAGE' else SPELL_ADV
            amt = float(r[adv + ADV_LEN]); dmg_boss += amt
            by_ability['Melee' if k == 'SWING_DAMAGE' else r[10]] += amt
        if k in ('SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE') and hostile(r[1]):
            if r[5] == ME: taken.append((t, r[10], int(r[9]), float(r[SPELL_ADV + ADV_LEN])))
            if r[5] in raid and tag_of(rules, r[9], r[10]) == 'avoidable':
                avoid[tags[r[9]]['name'] if r[9] in tags else r[10]][r[5]] += 1
        if k == 'SWING_DAMAGE' and hostile(r[1]) and r[5] == ME:
            taken.append((t, 'Melee', None, float(r[SWING_ADV + ADV_LEN])))
        if k == 'UNIT_DIED' and r[5] == ME: cp = 0; cp_timeline.append((t, cp))
        if k == 'UNIT_DIED' and r[5] in bosses:
            # The auras of a dead boss unit end with it, unless it was the last one (the pull is over).
            dead_bosses.add(r[5])
            if len(dead_bosses) < len(bosses):
                for name in list(holders): aura_off(name, r[5], t)
                if dp_on[r[5]]: dp_advance(t); dp_on[r[5]] = 0
        if r[1] != ME: continue
        if k in ('SWING_DAMAGE', 'SWING_MISSED') and r[5] in bosses: swings[r[5]].append(t)
        if k in ('SPELL_CAST_SUCCESS', 'SWING_DAMAGE'):
            adv = SPELL_ADV if k.startswith('SPELL') else SWING_ADV
            ptype = r[adv + 10].split(FINISHERS_POWER_SEP); curp = r[adv + 11].split(FINISHERS_POWER_SEP)
            if ptype[0] == '3': energy_samples.append((t, float(curp[0])))
        if k == 'SPELL_CAST_SUCCESS':
            ptype = r[SPELL_ADV + 10].split('|'); cost = r[SPELL_ADV + 13].split('|')
            spent = int(float(cost[1])) if len(ptype) > 1 else 0
            if is_finisher(r):
                cp_check['total'] += 1
                if cp == spent: cp_check['matched'] += 1
                else: cp_check['misses'].append(dict(t_s=round(t - st, 1), spell=r[10], rebuilt=cp, spent=spent))
                cp = 0
            casts.append(dict(t=t, spell=r[10], id=r[9], cp_spent=spent,
                              ctx=sorted(a for a in SPEC['bleed_context_auras'] if a in aura_on)))
            cp_timeline.append((t, cp))
        if k == 'SPELL_ENERGIZE':
            amt, over, ptype = float(r[-4]), float(r[-3]), r[-2]
            if ptype == '4':
                cp = min(SPEC['cp_cap'], cp + int(amt)); cp_timeline.append((t, cp))
                if over > 0: cp_waste[r[10]] += over
            if ptype == '3' and over > 0: energy_waste += over
        if k.startswith('SPELL_AURA') and r[5] in bosses:
            name, unit = r[10], r[5]
            if k == 'SPELL_AURA_APPLIED':
                if not holders[name] - {unit}: aura_on[name] = t
                holders[name].add(unit)
            elif k == 'SPELL_AURA_REMOVED': aura_off(name, unit, t)
            if name == DP_AURA and k in ('SPELL_AURA_APPLIED', 'SPELL_AURA_APPLIED_DOSE', 'SPELL_AURA_REMOVED'):
                dp_advance(t)
                if k == 'SPELL_AURA_APPLIED':
                    removed_at = dp_removed_at.pop(unit, None)
                    if removed_at is not None:
                        win = [s for s in swings[unit] if removed_at - DP_WIN <= s <= removed_at]
                        pts = [removed_at - DP_WIN] + win + [removed_at]
                        maxgap = max(b - a for a, b in zip(pts, pts[1:]))
                        dp_drops.append(dict(at=round(removed_at - st, 1), off_s=round(t - removed_at, 1),
                                             cause='movement' if maxgap > DP_GAP else 'in_melee'))
                    dp_on[unit] = 1
                elif k == 'SPELL_AURA_APPLIED_DOSE': dp_on[unit] = int(r[-1])
                else: dp_on[unit], dp_removed_at[unit] = 0, t
    for name, a in aura_on.items(): aura_up[name] += overlap(a, en, bsegs)
    dp_advance(en)

    pet_owner, boss_by_src = {}, Counter()
    for t, r in ev:
        k = r[0]
        if k in ('SWING_DAMAGE', 'SPELL_CAST_SUCCESS') and not r[1].startswith('Player-'):
            owner = r[(SWING_ADV if k == 'SWING_DAMAGE' else SPELL_ADV) + 1]
            if owner in raid: pet_owner[r[1]] = owner
        if k in BOSS_DAMAGE_AT and r[5] in bosses: boss_by_src[r[1]] += float(r[BOSS_DAMAGE_AT[k]])
    raid_dmg = dict.fromkeys(raid, 0.0)
    for src, amt in boss_by_src.items():
        g = pet_owner.get(src, src)
        if g in raid_dmg: raid_dmg[g] += amt

    capped = sum(t2 - t1 - overlap(t1, t2, adds) for (t1, e1), (t2, e2) in zip(energy_samples, energy_samples[1:])
                 if e1 >= SPEC['energy_cap'] and e2 >= SPEC['energy_cap'] and overlap(t1, t2, segs) > 0)

    def same_life(a, b): return any(x <= a and b <= y for x, y in segs)
    def lateness(spell, cd):
        ts_ = [c['t'] for c in casts if c['spell'] == spell]
        return [round(b - a - cd, 2) for a, b in zip(ts_, ts_[1:]) if same_life(a, b)]

    dm_idx = [i for i, c in enumerate(casts) if c['spell'] == 'Death Mark']
    dm_waits = []
    for a, b in zip(dm_idx, dm_idx[1:]):
        ready = casts[a]['t'] + CDS['Death Mark']
        # Plan 011 D4: the wait and its held seconds count boss time only.
        wait = overlap(ready, casts[b]['t'], bsegs)
        if not same_life(casts[a]['t'], casts[b]['t']) or wait < SPEC['death_mark_wait_min_s']: continue
        cp_ready = max(((t, c) for t, c in cp_timeline if t <= ready), default=(0, 0))[1]
        # Plan 004 D3: seconds of the wait spent at >= death_mark_ready_cp, walking CP points in log order.
        held, cp_at, last = 0.0, cp_ready, ready
        for t, c in cp_timeline:
            if not ready < t < casts[b]['t']: continue
            if cp_at >= SPEC['death_mark_ready_cp']: held += overlap(last, t, bsegs)
            cp_at, last = c, t
        if cp_at >= SPEC['death_mark_ready_cp']: held += overlap(last, casts[b]['t'], bsegs)
        between = [c['spell'] for c in casts[a + 1:b] if c['t'] > ready and not on_adds(c['t'])]
        dm_waits.append(dict(wait_s=round(wait, 1), cp_when_ready=cp_ready,
                             rupture_while_ready='Rupture' in between, casts_while_ready=between,
                             ready_4cp_s=round(held, 1)))

    deaths = []
    for d in (t for t, r in ev if r[0] == 'UNIT_DIED' and r[5] == ME):
        recap = [dict(dt=round(t - d, 1), ability=a, spell_id=sid, amount=int(x))
                 for t, a, sid, x in taken if d - SPEC['death_recap_s'] <= t <= d]
        kb = {k: v for k, v in recap[-1].items() if k != 'dt'} if recap else None
        deaths.append(dict(at_s=round(d - st, 1), killing_blow=kb, recap=recap))

    count = Counter(c['spell'] for c in casts)
    report.append(dict(
        pull=n, encounter=e['name'], encounter_id=e['id'], kill=e['success'], duration_s=round(en - st, 1),
        alive_s=round(alive, 1), alive_segments=[[round(a - st, 1), round(b - st, 1)] for a, b in segs],
        boss_s=round(boss_t, 1), add_segments=[[round(a - st, 1), round(b - st, 1)] for a, b in adds], add_units=add_units,
        crippling_only=CRIPPLING in applied and DP_AURA not in applied,
        died_at_s=round(first_death - st, 1) if first_death else None, deaths=deaths,
        tank_hits=tank_hits(ev, st, raid, rules),
        boss_dps_alive=round(dmg_boss / alive, 1),
        damage_share={k: round(v / dmg_boss * 100, 1) for k, v in by_ability.most_common()},
        uptime_pct={k: round(per_boss_time(aura_up[k]) * 100, 1) for k in SPEC['uptime_auras']},
        casts=dict(count), casts_on_boss={s: sum(c['spell'] == s and not on_adds(c['t']) for c in casts) for s in CDS},
        # IDs in ascending order, the order a JS object keeps integer-like keys in.
        cast_ids={s: dict(sorted(Counter(c['id'] for c in casts if c['spell'] == s).items(), key=lambda kv: int(kv[0])))
                  for s in count},
        possible={s: int(boss_t // cd) + 1 for s, cd in CDS.items()},
        lateness_s={s: lateness(s, cd) for s, cd in CDS.items()},
        finisher_cp={s: dict(Counter(c['cp_spent'] for c in casts if c['spell'] == s)) for s in SPEC['tracked_finishers']},
        death_mark_bleed_ctx=dict(Counter('+'.join(c['ctx']) for c in casts if c['spell'] == 'Death Mark')),
        death_mark_waits=dm_waits, cp_check=cp_check,
        first_death_mark_s=round(next((c['t'] for c in casts if c['spell'] == 'Death Mark'), en) - st, 1),
        energy_capped_s=round(capped, 1), energy_wasted=round(energy_waste), cp_wasted=dict(cp_waste),
        deadly=dict(avg_stacks=round(per_boss_time(dp_area), 2), pct_at_5=round(per_boss_time(dp5) * 100, 1), drops=dp_drops),
        avoidable_hits={name: dict(me=c[ME], raid_median=float(S.median([c[g] for g in raid])),
                                   raid_max=max(c[g] for g in raid)) for name, c in sorted(avoid.items())},
        raid_rank=dict(rank=1 + sum(v > raid_dmg[ME] for v in raid_dmg.values()), of=len(raid)),
    ))

json.dump(dict(player=PLAYER_NAME, guid=ME, pulls=report, left_out=left_out), sys.stdout, indent=1)
