"""Shared part of the oracle: log reading, encounter rules, pull selection and the metrics every spec reports.

Of a spec's rules it reads only `pulls`, `cooldowns_s`, `uptime_auras` and `death_recap_s`.
"""
import csv, json, re, statistics as S
from datetime import datetime
from collections import defaultdict, Counter
from pathlib import Path

ADV_LEN = 19          # advanced-log block length
SPELL_ADV = 12        # advanced block starts here for SPELL_* events
SWING_ADV = 9         # ... and here for SWING_* events
# Boss-damage events for raid rank (plan D6) -> amount index. SWING_DAMAGE_LANDED is excluded: it duplicates SWING_DAMAGE.
BOSS_DAMAGE_AT = dict.fromkeys(('SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE', 'RANGE_DAMAGE', 'DAMAGE_SHIELD'), SPELL_ADV + ADV_LEN)
BOSS_DAMAGE_AT['SWING_DAMAGE'] = SWING_ADV + ADV_LEN

# Encounter rules (plan D3): encounter ID, or name when the ID is unknown -> {name, abilities: spell ID -> {name, tag},
# guide?: spell name -> {tag, source}, bosses?: [unit name], adds?: [unit name], free_cast_auras?: spell ID -> name}.
# Resolved from the script, not the cwd.
RULES = {}
for f in sorted((Path(__file__).resolve().parent.parent / 'rules' / 'encounters').glob('*.json')):
    for enc_id, enc in json.load(open(f, encoding='utf-8'))['encounters'].items():
        RULES[enc_id] = enc

# Class rules: talent node ranges per tree, ends included, in file name order.
CLASSES = [json.load(open(f, encoding='utf-8'))
           for f in sorted((Path(__file__).resolve().parent.parent / 'rules' / 'classes').glob('*.json'))]

# Plan 011 D7: by ID first, then by name; `guide` applies only to a spell ID that `abilities` lacks.
def encounter_rules(enc_id, name): return RULES.get(enc_id) or RULES.get(name) or {}
def tag_of(rules, sid, spell):
    a = rules.get('abilities', {}).get(sid) or rules.get('guide', {}).get(spell)
    return a['tag'] if a else None

def ts(s): return datetime.strptime(s, "%m/%d/%Y %H:%M:%S.%f").timestamp()

class Log:
    def __init__(self, path, player):
        self.events = []
        for line in open(path, encoding='utf-8'):
            t, _, rest = line.rstrip('\n').partition('  ')
            r = next(csv.reader([rest]))
            # Plan 014 D2: a Feign Death is a UNIT_DIED ending in 1. It is not a death.
            if r[0] == 'UNIT_DIED' and r[-1] == '1': r[0] = 'UNIT_FEIGNED'
            self.events.append((ts(t), r))
        self.me = next(r[1] for t, r in self.events if len(r) > 2 and r[2] == player)
        self.encounters, cur = [], None
        for i, (t, r) in enumerate(self.events):
            if r[0] == 'ENCOUNTER_START': cur = dict(si=i, st=t, name=r[2], id=r[1], size=int(r[4]))
            elif r[0] == 'ENCOUNTER_END' and cur:
                cur.update(ei=i, en=t, success=r[5] == '1'); self.encounters.append(cur); cur = None

def alive_segments(ev, st, en, me):
    segs, s = [], st
    for t, r in ev:
        if r[0] in ('UNIT_DIED', 'UNIT_FEIGNED') and r[5] == me and s is not None: segs.append((s, t)); s = None
        if r[0] == 'SPELL_RESURRECT' and r[5] == me and s is None: s = t
        # Plan 013 D9: Reincarnation has no event, so the player's own cast while dead opens a life.
        # The same cast ends a feign (plan 014 D2).
        if r[0] == 'SPELL_CAST_SUCCESS' and r[1] == me and s is None: s = t
    if s is not None:
        if s != st:  # count a res from the player's first action after it
            s = next((t for t, r in ev if t >= s and r[1] == me and r[0] == 'SPELL_CAST_SUCCESS'), en)
        segs.append((s, en))
    return segs

