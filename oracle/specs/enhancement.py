"""Enhancement part of the oracle: Stormstrike, Maelstrom, shocks, Windfury Totem, totems, mana and self buffs."""
from pathlib import Path

from shared import SPELL_ADV, SWING_ADV, overlap

RULES_PATH = Path(__file__).resolve().parents[2] / 'src' / 'specs' / 'enhancement' / 'rules.json'

KEY_ORDER = (
    'pull', 'encounter', 'encounter_id', 'kill', 'duration_s', 'alive_s', 'alive_segments', 'boss_s', 'add_segments',
    'add_units', 'died_at_s', 'deaths', 'tank_hits', 'boss_dps_alive', 'damage_share', 'uptime_pct', 'casts',
    'casts_on_boss', 'cast_ids', 'possible', 'lateness_s', 'stormstrike_holds', 'maelstrom_holds', 'shocks',
    'shock_idle_s', 'windfury', 'totems', 'mana', 'self_uptime_pct', 'avoidable_hits', 'raid_rank',
)

def aura_spans(p, matches):
    # Read from the whole log, so an aura put on before the pull counts. One removed before it was ever applied was up
    # when the log began. A span still open at the pull's end closes there: `removed` is None.
    spans, on, seen = [], None, False
    for t, r in p.log.events:
        if t > p.en: break
        # Refreshes and stack changes are left out: one before the first removal must not set `seen`.
        if r[0] not in ('SPELL_AURA_APPLIED', 'SPELL_AURA_REMOVED') or r[1] != p.me or r[5] != p.me or not matches(r): continue
        if r[0] == 'SPELL_AURA_APPLIED' and on is None: on = t
        elif r[0] == 'SPELL_AURA_REMOVED':
            if on is None and not seen: on = p.log.events[0][0]
            if on is not None: spans.append((on, t))
            on = None
        seen = True
    out = [(a, b, b) for a, b in spans if b > p.st]
    return out + [(on, p.en, None)] if on is not None else out

def mana_samples(p):
    # (time, mana after the cost, max mana), from the log's start to the pull's end.
    out = []
    for t, r in p.log.events:
        if t > p.en: break
        if r[0] not in ('SPELL_CAST_SUCCESS', 'SWING_DAMAGE') or r[1] != p.me: continue
        ptype, cur, most, cost = r[(SPELL_ADV if r[0] == 'SPELL_CAST_SUCCESS' else SWING_ADV) + 10:][:4]
        if ptype == '0': out.append((t, float(cur) - float(cost), float(most)))
    return out

def shock_idle(p, spec, samples):
    # Plan 013 D6: the shock slot is free from 6 s after a shock or a Fire Nova to the next one.
    shocks = spec['shocks']; slot = shocks['spells'] + shocks['slot_spells']
    used = [t for t, r in p.log.events if r[0] == 'SPELL_CAST_SUCCESS' and r[1] == p.me and r[10] in slot and t <= p.en]
    free, start = [], p.st
    for t in used:
        if t > start: free.append((start, t))
        start = max(start, t + shocks['cooldown_s'])
    if p.en > start: free.append((start, p.en))
    # Each sample's mana holds until the next one.
    held = [(a, b, cur / most * 100) for (a, cur, most), b in zip(samples, [s[0] for s in samples[1:]] + [p.en])]
    ready = [(max(a, x), min(b, y)) for a, b in free for x, y in p.bsegs if max(a, x) < min(b, y)]
    return {str(pct): round(sum(overlap(a, b, ready) for a, b, mana in held if mana >= pct), 1)
            for pct in shocks['idle_mana_pcts']}

def totems(p, spec):
    rules = spec['totems']; before, during = {}, []
    for t, r in p.log.events:
        if t > p.en: break
        if t < p.st - rules['before_pull_s'] or r[1] != p.me: continue
        if r[0] == 'SPELL_CAST_SUCCESS' and r[10] == rules['recall'] and t < p.st: before.clear()
        if r[0] != 'SPELL_SUMMON': continue
        if t < p.st:
            before.pop(r[10], None); before[r[10]] = t  # keeps log order
        else: during.append((t, r[10]))
    return [dict(at_s=round(t - p.st, 1), spell=s) for t, s in [(t, s) for s, t in before.items()] + during]

def pull_keys(p, spec):
    st, en, casts, bsegs = p.st, p.en, p.casts, p.bsegs
    stormstrikes = [c['t'] for c in casts if c['spell'] == 'Stormstrike']
    cd = spec['cooldowns_s']['Stormstrike']

    ms = spec['maelstrom']
    spends = [c['t'] for c in casts if c['spell'] == ms['spender']]
    maelstrom = [dict(from_s=round(a - st, 1), held_s=round(overlap(a, b, bsegs), 1),
                      used=removed is not None and any(abs(t - removed) <= ms['spend_window_s'] for t in spends))
                 for a, b, removed in aura_spans(p, lambda r: r[9] == str(ms['aura_id']))]

    procs = [t for t, r in p.ev if r[0] in ('SPELL_DAMAGE', 'SPELL_MISSED') and r[9] == str(spec['windfury_proc_id'])
             and r[1] in p.raid]
    ends = [st] + procs + [en]

    samples = mana_samples(p)
    pcts = [cur / most * 100 for t, cur, most in samples if t >= st]

    def self_uptime(name):
        return sum(overlap(a, b, bsegs) for a, b, _ in aura_spans(p, lambda r: r[10] == name))

    shocks = spec['shocks']
    return dict(
        stormstrike_holds=[dict(ready_s=round(a + cd - st, 1), held_s=round(overlap(a + cd, b, bsegs), 1))
                           for a, b in zip(stormstrikes, stormstrikes[1:]) if p.same_life(a, b)],
        maelstrom_holds=maelstrom,
        shocks=dict(casts=sum(c['spell'] in shocks['spells'] and not p.on_adds(c['t']) for c in casts),
                    possible=int(p.boss_t // shocks['cooldown_s']) + 1),
        shock_idle_s=shock_idle(p, spec, samples),
        windfury=dict(procs=len(procs), longest_gap_s=round(max(overlap(a, b, bsegs) for a, b in zip(ends, ends[1:])), 1)),
        totems=totems(p, spec),
        mana=dict(min_pct=round(min(pcts), 1) if pcts else None, end_pct=round(pcts[-1], 1) if pcts else None),
        self_uptime_pct={name: round(p.per_boss_time(self_uptime(name)) * 100, 1) for name in spec['self_auras']},
    )
