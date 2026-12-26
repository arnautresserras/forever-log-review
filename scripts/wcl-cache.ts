// The local cache of Warcraft Logs answers in fixtures/wcl/, and the login the scripts fetch with. Needs .env.local.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { kill, pointsSpent, rankings, WCL_HOST, WclError, type Client, type Kill, type RankingsPage } from '../src/wcl/api.ts'
import type { CompareRules } from '../src/wcl/compare.ts'

const DIR = 'fixtures/wcl'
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

export async function cached<T>(name: string, get: (client: Client) => Promise<T>): Promise<T> {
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

/** A spec's ID, and what its rules say of Warcraft Logs. */
export interface CacheSpec { id: string; wcl: CompareRules['wcl'] }

// Deep Sub's names have no spec: they are those of the answers cached before there were others.
export const prefix = (spec: CacheSpec) => (spec.id === 'deep-sub' ? '' : `${spec.id}-`)

export const cachedRankings = (spec: CacheSpec, encounter: number, page: number): Promise<RankingsPage> =>
  cached(`rankings-${prefix(spec)}${encounter}-${page}`, (client) => rankings(client, spec.wcl, encounter, page))

// The path is printed, so it holds a hash of the name.
export async function cachedKill(spec: CacheSpec, code: string, fightID: number, player: string): Promise<Kill> {
  const { raid_spells } = spec.wcl
  const hash = createHash('sha256').update(player).digest('hex').slice(0, 8)
  const name = ['kill', `${prefix(spec)}${code}`, fightID, hash, ...raid_spells].join('-')
  const answer = await cached(name, (client) => kill(client, code, fightID, /^\d+$/.test(player) ? Number(player) : player, raid_spells))
  // A kill cached before plan 016 has none.
  return { ...answer, raidEvents: answer.raidEvents ?? [] }
}

/** What this run has spent, 0 if every answer was cached. */
export async function printPoints(): Promise<void> {
  const used = login && await login
  console.log(`${used ? +(await pointsSpent(used.client) - used.before).toFixed(2) : 0} points spent`)
}
