// Writes the synthetic logs in test-logs/ (plan 003 D5). `npm run oracle` then writes their
// oracle output next to them; both are committed and compared in CI.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { BEAST_MASTERY, convertSim, DEEP_SUB, ENHANCEMENT, SUBTLETY, type SimProfile } from './convert-sim.ts'
import {
  aura, cast, CHILLHOWL, combatant, damage, died, encounterEnd, encounterStart, energize, header, NOBODY, res, spellMissed, summon, swing, swingMissed, zoneChange,
  type EncounterInfo, type Spell, type Unit,
} from './testlog.ts'

const ROGUE: Unit = { guid: 'Player-1-0000000A', name: 'Testrogue-Realm-EU' }
const MAGE: Unit = { guid: 'Player-1-0000000B', name: 'Testmage-Realm-EU' }
const DRUID: Unit = { guid: 'Player-1-0000000C', name: 'Testdruid-Realm-EU' }
const HUNTER: Unit = { guid: 'Player-1-0000000D', name: 'Testhunter-Realm-EU' }
const OTHER_ROGUE: Unit = { guid: 'Player-1-0000000E', name: 'Testother-Realm-EU' }
// A made-up 5-man dungeon boss, absent from rules/encounters (plan 009 T01).
const DUNGEON: EncounterInfo = { id: 9901, name: 'Testgatekeeper', instance: 9900 }
const DUNGEON_BOSS: Unit = { guid: 'Creature-0-1-9900-1-1-0000000002', name: DUNGEON.name }
const PET: Unit = { guid: 'Pet-0-1-3052-1-99-0000000009', name: 'Testwolf' }
const BOSS: Unit = { guid: 'Creature-0-1-3052-1-1-0000000001', name: CHILLHOWL.name }

// Two bosses at once (plan 011 T01). The council is absent from rules/encounters and no unit has its
// name; the other pair is Khalith's, listed in barrow-deeps.json.
const COUNCIL: EncounterInfo = { id: 9001, name: 'Testcouncil', instance: 3052 }
const ANN: Unit = { guid: 'Creature-0-1-3052-1-11-0000000003', name: 'Testann' }
const BOB: Unit = { guid: 'Creature-0-1-3052-1-12-0000000004', name: 'Testbob' }
const KHALITH_ENC: EncounterInfo = { id: 3489, name: 'Khalith the Dreadspinner', instance: 3052 }
const KHALITH: Unit = { guid: 'Creature-0-1-3052-1-259902-0000000005', name: KHALITH_ENC.name }
const ARRAX: Unit = { guid: 'Creature-0-1-3052-1-271308-0000000006', name: 'Broodweaver Arrax' }

const AMETHRAX_ENC: EncounterInfo = { id: 3484, name: 'Amethrax', instance: 3052 }
const AMETHRAX: Unit = { guid: 'Creature-0-1-3052-1-13-0000000007', name: AMETHRAX_ENC.name }
const TANGLECLAW_ENC: EncounterInfo = { id: 3486, name: 'Elder Tangleclaw', instance: 3052 }
const TANGLECLAW: Unit = { guid: 'Creature-0-1-3052-1-15-0000000011', name: TANGLECLAW_ENC.name }
const FIRE_TOTEM: Unit = { guid: 'Creature-0-1-3052-1-16-0000000012', name: 'Fire Totem' }
const WIND_TOTEM: Unit = { guid: 'Creature-0-1-3052-1-17-0000000013', name: 'Wind Totem' }
const UNLISTED_ADD: Unit = { guid: 'Creature-0-1-3052-1-18-0000000014', name: 'Testrumbler' }
// Keyed by name in rules/encounters/test-guide.json, with its abilities known from a guide (plan 011 D7).
const GUIDE_ENC: EncounterInfo = { id: 9002, name: 'Testguide', instance: 3052 }
const GUIDE_BOSS: Unit = { guid: 'Creature-0-1-3052-1-19-0000000015', name: GUIDE_ENC.name }
const VEHICLE: Unit = { guid: 'Vehicle-0-1-3052-1-14-0000000008', name: 'Testcart' }

const S = {
  garrote: { id: 703, name: 'Garrote' },
  hemorrhage: { id: 16511, name: 'Hemorrhage' },
  deathMark: { id: 1000001, name: 'Death Mark' },
  fireball: { id: 133, name: 'Fireball' },
  shank: { id: 1000002, name: 'Shank' },
  ghostlyStrike: { id: 14278, name: 'Ghostly Strike' },
  rupture: { id: 1943, name: 'Rupture' },
  frostBreath: { id: 1300001, name: 'Frost Breath' },
  rimeSlam: { id: 1302623, name: 'Rime Slam' },
  premeditation: { id: 14183, name: 'Premeditation' },
  bootKnife: { id: 1000003, name: 'Boot Knife' },
  initiative: { id: 1000004, name: 'Initiative' },
  crippling: { id: 3409, name: 'Crippling Poison' },
  deadly: { id: 11355, name: 'Deadly Poison IV' },
  autoShot: { id: 75, name: 'Auto Shot' },
  snowdrift: { id: 1305338, name: 'Snowdrift' },
  thistleTea: { id: 7676, name: 'Thistle Tea' },
  restoreEnergy: { id: 9512, name: 'Restore Energy' },
  unstableAmethyst: { id: 1306262, name: 'Unstable Amethyst' },
  gateSlam: { id: 1399901, name: 'Gate Slam' },
  rimeShard: { id: 1399902, name: 'Rime Shard' },
  testPool: { id: 1399903, name: 'Test Pool' },
  testSlam: { id: 1399904, name: 'Test Slam' },
  // Its ID is listed as unavoidable, which wins over the guide's tag for the name.
  testPoolListed: { id: 1399905, name: 'Test Pool' },
  // Listed under Testguide's free_cast_auras.
  testSurge: { id: 1399906, name: 'Test Surge' },
} satisfies Record<string, Spell>

// A shirt in position 3, a tabard in 18, no off hand, and an enchanted chest: item level 60.6.
const GEAR: [item: number, level: number, enchant?: string][] = [
  [1, 62], [2, 60], [3, 60], [4, 1], [5, 63, '803,1643,0'], [6, 60], [7, 60], [8, 60], [9, 60], [10, 60],
  [11, 60], [12, 60], [13, 60], [14, 60], [15, 60], [16, 65], [0, 0], [17, 60], [18, 1],
]

const FINISHER = (cp: number, energy = 100) => ({ types: '3|4', cur: `${energy - 25}|0`, cost: `25|${cp}` })

