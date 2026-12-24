// The local cache of Warcraft Logs answers in fixtures/wcl/, and the login the scripts fetch with. Needs .env.local.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { kill, pointsSpent, WCL_HOST, WclError, type Client, type Kill } from '../src/wcl/api.ts'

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

// The path is printed, so it holds a hash of the name.
export const cachedKill = (code: string, fightID: number, player: string): Promise<Kill> =>
  cached(`kill-${code}-${fightID}-${createHash('sha256').update(player).digest('hex').slice(0, 8)}`, (client) =>
    kill(client, code, fightID, /^\d+$/.test(player) ? Number(player) : player))

/** What this run has spent, 0 if every answer was cached. */
export async function printPoints(): Promise<void> {
  const used = login && await login
  console.log(`${used ? +(await pointsSpent(used.client) - used.before).toFixed(2) : 0} points spent`)
}