def overlap(a, b, segs): return sum(max(0, min(b, y) - max(a, x)) for x, y in segs)

def raid_members(ev): return list(dict.fromkeys(r[1] for t, r in ev if r[0] == 'COMBATANT_INFO'))

def talents_of(r):
    # COMBATANT_INFO's first [...] group: (node,entry,rank) per talent. The later groups are gear and auras.
    group = re.search(r'\[([^\]]*)\]', ','.join(r))
    return [(int(n), int(rank)) for n, rank in re.findall(r'\((\d+),\d+,(\d+)\)', group[1])] if group else []

# Gear positions that carry no power: the shirt and the tabard.
COSMETIC = (3, 18)

def item_level(r):
    # COMBATANT_INFO's second [...] group: (item,level,(...),(...),(...)) per slot, item 0 for an empty one.
    group = re.search(r'\[[^\]]*\],\([^)]*\),\[([^\]]*)\]', ','.join(r))
    slots = re.findall(r'\((\d+),(\d+),\([^)]*\),\([^)]*\),\([^)]*\)\)', group[1]) if group else []
    worn = [int(level) for i, (item, level) in enumerate(slots) if item != '0' and i not in COSMETIC]
    return round(sum(worn) / len(worn), 1) if worn else None

def build_of(talents):
    # Plan 013 D2: the tree with the most points; the first one wins a tie. A node no range holds is ignored.
    best, most = None, 0
    for c in CLASSES:
        for tree, (first, last) in c['trees'].items():
            points = sum(rank for node, rank in talents if first <= node <= last)
            if points > most: best, most = {'class': c['class'], 'tree': tree}, points
    return best

def own_info(p): return next(r for t, r in p.ev if r[0] == 'COMBATANT_INFO' and r[1] == p.me)
def pull_build(p): return build_of(talents_of(own_info(p)))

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

def add_windows(ev, en, bosses, adds, me):
    # Plan 011 D3: add time runs from my first swing or cast on a listed add to the next one on a boss
    # unit, or to the pull's end. Half-open, so the hit that ends a window is on boss time.
    wins, units, s = [], [], None
    for t, r in ev:
        if r[1] != me or r[0] not in ('SWING_DAMAGE', 'SWING_MISSED', 'SPELL_CAST_SUCCESS'): continue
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

def tank_hits(ev, st, raid, rules, me):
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
            if r[5] == me: hits.append((t, r[10], int(r[9]), set(dead)))
            elif r[5] in raid and not frozen and r[5] not in tanks: tanks.append(r[5])
    return [dict(at_s=round(t - st, 1), ability=a, spell_id=sid,
                 tank_alive=any(g not in d for g in tanks) if tanks else None) for t, a, sid, d in hits]