// Lines in time order (stable for equal times), so a scenario can be written per mechanic.
const chrono = (lines: string[]) => lines.map((l, i) => [l.slice(0, 24), i, l] as const)
  .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]))
  .map(([, , l]) => l)

// Seconds from the 12/14/2026 20:00 base to hh:mm on the day `days` after 12/14/2026.
const clock = (days: number, hh: number, mm: number) => days * 86400 + (hh - 20) * 3600 + mm * 60

// One Chillhowl pull starting at `t`. Death Mark is ready at t + 11 with 4 CP since t + 5; a
// `held` one is cast 4 s later, which is the dm-wait-near WATCH.
const nightPull = (t: number, held: boolean) => [
  encounterStart(t),
  combatant(t, ROGUE, SUBTLETY),
  combatant(t, MAGE),
  cast(t + 1, ROGUE, BOSS, S.deathMark, FINISHER(0)),
  swing(t + 2, ROGUE, BOSS, 150),
  energize(t + 3, ROGUE, S.bootKnife, 2, 0, 4),
  energize(t + 5, ROGUE, S.initiative, 2, 0, 4),
  damage(t + 6, MAGE, BOSS, S.fireball, 800),
  cast(t + (held ? 15 : 11), ROGUE, BOSS, S.deathMark, FINISHER(4)),
  swing(t + 16, ROGUE, BOSS, 160),
  encounterEnd(t + 30, t, true),
]

// A 5-man dungeon pull: `members` are its roster; the first one casts Garrote on the boss and takes a
// Gate Slam, an ability no rules file lists.
const dungeonPull = (t: number, members: Unit[]) => [
  encounterStart(t, DUNGEON, 5),
  ...members.map((u) => combatant(t, u, u === ROGUE ? SUBTLETY : undefined)),
  cast(t + 1, members[0], DUNGEON_BOSS, S.garrote),
  swing(t + 2, members[0], DUNGEON_BOSS, 150),
  damage(t + 3, DUNGEON_BOSS, members[0], S.gateSlam, 400),
  encounterEnd(t + 20, t, true, DUNGEON, 5),
]

// `pull` with one more line just before its ENCOUNTER_END.
const before = (pull: string[], extra: string) => [...pull.slice(0, -1), extra, pull[pull.length - 1]]

