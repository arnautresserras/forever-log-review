"""Edge cases of the Enhancement oracle on small synthetic logs. Usage: python -I oracle/specs/test_enhancement.py"""
import json, os, sys, tempfile
from datetime import datetime, timedelta
from pathlib import Path

# `python -I` leaves the script's folder off sys.path.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.dont_write_bytecode = True
import shared
from specs import enhancement

RULES = json.load(open(enhancement.RULES_PATH, encoding='utf-8'))
ME, MATE, BOSS = 'Player-1-01', 'Player-1-02', 'Creature-0-1-0-1-1-01'
NAMES = {ME: 'Testshaman', MATE: 'Testmate', BOSS: 'Test Boss'}
START = datetime(2026, 1, 1, 20, 0, 0)

def base(event, src, dst): return f'{event},{src},"{NAMES[src]}",0x0,0x0,{dst},"{NAMES[dst]}",0x0,0x0'
def advanced(mana, cost, ptype=0): return f'{ME},0,1,1,0,0,0,0,0,0,{ptype},{mana},100,{cost},0,0,0,0,60'
def cast(spell, mana=100, cost=0, ptype=0):
    return f'{base("SPELL_CAST_SUCCESS", ME, BOSS)},1,"{spell}",0x1,{advanced(mana, cost, ptype)}'
def swing(mana): return f'{base("SWING_DAMAGE", ME, BOSS)},{advanced(mana, 0)},10'
def aura(event, spell, sid=1): return f'{base("SPELL_AURA_" + event, ME, ME)},{sid},"{spell}",0x1,BUFF'
def maelstrom(event): return aura(event, 'Maelstrom Ready!', 408501)
def summon(spell): return f'{base("SPELL_SUMMON", ME, ME)},1,"{spell}",0x1'
def proc(src, event='SPELL_MISSED'): return f'{base(event, src, BOSS)},10610,"Windfury Totem",0x1,MISS'
DIED = base('UNIT_DIED', ME, ME)
RES = f'{base("SPELL_RESURRECT", MATE, ME)},1,"Rebirth",0x1'

def pull_keys(events, length=60):
    """The spec's keys of one pull of `length` s; `events` are (seconds from pull start, line)."""
    frame = [(0, 'ENCOUNTER_START,1,"Test Boss",1,10,1'), (0, f'COMBATANT_INFO,{ME}'), (0, f'COMBATANT_INFO,{MATE}'),
             (length, 'ENCOUNTER_END,1,"Test Boss",1,10,1,1')]
    # Stable by time, with the start before and the end after the events of the same moment.
    lines = sorted(frame[:3] + events + frame[3:], key=lambda e: e[0])
    text = ''.join(f'{(START + timedelta(seconds=s)).strftime("%m/%d/%Y %H:%M:%S.%f")}  {line}\n' for s, line in lines)
    fd, path = tempfile.mkstemp(suffix='.txt')
    try:
        with open(fd, 'w', encoding='utf-8') as f: f.write(text)
        pulls, _ = shared.select_pulls(shared.Log(path, NAMES[ME]), RULES['pulls']['min_raid_size'])
    finally: os.remove(path)
    return enhancement.pull_keys(pulls[0], RULES)

def equal(got, want): assert got == want, f'got {got}, want {want}'

def no_stormstrike():
    equal(pull_keys([(1, swing(100))])['stormstrike_holds'], [])

def stormstrike_held():
    k = pull_keys([(1, cast('Stormstrike')), (12, cast('Stormstrike')), (20, cast('Stormstrike'))])
    equal(k['stormstrike_holds'], [dict(ready_s=9.0, held_s=3.0), dict(ready_s=20.0, held_s=0)])

def death_between_two_casts():
    k = pull_keys([(1, cast('Stormstrike')), (5, DIED), (20, RES), (25, cast('Stormstrike')), (35, cast('Stormstrike'))])
    equal(k['stormstrike_holds'], [dict(ready_s=33.0, held_s=2.0)])

