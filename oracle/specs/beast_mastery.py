"""Beast Mastery part of the oracle: Auto Shot, Serpent Sting, held cooldowns, the hawk slot, Aimed Shot, pet and mana."""
from pathlib import Path

from shared import BOSS_DAMAGE_AT, SPELL_ADV, SWING_ADV, aura_spans, is_creature, mana_samples, overlap, without

RULES_PATH = Path(__file__).resolve().parents[2] / 'src' / 'specs' / 'beast-mastery' / 'rules.json'

KEY_ORDER = (
    'pull', 'encounter', 'encounter_id', 'kill', 'duration_s', 'item_level', 'alive_s', 'alive_segments', 'boss_s',
    'add_segments',
    'add_units', 'died_at_s', 'deaths', 'tank_hits', 'boss_dps_alive', 'damage_share', 'uptime_pct', 'casts',
    'casts_on_boss', 'cast_ids', 'possible', 'lateness_s', 'auto_shot_gaps', 'sting', 'cooldown_holds', 'hawk_idle_s',
    'aimed_idle_s', 'aimed', 'pet', 'support', 'mana', 'mana_items', 'avoidable_hits', 'raid_rank',
)

def length(spans, segs): return sum(overlap(a, b, segs) for a, b in spans)

def affordable(p, samples, cost):
    # Boss time during which the last known mana covers the cost (plan 014 D3).
    ends = [t for t, _, _ in samples[1:]] + [p.en]
    held = [(a, b) for (a, mana, _), b in zip(samples, ends) if mana >= cost]
    return [(max(a, x), min(b, y)) for a, b in held for x, y in p.bsegs if max(a, x) < min(b, y)]

def cast_times(p, spells):
    # From the whole log, so a cast before the pull still has its cooldown running.
    return [t for t, r in p.log.events if r[0] == 'SPELL_CAST_SUCCESS' and r[1] == p.me and r[10] in spells and t <= p.en]

def ready_spans(p, times, cd):
    # (ready, next cast or the pull's end, used). A cast before its cooldown ended was ready when cast.
    out, ready = [], p.st
    for t in times:
        if t >= p.st: out.append((min(ready, t), t, True))
        ready = max(p.st, t + cd)
    if ready < p.en: out.append((ready, p.en, False))
    return out

def gaps(p, acts, start, end, min_s):
    # Stretches of boss time without an act, both ends included. Rounded so a gap of exactly min_s counts.
    points = [start] + [t for t in acts if start < t < end] + [end]
    lengths = [(a, overlap(a, b, p.bsegs)) for a, b in zip(points, points[1:])]
    return [dict(from_s=round(a - p.st, 1), gap_s=round(s, 1)) for a, s in lengths if round(s, 3) >= min_s]

def pet_lives(p, pets, dismiss):
    # (from, to, died, unit) of each pet in the pull, and the times it swung or cast. A dead or dismissed pet comes back only
    # by a summon or as another unit: its last hits can be logged after it is gone.
    lives, acts, on, unit, gone = [], [], None, None, set()
    def close(t, died):
        nonlocal on
        if on is not None and t >= p.st: lives.append((max(on, p.st), t, died, unit))
        on = None
        gone.add(unit)
    for t, r in p.log.events:
        if t > p.en: break
        k = r[0]
        if k == 'SPELL_SUMMON' and r[1] == p.me and r[5].startswith('Pet-'):
            close(t, False)
            on, unit = t, r[5]; gone.discard(unit)
        elif k in ('SWING_DAMAGE', 'SWING_MISSED', 'SPELL_CAST_SUCCESS') and r[1] in pets:
            if r[1] in gone: continue
            if r[1] != unit or on is None:
                close(t, False)
                # No summon in the log: it was out when the pull began, unless the pull has already had a pet.
                on, unit = t if lives else min(t, p.st), r[1]
            if t >= p.st: acts.append(t)
        elif k == 'UNIT_DIED' and r[5] == unit: close(t, True)
        elif k == 'SPELL_CAST_SUCCESS' and r[1] == p.me and r[10] == dismiss: close(t, False)
    if on is not None: close(p.en, False)
    return lives, acts

def killing_blow(p, unit, died):
    # The last hit the pet took. Plan 014 D13: a player or a pet is not named.
    hits = [r for t, r in p.ev if r[0] in BOSS_DAMAGE_AT and r[5] == unit and t <= died]
    if not hits: return None
    r = hits[-1]
    return dict(source=r[2] if is_creature(r[1]) else None, ability='Melee' if r[0] == 'SWING_DAMAGE' else r[10],
                amount=int(float(r[BOSS_DAMAGE_AT[r[0]]])))

def pet(p, rules):
    # The owner is in the advanced block of the pet's own swings and casts, and in its summon.
    pets, hawks = set(), set()
    for t, r in p.log.events:
        if r[0] == 'SPELL_SUMMON' and r[1] == p.me:
            if r[5].startswith('Pet-'): pets.add(r[5])
            elif r[10] == rules['hawk_summon']: hawks.add(r[5])
        elif r[0] in ('SWING_DAMAGE', 'SPELL_CAST_SUCCESS') and r[1].startswith('Pet-'):
            if r[(SWING_ADV if r[0] == 'SWING_DAMAGE' else SPELL_ADV) + 1] == p.me: pets.add(r[1])

    def boss_damage(units):
        return sum(float(r[BOSS_DAMAGE_AT[r[0]]]) for t, r in p.ev if r[0] in BOSS_DAMAGE_AT and r[1] in units and r[5] in p.bosses)
    by_pet, by_hawks = boss_damage(pets), boss_damage(hawks)
    total = p.dmg_boss + by_pet + by_hawks

    lives, acts = pet_lives(p, pets, rules['dismiss'])
    deaths = []
    for i, (_, end, died, unit) in enumerate(lives):
        # Plan 014 D10: only while the hunter is alive.
        if died and any(a <= end < b for a, b in p.segs):
            back = lives[i + 1][0] if i + 1 < len(lives) else None
            deaths.append(dict(at_s=round(end - p.st, 1), back_s=None if back is None else round(back - p.st, 1),
                               killing_blow=killing_blow(p, unit, end)))
    return dict(
        damage_pct=round(by_pet / total * 100, 1) if total else 0.0,
        hawk_damage_pct=round(by_hawks / total * 100, 1) if total else 0.0,
        dps_alive=round(total / p.alive, 1),
        deaths=deaths,
        idle_gaps=[g for a, b, *_ in lives for g in gaps(p, acts, a, b, rules['min_idle_s'])],
    )