const scenarios: Record<string, string[]> = {
  // A file holding several runs (plan 009 T01). Night A: a dungeon run without the player, one with
  // the player, then the raid: one pull with the player, one with no roster, one without the
  // player. Night B: one raid pull, after a zone change to another zone; it still takes the Barrow
  // Deeps name (plan 010 D1). Reviewed: pulls 3 and 6. Rime Shard, which no rules file lists,
  // hits the mage in pulls 3, 5 and 6; the unclassified panel must count it in 2 pulls.
  merged: [
    header(clock(0, 18, 0)),
    zoneChange(clock(0, 18, 0), 289, 'Scholomance'),
    ...dungeonPull(clock(0, 18, 1), [OTHER_ROGUE, MAGE]),
    header(clock(0, 19, 0)),
    ...dungeonPull(clock(0, 19, 1), [ROGUE, DRUID]),
    header(clock(0, 20, 59)),
    zoneChange(clock(0, 20, 59), 3052, 'The Barrow Deeps'),
    ...before(nightPull(clock(0, 21, 0), true), damage(clock(0, 21, 0) + 7, BOSS, MAGE, S.rimeShard, 300)),
    encounterStart(clock(0, 21, 10)),
    cast(clock(0, 21, 10) + 1, ROGUE, BOSS, S.garrote),
    damage(clock(0, 21, 10) + 2, MAGE, BOSS, S.fireball, 800),
    encounterEnd(clock(0, 21, 10) + 30, clock(0, 21, 10), false),
    encounterStart(clock(0, 21, 20)),
    combatant(clock(0, 21, 20), MAGE),
    damage(clock(0, 21, 20) + 2, MAGE, BOSS, S.fireball, 800),
    damage(clock(0, 21, 20) + 3, BOSS, MAGE, S.rimeShard, 300),
    encounterEnd(clock(0, 21, 20) + 30, clock(0, 21, 20), false),
    header(clock(1, 20, 59)),
    zoneChange(clock(1, 20, 59), 1, 'Winterspring'),
    ...before(nightPull(clock(1, 21, 0), false), damage(clock(1, 21, 0) + 7, BOSS, MAGE, S.rimeShard, 300)),
  ],
  // Two nights a week apart (plan 006 T01). Night A runs past midnight and holds Death Mark in
  // every pull; night B only in pull 2.
  'night-a': [
    header(clock(-7, 23, 39)),
    ...nightPull(clock(-7, 23, 40), true),
    ...nightPull(clock(-7, 23, 52), true),
    ...nightPull(clock(-6, 0, 5), true),
  ],
  'night-b': [
    header(clock(0, 20, 59)),
    ...nightPull(clock(0, 21, 0), false),
    ...nightPull(clock(0, 21, 10), true),
    ...nightPull(clock(0, 21, 20), false),
  ],
  basic: [
    header(0),
    encounterStart(10),
    combatant(10, ROGUE, SUBTLETY, GEAR),
    combatant(10, MAGE),
    cast(11, ROGUE, BOSS, S.garrote),
    damage(11.5, ROGUE, BOSS, S.garrote, 300, 'SPELL_PERIODIC_DAMAGE'),
    swing(12, ROGUE, BOSS, 150),
    cast(13, MAGE, BOSS, S.fireball),
    damage(13, MAGE, BOSS, S.fireball, 800),
    cast(14, ROGUE, BOSS, S.hemorrhage),
    damage(14, ROGUE, BOSS, S.hemorrhage, 400),
    cast(16, ROGUE, BOSS, S.deathMark, FINISHER(2)),
    swing(17.2, ROGUE, BOSS, 160),
    encounterEnd(40, 10, true),
  ],
  // Two deaths, each with creature melee and spell hits before it; a hit exactly 6 s before the
  // second death sits on the recap boundary. The second res stays open, so that life starts at
  // the next cast.
  'battle-rez': [
    header(0),
    encounterStart(10),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, DRUID),
    cast(11, ROGUE, BOSS, S.garrote),
    cast(12, ROGUE, BOSS, S.deathMark, FINISHER(4)),
    swing(12.5, ROGUE, BOSS, 200),
    cast(13, ROGUE, BOSS, S.shank),
    swing(14, BOSS, ROGUE, 500),
    damage(15.2, BOSS, ROGUE, S.frostBreath, 700, 'SPELL_PERIODIC_DAMAGE'),
    died(16, ROGUE),
    res(25, DRUID, ROGUE),
    cast(28.3, ROGUE, BOSS, S.shank),
    cast(29, ROGUE, BOSS, S.deathMark, FINISHER(5)),
    swing(30, ROGUE, BOSS, 210),
    damage(36, BOSS, ROGUE, S.rimeSlam, 900),
    cast(39.5, ROGUE, BOSS, S.shank),
    cast(39.9, ROGUE, BOSS, S.deathMark, FINISHER(4)),
    swing(40, BOSS, ROGUE, 450),
    damage(41.5, BOSS, ROGUE, S.frostBreath, 650),
    died(42, ROGUE),
    res(50, DRUID, ROGUE),
    cast(53.5, ROGUE, BOSS, S.shank),
    swing(54, ROGUE, BOSS, 190),
    encounterEnd(60, 10, false),
  ],
  // A self-res has no event: the first cast after the death, 7 s later, starts the second life.
  'self-res': [
    header(0),
    encounterStart(10),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, DRUID),
    cast(11, ROGUE, BOSS, S.garrote),
    cast(12, ROGUE, BOSS, S.deathMark, FINISHER(4)),
    swing(12.5, ROGUE, BOSS, 200),
    cast(13, ROGUE, BOSS, S.shank),
    damage(19, BOSS, ROGUE, S.frostBreath, 700),
    died(20, ROGUE),
    cast(27, ROGUE, BOSS, S.shank),
    cast(28, ROGUE, BOSS, S.deathMark, FINISHER(5)),
    swing(29, ROGUE, BOSS, 210),
    cast(37.5, ROGUE, BOSS, S.shank),
    swing(39, BOSS, ROGUE, 900),
    died(40, ROGUE),
    encounterEnd(50, 10, false),
  ],
  // Alive for exactly 40 s, so `possible` sits on a cooldown multiple. The second Ghostly Strike
  // and the third Shank come back late.
  'no-death': [
    header(0),
    encounterStart(10),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, MAGE),
    cast(11, ROGUE, BOSS, S.deathMark, FINISHER(4)),
    cast(11.5, ROGUE, BOSS, S.ghostlyStrike),
    cast(12, ROGUE, BOSS, S.shank),
    swing(12.4, ROGUE, BOSS, 180),
    cast(16, ROGUE, BOSS, S.rupture, FINISHER(5)),
    cast(21.5, ROGUE, BOSS, S.deathMark, FINISHER(5)),
    cast(22, ROGUE, BOSS, S.shank),
    swing(23, ROGUE, BOSS, 175),
    swing(25, BOSS, ROGUE, 300),
    cast(32.5, ROGUE, BOSS, S.ghostlyStrike),
    cast(33.1, ROGUE, BOSS, S.deathMark, FINISHER(4)),
    cast(36.6, ROGUE, BOSS, S.shank),
    cast(40, ROGUE, BOSS, S.rupture, FINISHER(4)),
    swing(41, ROGUE, BOSS, 185),
    encounterEnd(50, 10, true),
  ],
  // A creature hit lands 1 s before the pull; the death 3 s in must not show it. A Snowdrift
  // (avoidable) hit sits in the recap.
  'early-death': [
    header(0),
    damage(9, BOSS, ROGUE, S.frostBreath, 400),
    encounterStart(10),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, MAGE),
    cast(10.5, ROGUE, BOSS, S.garrote),
    swing(10.8, ROGUE, BOSS, 150),
    swing(11, BOSS, ROGUE, 600),
    damage(12, BOSS, ROGUE, S.snowdrift, 200),
    damage(12.5, BOSS, ROGUE, S.frostBreath, 800),
    died(13, ROGUE),
    encounterEnd(30, 10, false),
  ],
  // CP carried in from a pre-pull Premeditation, an energize past the cap, one finisher whose
  // powerCost disagrees with the rebuild, a Death Mark wait with a Rupture inside it, and a
  // death that resets CP.
  'cp-carry': [
    header(0),
    energize(5, ROGUE, S.premeditation, 2, 0, 4),
    encounterStart(10),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, MAGE),
    cast(11, ROGUE, BOSS, S.rupture, FINISHER(2)),
    cast(12, ROGUE, BOSS, S.hemorrhage),
    energize(12, ROGUE, S.hemorrhage, 1, 0, 4),
    swing(12.5, ROGUE, BOSS, 170),
    energize(13, ROGUE, S.bootKnife, 2, 0, 4),
    energize(14, ROGUE, S.initiative, 2, 0, 4),
    cast(15, ROGUE, BOSS, S.deathMark, FINISHER(5)),
    cast(16, ROGUE, BOSS, S.hemorrhage),
    energize(16, ROGUE, S.hemorrhage, 1, 0, 4),
    energize(17, ROGUE, S.bootKnife, 2, 0, 4),
    energize(18, ROGUE, S.initiative, 3, 1, 4),
    cast(20, ROGUE, BOSS, S.rupture, FINISHER(4)),
    energize(22, ROGUE, S.hemorrhage, 1, 0, 4),
    energize(24, ROGUE, S.bootKnife, 2, 0, 4),
    cast(26, ROGUE, BOSS, S.shank),
    cast(27, ROGUE, BOSS, S.rupture, FINISHER(3)),
    cast(28, ROGUE, BOSS, S.deathMark, FINISHER(0)),
    swing(29, ROGUE, BOSS, 165),
    energize(30, ROGUE, S.bootKnife, 2, 0, 4),
    died(32, ROGUE),
    res(36, MAGE, ROGUE),
    cast(38, ROGUE, BOSS, S.hemorrhage),
    energize(38, ROGUE, S.hemorrhage, 1, 0, 4),
    cast(40, ROGUE, BOSS, S.rupture, FINISHER(1)),
    cast(41, ROGUE, BOSS, S.deathMark, FINISHER(0)),
    encounterEnd(50, 10, true),
  ],
  // Three Death Mark waits: one that reaches 4 CP 3 s into its 6 s, one that reaches 4 CP and
  // then spends it on a Rupture, and one held at 4–5 CP from ready to cast.
  'dm-ready-cp': [
    header(0),
    encounterStart(10),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, MAGE),
    cast(11, ROGUE, BOSS, S.deathMark, FINISHER(0)),
    swing(12, ROGUE, BOSS, 150),
    energize(15, ROGUE, S.bootKnife, 2, 0, 4),
    energize(24, ROGUE, S.initiative, 2, 0, 4),
    cast(27, ROGUE, BOSS, S.deathMark, FINISHER(4)),
    energize(30, ROGUE, S.bootKnife, 2, 0, 4),
    energize(38, ROGUE, S.initiative, 2, 0, 4),
    cast(40, ROGUE, BOSS, S.rupture, FINISHER(4)),
    cast(43, ROGUE, BOSS, S.deathMark, FINISHER(0)),
    energize(45, ROGUE, S.bootKnife, 2, 0, 4),
    energize(47, ROGUE, S.initiative, 2, 0, 4),
    energize(49, ROGUE, S.hemorrhage, 1, 0, 4),
    cast(56, ROGUE, BOSS, S.deathMark, FINISHER(5)),
    swing(57, ROGUE, BOSS, 160),
    encounterEnd(60, 10, true),
  ],
  // No Deadly Poison events at all.
  'deadly-never': [
    header(0),
    encounterStart(10),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, MAGE),
    cast(11, ROGUE, BOSS, S.garrote),
    aura(11, 'SPELL_AURA_APPLIED', ROGUE, BOSS, S.garrote),
    swing(12, ROGUE, BOSS, 150),
    cast(14, ROGUE, BOSS, S.deathMark, FINISHER(4)),
    aura(14, 'SPELL_AURA_APPLIED', ROGUE, BOSS, S.deathMark),
    aura(20, 'SPELL_AURA_REMOVED', ROGUE, BOSS, S.deathMark),
    swing(21, ROGUE, BOSS, 160),
    encounterEnd(40, 10, true),
  ],
  // Deadly stacks to 5, drops once while swinging steadily (in_melee) and once after a 6 s swing
  // gap (movement). A Death Mark is cast with Garrote and Rupture up and Hemorrhage down.
  'deadly-drops': chrono([
    header(0),
    encounterStart(10),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, MAGE),
    ...[11, 12.5, 14, 15.5, 17, 18.5, 20, 21.5, 23, 24.5, 26, 27.5, 29].map((t) => swing(t, ROGUE, BOSS, 150)),
    swingMissed(19.2, ROGUE, BOSS),
    ...[37, 38.5, 40, 41.5, 43].map((t) => swing(t, ROGUE, BOSS, 155)),
    cast(11, ROGUE, BOSS, S.garrote),
    aura(11, 'SPELL_AURA_APPLIED', ROGUE, BOSS, S.garrote),
    cast(13, ROGUE, BOSS, S.rupture, FINISHER(2)),
    aura(13, 'SPELL_AURA_APPLIED', ROGUE, BOSS, S.rupture),
    aura(12, 'SPELL_AURA_APPLIED', ROGUE, BOSS, S.deadly),
    ...[2, 3, 4, 5].map((n, i) => aura(13.5 + 1.5 * i, 'SPELL_AURA_APPLIED_DOSE', ROGUE, BOSS, S.deadly, n)),
    cast(20, ROGUE, BOSS, S.deathMark, FINISHER(4)),
    aura(20, 'SPELL_AURA_APPLIED', ROGUE, BOSS, S.deathMark),
    aura(26, 'SPELL_AURA_REMOVED', ROGUE, BOSS, S.deathMark),
    cast(21, ROGUE, BOSS, S.hemorrhage),
    aura(21, 'SPELL_AURA_APPLIED', ROGUE, BOSS, S.hemorrhage),
    aura(27, 'SPELL_AURA_REMOVED', ROGUE, BOSS, S.hemorrhage),
    aura(24, 'SPELL_AURA_REMOVED', ROGUE, BOSS, S.deadly),
    aura(25, 'SPELL_AURA_APPLIED', ROGUE, BOSS, S.deadly),
    ...[2, 3, 4, 5].map((n, i) => aura(26.5 + 1.5 * i, 'SPELL_AURA_APPLIED_DOSE', ROGUE, BOSS, S.deadly, n)),
    aura(35, 'SPELL_AURA_REMOVED', ROGUE, BOSS, S.deadly),
    aura(38, 'SPELL_AURA_APPLIED', ROGUE, BOSS, S.deadly),
    aura(40, 'SPELL_AURA_APPLIED_DOSE', ROGUE, BOSS, S.deadly, 2),
    aura(45, 'SPELL_AURA_REMOVED', ROGUE, BOSS, S.garrote),
    encounterEnd(50, 10, true),
  ]),
  // The hunter outranks the rogue only with the pet's damage folded in. The rogue takes two
  // Snowdrift hits, the hunter one and the mage none; Rime Slam is tagged tank and never counts.
  'pet-and-avoidable': chrono([
    header(0),
    encounterStart(10),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, HUNTER),
    combatant(10, MAGE),
    cast(11, ROGUE, BOSS, S.garrote),
    damage(12, ROGUE, BOSS, S.garrote, 800, 'SPELL_PERIODIC_DAMAGE'),
    swing(12.5, ROGUE, BOSS, 1000),
    cast(13, ROGUE, BOSS, S.hemorrhage),
    damage(13, ROGUE, BOSS, S.hemorrhage, 1200),
    cast(11.5, HUNTER, BOSS, S.autoShot),
    damage(11.5, HUNTER, BOSS, S.autoShot, 2000, 'RANGE_DAMAGE'),
    swing(12, PET, BOSS, 900, { owner: HUNTER }),
    swing(14, PET, BOSS, 600, { owner: HUNTER }),
    damage(13.5, MAGE, BOSS, S.fireball, 1000),
    damage(15, BOSS, ROGUE, S.snowdrift, 300),
    damage(16, BOSS, ROGUE, S.snowdrift, 150, 'SPELL_PERIODIC_DAMAGE'),
    damage(15.5, BOSS, HUNTER, S.snowdrift, 300),
    damage(17, BOSS, ROGUE, S.rimeSlam, 2500),
    damage(17.5, BOSS, MAGE, S.rimeSlam, 2500),
    encounterEnd(40, 10, true),
  ]),
  // The druid takes the first Rime Slam, so it is the tank. The mage's hit comes after the druid
  // died, so the mage is not a tank. The rogue's hits fall before the druid's death, after it and
  // after its res; in pull 2 nobody else is hit, so no tank is known.
  'tank-hits': [
    header(0),
    encounterStart(10),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, DRUID),
    combatant(10, MAGE),
    swing(11, ROGUE, BOSS, 150),
    damage(12, BOSS, DRUID, S.rimeSlam, 2500),
    damage(13, BOSS, ROGUE, S.rimeSlam, 2500),
    died(14, DRUID),
    damage(15, BOSS, MAGE, S.rimeSlam, 2500),
    damage(16, BOSS, ROGUE, S.rimeSlam, 2500),
    res(18, MAGE, DRUID),
    damage(20, BOSS, ROGUE, S.rimeSlam, 2500),
    swing(21, ROGUE, BOSS, 160),
    encounterEnd(30, 10, false),
    encounterStart(40),
    combatant(40, ROGUE, SUBTLETY),
    combatant(40, DRUID),
    combatant(40, MAGE),
    swing(41, ROGUE, BOSS, 150),
    damage(42, BOSS, ROGUE, S.rimeSlam, 2500, 'SPELL_PERIODIC_DAMAGE'),
    encounterEnd(50, 40, true),
  ],
  // Three casts in a row at full energy, Thistle Tea over-energizing (the total over is 52.5, so
  // energy_wasted rounds half to even), and CP energizes past the cap.
  resources: [
    header(0),
    encounterStart(10),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, MAGE),
    cast(11, ROGUE, BOSS, S.garrote, { cur: '100' }),
    cast(12, ROGUE, BOSS, S.hemorrhage, { cur: '100' }),
    energize(12, ROGUE, S.hemorrhage, 1, 0, 4),
    cast(12.5, ROGUE, BOSS, S.shank, { cur: '100' }),
    cast(13.5, ROGUE, BOSS, S.hemorrhage, { cur: '70' }),
    energize(13.5, ROGUE, S.hemorrhage, 1, 0, 4),
    cast(15, ROGUE, BOSS, S.thistleTea, { cur: '40' }),
    energize(15, ROGUE, S.restoreEnergy, 100, 40, 3),
    cast(16, ROGUE, BOSS, S.hemorrhage, { cur: '100' }),
    energize(16, ROGUE, S.hemorrhage, 1, 0, 4),
    energize(17, ROGUE, S.bootKnife, 2, 0, 4),
    energize(18, ROGUE, S.initiative, 2, 1, 4),
    energize(18.5, ROGUE, S.shank, 25, 12.5, 3),
    energize(19, ROGUE, S.hemorrhage, 1, 1, 4),
    cast(20, ROGUE, BOSS, S.deathMark, { ...FINISHER(5), cur: '75|0' }),
    swing(21, ROGUE, BOSS, 170, { cur: '85' }),
    encounterEnd(40, 10, true),
  ],
  // No unit is named like the encounter: Testbob took the most damage, so it is the boss.
  council: [
    header(0),
    encounterStart(10, COUNCIL),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, MAGE),
    damage(10.5, MAGE, ANN, S.fireball, 900),
    cast(11, ROGUE, BOB, S.garrote),
    aura(11, 'SPELL_AURA_APPLIED', ROGUE, BOB, S.garrote),
    swing(12, ROGUE, BOB, 200),
    damage(13, MAGE, BOB, S.fireball, 800),
    swing(14, ROGUE, BOB, 200),
    aura(29, 'SPELL_AURA_REMOVED', ROGUE, BOB, S.garrote),
    encounterEnd(40, 10, true, COUNCIL),
  ],
  // Garrote overlaps on both bosses (1-15 and 10-25 s: up 24 s, not 29). Khalith dies at 28 s with
  // Hemorrhage and Deadly on it and no REMOVED. Deadly drops off Arrax at 30 s for 2 s, after 12 s of swings on Khalith only.
  'two-bosses': [
    header(0),
    encounterStart(10, KHALITH_ENC),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, MAGE),
    cast(11, ROGUE, KHALITH, S.garrote),
    aura(11, 'SPELL_AURA_APPLIED', ROGUE, KHALITH, S.garrote),
    swing(12, ROGUE, KHALITH, 200),
    aura(12, 'SPELL_AURA_APPLIED', ROGUE, KHALITH, S.deadly),
    aura(13, 'SPELL_AURA_APPLIED_DOSE', ROGUE, KHALITH, S.deadly, 5),
    damage(13, MAGE, ARRAX, S.fireball, 800),
    cast(16, ROGUE, KHALITH, S.hemorrhage),
    aura(16, 'SPELL_AURA_APPLIED', ROGUE, KHALITH, S.hemorrhage),
    cast(20, ROGUE, ARRAX, S.garrote),
    aura(20, 'SPELL_AURA_APPLIED', ROGUE, ARRAX, S.garrote),
    swing(21, ROGUE, ARRAX, 300),
    aura(21, 'SPELL_AURA_APPLIED', ROGUE, ARRAX, S.deadly),
    aura(25, 'SPELL_AURA_REMOVED', ROGUE, KHALITH, S.garrote),
    aura(35, 'SPELL_AURA_REMOVED', ROGUE, ARRAX, S.garrote),
    ...[29, 32, 35, 37].map((t) => swingMissed(t, ROGUE, KHALITH)),
    died(38, KHALITH),
    aura(40, 'SPELL_AURA_REMOVED', ROGUE, ARRAX, S.deadly),
    aura(42, 'SPELL_AURA_APPLIED', ROGUE, ARRAX, S.deadly),
    died(50, ARRAX),
    encounterEnd(50, 10, true, KHALITH_ENC),
  ],
  // A ground effect has no source unit (plan 011 D9); it still counts as a hit and in the recap, as
  // does a vehicle's swing.
  'ground-effect': [
    header(0),
    encounterStart(10, AMETHRAX_ENC),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, MAGE),
    combatant(10, DRUID),
    swing(12, ROGUE, AMETHRAX, 200),
    damage(15, NOBODY, ROGUE, S.unstableAmethyst, 700),
    damage(15, NOBODY, MAGE, S.unstableAmethyst, 700),
    damage(24, NOBODY, ROGUE, S.unstableAmethyst, 710),
    damage(26, NOBODY, ROGUE, S.unstableAmethyst, 720, 'SPELL_PERIODIC_DAMAGE'),
    swing(27, VEHICLE, ROGUE, 300),
    died(28, ROGUE),
    encounterEnd(40, 10, false, AMETHRAX_ENC),
  ],
  // Add time (plan 011 D3) is 16-22 s and 34-40 s of the pull: 28 s of 40 on the boss. Death Mark is
  // ready at 14 s and cast at 26 s, so 6 s of the wait are on the boss. Testrumbler is not a listed
  // add, so its hits neither close the first window nor open one. Crippling only, no Deadly.
  'add-swap': [
    header(0),
    encounterStart(10, TANGLECLAW_ENC),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, MAGE),
    cast(11, ROGUE, TANGLECLAW, S.garrote, { cur: '50' }),
    aura(11, 'SPELL_AURA_APPLIED', ROGUE, TANGLECLAW, S.garrote),
    aura(12, 'SPELL_AURA_APPLIED', ROGUE, TANGLECLAW, S.crippling),
    energize(12, ROGUE, S.premeditation, 5, 0, 4),
    cast(14, ROGUE, TANGLECLAW, S.deathMark, FINISHER(5)),
    energize(20, ROGUE, S.initiative, 5, 0, 4),
    swing(25, ROGUE, TANGLECLAW, 200),
    swingMissed(26, ROGUE, FIRE_TOTEM),
    cast(28, ROGUE, FIRE_TOTEM, S.shank),
    cast(29, ROGUE, FIRE_TOTEM, S.hemorrhage),
    swing(30, ROGUE, UNLISTED_ADD, 200),
    swing(32, ROGUE, TANGLECLAW, 200),
    cast(33, ROGUE, TANGLECLAW, S.shank, { cur: '60' }),
    swing(34, ROGUE, UNLISTED_ADD, 200, { cur: '40' }),
    cast(36, ROGUE, TANGLECLAW, S.deathMark, FINISHER(5, 60)),
    swing(44, ROGUE, WIND_TOTEM, 200, { cur: '40' }),
    aura(48, 'SPELL_AURA_REMOVED', ROGUE, TANGLECLAW, S.garrote),
    encounterEnd(50, 10, true, TANGLECLAW_ENC),
  ],
  // The guide's names tag Test Pool (3 avoidable hits on the player) and Test Slam (the druid tanks,
  // then the player is hit once). The hits by the listed Test Pool ID at 14 s are not avoidable.
  'guide-tags': [
    header(0),
    encounterStart(10, GUIDE_ENC),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, MAGE),
    combatant(10, DRUID),
    swing(12, ROGUE, GUIDE_BOSS, 200),
    damage(13, GUIDE_BOSS, DRUID, S.testSlam, 900),
    damage(14, GUIDE_BOSS, ROGUE, S.testPoolListed, 100),
    damage(14, GUIDE_BOSS, MAGE, S.testPoolListed, 100),
    damage(15, GUIDE_BOSS, ROGUE, S.testPool, 700),
    damage(15, GUIDE_BOSS, MAGE, S.testPool, 700),
    damage(24, NOBODY, ROGUE, S.testPool, 710),
    damage(25, GUIDE_BOSS, ROGUE, S.testSlam, 800),
    damage(26, NOBODY, ROGUE, S.testPool, 720, 'SPELL_PERIODIC_DAMAGE'),
    died(28, ROGUE),
    encounterEnd(40, 10, false, GUIDE_ENC),
  ],
  // Test Surge, put on the rogue by the mage, makes every cast free from 10 to 30 s of the pull. Energy is full
  // from 9 to 30.5 s: 1.5 s of it outside the aura, 7.5 % of the 20 s in which abilities cost energy.
  'free-casts': [
    header(0),
    encounterStart(10, GUIDE_ENC),
    combatant(10, ROGUE, SUBTLETY),
    combatant(10, MAGE),
    cast(12, ROGUE, GUIDE_BOSS, S.hemorrhage, { cur: '80', cost: '35' }),
    cast(19, ROGUE, GUIDE_BOSS, S.garrote),
    aura(20, 'SPELL_AURA_APPLIED', MAGE, ROGUE, S.testSurge),
    ...[21, 25, 29, 33, 37].map((t) => cast(t, ROGUE, GUIDE_BOSS, S.hemorrhage)),
    aura(23, 'SPELL_AURA_APPLIED_DOSE', MAGE, ROGUE, S.testSurge, 2),
    aura(40, 'SPELL_AURA_REMOVED', MAGE, ROGUE, S.testSurge),
    swing(40.5, ROGUE, GUIDE_BOSS, 200),
    cast(42, ROGUE, GUIDE_BOSS, S.hemorrhage, { cur: '70', cost: '35' }),
    encounterEnd(50, 10, true, GUIDE_ENC),
  ],
}

