"""Edge cases of the Beast Mastery oracle on small synthetic logs. Usage: python -I oracle/specs/test_beast_mastery.py"""
import json, os, sys, tempfile
from datetime import datetime, timedelta
from pathlib import Path

# `python -I` leaves the script's folder off sys.path.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.dont_write_bytecode = True
import shared
from specs import beast_mastery

RULES = json.load(open(beast_mastery.RULES_PATH, encoding='utf-8'))
ME, MATE, BOSS, ADD = 'Player-1-01', 'Player-1-02', 'Creature-0-1-0-1-1-01', 'Creature-0-1-0-1-3-01'
PET, PET2, HAWK = 'Pet-0-1-0-1-9-01', 'Pet-0-1-0-1-9-02', 'Creature-0-1-0-1-2-01'
NAMES = {ME: 'Testhunter', MATE: 'Testmate', BOSS: 'Test Boss', ADD: 'Test Add', PET: 'Testcat', PET2: 'Testcat', HAWK: 'Hawk'}
START = datetime(2026, 1, 1, 20, 0, 0)

def base(event, src, dst): return f'{event},{src},"{NAMES[src]}",0x0,0x0,{dst},"{NAMES[dst]}",0x0,0x0'
def advanced(unit, owner, mana, cost, ptype=0): return f'{unit},{owner},1,1,0,0,0,0,0,0,{ptype},{mana},1000,{cost},0,0,0,0,60'
def cast(spell, mana=1000, cost=0, sid=1, ptype=0):
    return f'{base("SPELL_CAST_SUCCESS", ME, BOSS)},{sid},"{spell}",0x1,{advanced(ME, 0, mana, cost, ptype)}'
def shot(amount): return f'{base("RANGE_DAMAGE", ME, BOSS)},75,"Auto Shot",0x1,{advanced(BOSS, 0, 0, 0)},{amount}'
def bite(unit=PET, amount=10, dst=BOSS): return f'{base("SWING_DAMAGE", unit, dst)},{advanced(unit, ME, 0, 0, 2)},{amount}'
def strike(src, amount): return f'{base("SWING_DAMAGE", src, PET)},{advanced(src, 0, 0, 0)},{amount}'
def blast(src, spell, amount): return f'{base("SPELL_DAMAGE", src, PET)},1,"{spell}",0x1,{advanced(PET, ME, 0, 0, 2)},{amount}'
def aura(event, spell, src=ME, dst=ME): return f'{base("SPELL_AURA_" + event, src, dst)},1,"{spell}",0x1,BUFF'
def summon(spell, unit): return f'{base("SPELL_SUMMON", ME, unit)},1,"{spell}",0x1'
def died(unit, feigned=0): return f'{base("UNIT_DIED", unit, unit)},{feigned}'
def every(step, line, start, end): return [(t, line) for t in range(start, end, step)]

def pull_keys(events, length=60):
    """The spec's keys of one pull of `length` s; `events` are (seconds from pull start, line)."""
    frame = [(0, 'ENCOUNTER_START,1,"Test Boss",1,10,1'), (0, f'COMBATANT_INFO,{ME}'), (0, f'COMBATANT_INFO,{MATE}'),
             (length, 'ENCOUNTER_END,1,"Test Boss",1,10,1,1')]
    # The player must be named in the log. Stable by time, with the start before and the end after the events of the same moment.
    named = [(1, aura('APPLIED', 'Named', ME, ME)), (1, aura('APPLIED', 'Named', ME, BOSS))]
    lines = sorted(frame[:3] + named + events + frame[3:], key=lambda e: e[0])
    text = ''.join(f'{(START + timedelta(seconds=s)).strftime("%m/%d/%Y %H:%M:%S.%f")}  {line}\n' for s, line in lines)
    fd, path = tempfile.mkstemp(suffix='.txt')
    try:
        with open(fd, 'w', encoding='utf-8') as f: f.write(text)
        pulls, _ = shared.select_pulls(shared.Log(path, NAMES[ME]), RULES['pulls']['min_raid_size'])
    finally: os.remove(path)
    return beast_mastery.pull_keys(pulls[0], RULES)

def equal(got, want): assert got == want, f'got {got}, want {want}'

def no_auto_shot():
    equal(pull_keys([])['auto_shot_gaps'], [dict(from_s=0.0, gap_s=60.0)])

