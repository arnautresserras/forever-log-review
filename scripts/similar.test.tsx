import type { VNode } from 'preact'
import { renderToString } from 'preact-render-to-string'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { App } from '../src/app.tsx'
import { buildCard } from '../src/card.ts'
import { PullCard, TheirTimelineView } from '../src/pull.tsx'
import { specs } from '../src/rules.ts'
import { similarPull, SimilarView, type LoginStep, type SimilarPull } from '../src/similar.tsx'
import type { Client, Kill } from '../src/wcl/api.ts'
import type { CastTimeline, ComparableSpec, Row } from '../src/wcl/compare.ts'
import { toFacts } from '../src/wcl/facts.ts'
import { createSession, session, type SessionState } from '../src/wcl/session.ts'

const spec = specs['deep-sub'] as ComparableSpec
const SPELLS: Record<string, number> = { Hemorrhage: 16511, 'Blood Fury': 20572, 'Restore Energy': 9512, Premeditation: 14183 }
const SUBTLETY = 105740
const none = () => {}

/** A kill by `name` with these casts, one a second. */
function madeKill(name: string, casts: string[], damage = 6000, seconds = 120): Kill {
  const on = { sourceID: 1, targetID: 2 }
  return {
    reportStart: 0,
    fight: { id: 7, encounterID: 9001, name: 'Test Boss', startTime: 100_000, endTime: 100_000 + seconds * 1000, kill: true, friendlyPlayers: [1, 11, 12, 13, 14, 15] },
    actors: [{ id: 1, name, type: 'Player', subType: '', server: null, petOwner: null }, { id: 2, name: 'Test Boss', type: 'NPC', subType: '', server: null, petOwner: null }],
    abilities: Object.entries(SPELLS).map(([spell, gameID]) => ({ gameID, name: spell })),
    player: 1,
    raidEvents: [],
    events: [
      { timestamp: 100_000, type: 'combatantinfo', sourceID: 1, talentTree: [{ id: 5, nodeID: SUBTLETY, rank: 3 }] },
      { timestamp: 100_000, type: 'damage', ...on, abilityGameID: SPELLS.Hemorrhage, amount: damage },
      ...casts.map((spell, i) => ({
        timestamp: 101_000 + i * 1000, type: 'cast', ...on, abilityGameID: SPELLS[spell], resourceActor: 1, classResources: [{ type: 3, amount: 50, max: 100 }],
      })),
    ],
  }
}

const hemos = (n: number) => Array<string>(n).fill('Hemorrhage')

function reviewed(pull: Partial<SimilarPull['pull']> = {}): SimilarPull {
  const { facts, guid } = toFacts(madeKill('Test Rogue', hemos(4), 3000), spec.rules.spec.compare.wcl)
  const report = spec.buildReport(facts, guid, spec.rules)
  const of = similarPull({
    report: { ...report, player: 'Test-Rogue-Realm-EU' }, starts: [1_700_000_000], timelines: spec.buildTimelines(facts, guid, spec.rules), spec, pull: 1,
  })!
  return { ...of, pull: { ...of.pull, ...pull } }
}

/** The end of a real session that finds `kills` on Warcraft Logs. */
async function compared(of: SimilarPull, kills: Kill[]): Promise<SessionState> {
  const rankings = kills.map((k, i) => ({
    name: k.actors[0].name, class: 'Rogue', spec: 'Subtlety', amount: 1, duration: 120_000 + i * 1000, startTime: Date.UTC(2026, 0, i + 1),
    report: { code: `CODE${i}`, fightID: 7, startTime: 0 }, server: { id: 1, name: 'Realm', region: 'US' }, bracketData: 60,
  }))
  const fetch = async (_: unknown, init?: RequestInit) => {
    const { page, code, start } = JSON.parse(String(init?.body)).variables
    if (page !== undefined) return Response.json({ data: { worldData: { encounter: { characterRankings: { count: kills.length, hasMorePages: false, rankings } } } } })
    const { fight, actors, abilities, events } = kills[Number(code.slice(4))]
    const report = start === undefined
      ? { startTime: 0, fights: [fight], masterData: { actors, abilities } }
      : { events: { data: events, nextPageTimestamp: null } }
    return Response.json({ data: { reportData: { report } } })
  }
  const session = createSession({ client: (): Client => ({ fetch: fetch as typeof globalThis.fetch, token: 'test-token' }), logout: none })
  await session.start({ ...of, side: { pull: of.pull, timeline: of.timeline as CastTimeline } })
  return session.state(of.key)
}