const SHAMAN = ENHANCEMENT.player
// Made up, most points in Restoration.
const RESTORATION: [node: number, rank: number][] = [[104724, 5], [104730, 5], [104740, 3], [104757, 2]]
const SH = {
  stormstrike: { id: 17364, name: 'Stormstrike' },
  earthShock: { id: 10414, name: 'Earth Shock' },
  flameShock: { id: 10448, name: 'Flame Shock' },
  fireNova: { id: 408345, name: 'Fire Nova' },
  lightningBolt: { id: 15208, name: 'Lightning Bolt' },
  chainHeal: { id: 10623, name: 'Chain Heal' },
  strengthTotem: { id: 10442, name: 'Strength of Earth Totem' },
  manaTotem: { id: 10497, name: 'Mana Spring Totem' },
  windfuryTotem: { id: 10614, name: 'Windfury Totem' },
  magmaTotem: { id: 10587, name: 'Magma Totem' },
  recall: { id: 1000005, name: 'Totemic Recall' },
  maelstromReady: { id: 408501, name: 'Maelstrom Ready!' },
  lightningShield: { id: 10432, name: 'Lightning Shield' },
  improvedStormstrike: { id: 1238931, name: 'Improved Stormstrike' },
} satisfies Record<string, Spell>
const TOTEM: Unit = { guid: 'Creature-0-1-3052-1-20-0000000016', name: 'Testtotem' }
const MANA = (cur: number, cost = 0) => ({ types: '0', cur: String(cur), max: '5000', cost: String(cost) })