def auto_shot_gaps_stay_in_one_life():
    # 4 s exactly counts, 3 s does not; the life ends at 21 and the next one opens with the cast at 40.
    shots = [(t, cast('Auto Shot')) for t in (3, 6, 10, 13, 16, 19, 40, 43, 46, 49, 52, 55, 58)]
    equal(pull_keys(shots + [(21, died(ME, 1))])['auto_shot_gaps'], [dict(from_s=6.0, gap_s=4.0)])

def no_mana_samples():
    k = pull_keys([(10, cast('Bestial Wrath', ptype=2))])
    equal(k['mana'], dict(min_pct=None, end_pct=None))
    equal(k['cooldown_holds']['Bestial Wrath'], [dict(ready_s=0.0, held_s=10.0, affordable_s=0, used=True)])
    equal(k['sting'], dict(down_s=60.0, down_affordable_s=0))
    equal((k['hawk_idle_s'], k['aimed_idle_s']), (0, {'75': 0, '310': 0}))

def sting_down_with_and_without_mana():
    k = pull_keys([(-1, cast('Auto Shot')), (10, aura('APPLIED', 'Serpent Sting', ME, BOSS)), (30, cast('Auto Shot', 229)),
                   (40, aura('REMOVED', 'Serpent Sting', ME, BOSS))])
    equal(k['sting'], dict(down_s=30.0, down_affordable_s=10.0))

def bestial_wrath_cast_before_the_pull():
    k = pull_keys([(-100, cast('Bestial Wrath')), (25, cast('Bestial Wrath'))])
    equal(k['cooldown_holds']['Bestial Wrath'], [dict(ready_s=20.0, held_s=5.0, affordable_s=5.0, used=True)])

def bestial_wrath_still_on_cooldown_at_the_end():
    equal(pull_keys([(-10, cast('Bestial Wrath'))])['cooldown_holds']['Bestial Wrath'], [])

def bestial_wrath_held_without_the_mana():
    # 205 mana is one short; 206 is enough. The cost of the cast at 5 comes off.
    k = pull_keys([(-1, cast('Auto Shot', 1000)), (5, cast('Aimed Shot', 515, 310)), (20, cast('Auto Shot', 206)),
                   (30, cast('Bestial Wrath', 210, 206))])
    equal(k['cooldown_holds']['Bestial Wrath'], [dict(ready_s=0.0, held_s=30.0, affordable_s=15.0, used=True)])

def cooldown_never_used_and_a_feign():
    k = pull_keys([(-1, cast('Auto Shot')), (20, died(ME, 1)), (30, cast('Auto Shot'))])
    equal(k['cooldown_holds']['Rapid Fire'], [dict(ready_s=0.0, held_s=50.0, affordable_s=50.0, used=False)])

def hawk_and_arcane_share_a_slot():
    # Free 0-10, 16-20 and 26-60, the last stretch without the mana from 40.
    k = pull_keys([(-1, cast('Auto Shot')), (10, cast('Summon Hawk')), (20, cast('Arcane Shot')), (40, cast('Auto Shot', 188))])
    equal(k['hawk_idle_s'], 28.0)

def aimed_shot_ranks_and_idle():
    k = pull_keys([(-1, cast('Auto Shot')), (10, cast('Aimed Shot', 1000, 310, 20904)), (20, cast('Aimed Shot', 375, 75, 19434))])
    equal(k['aimed'], dict(top=1, low=1, top_mana=310))
    equal(k['aimed_idle_s'], {'75': 48.0, '310': 14.0})

def no_pet():
    equal(pull_keys([(1, shot(100))])['pet'],
          dict(damage_pct=0.0, hawk_damage_pct=0.0, dps_alive=round(100 / 60, 1), deaths=[], idle_gaps=[]))

def pet_and_hawk_damage():
    k = pull_keys([(1, shot(500)), (2, bite(amount=300)), (3, bite(amount=999, dst=ADD)), (4, summon('Summon Hawk', HAWK)),
                   (5, bite(HAWK, 200))])
    equal([k['pet'][n] for n in ('damage_pct', 'hawk_damage_pct', 'dps_alive')], [30.0, 20.0, round(1000 / 60, 1)])

def pet_dies_and_returns():
    # The hit logged just after the death does not bring it back.
    k = pull_keys(every(2, bite(), 0, 20) + [(20, died(PET)), (20.1, bite()), (35, summon('Revive Pet', PET2))]
                  + every(2, bite(PET2), 42, 60))
    equal(k['pet']['deaths'], [dict(at_s=20.0, back_s=35.0, killing_blow=None)])
    equal(k['pet']['idle_gaps'], [dict(from_s=35.0, gap_s=7.0)])