def mark_spans(p, name):
    # Hunter's Mark from any raid member on any boss unit, from before the pull too.
    spans, marks, on, dead = [], set(), None, set()
    for t, r in p.log.events:
        if t > p.en: break
        if r[0] == 'UNIT_DIED' and r[5] in p.bosses:
            # As for the other boss auras: they end with the unit, unless it was the last one.
            dead.add(r[5])
            if len(dead) < len(p.bosses): marks = {m for m in marks if m[1] != r[5]}
        elif r[0] in ('SPELL_AURA_APPLIED', 'SPELL_AURA_REMOVED') and r[5] in p.bosses and r[1] in p.raid and r[10] == name:
            if r[0] == 'SPELL_AURA_APPLIED': marks.add((r[1], r[5]))
            else: marks.discard((r[1], r[5]))
        if marks and on is None: on = t
        elif not marks and on is not None: spans.append((on, t)); on = None
    return spans + [(on, p.en)] if on is not None else spans

def own_aura(p, name):
    # aura_spans sees an aura that was up when the log began only once it is removed. In a pull before that, the first
    # event of the whole log tells: anything but an APPLIED means it was up.
    spans = [(a, b) for a, b, _ in aura_spans(p, lambda r: r[10] == name)]
    mine = [(t, r[0]) for t, r in p.log.events if r[0].startswith('SPELL_AURA_') and r[1] == r[5] == p.me and r[10] == name]
    if mine and mine[0][1] != 'SPELL_AURA_APPLIED' and not any(k == 'SPELL_AURA_REMOVED' and t <= p.en for t, k in mine):
        return [(p.st, p.en)]
    return spans

def support(p, rules):
    def pct(spans): return round(p.per_boss_time(length(spans, p.bsegs)) * 100, 1)
    aspects = sorted({r[10] for t, r in p.log.events if r[0].startswith('SPELL_AURA_')
                      and r[1] == r[5] == p.me and r[10].startswith(rules['aspect_prefix'])})
    up = {name: pct(own_aura(p, name)) for name in aspects}
    return dict(hunters_mark_pct=pct(mark_spans(p, rules['mark'])), trueshot_pct=pct(own_aura(p, rules['trueshot'])),
                aspects={name: v for name, v in up.items() if v})

def pull_keys(p, spec):
    st, casts, bsegs = p.st, p.casts, p.bsegs
    cds, costs = spec['cooldowns_s'], spec['mana_costs']
    samples = mana_samples(p)

    auto = spec['auto_shot']
    shots = [c['t'] for c in casts if c['spell'] == auto['spell']]

    down = without(bsegs, p.boss_aura_spans[spec['sting']])

    def holds(spell):
        paid = affordable(p, samples, costs[spell])
        return [dict(ready_s=round(a - st, 1), held_s=round(overlap(a, b, bsegs), 1),
                     affordable_s=round(overlap(a, b, paid), 1), used=used)
                for a, b, used in ready_spans(p, cast_times(p, [spell]), cds[spell])]

    def idle(spells, cost):
        ready = [(a, b) for a, b, _ in ready_spans(p, cast_times(p, spells), cds[spells[0]])]
        return round(length(ready, affordable(p, samples, cost)), 1)

    aimed = spec['aimed_shot']
    def aimed_casts(sid): return [c for c in casts if c['spell'] == aimed['spell'] and c['id'] == str(sid)]
    top = aimed_casts(aimed['top_id'])

    pcts = [cur / most * 100 for t, cur, most in samples if t >= st]
    return dict(
        auto_shot_gaps=[g for a, b in p.segs for g in gaps(p, shots, a, b, auto['min_gap_s'])],
        sting=dict(down_s=round(length(down, bsegs), 1),
                   down_affordable_s=round(length(down, affordable(p, samples, costs[spec['sting']])), 1)),
        cooldown_holds={spell: holds(spell) for spell in spec['held_cooldowns']},
        hawk_idle_s=idle(spec['hawk_slot'], costs[spec['hawk_slot'][0]]),
        aimed_idle_s={str(cost): idle([aimed['spell']], cost) for cost in (aimed['low_mana'], aimed['top_mana'])},
        aimed=dict(top=len(top), low=len(aimed_casts(aimed['low_id'])),
                   top_mana=sum(int(c['row'][SPELL_ADV + 13]) for c in top)),
        pet=pet(p, spec['pet']),
        support=support(p, spec['support']),
        mana=dict(min_pct=round(min(pcts), 1) if pcts else None, end_pct=round(pcts[-1], 1) if pcts else None),
        mana_items=[dict(at_s=round(c['t'] - st, 1), spell=c['spell']) for c in casts if c['spell'] in spec['mana_items']],
    )