// Testshaman's logs, reviewed as Enhancement.
const enhancementScenarios: Record<string, string[]> = {
  // Before the pull: Strength of Earth is recalled, Windfury is dropped twice and Mana Spring once, and
  // Lightning Shield goes up. Improved Stormstrike was up when the log began: a refresh comes first.
  // In the pull: a death between two Stormstrikes, a spent and an open Maelstrom, a Magma Totem, a swap to
  // a Fire Totem with an Earth Shock on it, mana down to 4%, and no Windfury proc.
  edges: [
    header(0),
    summon(1, SHAMAN, TOTEM, SH.strengthTotem),
    aura(2, 'SPELL_AURA_APPLIED', SHAMAN, SHAMAN, SH.lightningShield),
    cast(3, SHAMAN, NOBODY, SH.recall, MANA(4900)),
    summon(4, SHAMAN, TOTEM, SH.windfuryTotem),
    summon(5, SHAMAN, TOTEM, SH.manaTotem),
    summon(6, SHAMAN, TOTEM, SH.windfuryTotem),
    aura(7, 'SPELL_AURA_REFRESH', SHAMAN, SHAMAN, SH.improvedStormstrike),
    encounterStart(10, TANGLECLAW_ENC),
    combatant(10, SHAMAN, ENHANCEMENT.talents),
    combatant(10, DRUID),
    cast(11, SHAMAN, TANGLECLAW, SH.stormstrike, MANA(4800, 300)),
    summon(12, SHAMAN, TOTEM, SH.magmaTotem),
    cast(13, SHAMAN, TANGLECLAW, SH.flameShock, MANA(4500, 400)),
    aura(13, 'SPELL_AURA_APPLIED', SHAMAN, TANGLECLAW, SH.flameShock),
    swing(14, SHAMAN, TANGLECLAW, 300, MANA(4100)),
    died(16, SHAMAN),
    aura(16, 'SPELL_AURA_REMOVED', SHAMAN, SHAMAN, SH.improvedStormstrike),
    res(22, DRUID, SHAMAN),
    cast(24, SHAMAN, TANGLECLAW, SH.stormstrike, MANA(2500, 300)),
    aura(26, 'SPELL_AURA_APPLIED', SHAMAN, SHAMAN, SH.maelstromReady),
    cast(28, SHAMAN, TANGLECLAW, SH.lightningBolt, MANA(2200, 200)),
    aura(28.2, 'SPELL_AURA_REMOVED', SHAMAN, SHAMAN, SH.maelstromReady),
    cast(30, SHAMAN, TANGLECLAW, SH.fireNova, MANA(1800, 200)),
    aura(33, 'SPELL_AURA_REMOVED', SHAMAN, TANGLECLAW, SH.flameShock),
    cast(35, SHAMAN, TANGLECLAW, SH.stormstrike, MANA(1300, 300)),
    swing(41, SHAMAN, FIRE_TOTEM, 200, MANA(1100)),
    cast(42, SHAMAN, FIRE_TOTEM, SH.earthShock, MANA(1000, 300)),
    swing(45, SHAMAN, TANGLECLAW, 300, MANA(700)),
    aura(50, 'SPELL_AURA_REMOVED', SHAMAN, SHAMAN, SH.lightningShield),
    aura(52, 'SPELL_AURA_APPLIED', SHAMAN, SHAMAN, SH.maelstromReady),
    swing(56, SHAMAN, TANGLECLAW, 300, MANA(200)),
    encounterEnd(60, 10, false, TANGLECLAW_ENC),
  ],
  // The same boss in two builds: Enhancement, then Restoration. Snowdrift hits in both, and the second
  // pull's Stormstrikes must not bring the Enhancement keys back.
  'other-build': [
    header(0),
    encounterStart(10),
    combatant(10, SHAMAN, ENHANCEMENT.talents),
    combatant(10, MAGE),
    cast(11, SHAMAN, BOSS, SH.stormstrike, MANA(4800, 300)),
    swing(12, SHAMAN, BOSS, 300, MANA(4500)),
    damage(13, SHAMAN, BOSS, { id: 10610, name: 'Windfury Totem' }, 250),
    spellMissed(18, MAGE, BOSS, { id: 10610, name: 'Windfury Totem' }, 'MISS'),
    damage(19, BOSS, SHAMAN, S.snowdrift, 300),
    cast(21, SHAMAN, BOSS, SH.stormstrike, MANA(4400, 300)),
    encounterEnd(40, 10, false),
    encounterStart(100),
    combatant(100, SHAMAN, RESTORATION),
    combatant(100, MAGE),
    cast(101, SHAMAN, BOSS, SH.stormstrike, MANA(4800, 300)),
    swing(102, SHAMAN, BOSS, 200, MANA(4500)),
    cast(105, SHAMAN, MAGE, SH.chainHeal, MANA(4500, 400)),
    damage(107, BOSS, SHAMAN, S.snowdrift, 300),
    damage(108, BOSS, SHAMAN, S.snowdrift, 300),
    cast(112, SHAMAN, BOSS, SH.stormstrike, MANA(4000, 300)),
    encounterEnd(130, 100, true),
  ],
}