class Pull:
    """One reviewed pull: its events, time segments and boss units, and what the shared walk collects."""
    def __init__(self, log, e, n, raid):
        self.log, self.n, self.raid, self.me = log, n, raid, log.me
        self.si, self.st, self.en = e['si'], e['st'], e['en']
        self.name, self.id, self.kill = e['name'], e['id'], e['success']
        self.ev = log.events[e['si']:e['ei'] + 1]
        self.rules = encounter_rules(self.id, self.name)
        self.bosses = boss_units(self.ev, self.rules.get('bosses', [self.name]))
        self.segs = alive_segments(self.ev, self.st, self.en, self.me); self.alive = sum(b - a for a, b in self.segs)
        self.adds, self.add_units = add_windows(self.ev, self.en, self.bosses, self.rules.get('adds', []), self.me)
        # Boss time (D3): alive time minus add time. With no adds it is the alive values themselves.
        self.bsegs = without(self.segs, self.adds) if self.adds else self.segs
        self.boss_t = sum(b - a for a, b in self.bsegs) if self.adds else self.alive
        self.walk()

    def on_adds(self, t): return any(a <= t < b for a, b in self.adds)
    def per_boss_time(self, x): return x / self.boss_t if self.boss_t else 0.0
    def same_life(self, a, b): return any(x <= a and b <= y for x, y in self.segs)

    def walk(self):
        me, bosses, raid = self.me, self.bosses, self.raid
        tags = self.rules.get('abilities', {})
        self.dmg_boss = 0.0; self.by_ability = Counter()
        # Plan 011 D2: an aura is up while any boss unit holds it.
        aura_on = {}; self.aura_up = defaultdict(float); self.boss_aura_spans = defaultdict(list)
        holders = defaultdict(set); dead_bosses = set()
        def aura_end(name, a, b):
            self.aura_up[name] += overlap(a, b, self.bsegs)
            self.boss_aura_spans[name].append((a, b))
        def aura_off(name, unit, t):
            if unit not in holders[name]: return
            holders[name].discard(unit)
            if not holders[name]: aura_end(name, aura_on.pop(name), t)
        # Each cast keeps its log row and the auras up on the boss at that moment, for the spec's own metrics.
        self.casts = []; self.taken = []; self.avoid = defaultdict(Counter)

        for t, r in self.ev:
            k = r[0]
            if k in ('SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE', 'RANGE_DAMAGE', 'SWING_DAMAGE') and r[1] == me and r[5] in bosses:
                adv = SWING_ADV if k == 'SWING_DAMAGE' else SPELL_ADV
                amt = float(r[adv + ADV_LEN]); self.dmg_boss += amt
                self.by_ability['Melee' if k == 'SWING_DAMAGE' else r[10]] += amt
            if k in ('SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE') and hostile(r[1]):
                if r[5] == me: self.taken.append((t, r[10], int(r[9]), float(r[SPELL_ADV + ADV_LEN])))
                if r[5] in raid and tag_of(self.rules, r[9], r[10]) == 'avoidable':
                    self.avoid[tags[r[9]]['name'] if r[9] in tags else r[10]][r[5]] += 1
            if k == 'SWING_DAMAGE' and hostile(r[1]) and r[5] == me:
                self.taken.append((t, 'Melee', None, float(r[SWING_ADV + ADV_LEN])))
            if k == 'UNIT_DIED' and r[5] in bosses:
                # The auras of a dead boss unit end with it, unless it was the last one (the pull is over).
                dead_bosses.add(r[5])
                if len(dead_bosses) < len(bosses):
                    for name in list(holders): aura_off(name, r[5], t)
            if r[1] != me: continue
            if k == 'SPELL_CAST_SUCCESS':
                self.casts.append(dict(t=t, spell=r[10], id=r[9], row=r, boss_auras=set(aura_on)))
            if k.startswith('SPELL_AURA') and r[5] in bosses:
                name, unit = r[10], r[5]
                if k == 'SPELL_AURA_APPLIED':
                    if not holders[name] - {unit}: aura_on[name] = t
                    holders[name].add(unit)
                elif k == 'SPELL_AURA_REMOVED': aura_off(name, unit, t)
        for name, a in aura_on.items(): aura_end(name, a, self.en)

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

def select_pulls(log, min_raid):
    # Plan 009 D1: a log can hold several runs. Only raid pulls the player is in are reviewed; the rest
    # are left out with the first reason that applies. `index` counts every encounter of the file.
    pulls, left_out = [], []
    for index, e in enumerate(log.encounters, 1):
        raid = raid_members(log.events[e['si']:e['ei'] + 1])
        reason = ('not-raid' if e['size'] < min_raid else 'no-roster' if not raid
                  else 'not-in-roster' if log.me not in raid else None)
        if reason: left_out.append(dict(index=index, encounter=e['name'], encounter_id=e['id'], reason=reason))
        else: pulls.append(Pull(log, e, len(pulls) + 1, raid))
    return pulls, left_out