def pet_dies_for_good():
    k = pull_keys(every(2, bite(), 0, 20) + [(20, died(PET))])
    equal((k['pet']['deaths'], k['pet']['idle_gaps']), ([dict(at_s=20.0, back_s=None, killing_blow=None)], []))

def pet_death_names_the_last_hit():
    def blow(*hits):
        return pull_keys(every(2, bite(), 0, 20) + [*hits, (20, died(PET))])['pet']['deaths'][0]['killing_blow']
    # The hit logged after the death does not count.
    equal(blow((18, strike(MATE, 50)), (19, strike(BOSS, 700)), (21, strike(ADD, 5))),
          dict(source='Test Boss', ability='Melee', amount=700))
    equal(blow((18, strike(BOSS, 700)), (20, blast(ADD, 'Test Blast', 90))), dict(source='Test Add', ability='Test Blast', amount=90))

def pet_death_never_names_a_player_or_pet():
    for src in (MATE, PET2):
        k = pull_keys(every(2, bite(), 0, 20) + [(18, strike(BOSS, 700)), (19, blast(src, 'Test Shot', 50)), (20, died(PET))])
        equal(k['pet']['deaths'][0]['killing_blow'], dict(source=None, ability='Test Shot', amount=50))

def pet_dies_while_the_hunter_is_feigned():
    k = pull_keys(every(2, bite(), 0, 24) + [(20, died(ME, 1)), (25, died(PET))])
    equal((k['pet']['deaths'], k['pet']['idle_gaps']), ([], []))

def dismissed_pet_is_neither_dead_nor_idle():
    k = pull_keys(every(2, bite(), 0, 20) + [(20, cast('Dismiss Pet'))])
    equal((k['pet']['deaths'], k['pet']['idle_gaps']), ([], []))

def pet_called_before_the_pull_never_attacks():
    k = pull_keys([(-30, summon('Call Pet', PET))])
    equal(k['pet']['idle_gaps'], [dict(from_s=0.0, gap_s=60.0)])

def support_auras():
    mark, aspect = "Hunter's Mark", 'Aspect of the Hawk'
    k = pull_keys([(-5, aura('APPLIED', mark, MATE, BOSS)), (20, aura('APPLIED', mark, ME, BOSS)),
                   (25, aura('REMOVED', mark, MATE, BOSS)), (30, aura('REMOVED', mark, ME, BOSS)),
                   (0, aura('APPLIED', 'Trueshot Aura', MATE, ME)), (45, aura('APPLIED', 'Trueshot Aura')),
                   (15, aura('REMOVED', aspect))])
    # The log begins 5 s before the pull, with the aspect already up.
    equal(k['support'], dict(hunters_mark_pct=50.0, trueshot_pct=25.0, aspects={aspect: 25.0}))

def aura_from_before_the_log_removed_after_the_pull():
    for first in ('REFRESH', 'REMOVED'):
        k = pull_keys([(-5, cast('Auto Shot')), (70, aura(first, 'Trueshot Aura')), (80, aura('REMOVED', 'Trueshot Aura'))])
        equal(k['support']['trueshot_pct'], 100.0)
    equal(pull_keys([(70, aura('APPLIED', 'Trueshot Aura'))])['support']['trueshot_pct'], 0.0)

def mana_and_items():
    k = pull_keys([(-10, cast('Dark Rune')), (10, cast('Restore Mana', 200)), (20, cast('Dark Rune', 500, 100))])
    equal(k['mana'], dict(min_pct=20.0, end_pct=40.0))
    equal(k['mana_items'], [dict(at_s=10.0, spell='Restore Mana'), dict(at_s=20.0, spell='Dark Rune')])

TESTS = [no_auto_shot, auto_shot_gaps_stay_in_one_life, no_mana_samples, sting_down_with_and_without_mana,
         bestial_wrath_cast_before_the_pull, bestial_wrath_still_on_cooldown_at_the_end, bestial_wrath_held_without_the_mana,
         cooldown_never_used_and_a_feign, hawk_and_arcane_share_a_slot, aimed_shot_ranks_and_idle, no_pet, pet_and_hawk_damage,
         pet_dies_and_returns, pet_dies_for_good, pet_death_names_the_last_hit, pet_death_never_names_a_player_or_pet,
         pet_dies_while_the_hunter_is_feigned, dismissed_pet_is_neither_dead_nor_idle,
         pet_called_before_the_pull_never_attacks, support_auras,
         aura_from_before_the_log_removed_after_the_pull, mana_and_items]
for test in TESTS: test()
print(f'{len(TESTS)} passed')