const BM = BEAST_MASTERY.player
// Made up, most points in Marksmanship.
const MARKSMANSHIP: [node: number, rank: number][] = [[104960, 2], [105002, 5], [105007, 5], [105013, 3]]
const CAT: Unit = { guid: 'Pet-0-1-3052-1-21-0000000017', name: 'Testcat' }
const HAWK: Unit = { guid: 'Creature-0-1-3052-1-22-0000000018', name: 'Hawk' }
const H = {
  aimedTop: { id: 20904, name: 'Aimed Shot' },
  aimedLow: { id: 19434, name: 'Aimed Shot' },
  arcaneShot: { id: 14287, name: 'Arcane Shot' },
  aspect: { id: 14322, name: 'Aspect of the Hawk' },
  bestialWrath: { id: 19574, name: 'Bestial Wrath' },
  callPet: { id: 883, name: 'Call Pet' },
  dismissPet: { id: 2641, name: 'Dismiss Pet' },
  hawk: { id: 1293527, name: 'Summon Hawk' },
  hawkArrives: { id: 1293248, name: 'Summon Hawk' },
  mark: { id: 14325, name: "Hunter's Mark" },
  rapidFire: { id: 3045, name: 'Rapid Fire' },
  restoreMana: { id: 17531, name: 'Restore Mana' },
  revivePet: { id: 982, name: 'Revive Pet' },
  sting: { id: 13555, name: 'Serpent Sting' },
  trueshot: { id: 20906, name: 'Trueshot Aura' },
} satisfies Record<string, Spell>
const autoShot = (at: number, mana: number) => [cast(at, BM, BOSS, S.autoShot, MANA(mana)), damage(at + 0.3, BM, BOSS, S.autoShot, 400, 'RANGE_DAMAGE')]
const petSwing = (at: number, unit = CAT) => swing(at, unit, BOSS, 80, { types: '2', owner: BM })

