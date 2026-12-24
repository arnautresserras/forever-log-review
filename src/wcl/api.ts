// The Warcraft Logs queries. Runs in the browser and in Node, so it uses neither's own APIs.
// Measured facts about the API: docs/plans/015-m8-player-comparison/reference/wcl-api.md.
export const WCL_HOST = 'https://forever.warcraftlogs.com'

export type WclErrorCode = 'auth' | 'limit' | 'unavailable' | 'refused'

export class WclError extends Error {
  code: WclErrorCode
  constructor(code: WclErrorCode, message: string) {
    super(message)
    this.name = 'WclError'
    this.code = code
  }
}

export interface Client {
  fetch: typeof fetch
  token: string
}

export interface Ranking {
  name: string
  class: string
  spec: string
  /** DPS. */
  amount: number
  /** Milliseconds. */
  duration: number
  /** The kill's start, Unix milliseconds. */
  startTime: number
  report: { code: string; fightID: number; startTime: number }
  /** Absent on a hidden entry, which has no real name either. */
  server?: { id: number; name: string; region: string }
  hidden?: boolean
  /** Item level. */
  bracketData: number
}

export interface RankingsPage {
  /** Entries on this page, not in total. */
  count: number
  hasMorePages: boolean
  rankings: Ranking[]
}

export interface Fight {
  id: number
  encounterID: number
  name: string
  /** Milliseconds from the report's start, as every event's timestamp. */
  startTime: number
  endTime: number
  kill: boolean | null
  /** Report actor IDs. */
  friendlyPlayers: number[]
}

export interface Actor {
  id: number
  name: string
  type: string
  subType: string
  server: string | null
  petOwner: number | null
}

export interface Ability {
  gameID: number
  name: string
}

/** Which fields are present depends on the type, so whoever reads one checks it. */
export interface WclEvent {
  timestamp: number
  type: string
  [field: string]: unknown
}

export interface Kill {
  /** The report's start, Unix milliseconds. */
  reportStart: number
  fight: Fight
  actors: Actor[]
  abilities: Ability[]
  /** The report actor ID the events belong to. */
  player: number
  events: WclEvent[]
}

const RANKINGS = `query ($encounter: Int!, $page: Int!) {
  worldData { encounter(id: $encounter) { characterRankings(className: "Rogue", specName: "Subtlety", page: $page) } }
}`

const FIGHT_FIELDS = 'id encounterID name startTime endTime kill friendlyPlayers'

const FIGHTS = `query ($code: String!) {
  reportData { report(code: $code) { fights { ${FIGHT_FIELDS} } } }
}`

const FIGHT = `query ($code: String!, $fight: Int!) {
  reportData { report(code: $code) {
    startTime
    fights(fightIDs: [$fight]) { ${FIGHT_FIELDS} }
    masterData { actors { id name type subType server petOwner } abilities { gameID name } }
  } }
}`

const EVENTS = `query ($code: String!, $fight: Int!, $start: Float!, $end: Float!, $source: Int!) {
  reportData { report(code: $code) {
    events(fightIDs: [$fight], startTime: $start, endTime: $end, sourceID: $source, dataType: All,
      includeResources: true, limit: 10000) { data nextPageTimestamp }
  } }
}`

async function query<T>({ fetch, token }: Client, text: string, variables: Record<string, unknown>): Promise<T> {
  let status: number
  let body: { data?: T; errors?: { message: string }[] } | null
  try {
    const res = await fetch(`${WCL_HOST}/api/v2/client`, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ query: text, variables }),
    })
    status = res.status
    if (status === 401) throw new WclError('auth', 'Warcraft Logs refused the login')
    if (status === 429) throw new WclError('limit', 'Warcraft Logs request limit reached')
    if (status === 404 || status >= 500) throw new WclError('unavailable', `Warcraft Logs answered HTTP ${status}`)
    body = await res.json()
  } catch (e) {
    if (e instanceof WclError) throw e
    throw new WclError('unavailable', 'Warcraft Logs is not answering')
  }
  if (body?.errors?.length) throw new WclError('refused', body.errors.map((e) => e.message).join('; '))
  if (!body?.data) throw new WclError('unavailable', `Warcraft Logs answered HTTP ${status} without data`)
  return body.data
}

/** One page of Subtlety Rogue rankings, 100 entries, best first. */
export async function rankings(client: Client, encounterId: number, page: number): Promise<RankingsPage> {
  const data = await query<{ worldData: { encounter: { characterRankings: RankingsPage | { error: string } } | null } }>(
    client, RANKINGS, { encounter: encounterId, page })
  const answer = data.worldData.encounter?.characterRankings
  if (!answer) throw new WclError('refused', `Warcraft Logs has no encounter ${encounterId}`)
  if ('error' in answer) throw new WclError('refused', answer.error)
  return answer
}

/** Every fight of a report; trash has encounterID 0. */
export async function fights(client: Client, code: string): Promise<Fight[]> {
  const { reportData: { report } } = await query<{ reportData: { report: { fights: Fight[] } | null } }>(client, FIGHTS, { code })
  if (!report) throw new WclError('refused', 'Warcraft Logs has no such report')
  return report.fights
}

/** One player's events in one fight. `actor` is a player name or a report actor ID. */
export async function kill(client: Client, code: string, fightID: number, actor: string | number): Promise<Kill> {
  const { reportData: { report } } = await query<{ reportData: { report: {
    startTime: number
    fights: Fight[]
    masterData: { actors: Actor[]; abilities: Ability[] }
  } | null } }>(client, FIGHT, { code, fight: fightID })
  const fight = report?.fights[0]
  if (!report || !fight) throw new WclError('refused', `The report has no fight ${fightID}`)
  const { actors, abilities } = report.masterData
  const player = playerId(actors, fight, actor)

  const events: WclEvent[] = []
  let start: number | null = fight.startTime
  while (start !== null) {
    const page: { reportData: { report: { events: { data: WclEvent[]; nextPageTimestamp: number | null } } } } =
      await query(client, EVENTS, { code, fight: fightID, start, end: fight.endTime, source: player })
    const { data, nextPageTimestamp } = page.reportData.report.events
    for (const e of data) events.push(e)
    start = nextPageTimestamp
  }
  return { reportStart: report.startTime, fight, actors, abilities, player, events }
}

function playerId(actors: Actor[], fight: Fight, actor: string | number): number {
  const found = actors.filter((a) => fight.friendlyPlayers.includes(a.id) && (a.id === actor || a.name === actor))
  if (!found.length) throw new WclError('refused', 'The player is not in this fight')
  if (found.length > 1) throw new WclError('refused', 'Two players in this fight share that name: use the actor ID')
  return found[0].id
}

/** Points the account has spent this hour, of its hourly limit. */
export async function pointsSpent(client: Client): Promise<number> {
  const data = await query<{ rateLimitData: { pointsSpentThisHour: number } }>(
    client, '{ rateLimitData { pointsSpentThisHour } }', {})
  return data.rateLimitData.pointsSpentThisHour
}
