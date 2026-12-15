// Writes the synthetic logs in test-logs/ (plan 003 D5). `npm run oracle` then writes their
// oracle output next to them; both are committed and compared in CI.
import { mkdirSync, writeFileSync } from 'node:fs'
import {
  cast, CHILLHOWL, combatant, damage, encounterEnd, encounterStart, header, swing, type Spell, type Unit,
} from './testlog.ts'

const ROGUE: Unit = { guid: 'Player-1-0000000A', name: 'Testrogue-Realm-EU' }
const MAGE: Unit = { guid: 'Player-1-0000000B', name: 'Testmage-Realm-EU' }
const BOSS: Unit = { guid: 'Creature-0-1-3052-1-1-0000000001', name: CHILLHOWL.name }

const S = {
  garrote: { id: 703, name: 'Garrote' },
  hemorrhage: { id: 16511, name: 'Hemorrhage' },
  deathMark: { id: 1000001, name: 'Death Mark' },
  fireball: { id: 133, name: 'Fireball' },
} satisfies Record<string, Spell>

const FINISHER = (cp: number, energy = 100) => ({ types: '3|4', cur: `${energy - 25}|0`, cost: `25|${cp}` })

const scenarios: Record<string, string[]> = {
  basic: [
    header(0),
    encounterStart(10),
    combatant(10, ROGUE),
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
}

// The file name is the LogError code the log must raise.
const errors: Record<string, string[]> = {
  'advanced-logging-off': [
    header(0, 0),
    encounterStart(10),
    combatant(10, ROGUE),
    cast(11, ROGUE, BOSS, S.garrote),
    encounterEnd(40, 10, true),
  ],
}

const write = (path: string, lines: string[]) => writeFileSync(path, lines.join('\n') + '\n')

mkdirSync('test-logs/errors', { recursive: true })
for (const [name, lines] of Object.entries(scenarios)) write(`test-logs/${name}.txt`, lines)
for (const [code, lines] of Object.entries(errors)) write(`test-logs/errors/${code}.txt`, lines)
console.log(`wrote ${Object.keys(scenarios).length} logs and ${Object.keys(errors).length} error logs to test-logs/`)
