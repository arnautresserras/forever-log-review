// Fetches from Warcraft Logs into fixtures/wcl/, reading from there next time. Local only: it needs .env.local.
//   npm run wcl -- rankings <encounterId> [pages]
//   npm run wcl -- kill <code> <fightID> <player name or actor ID>
// SPEC is deep-sub (default), enhancement or beast-mastery. `--fresh` refetches. Never prints a player name, a secret or the token.
import { WclError } from '../src/wcl/api.ts'
import type { CompareRules } from '../src/wcl/compare.ts'
import { loadRules } from './rules.ts'
import { cachedKill, cachedRankings, printPoints } from './wcl-cache.ts'

// Enhancement's and Beast Mastery's stay here until their rules have `compare` (plan 016 T02, T03).
const WCL: Record<string, CompareRules['wcl']> = {
  'deep-sub': loadRules().spec.compare.wcl,
  enhancement: { class: 'Shaman', spec: 'Enhancement', raid_spells: [10610] },
  'beast-mastery': { class: 'Hunter', spec: 'BeastMastery', raid_spells: [14325] },
}

const args = process.argv.slice(2).filter((a) => a !== '--fresh')

function usage(): never {
  console.error('Usage: npm run wcl -- rankings <encounterId> [pages] | kill <code> <fightID> <player> [--fresh]')
  process.exit(2)
}

async function main() {
  const id = process.env.SPEC ?? 'deep-sub'
  if (!Object.hasOwn(WCL, id)) throw new Error(`Unknown SPEC '${id}'; known specs: ${Object.keys(WCL).join(', ')}`)
  const spec = { id, wcl: WCL[id] }
  const [command, ...rest] = args
  if (command === 'rankings') {
    const encounter = Number(rest[0])
    const pages = Number(rest[1] ?? 1)
    if (!Number.isInteger(encounter) || !Number.isInteger(pages) || pages < 1) usage()
    let entries = 0
    for (let page = 1; page <= pages; page++) {
      const answer = await cachedRankings(spec, encounter, page)
      entries += answer.rankings.length
      if (!answer.hasMorePages) break
    }
    console.log(`${entries} entries`)
  } else if (command === 'kill') {
    const [code, fight, player] = rest
    const fightID = Number(fight)
    if (!/^\w+$/.test(code ?? '') || !Number.isInteger(fightID) || !player) usage()
    const answer = await cachedKill(spec, code, fightID, player)
    console.log(`${answer.events.length} events, ${answer.raidEvents.length} raid events, ${answer.actors.length} actors, ${answer.abilities.length} abilities`)
  } else usage()

  await printPoints()
}

try {
  await main()
} catch (e) {
  console.error(e instanceof WclError ? `${e.code}: ${e.message}` : (e as Error).message)
  process.exit(1)
}
