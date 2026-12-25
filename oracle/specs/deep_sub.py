"""Deep Sub part of the oracle: Death Mark, combo points, energy and Deadly Poison."""
from collections import defaultdict, Counter
from functools import lru_cache
from pathlib import Path

from shared import SPELL_ADV, SWING_ADV, overlap, without

# Deep Sub constants (plan 003 D3), shared with the TS spec module.
RULES_PATH = Path(__file__).resolve().parents[2] / 'src' / 'specs' / 'deep-sub' / 'rules.json'

KEY_ORDER = (
    'pull', 'encounter', 'encounter_id', 'kill', 'duration_s', 'item_level', 'alive_s', 'alive_segments', 'boss_s',
    'add_segments',
    'add_units', 'crippling_only', 'died_at_s', 'deaths', 'tank_hits', 'boss_dps_alive', 'damage_share', 'uptime_pct',
    'casts', 'casts_on_boss', 'cast_ids', 'possible', 'lateness_s', 'finisher_cp', 'death_mark_bleed_ctx',
    'death_mark_waits', 'cp_check', 'first_death_mark_s', 'energy_capped_s', 'free_casts_s', 'energy_wasted', 'cp_wasted',
    'deadly', 'avoidable_hits', 'raid_rank',
)

def is_finisher(r): return len(r[SPELL_ADV + 10].split('|')) > 1
def cp_spent(r): return int(float(r[SPELL_ADV + 13].split('|')[1])) if is_finisher(r) else 0

# CP carries across pulls (plan D1): resetting at ENCOUNTER_START misses pre-pull Premeditation.
@lru_cache(maxsize=1)
def cp_at_start(log, cp_cap):
    cp, at_start = 0, {}
    for i, (t, r) in enumerate(log.events):
        k = r[0]
        if k == 'ENCOUNTER_START': at_start[i] = cp
        elif k == 'UNIT_DIED' and r[5] == log.me: cp = 0
        elif r[1] != log.me: continue
        elif k == 'SPELL_ENERGIZE' and r[-2] == '4': cp = min(cp_cap, cp + int(float(r[-4])))
        elif k == 'SPELL_CAST_SUCCESS' and is_finisher(r): cp = 0
    return at_start

def free_windows(p):
    # While an aura that makes every ability free is on me, whoever put it there, full energy wastes nothing.
    # Outside add windows, whose time is already left out.
    auras, wins, on = p.rules.get('free_cast_auras', {}), [], None
    for t, r in p.ev:
        if r[0] not in ('SPELL_AURA_APPLIED', 'SPELL_AURA_REMOVED') or r[5] != p.me or r[9] not in auras: continue
        if r[0] == 'SPELL_AURA_APPLIED': on = t
        elif on is not None: wins.append((on, t)); on = None
    if on is not None: wins.append((on, p.en))
    return without(wins, p.adds)