function draw(state: SessionState, { of = reviewed(), loggedIn = true, login = 'idle' as LoginStep } = {}): string {
  const html = renderToString(<SimilarView of={of} loggedIn={loggedIn} login={login} state={state} onCompare={none} onLogin={none} onCancel={none} onLogout={none} />)
  // An icon's data can hold any of these letters.
  expect(html.replace(/ src="data:[^"]*"/g, '')).not.toMatch(/NaN|undefined|Infinity|null/)
  return html
}
const decode = (s: string) => s.replace(/<[^>]*>/g, '').replaceAll('&amp;', '&').replaceAll('&#39;', "'")
/** The sentences and buttons of the card, without its heading, credit and log out. */
const body = (html: string) => {
  const main = html.slice(html.indexOf('</h2></div>') + 11, html.indexOf('<div class="similar-foot'))
  return { text: [...main.matchAll(/<p[^>]*>(.*?)<\/p>/g)].map((m) => decode(m[1])), buttons: [...main.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => decode(m[1])) }
}
const cells = (html: string, table: string) => {
  const inner = html.slice(html.indexOf(`<table class="t ${table}"`)).split('</table>')[0]
  return [...inner.matchAll(/<tr[^>]*>(.*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[hd]([^>]*)>(.*?)<\/t[hd]>/g)].map((c) => ({ text: decode(c[2]), bad: c[1].includes(' bad') })))
}

const IDLE: SessionState = { step: 'idle' }
const wipe = () => reviewed({ kill: false, duration_s: 208.6 })
const others = (n: number) => [
  ['Hemorrhage', 'Hemorrhage', 'Restore Energy', 'Premeditation'], ['Restore Energy', 'Blood Fury', ...hemos(30)], ['Restore Energy', ...hemos(40)],
  ['Premeditation', ...hemos(35)], ['Restore Energy', 'Premeditation', ...hemos(33)],
].slice(0, n).map((casts, i) => madeKill(`Other ${i + 1}`, casts))

describe('a state', () => {
  it('before the login', () => {
    const html = draw(IDLE, { loggedIn: false })
    expect(body(html)).toEqual({
      text: ['See this pull next to the 5 best-ranked Subtlety kills of Test Boss within 15% of your 120.0 s. You log in to Warcraft Logs once. It is asked for the boss and those kills; nothing else from your log is sent.'],
      buttons: ['Compare with similar kills'],
    })
    expect(html).toContain('Opens the Warcraft Logs login and comes back here.')
    expect(html).not.toContain('Log out')
  })

  it('logged in, not compared', () => {
    const html = draw(IDLE)
    expect(body(html)).toEqual({ text: [], buttons: ['Compare with similar kills'] })
    expect(html).not.toContain('Opens the Warcraft Logs login')
    expect(html).toMatch(/Log out of Warcraft Logs<\/button><\/div><\/section>$/)
  })

  const auth: SessionState = { step: 'failed', code: 'auth' }
  const down: SessionState = { step: 'failed', code: 'unavailable' }
  const notAnswering = 'Warcraft Logs is not answering. Try again in a few minutes.'
  it.each<[string, SessionState, LoginStep, string, string[]]>([
    ['waiting for the login window', IDLE, 'waiting', 'Finish the login in the Warcraft Logs window.', ['Cancel']],
    ['popup blocked', IDLE, 'popup', 'Your browser blocked the login window. Allow it for this page, then try again.', ['Try again']],
    ['login refused', IDLE, 'refused', 'Warcraft Logs did not accept the login.', ['Log in again']],
    ['login expired', auth, 'idle', 'Warcraft Logs did not accept the login.', ['Log in again']],
    ['logging in again after it expired', auth, 'waiting', 'Finish the login in the Warcraft Logs window.', ['Cancel']],
    ['login not answering', IDLE, 'unavailable', notAnswering, ['Try again']],
    ['queries not answering', down, 'idle', notAnswering, ['Try again']],
    ['a build without a login', IDLE, 'setup', 'The Warcraft Logs login is not set up in this build.', []],
    ['reading rankings', { step: 'ranks', read: 300, found: 4 }, 'idle', 'Reading rankings: 300 ranks read, 4 of 5 kills found.', []],
    ['loading kills', { step: 'kills', n: 3, of: 5 }, 'idle', '5 kills found. Loading kill 3 of 5.', []],
    ['loading the only kill', { step: 'kills', n: 1, of: 1 }, 'idle', '1 kill found. Loading kill 1 of 1.', []],
    ['none', { step: 'none', read: 2000 }, 'idle', 'No Subtlety kill of Test Boss within 15% of your 120.0 s in the top 2,000. There is nothing to compare this pull with yet.', []],
    ['limit reached', { step: 'failed', code: 'limit' }, 'idle', "Warcraft Logs' hourly limit for your account is reached. Nothing is lost: try again within the hour.", ['Try again']],
  ])('%s', (_, state, login, text, buttons) => {
    expect(body(draw(state, { login }))).toEqual({ text: [text], buttons })
  })

  it('a stored pull without a timeline', () => {
    expect(body(draw(IDLE, { of: { ...reviewed(), timeline: undefined }, loggedIn: false })))
      .toEqual({ text: ["Drop this night's log to compare this pull."], buttons: [] })
  })

  it('a wipe', async () => {
    const of = wipe()
    const range = 'at least as long as your 208.6 s pull, cut to its length'
    expect(body(draw(IDLE, { of, loggedIn: false })).text[0]).toContain(`Subtlety kills of Test Boss ${range}. You log in`)
    expect(body(draw({ step: 'none', read: 100 }, { of })).text[0]).toContain(`No Subtlety kill of Test Boss ${range}, in the top 2,000.`)
    const five = await compared(reviewed(), others(5))
    expect(body(draw(five, { of })).text[0]).toBe(`The 5 best-ranked Subtlety kills ${range}. This does not change your score, findings or night summary.`)
    expect(body(draw(five, { of })).text.join()).not.toContain('within 15%')
  })
})

describe('a comparison', () => {
  let five: Extract<SessionState, { step: 'done' }>
  beforeAll(async () => {
    five = await compared(reviewed(), others(5)) as typeof five
    expect(five.step).toBe('done')
  })

  it('with 5 kills lists them, best rank first, each with its report', () => {
    const html = draw(five)
    expect(body(html).text[0]).toBe('The 5 best-ranked Subtlety kills within 15% of your 120.0 s. This does not change your score, findings or night summary.')
    expect(cells(html, 'kills').slice(1).map((r) => r.map((c) => c.text))).toEqual([0, 1, 2, 3, 4].map((i) =>
      [String(i + 1), `Other ${i + 1} · Realm-US`, `${120 + i}.0 s`, `2026-01-0${i + 1}`, 'Warcraft Logs']))
    const links = html.match(/<a [^>]*>/g)!.filter((a) => !a.includes('href="#privacy"'))
    expect(links).toHaveLength(6)
    for (const a of links) expect(a).toMatch(/target="_blank" rel="noreferrer"/)
    expect(links[0]).toContain('href="https://forever.warcraftlogs.com/reports/CODE0#fight=7"')
    expect(html).toContain('which has no part in this app')
  })

  it('with fewer kills says so', async () => {
    const text = async (n: number) => {
      const html = draw(await compared(reviewed(), others(n)))
      return [body(html).text[0], decode(html).match(/12\.3(Worse than .*?)Compared/)![1]]
    }
    expect(await text(3)).toEqual(['Only 3 Subtlety kills within 15% of your 120.0 s in the top 2,000, so the median and range rest on 3.', 'Worse than all 3'])
    expect(await text(1)).toEqual(['Only 1 Subtlety kill within 15% of your 120.0 s in the top 2,000, so the median and range rest on 1.', 'Worse than that kill'])
  })

  it("draws the session's rows and notes, in its order", () => {
    const html = draw(five)
    const items = Object.values(spec.rules.spec.score.groups).flatMap((g) => Object.entries(g.items))
    const label = (r: Row) => ({ score: items.find(([k]) => k === r.key)?.[1].label, boss_dps: 'Boss DPS', item_level: 'Item level' } as Record<string, string>)[r.kind] ?? r.key

    const drawn = cells(html, 'gaps').slice(1)
    expect(drawn.filter((r) => r.length === 1).map((r) => r[0].text))
      .toEqual(['Gameplay', 'Casts per minute', 'Cooldowns, times used', 'Consumables, times used', 'Context, not judged'])
    const rows = drawn.filter((r) => r.length > 1)
    expect(rows.map((r) => r[0].text)).toEqual(five.rows.map(label))
    five.rows.forEach((r, i) => {
      const [, you, median, , used] = rows[i]
      const shown = (v: number | null, text: string) => (v === null ? expect(text).toBe('—') : expect(text).toMatch(/^\d+(\.\d+)?%?$/))
      shown(r.pull, you.text)
      shown(r.median, median.text)
      expect(used.text).toBe(['casts', 'consumable', 'item'].includes(r.kind) ? `${r.kills} of 5` : '')
      const worse = r.kind === 'score' && r.pull !== null && r.min !== null && r.max !== null && (r.better === 'up' ? r.pull < r.min : r.pull > r.max)
      expect(you.bad).toBe(worse)
    })

    const notes = [...html.slice(html.indexOf('<ul class="notes">'), html.indexOf('</ul>')).matchAll(/<li>(.*?)<\/li>/g)].map((m) => decode(m[1]))
    expect(five.notes.length).toBeGreaterThan(2)
    expect(new Set(five.notes.map((n) => n.tier))).toEqual(new Set(['WATCH', 'INFO']))
    expect(notes).toHaveLength(five.notes.length)
    five.notes.forEach(({ tier, row }, i) => expect(notes[i].startsWith(`${tier}${label(row)}`)).toBe(true))
  })

  it('formats each kind of value, and names what a slot counts', () => {
    const html = draw(five)
    const row = (name: string) => cells(html, 'gaps').find((r) => r[0].text === name)!.slice(1, 5).map((c) => c.text)
    expect(row('Hemorrhage')).toEqual(['2.0', '16.5', '1.0–20.0', '5 of 5'])
    expect(row('Racial')).toEqual(['0', '0', '0–1', '1 of 5'])
    expect(row('Restore Energy')).toEqual(['0', '1', '0–1', '4 of 5'])
    expect(row('Boss DPS')).toEqual(['25.0', '50.0', '50.0', ''])
    expect(row('Garrote uptime')).toEqual(['0.0%', '0.0%', '0.0%', ''])
    expect(decode(html)).toContain('Restore Energynot used, 4 of 5 kills did')
    expect(decode(html)).toContain('Hemorrhage casts a minuteyou 2.0, median 16.5 (1.0–20.0)')
    expect(decode(html)).toContain("Racial counts Blood Fury, Eureka! and Elune's Light.")
    expect(decode(html)).not.toContain('Frenzy Potion counts')
  })

  it('shows uses as whole numbers when the median falls between two', async () => {
    const four = await compared(reviewed(), others(4)) as typeof five
    expect(four.rows.find((r) => r.key === 'Restore Energy')?.median).toBe(1)
    const rows = four.rows.map((r) => (r.kind === 'consumable' ? { ...r, median: 1.5 } : r))
    expect(cells(draw({ ...four, rows }), 'gaps').find((r) => r[0].text === 'Restore Energy')![2].text).toBe('2')
  })

  it('marks only a score item worse than every kill, and shows an unknown value as —', () => {
    const score = five.rows.find((r) => r.kind === 'score' && r.better === 'down')!
    const casts = five.rows.find((r) => r.kind === 'casts')!
    const worse = { pull: 9, median: 2, min: 1, max: 3 }
    const rows: Row[] = [
      { ...score, ...worse }, { ...score, ...worse, better: 'up' }, { ...score, ...worse, pull: 3 }, { ...score, pull: 1, median: null, min: null, max: null, kills: 0 },
      { ...score, ...worse, pull: null }, { ...casts, ...worse, pull: 0 }, { ...five.rows.at(-1)!, ...worse, pull: null }, { ...five.rows.at(-2)!, ...worse, pull: 0 },
    ]
    const html = draw({ ...five, rows, notes: [] })
    const drawn = cells(html, 'gaps').slice(1).filter((r) => r.length > 1)
    expect(drawn.map((r) => r[1].bad)).toEqual([true, false, false, false, false, false, false, false])
    expect(drawn[3].slice(2, 4).map((c) => c.text)).toEqual(['—', '—'])
    expect(drawn[4][1].text).toBe('—')
    expect(drawn[6][1].text).toBe('—')
    expect(html.match(/<circle class="gap-you" cx="[\d.]+" cy="9"/g)).toHaveLength(5)
    expect(body(html).text).toContain('Nothing stands out: you are close to these kills on every row.')
  })

  it.each([
    ['enhancement', ['Longest Stormstrike hold, s', 'Longest Windfury gap, s'], ['Flurry uptime', 'Mana at the end']],
    ['beast-mastery', ['Pet idle, s per minute', 'Aimed Shot unused, s per minute'], ['Pet and hawk damage', "Hunter's Mark uptime"]],
  ] as const)('shows the extra rows of %s in their groups, and how many kills they rest on', (id, judged, context) => {
    const other = specs[id] as ComparableSpec
    // Far behind on every row; the second of each pair rests on fewer kills.
    const rows = Object.entries(other.rules.spec.compare.extras).map(([key, { better }], i): Row =>
      ({ kind: 'extra', key, better, ...(better === 'down' ? { pull: 90, median: 2, min: 1, max: 3 } : { pull: 1, median: 80, min: 70, max: 90 }), kills: i % 2 ? 3 : 5 }))
    const dps = five.rows.find((r) => r.kind === 'boss_dps')!
    const drawn = cells(draw({ ...five, rows: [...rows, dps], notes: [{ tier: 'WATCH', row: rows[0] }] }, { of: { ...reviewed(), spec: other } }), 'gaps').slice(1)
    const text = drawn.map((r) => r.slice(0, 5).map((c) => c.text))
    expect(text).toEqual([
      ['Gameplay'], [judged[0], '90.0', '2.0', '1.0–3.0', ''], [judged[1], '90.0', '2.0', '1.0–3.0', '3 of 5'],
      ['Context, not judged'], [context[0], '1.0%', '80.0%', '70.0%–90.0%', ''], [context[1], '1.0%', '80.0%', '70.0%–90.0%', '3 of 5'],
      ['Boss DPS', '25.0', '50.0', '50.0', ''],
    ])
    expect(drawn.filter((r) => r[1]?.bad).map((r) => r[0].text)).toEqual(judged)
  })
})

describe('on the pull card', () => {
  vi.stubGlobal('location', { href: 'http://localhost/' })
  vi.stubGlobal('localStorage', { getItem: () => null })

  it('comes last, and only for a spec with a comparison', () => {
    const { facts, guid } = toFacts(madeKill('Test Rogue', hemos(4)), spec.rules.spec.compare.wcl)
    const report = spec.buildReport(facts, guid, spec.rules)
    const night = { report, starts: [0], timelines: spec.buildTimelines(facts, guid, spec.rules), pull: 1 }
    const card = buildCard({ ...night, spec, findings: [] })!
    const similar = similarPull({ ...night, spec })
    expect(renderToString(<PullCard card={card} prefix="" similar={similar} />)).toMatch(/<\/aside><\/div><section class="card similar".*<\/section><\/div>$/)
    expect(similarPull({ ...night, spec: specs.enhancement })).toBeDefined()
    expect(similarPull({ ...night, spec: specs['beast-mastery'] })).toBeDefined()
    const without: Partial<ComparableSpec['rules']['spec']> = { ...spec.rules.spec }
    delete without.compare
    expect(similarPull({ ...night, spec: { ...spec, rules: { ...spec.rules, spec: without as typeof spec.rules.spec } } })).toBeUndefined()
  })
})

describe('the privacy page', () => {
  const page = (hash: string) => {
    vi.stubGlobal('location', { href: `http://localhost/${hash}`, hash })
    return renderToString(<App />)
  }

  it('draws at #privacy, in place of the start page', () => {
    const html = page('#privacy')
    expect(html).toContain('<h1>Privacy</h1>')
    expect(html).not.toContain('Drop a combat log')
    const text = decode(html).replace(/\s+/g, ' ')
    expect(text).toContain('The log is read in this browser and never sent anywhere.')
    expect(text).toContain('Nothing goes to Warcraft Logs until you press Compare.')
  })

  it('is linked from the footer and from the comparison card', () => {
    const start = page('')
    expect(start).not.toContain('<h1>Privacy</h1>')
    expect(start.slice(start.indexOf('<footer>'))).toContain('<a href="#privacy">Privacy</a>')
    for (const loggedIn of [false, true]) expect(draw(IDLE, { loggedIn })).toContain('<a href="#privacy">What is sent</a>')
  })
})

describe('their timeline', () => {
  type Done = Extract<SessionState, { step: 'done' }>
  afterEach(() => void vi.restoreAllMocks())

  const { facts, guid } = toFacts(madeKill('Test Rogue', hemos(4)), spec.rules.spec.compare.wcl)
  const report = spec.buildReport(facts, guid, spec.rules)
  const night = { report, starts: [0], timelines: spec.buildTimelines(facts, guid, spec.rules), pull: 1 }

  /** The pull card's timeline card, with the pull's comparison in `state`. */
  function timelineCard(state: SessionState, pull: Partial<SimilarPull['pull']> = {}): string {
    vi.spyOn(session, 'state').mockReturnValue(state)
    const shown = { ...night, report: { ...report, pulls: [{ ...report.pulls[0], ...pull }] } }
    const card = buildCard({ ...shown, spec, findings: [] })!
    const html = renderToString(<PullCard card={card} prefix="" similar={similarPull({ ...shown, spec })} />)
    expect(html).not.toMatch(/NaN|undefined|Infinity/)
    return html.slice(html.indexOf('<div class="card timeline">'), html.indexOf('<div class="card-body">'))
  }
  const lengths = (html: string) => [...html.matchAll(/aria-label="Pull timeline over ([\d.]+) s"/g)].map((m) => m[1])
  const shares = (html: string) => [...html.matchAll(/class="tl-scroll" style="width:\s*calc\(144px \+ \(100% - 144px\) \* ([\d.]+)\)/g)].map((m) => Number(m[1]))
  const ticks = (html: string) => html.split('<div class="theirs">').map((chart) => [...chart.matchAll(/<text class="tl-tick num"[^>]*>(\d+) s</g)].map((m) => Number(m[1])))
  const buttons = (html: string) => [...html.matchAll(/<button type="button" aria-pressed="(\w+)">(.*?)<\/button>/g)].map((m) => [decode(m[2]), m[1]])
  const heading = (html: string) => decode(html.slice(html.indexOf('<div class="theirs">'), html.indexOf('<div class="seg"')))

  it.each([5, 3])('with %i kills offers each, the best-ranked first', async (n) => {
    const html = timelineCard(await compared(reviewed(), others(n)))
    expect(heading(html)).toBe('Best similar kills: their timelinerank 1 · 120.0 s')
    expect(buttons(html)).toEqual(Array.from({ length: n }, (_, i) => [`Other ${i + 1} #${i + 1}`, String(i === 0)]))
    expect(lengths(html)).toEqual(['120.0', '120.0'])
  })

  it('switches to the kill picked', async () => {
    const { kills } = await compared(reviewed(), others(3)) as Done
    const picked: number[] = []
    const props = { kills, spec: specs['deep-sub'], longest: 120, onPick: (i: number) => void picked.push(i) }
    const [first, second] = [0, 1].map((at) => renderToString(<TheirTimelineView {...props} at={at} />))
    expect(heading(second)).toContain('rank 2 · ')
    expect(buttons(second).map(([, pressed]) => pressed)).toEqual(['false', 'true', 'false'])
    const hemorrhages = (html: string) => html.match(/<title>Hemorrhage/g)?.length
    expect([first, second].map(hemorrhages)).toEqual([2, 30])

    const seg = (TheirTimelineView({ ...props, at: 0 }).props.children as VNode<{ children: VNode<{ onClick: () => void }>[] }>[])[1]
    for (const button of seg.props.children) button.props.onClick()
    expect(picked).toEqual([0, 1, 2])
  })

  it('draws a longer and a shorter kill on one scale, set by the longest', async () => {
    const state = await compared(reviewed(), [madeKill('Short', hemos(9), 6000, 105), madeKill('Long', hemos(9), 6000, 135)]) as Done
    const html = timelineCard(state)
    expect(lengths(html)).toEqual(['120.0', '105.0'])
    expect(shares(html)).toEqual([120 / 135, 105 / 135])
    const long = renderToString(<TheirTimelineView kills={state.kills} spec={specs['deep-sub']} longest={135} at={1} onPick={none} />)
    expect(shares(long)).toEqual([1])
  })

  it('labels the same seconds on both charts, whichever kill is shown', async () => {
    // Alone, 104 s is labelled every 15 s and 120 s every 30 s.
    const short = await compared(reviewed(), [madeKill('Short', hemos(9), 6000, 104)])
    expect(ticks(timelineCard(short))).toEqual([[0, 30, 60, 90, 120], [0, 30, 60, 90]])
    // Alone, 105 s is labelled every 15 s and 110 s every 30 s.
    const pull = { duration_s: 105 }
    const long = await compared(reviewed(pull), [madeKill('Long', hemos(9), 6000, 110)])
    expect(ticks(timelineCard(long, pull))).toEqual([[0, 30, 60, 90], [0, 30, 60, 90]])
    expect(ticks(timelineCard(IDLE, pull))).toEqual([[0, 15, 30, 45, 60, 75, 90, 105]])
  })

  it('fills the card with the pull when it is the longest', async () => {
    const html = timelineCard(await compared(reviewed(), [madeKill('Short', hemos(9), 6000, 105)]))
    expect(shares(html)).toEqual([1, 105 / 120])
  })

  it("ends a wipe's kills at the wipe's length", async () => {
    const wiped = { kill: false, duration_s: 90 }
    const html = timelineCard(await compared(reviewed(wiped), others(5)), wiped)
    expect(lengths(html)).toEqual(['90.0', '90.0'])
    expect(shares(html)).toEqual([1, 1])
    expect(heading(html)).toContain('rank 1 · 90.0 s')
  })

  it.each<SessionState>([IDLE, { step: 'kills', n: 1, of: 5 }, { step: 'none', read: 2000 }])('draws no second chart, nor changes the first, when $step', (state) => {
    const html = timelineCard(state)
    expect(lengths(html)).toEqual(['120.0'])
    expect(html).toContain('<div class="tl-scroll"><svg')
    expect(html).not.toContain('theirs')
  })
})