// The hunter's logs, reviewed as Beast Mastery.
const beastMasteryScenarios: Record<string, string[]> = {
  // Before the pull, which starts at 100: Trueshot Aura was up when the log began (only a refresh shows it), and
  // Bestial Wrath is cast at 3, so it is ready again at 23 s, without the mana for it until the potion at 41 s.
  // In the pull: a 6 s Auto Shot gap at 7 s; the cat killed at 16 s, back at 24 s, idle for 5.5 s, and dismissed at 50 s;
  // a feign from 30 to 35 s, a death at 60 s, a res, and a feign from 80 s to the end; the mage's Hunter's Mark.
  edges: chrono([
    header(0),
    aura(1, 'SPELL_AURA_REFRESH', BM, BM, H.trueshot),
    aura(2, 'SPELL_AURA_APPLIED', BM, BM, H.aspect),
    cast(3, BM, BM, H.bestialWrath, MANA(5000, 206)),
    summon(4, BM, CAT, H.callPet),
    aura(95, 'SPELL_AURA_APPLIED', MAGE, BOSS, H.mark),
    encounterStart(100),
    combatant(100, BM, BEAST_MASTERY.talents),
    combatant(100, MAGE),
    combatant(100, DRUID),
    ...[101, 104, 107, 113, 116, 119].flatMap((t) => autoShot(t, 1500)),
    cast(102, BM, BOSS, H.sting, MANA(2400, 230)),
    aura(102, 'SPELL_AURA_APPLIED', BM, BOSS, H.sting),
    cast(103, BM, BOSS, H.hawk, MANA(2170, 189)),
    summon(103.5, BM, HAWK, H.hawkArrives),
    ...[104, 106, 108].map((t) => petSwing(t, HAWK)),
    cast(104, BM, BM, H.rapidFire, MANA(1980, 100)),
    cast(106, BM, BOSS, H.aimedTop, MANA(1880, 310)),
    cast(111, BM, BOSS, H.arcaneShot, MANA(1500, 189)),
    ...[101, 103, 105, 107, 109, 111, 113, 115].map((t) => petSwing(t)),
    swing(115, BOSS, CAT, 600),
    damage(116, BOSS, CAT, S.frostBreath, 900),
    died(116, CAT),
    aura(117, 'SPELL_AURA_REMOVED', BM, BOSS, H.sting),
    ...[122, 125, 128].flatMap((t) => autoShot(t, 150)),
    summon(124, BM, CAT, H.revivePet),
    ...[129.5, 133, 136, 139, 142, 145, 148].map((t) => petSwing(t)),
    died(130, BM, true),
    ...[135, 138].flatMap((t) => autoShot(t, 180)),
    cast(139, BM, BOSS, H.aimedLow, MANA(190, 75)),
    aura(140, 'SPELL_AURA_REMOVED', MAGE, BOSS, H.mark),
    cast(141, BM, BM, H.restoreMana, MANA(1600)),
    ...[142, 145, 148, 151, 154, 157].flatMap((t) => autoShot(t, 1600)),
    cast(146, BM, BM, H.bestialWrath, MANA(1600, 206)),
    cast(150, BM, BM, H.dismissPet, MANA(1400)),
    aura(155, 'SPELL_AURA_REMOVED', BM, BM, H.aspect),
    swing(159.5, BOSS, BM, 2000),
    died(160, BM),
    res(166, DRUID, BM),
    ...[168, 171, 174, 177].flatMap((t) => autoShot(t, 900)),
    died(180, BM, true),
    encounterEnd(200, 100, false),
  ]),
  // The same boss in two builds: Beast Mastery, then Marksmanship. Snowdrift hits in both, and the second pull's
  // Bestial Wrath must not bring the Beast Mastery keys back.
  'other-build': chrono([
    header(0),
    encounterStart(10),
    combatant(10, BM, BEAST_MASTERY.talents),
    combatant(10, MAGE),
    ...[11, 14, 17, 20, 23, 26, 29, 32, 35, 38].flatMap((t) => autoShot(t, 3000)),
    ...[12, 15, 18, 21, 24, 27, 30, 33, 36, 39].map((t) => petSwing(t)),
    cast(12, BM, BM, H.bestialWrath, MANA(3200, 206)),
    damage(19, BOSS, BM, S.snowdrift, 300),
    encounterEnd(40, 10, false),
    encounterStart(200),
    combatant(200, BM, MARKSMANSHIP),
    combatant(200, MAGE),
    ...[201, 204, 207, 210].flatMap((t) => autoShot(t, 3000)),
    petSwing(202),
    cast(203, BM, BM, H.bestialWrath, MANA(3200, 206)),
    damage(207, BOSS, BM, S.snowdrift, 300),
    damage(208, BOSS, BM, S.snowdrift, 300),
    encounterEnd(230, 200, true),
  ]),
}