def pull_keys(p, spec):
    ev, st, en, me, bosses, casts = p.ev, p.st, p.en, p.me, p.bosses, p.casts
    deadly = spec['deadly']
    DP_AURA, DP_MAX, DP_WIN, DP_GAP = deadly['aura'], deadly['max_stacks'], deadly['swing_window_s'], deadly['movement_gap_s']
    applied = {r[10] for t, r in ev if r[0] == 'SPELL_AURA_APPLIED' and r[1] == me and r[5] in bosses}

    cp = cp_at_start(p.log, spec['cp_cap'])[p.si]; cp_timeline = [(st, cp)]; cp_check = dict(matched=0, total=0, misses=[])
    cp_waste = Counter(); energy_waste = 0.0; energy_samples = []; dead_bosses = set()
    # Deadly state per boss unit; the pull's stacks at any time are the highest of them.
    swings = defaultdict(list); dp_on = dict.fromkeys(bosses, 0); dp_removed_at = {}
    dp_last, dp_area, dp5, dp_drops = st, 0.0, 0.0, []
    def dp_advance(t):
        nonlocal dp_last, dp_area, dp5
        stacks = max(dp_on.values(), default=0); span = overlap(dp_last, t, p.bsegs)
        dp_area += stacks * span
        if stacks >= DP_MAX: dp5 += span
        dp_last = t

    for t, r in ev:
        k = r[0]
        if k == 'UNIT_DIED' and r[5] == me: cp = 0; cp_timeline.append((t, cp))
        if k == 'UNIT_DIED' and r[5] in bosses:
            # As for the shared auras: a dead boss unit's stacks end with it, unless it was the last one.
            dead_bosses.add(r[5])
            if len(dead_bosses) < len(bosses) and dp_on[r[5]]: dp_advance(t); dp_on[r[5]] = 0
        if r[1] != me: continue
        if k in ('SWING_DAMAGE', 'SWING_MISSED') and r[5] in bosses: swings[r[5]].append(t)
        if k in ('SPELL_CAST_SUCCESS', 'SWING_DAMAGE'):
            adv = SPELL_ADV if k.startswith('SPELL') else SWING_ADV
            ptype = r[adv + 10].split('|'); curp = r[adv + 11].split('|')
            if ptype[0] == '3': energy_samples.append((t, float(curp[0])))
        if k == 'SPELL_CAST_SUCCESS':
            if is_finisher(r):
                spent = cp_spent(r)
                cp_check['total'] += 1
                if cp == spent: cp_check['matched'] += 1
                else: cp_check['misses'].append(dict(t_s=round(t - st, 1), spell=r[10], rebuilt=cp, spent=spent))
                cp = 0
            cp_timeline.append((t, cp))
        if k == 'SPELL_ENERGIZE':
            amt, over, ptype = float(r[-4]), float(r[-3]), r[-2]
            if ptype == '4':
                cp = min(spec['cp_cap'], cp + int(amt)); cp_timeline.append((t, cp))
                if over > 0: cp_waste[r[10]] += over
            if ptype == '3' and over > 0: energy_waste += over
        if k in ('SPELL_AURA_APPLIED', 'SPELL_AURA_APPLIED_DOSE', 'SPELL_AURA_REMOVED') and r[5] in bosses and r[10] == DP_AURA:
            unit = r[5]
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
    dp_advance(en)

    free = free_windows(p)
    capped = sum(t2 - t1 - overlap(t1, t2, p.adds) - overlap(t1, t2, free) for (t1, e1), (t2, e2) in zip(energy_samples, energy_samples[1:])
                 if e1 >= spec['energy_cap'] and e2 >= spec['energy_cap'] and overlap(t1, t2, p.segs) > 0)

    dm_idx = [i for i, c in enumerate(casts) if c['spell'] == 'Death Mark']
    dm_waits = []
    for a, b in zip(dm_idx, dm_idx[1:]):
        ready = casts[a]['t'] + spec['cooldowns_s']['Death Mark']
        # Plan 011 D4: the wait and its held seconds count boss time only.
        wait = overlap(ready, casts[b]['t'], p.bsegs)
        if not p.same_life(casts[a]['t'], casts[b]['t']) or wait < spec['death_mark_wait_min_s']: continue
        cp_ready = max(((t, c) for t, c in cp_timeline if t <= ready), default=(0, 0))[1]
        # Plan 004 D3: seconds of the wait spent at >= min_cp, walking CP points in log order.
        def held_from(min_cp):
            held, cp_at, last = 0.0, cp_ready, ready
            for t, c in cp_timeline:
                if not ready < t < casts[b]['t']: continue
                if cp_at >= min_cp: held += overlap(last, t, p.bsegs)
                cp_at, last = c, t
            if cp_at >= min_cp: held += overlap(last, casts[b]['t'], p.bsegs)
            return round(held, 1)
        between = [c['spell'] for c in casts[a + 1:b] if c['t'] > ready and not p.on_adds(c['t'])]
        dm_waits.append(dict(wait_s=round(wait, 1), cp_when_ready=cp_ready,
                             rupture_while_ready='Rupture' in between, casts_while_ready=between,
                             ready_4cp_s=held_from(spec['death_mark_ready_cp']), ready_5cp_s=held_from(spec['cp_cap'])))

    def bleed_ctx(c): return '+'.join(sorted(a for a in spec['bleed_context_auras'] if a in c['boss_auras']))
    return dict(
        crippling_only=deadly['crippling_aura'] in applied and DP_AURA not in applied,
        finisher_cp={s: dict(Counter(cp_spent(c['row']) for c in casts if c['spell'] == s)) for s in spec['tracked_finishers']},
        death_mark_bleed_ctx=dict(Counter(bleed_ctx(casts[i]) for i in dm_idx)),
        death_mark_waits=dm_waits, cp_check=cp_check,
        first_death_mark_s=round((casts[dm_idx[0]]['t'] if dm_idx else en) - st, 1),
        energy_capped_s=round(capped, 1), free_casts_s=round(sum(overlap(a, b, p.bsegs) for a, b in free), 1),
        energy_wasted=round(energy_waste), cp_wasted=dict(cp_waste),
        deadly=dict(avg_stacks=round(p.per_boss_time(dp_area), 2), pct_at_5=round(p.per_boss_time(dp5) * 100, 1), drops=dp_drops),
    )