def raid_damage(p):
    pet_owner, boss_by_src = {}, Counter()
    for t, r in p.ev:
        k = r[0]
        if k in ('SWING_DAMAGE', 'SPELL_CAST_SUCCESS') and not r[1].startswith('Player-'):
            owner = r[(SWING_ADV if k == 'SWING_DAMAGE' else SPELL_ADV) + 1]
            if owner in p.raid: pet_owner[r[1]] = owner
        if k in BOSS_DAMAGE_AT and r[5] in p.bosses: boss_by_src[r[1]] += float(r[BOSS_DAMAGE_AT[k]])
    raid_dmg = dict.fromkeys(p.raid, 0.0)
    for src, amt in boss_by_src.items():
        g = pet_owner.get(src, src)
        if g in raid_dmg: raid_dmg[g] += amt
    return raid_dmg

def pull_keys(p, spec):
    ev, st, en, me, casts, cds = p.ev, p.st, p.en, p.me, p.casts, spec['cooldowns_s']
    first_death = next((t for t, r in ev if r[0] == 'UNIT_DIED' and r[5] == me), None)
    raid_dmg = raid_damage(p)

    def lateness(spell, cd):
        ts_ = [c['t'] for c in casts if c['spell'] == spell]
        return [round(b - a - cd, 2) for a, b in zip(ts_, ts_[1:]) if p.same_life(a, b)]

    deaths = []
    for d in (t for t, r in ev if r[0] == 'UNIT_DIED' and r[5] == me):
        recap = [dict(dt=round(t - d, 1), ability=a, spell_id=sid, amount=int(x))
                 for t, a, sid, x in p.taken if d - spec['death_recap_s'] <= t <= d]
        kb = {k: v for k, v in recap[-1].items() if k != 'dt'} if recap else None
        deaths.append(dict(at_s=round(d - st, 1), killing_blow=kb, recap=recap))

    count = Counter(c['spell'] for c in casts)
    return dict(
        pull=p.n, encounter=p.name, encounter_id=p.id, kill=p.kill, duration_s=round(en - st, 1), item_level=item_level(own_info(p)),
        alive_s=round(p.alive, 1), alive_segments=[[round(a - st, 1), round(b - st, 1)] for a, b in p.segs],
        boss_s=round(p.boss_t, 1), add_segments=[[round(a - st, 1), round(b - st, 1)] for a, b in p.adds], add_units=p.add_units,
        died_at_s=round(first_death - st, 1) if first_death else None, deaths=deaths,
        tank_hits=tank_hits(ev, st, p.raid, p.rules, me),
        boss_dps_alive=round(p.dmg_boss / p.alive, 1),
        damage_share={k: round(v / p.dmg_boss * 100, 1) for k, v in p.by_ability.most_common()},
        uptime_pct={k: round(p.per_boss_time(p.aura_up[k]) * 100, 1) for k in spec['uptime_auras']},
        casts=dict(count), casts_on_boss={s: sum(c['spell'] == s and not p.on_adds(c['t']) for c in casts) for s in cds},
        # IDs in ascending order, the order a JS object keeps integer-like keys in.
        cast_ids={s: dict(sorted(Counter(c['id'] for c in casts if c['spell'] == s).items(), key=lambda kv: int(kv[0])))
                  for s in count},
        possible={s: int(p.boss_t // cd) + 1 for s, cd in cds.items()},
        lateness_s={s: lateness(s, cd) for s, cd in cds.items()},
        avoidable_hits={name: dict(me=c[me], raid_median=float(S.median([c[g] for g in p.raid])),
                                   raid_max=max(c[g] for g in p.raid)) for name, c in sorted(p.avoid.items())},
        raid_rank=dict(rank=1 + sum(v > raid_dmg[me] for v in raid_dmg.values()), of=len(p.raid)),
    )
