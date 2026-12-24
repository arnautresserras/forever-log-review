// Fetches from Warcraft Logs into fixtures/wcl/, reading from there next time. Local only: it needs .env.local.
//   npm run wcl -- rankings <encounterId> [pages]
//   npm run wcl -- kill <code> <fightID> <player name or actor ID>
// `--fresh` refetches. Never prints a player name, a secret or the token.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { kill, pointsSpent, rankings, WCL_HOST, WclError, type Client } from '../src/wcl/api.ts'

const DIR = 'fixtures/wcl'
const args = process.argv.slice(2).filter((a) => a !== '--fresh')
const fresh = process.argv.includes('--fresh')

let login: Promise<{ client: Client; before: number }> | undefined

async function connect() {
  const { clientID, clientSecret } = process.env
  if (!clientID || !clientSecret) throw new Error('clientID and clientSecret must be set in .env.local')
  const res = await fetch(`${WCL_HOST}/oauth/token`, {
    method: 'POST',
    headers: { accept: 'application/json' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientID, client_secret: clientSecret }),
  }).catch(() => { throw new WclError('unavailable', 'Warcraft Logs is not answering') })
  if (!res.ok) {
    const code = res.status === 401 ? 'auth' : res.status === 429 ? 'limit' : 'unavailable'
    throw new WclError(code, `The login answered HTTP ${res.status}`)
  }
  const client: Client = { fetch, token: (await res.json()).access_token }
  return { client, before: await pointsSpent(client) }
}

async function cached<T>(name: string, get: (client: Client) => Promise<T>): Promise<T> {
  const path = `${DIR}/${name}.json`
  const hit = !fresh && existsSync(path)
  let value: T
  if (hit) value = JSON.parse(readFileSync(path, 'utf8'))
  else {
    login ??= connect()
    value = await get((await login).client)
    mkdirSync(DIR, { recursive: true })
    writeFileSync(path, JSON.stringify(value))
  }
  console.log(`${path} (${hit ? 'cached' : 'fetched'})`)
  return value
}

function usage(): never {
  console.error('Usage: npm run wcl -- rankings <encounterId> [pages] | kill <code> <fightID> <player> [--fresh]')
  process.exit(2)
}

async function main() {
  const [command, ...rest] = args
  if (command === 'rankings') {
    const encounter = Number(rest[0])
    const pages = Number(rest[1] ?? 1)
    if (!Number.isInteger(encounter) || !Number.isInteger(pages) || pages < 1) usage()
    let entries = 0
    for (let page = 1; page <= pages; page++) {
      const answer = await cached(`rankings-${encounter}-${page}`, (client) => rankings(client, encounter, page))
      entries += answer.rankings.length
      if (!answer.hasMorePages) break
    }
    console.log(`${entries} entries`)
  } else if (command === 'kill') {
    const [code, fight, player] = rest
    const fightID = Number(fight)
    if (!/^\w+$/.test(code ?? '') || !Number.isInteger(fightID) || !player) usage()
    // The path is printed, so it holds a hash of the name.
    const key = createHash('sha256').update(player).digest('hex').slice(0, 8)
    const answer = await cached(`kill-${code}-${fightID}-${key}`, (client) =>
      kill(client, code, fightID, /^\d+$/.test(player) ? Number(player) : player))
    console.log(`${answer.events.length} events, ${answer.actors.length} actors, ${answer.abilities.length} abilities`)
  } else usage()

  const used = login && await login
  console.log(`${used ? +(await pointsSpent(used.client) - used.before).toFixed(2) : 0} points spent`)
}

try {
  await main()
} catch (e) {
  console.error(e instanceof WclError ? `${e.code}: ${e.message}` : (e as Error).message)
  process.exit(1)
}