// The file name is the LogError code the log must raise.
const errors: Record<string, string[]> = {
  'advanced-logging-off': [
    header(0, 0),
    encounterStart(10),
    combatant(10, ROGUE, SUBTLETY),
    cast(11, ROGUE, BOSS, S.garrote),
    encounterEnd(40, 10, true),
  ],
}

const write = (path: string, lines: string[]) => writeFileSync(path, lines.join('\n') + '\n')

mkdirSync('test-logs/errors', { recursive: true })
for (const [name, lines] of Object.entries(scenarios)) write(`test-logs/${name}.txt`, lines)
mkdirSync('test-logs/enhancement', { recursive: true })
for (const [name, lines] of Object.entries(enhancementScenarios)) write(`test-logs/enhancement/${name}.txt`, lines)
mkdirSync('test-logs/beast-mastery', { recursive: true })
for (const [name, lines] of Object.entries(beastMasteryScenarios)) write(`test-logs/beast-mastery/${name}.txt`, lines)
for (const [code, lines] of Object.entries(errors)) write(`test-logs/errors/${code}.txt`, lines)

// WoWSims logs (plan 008 D5), by file name in test-logs/sim/. Enhancement's and Beast Mastery's go to
// their own folders: every log directly in test-logs/ is read as Deep Sub (plan 013 D4).
const sims: Record<string, { profile: SimProfile; out: string }> = {
  'bm-baseline.csv': { profile: BEAST_MASTERY, out: 'test-logs/beast-mastery/sim-beast-mastery.txt' },
  'deep-sub-baseline.csv': { profile: DEEP_SUB, out: 'test-logs/sim-deep-sub.txt' },
  'enhancement-baseline.csv': { profile: ENHANCEMENT, out: 'test-logs/enhancement/sim-enhancement.txt' },
}
for (const f of readdirSync('test-logs/sim').filter((f) => f.endsWith('.csv'))) {
  if (!sims[f]) throw new Error(`test-logs/sim/${f} has no profile in make-test-logs.ts`)
  writeFileSync(sims[f].out, convertSim(readFileSync(`test-logs/sim/${f}`, 'utf8'), sims[f].profile))
}
const written = [scenarios, enhancementScenarios, beastMasteryScenarios].reduce((sum, s) => sum + Object.keys(s).length, 0)
console.log(`wrote ${written} logs, ${Object.keys(errors).length} error logs and ${Object.keys(sims).length} sim logs to test-logs/`)
