"""Edge cases of the shared metrics on small synthetic logs. Usage: python -I oracle/test_shared.py"""
import os, sys, tempfile
from datetime import datetime, timedelta
from pathlib import Path

# `python -I` leaves the script's folder off sys.path.
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import shared

SPEC = dict(cooldowns_s={}, uptime_auras=[], death_recap_s=6)
ME, TANK, BOSS = 'Player-1-01', 'Player-1-02', 'Creature-0-1-0-1-1-01'
NAMES = {ME: 'Testhunter', TANK: 'Testtank', BOSS: 'Test Boss'}
START = datetime(2026, 1, 1, 20, 0, 0)
shared.RULES['test'] = dict(name='Test Boss', abilities={'7': dict(name='Slam', tag='tank')})

def base(event, src, dst): return f'{event},{src},"{NAMES[src]}",0x0,0x0,{dst},"{NAMES[dst]}",0x0,0x0'
def advanced(unit): return f'{unit},0,1,1,0,0,0,0,0,0,0,100,100,0,0,0,0,0,60'
def cast(): return f'{base("SPELL_CAST_SUCCESS", ME, BOSS)},75,"Auto Shot",0x1,{advanced(ME)}'
def damage(event, src, dst, sid, spell, amount): return f'{base(event, src, dst)},{sid},"{spell}",0x1,{advanced(dst)},{amount}'
def slam(dst): return damage('SPELL_DAMAGE', BOSS, dst, 7, 'Slam', 50)
def died(unit): return f'{base("UNIT_DIED", unit, unit)},0'
def feigned(unit): return f'{base("UNIT_DIED", unit, unit)},1'

def pull_keys(events, length=60, info=''):
    """The shared keys of one pull of `length` s; `events` are (seconds from pull start, line), `info` ends my roster line."""
    lines = [(0, 'ENCOUNTER_START,test,"Test Boss",1,10,1'), (0, f'COMBATANT_INFO,{ME}{info}'), (0, f'COMBATANT_INFO,{TANK}'),
             (1, cast()), *events, (length, 'ENCOUNTER_END,test,"Test Boss",1,10,1,1')]
    text = ''.join(f'{(START + timedelta(seconds=s)).strftime("%m/%d/%Y %H:%M:%S.%f")}  {line}\n' for s, line in lines)
    fd, path = tempfile.mkstemp(suffix='.txt')
    try:
        with open(fd, 'w', encoding='utf-8') as f: f.write(text)
        pulls, _ = shared.select_pulls(shared.Log(path, NAMES[ME]), 6)
    finally: os.remove(path)
    return shared.pull_keys(pulls[0], SPEC)

def equal(got, want): assert got == want, f'got {got}, want {want}'

def feign_then_cast():
    k = pull_keys([(10, feigned(ME)), (15, cast())])
    equal([k['deaths'], k['died_at_s'], k['alive_segments'], k['alive_s']], [[], None, [[0, 10], [15, 60]], 55])

def feign_until_the_end():
    k = pull_keys([(10, feigned(ME))])
    equal([k['deaths'], k['died_at_s'], k['alive_segments']], [[], None, [[0, 10]]])

def death_while_feigned():
    k = pull_keys([(10, feigned(ME)), (14, slam(ME)), (15, died(ME))])
    equal([[d['at_s'] for d in k['deaths']], k['died_at_s'], k['alive_segments']], [[15], 15, [[0, 10]]])
    equal(k['deaths'][0]['killing_blow'], dict(ability='Slam', spell_id=7, amount=50))

def death_without_the_last_field():
    equal(pull_keys([(10, base('UNIT_DIED', ME, ME))])['died_at_s'], 10)

def feigning_tank_is_alive():
    hits = lambda down: [h['tank_alive'] for h in pull_keys([(5, slam(TANK)), (10, down(TANK)), (15, slam(ME))])['tank_hits']]
    equal([hits(feigned), hits(died)], [[True], [False]])

def auto_shot_is_boss_damage():
    k = pull_keys([(2, damage('RANGE_DAMAGE', ME, BOSS, 75, 'Auto Shot', 450)), (3, damage('SPELL_DAMAGE', ME, BOSS, 1, 'Arcane Shot', 150))])
    equal([k['boss_dps_alive'], k['damage_share']], [10, {'Auto Shot': 75, 'Arcane Shot': 25}])

def slot(item, level, enchant=''): return f'({item},{level},({enchant}),(),())'
def item_level(*slots): return pull_keys([], info=f",[(1,2,3)],(0,0,0,0),[{','.join(slots)}],[{BOSS},9,1]")['item_level']

def item_level_leaves_out_shirt_tabard_and_empty_slots():
    slots = [slot(0, 0)] * 19
    slots[0], slots[3], slots[15], slots[18] = slot(1, 60), slot(2, 1), slot(3, 71), slot(4, 1)
    equal(item_level(*slots), 65.5)

def item_level_of_an_enchanted_item():
    equal(item_level(slot(1, 60, '803,1643,0'), slot(2, 61), slot(3, 61)), 60.7)

def no_gear_has_no_item_level():
    equal([pull_keys([])['item_level'], pull_keys([], info=',[(1,2,3)]')['item_level'], item_level(), item_level(slot(0, 0))], [None] * 4)

TESTS = [feign_then_cast, feign_until_the_end, death_while_feigned, death_without_the_last_field,
         feigning_tank_is_alive, auto_shot_is_boss_damage,
         item_level_leaves_out_shirt_tabard_and_empty_slots, item_level_of_an_enchanted_item, no_gear_has_no_item_level]
for test in TESTS: test()
print(f'{len(TESTS)} passed')