def maelstrom_spent_or_lost():
    k = pull_keys([(5, maelstrom('APPLIED')), (7, cast('Lightning Bolt')), (7.2, maelstrom('REMOVED')),
                   (10, maelstrom('APPLIED')), (14, cast('Lightning Bolt')), (15, maelstrom('REMOVED'))])
    equal(k['maelstrom_holds'], [dict(from_s=5.0, held_s=2.2, used=True), dict(from_s=10.0, held_s=5.0, used=False)])

def maelstrom_open_at_the_end():
    k = pull_keys([(50, maelstrom('APPLIED')), (60, cast('Lightning Bolt')), (61, maelstrom('REMOVED'))])
    equal(k['maelstrom_holds'], [dict(from_s=50.0, held_s=10.0, used=False)])

def no_mana_samples():
    k = pull_keys([(1, cast('Stormstrike', ptype=3))])
    equal(k['mana'], dict(min_pct=None, end_pct=None))
    equal(k['shock_idle_s'], {'10': 0, '20': 0, '30': 0, '40': 0})

def shock_idle_needs_mana_and_a_free_slot():
    # Ready 0-10 at 100%, then 16-20 at 35%, then 26-40 at 15%, then 40-60 at 5%.
    k = pull_keys([(-1, swing(100)), (10, cast('Earth Shock', 45, 10)), (20, cast('Fire Nova', 25, 10)), (40, swing(5))])
    equal(k['shock_idle_s'], {'10': 28.0, '20': 14.0, '30': 14.0, '40': 10.0})
    equal(k['shocks'], dict(casts=1, possible=11))
    equal(k['mana'], dict(min_pct=5.0, end_pct=5.0))

def no_windfury_procs():
    equal(pull_keys([(1, swing(100))])['windfury'], dict(procs=0, longest_gap_s=60.0))

def windfury_procs_of_the_raid():
    equal(pull_keys([(10, proc(MATE)), (45, proc(ME))])['windfury'], dict(procs=2, longest_gap_s=35.0))

def buff_from_before_the_pull():
    k = pull_keys([(-30, aura('APPLIED', 'Lightning Shield')), (30, aura('REMOVED', 'Lightning Shield'))])
    equal(k['self_uptime_pct'], {'Flurry': 0, 'Improved Stormstrike': 0, 'Lightning Shield': 50.0})

def buff_from_before_the_log():
    k = pull_keys([(-30, swing(100)), (15, aura('REMOVED', 'Lightning Shield'))])
    equal(k['self_uptime_pct']['Lightning Shield'], 25.0)

def buff_from_before_the_log_loses_a_stack_first():
    k = pull_keys([(-30, swing(100)), (5, aura('REMOVED_DOSE', 'Lightning Shield')), (15, aura('REMOVED', 'Lightning Shield'))])
    equal(k['self_uptime_pct']['Lightning Shield'], 25.0)

def totems_from_before_the_pull():
    early = [(-130, summon('Searing Totem')), (-50, summon('Windfury Totem')), (-20, summon('Windfury Totem'))]
    late = [(5, summon('Totemic Call'))]
    call = dict(at_s=5.0, spell='Totemic Call')
    equal(pull_keys(early + late)['totems'], [dict(at_s=-20.0, spell='Windfury Totem'), call])
    equal(pull_keys(early + [(-10, cast('Totemic Recall'))] + late)['totems'], [call])

TESTS = [no_stormstrike, stormstrike_held, death_between_two_casts, maelstrom_spent_or_lost, maelstrom_open_at_the_end,
         no_mana_samples, shock_idle_needs_mana_and_a_free_slot, no_windfury_procs, windfury_procs_of_the_raid,
         buff_from_before_the_pull, buff_from_before_the_log, buff_from_before_the_log_loses_a_stack_first,
         totems_from_before_the_pull]
for test in TESTS: test()
print(f'{len(TESTS)} passed')
