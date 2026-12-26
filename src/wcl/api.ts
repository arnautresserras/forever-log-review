// The Warcraft Logs queries. Runs in the browser and in Node, so it uses neither's own APIs.
// Measured facts about the API: docs/plans/implemented/015-m8-player-comparison/reference/wcl-api.md.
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
  /** The raid spells' events by and on everyone but the player, whose own are in `events`. */
  raidEvents: WclEvent[]
}

/** What `kill` has read of a kill. Given back to it after a failure, it asks only for the rest. */
export interface KillProgress {
  report?: KillReport
  events: WclEvent[]
  /** Where the next page of events starts; null when all are read. */
  next: number | null
  raidEvents: WclEvent[]
  raidNext: number | null
}

export const noProgress = (): KillProgress => ({ events: [], next: null, raidEvents: [], raidNext: null })

/** How the rankings name a class and spec. */
export interface WclSpec { class: string; spec: string }

interface KillReport {
  startTime: number
  fights: Fight[]
  masterData: { actors: Actor[]; abilities: Ability[] }
}

const RANKINGS = `query ($encounter: Int!, $class: String!, $spec: String!, $page: Int!) {
  worldData { encounter(id: $encounter) { characterRankings(className: $class, specName: $spec, page: $page) } }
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

const RAID_EVENTS = `query ($code: String!, $fight: Int!, $start: Float!, $end: Float!, $filter: String!) {
  reportData { report(code: $code) {
    events(fightIDs: [$fight], startTime: $start, endTime: $end, filterExpression: $filter, dataType: All,
      limit: 10000) { data nextPageTimestamp }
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
      cache: 'no-store',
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
  const errors = body?.errors
  if (errors?.length) throw new WclError('refused', read(() => errors.map((e) => e.message).join('; ')))
  if (!body?.data) throw new WclError('unavailable', `Warcraft Logs answered HTTP ${status} without data`)
  return body.data
}

// Runs the code that reads an answer: an unexpected null or type in it is Warcraft Logs failing, not a bug here.
function read<T>(reader: () => T): T {
  try {
    return reader()
  } catch (e) {
    if (e instanceof TypeError) throw new WclError('unavailable', `Warcraft Logs gave an unexpected answer: ${e.message}`)
    throw e
  }
}

function must(ok: boolean, what: string): void {
  if (!ok) throw new TypeError(what)
}

const isNumber = (v: unknown) => typeof v === 'number'
const isText = (v: unknown) => typeof v === 'string'

// A hidden entry or one without a server is never picked, so the rest of it doesn't matter.
const isRanking = (r: Ranking) => Boolean(r.hidden || !r.server ||
  (isText(r.name) && isText(r.server.name) && isText(r.server.region) && isNumber(r.duration) && isNumber(r.startTime) &&
    isText(r.report.code) && isNumber(r.report.fightID)))

/** One page of a spec's rankings, 100 entries, best first. */
export async function rankings(client: Client, { class: className, spec }: WclSpec, encounterId: number, page: number): Promise<RankingsPage> {
  const data = await query<{ worldData: { encounter: { characterRankings: RankingsPage | { error: string } } | null } }>(
    client, RANKINGS, { encounter: encounterId, class: className, spec, page })
  return read(() => {
    const { encounter } = data.worldData
    if (!encounter) throw new WclError('refused', `Warcraft Logs has no encounter ${encounterId}`)
    const answer = encounter.characterRankings
    if ('error' in answer) throw new WclError('refused', answer.error)
    must(answer.rankings.every(isRanking) && typeof answer.hasMorePages === 'boolean', 'a ranking page without its fields')
    return answer
  })
}

/** Every fight of a report; trash has encounterID 0. */
export async function fights(client: Client, code: string): Promise<Fight[]> {
  const data = await query<{ reportData: { report: { fights: Fight[] } | null } }>(client, FIGHTS, { code })
  return read(() => {
    const { report } = data.reportData
    if (!report) throw new WclError('refused', 'Warcraft Logs has no such report')
    must(Array.isArray(report.fights), 'no list of fights')
    return report.fights
  })
}

interface EventsPage { data: WclEvent[]; nextPageTimestamp: number | null }

async function eventsPage(client: Client, text: string, variables: Record<string, unknown>): Promise<EventsPage> {
  const page = await query<{ reportData: { report: { events: EventsPage } | null } }>(client, text, variables)
  return read(() => {
    const { report } = page.reportData
    if (!report) throw new WclError('refused', 'Warcraft Logs has no such report')
    const { data, nextPageTimestamp } = report.events
    must(Array.isArray(data) && !data.includes(null as never), 'no list of events')
    must(nextPageTimestamp === null || isNumber(nextPageTimestamp), 'no next page')
    return report.events
  })
}

/** One player's events in one fight, and the whole raid's of `raidSpells`. `actor` is a player name or a report actor ID. */
export async function kill(
  client: Client, code: string, fightID: number, actor: string | number, raidSpells: number[], progress = noProgress(),
): Promise<Kill> {
  if (!progress.report) {
    const data = await query<{ reportData: { report: KillReport | null } }>(client, FIGHT, { code, fight: fightID })
    read(() => {
      const { report } = data.reportData
      const fight = report?.fights[0]
      if (!report || !fight) throw new WclError('refused', `The report has no fight ${fightID}`)
      must([report.startTime, fight.startTime, fight.endTime].every(isNumber), 'a fight without its times')
      must(report.masterData.abilities.every((a) => isText(a.name)), 'an ability without a name')
      must(report.masterData.actors.every((a) => isText(a.name)), 'an actor without a name')
      playerId(report.masterData.actors, fight, actor)
      progress.report = report
      progress.next = fight.startTime
      if (raidSpells.length) progress.raidNext = fight.startTime
    })
  }
  const { startTime, fights: [fight], masterData: { actors, abilities } } = progress.report as KillReport
  const player = playerId(actors, fight, actor)

  while (progress.next !== null) {
    const page = await eventsPage(client, EVENTS, { code, fight: fightID, start: progress.next, end: fight.endTime, source: player })
    for (const e of page.data) progress.events.push(e)
    progress.next = page.nextPageTimestamp
  }
  while (progress.raidNext !== null) {
    const page = await eventsPage(client, RAID_EVENTS, {
      code, fight: fightID, start: progress.raidNext, end: fight.endTime, filter: `ability.id IN (${raidSpells.join(', ')})`,
    })
    for (const e of page.data) if (e.sourceID !== player && e.targetID !== player) progress.raidEvents.push(e)
    progress.raidNext = page.nextPageTimestamp
  }
  return { reportStart: startTime, fight, actors, abilities, player, events: progress.events, raidEvents: progress.raidEvents }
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
  return read(() => data.rateLimitData.pointsSpentThisHour)
}
