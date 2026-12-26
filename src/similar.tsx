// The "Best similar kills" card: the pull's numbers beside those of the best-ranked kills like it (plan 015 D8).
import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Report, SharedPull } from './core/shared.ts'
import { and, f1, pct1, plural } from './format.ts'
import { pullKey } from './history.ts'
import { Spell, TierChip } from './icon.tsx'
import type { Spec } from './specs/spec.ts'
import { WCL_HOST } from './wcl/api.ts'
import { client, login, LoginError } from './wcl/auth.ts'
import type { CastTimeline, ComparableSpec, Note, Row, RowKind } from './wcl/compare.ts'
import { WANTED, type Pick } from './wcl/pick.ts'
import { session, type ComparedKill, type SessionState } from './wcl/session.ts'

/** A pull that can be compared once it has a timeline. */
export interface SimilarPull { key: string; player: string; pull: SharedPull; timeline: CastTimeline | undefined; spec: ComparableSpec }

const isComparable = (spec: Spec): spec is ComparableSpec => 'compare' in spec.rules.spec

/** Undefined when the spec has no comparison. `starts` and `timelines` are aligned with `report.pulls`. */
export function similarPull({ report, starts, timelines, spec, pull }: {
  report: Report; starts: number[]; timelines: (object | undefined)[]; spec: Spec; pull: number
}): SimilarPull | undefined {
  const i = report.pulls.findIndex((p) => p.pull === pull)
  if (i < 0 || !isComparable(spec)) return undefined
  return { key: pullKey(report.guid, starts[i]), player: report.player, pull: report.pulls[i], timeline: timelines[i] as CastTimeline | undefined, spec }
}

/** Where the login is; all but `idle` and `waiting` are how the last one failed. */
export type LoginStep = 'idle' | 'waiting' | 'popup' | 'refused' | 'unavailable' | 'setup'

const failedStep = (e: LoginError): LoginStep => {
  if (e.code === 'cancelled') return 'idle'
  return e.code === 'state' || e.code === 'exchange' ? 'refused' : e.code
}

/** The state of the pull's comparison, redrawing on every change. */
export function useSession(key: string | undefined): SessionState | undefined {
  const [, redraw] = useState(0)
  useLayoutEffect(() => session.subscribe(() => redraw((n) => n + 1)), [])
  return key === undefined ? undefined : session.state(key)
}

/** Draw it with the pull's key, so that another pull starts without this one's login step. */
export function Similar({ of }: { of: SimilarPull }) {
  const [step, setStep] = useState<LoginStep>('idle')
  const state = useSession(of.key)!
  const waiting = useRef<AbortController>(undefined)
  useEffect(() => () => waiting.current?.abort(), [])

  const { timeline, pull, ...rest } = of
  const start = () => void (timeline && session.start({ ...rest, side: { pull, timeline } }))
  // Nothing may be awaited before `login`, or the browser blocks its window.
  async function logIn() {
    const abort = (waiting.current = new AbortController())
    setStep('waiting')
    try {
      await login(abort.signal)
    } catch (e) {
      setStep(e instanceof LoginError ? failedStep(e) : 'idle')
      if (!(e instanceof LoginError)) throw e
      return
    }
    setStep('idle')
    start()
  }
  return (
    <SimilarView
      of={of}
      loggedIn={client() !== null}
      login={step}
      state={state}
      onCompare={() => {
        setStep('idle')
        if (client()) start()
        else void logIn()
      }}
      onLogin={() => void logIn()}
      onCancel={() => waiting.current?.abort()}
      onLogout={() => session.logout()}
    />
  )
}

interface ViewProps {
  of: SimilarPull
  loggedIn: boolean
  login: LoginStep
  state: SessionState
  onCompare: () => void
  onLogin: () => void
  onCancel: () => void
  onLogout: () => void
}

export function SimilarView(props: ViewProps) {
  return (
    <section class="card similar" aria-label="Best similar kills">
      <div class="intro">
        <span class="eyebrow">Compared with other players</span>
        <h2>Best similar kills</h2>
      </div>
      <Body {...props} />
      <div class="similar-foot small">
        <span>
          Rankings and kills come from <a href={WCL_HOST} target="_blank" rel="noreferrer">Warcraft Logs</a>, which has no part in this app.{' '}
          <a href="#privacy">What is sent</a>
        </span>
        {props.loggedIn && <button type="button" class="link" onClick={props.onLogout}>Log out of Warcraft Logs</button>}
      </div>
    </section>
  )
}

const Ask = ({ text, button, onClick }: { text: string; button: string; onClick: () => void }) => (
  <>
    <p aria-live="polite">{text}</p>
    <div class="actions">
      <button type="button" class="btn" onClick={onClick}>{button}</button>
    </div>
  </>
)

const Progress = ({ text, pct }: { text: string; pct: number }) => (
  <>
    <p aria-live="polite">{text}</p>
    <div class="progress"><span style={{ width: `${pct}%` }} /></div>
  </>
)

function Body({ of, loggedIn, login, state, onCompare, onLogin, onCancel }: ViewProps) {
  const { pull, spec } = of
  const { tree } = spec.rules.spec
  const length = pull.kill ? `within 15% of your ${f1(pull.duration_s)} s` : `at least as long as your ${f1(pull.duration_s)} s pull, cut to its length`
  const inTop = `${length}${pull.kill ? '' : ','} in the top 2,000`

  if (!of.timeline) return <p>Drop this night's log to compare this pull.</p>
  if (login === 'waiting') return <Ask text="Finish the login in the Warcraft Logs window." button="Cancel" onClick={onCancel} />
  if (login === 'popup') return <Ask text="Your browser blocked the login window. Allow it for this page, then try again." button="Try again" onClick={onLogin} />
  if (login === 'setup') return <p>The Warcraft Logs login is not set up in this build.</p>
  if (login === 'refused' || (state.step === 'failed' && state.code === 'auth')) {
    return <Ask text="Warcraft Logs did not accept the login." button="Log in again" onClick={onLogin} />
  }
  if (login === 'unavailable' || (state.step === 'failed' && state.code === 'unavailable')) {
    return <Ask text="Warcraft Logs is not answering. Try again in a few minutes." button="Try again" onClick={onCompare} />
  }

  switch (state.step) {
    case 'idle': {
      const button = <button type="button" class="btn primary" onClick={onCompare}>Compare with similar kills</button>
      if (loggedIn) return <div class="actions">{button}</div>
      return (
        <>
          <p>
            See this pull next to the {WANTED} best-ranked {tree} kills of {pull.encounter} {length}. You log in to Warcraft Logs once. It is asked for
            the boss and those kills; nothing else from your log is sent.
          </p>
          <div class="actions">
            {button}
            <span class="small">Opens the Warcraft Logs login and comes back here.</span>
          </div>
        </>
      )
    }
    case 'ranks':
      return <Progress text={`Reading rankings: ${state.read} ranks read, ${state.found} of ${WANTED} kills found.`} pct={(40 * (state.found + 1)) / WANTED} />
    case 'kills':
      return <Progress text={`${plural(state.of, 'kill')} found. Loading kill ${state.n} of ${state.of}.`} pct={40 + (60 * (state.n - 0.5)) / state.of} />
    case 'failed':
      return <Ask text="Warcraft Logs' hourly limit for your account is reached. Nothing is lost: try again within the hour." button="Try again" onClick={onCompare} />
    case 'none':
      return <p>No {tree} kill of {pull.encounter} {inTop}. There is nothing to compare this pull with yet.</p>
    case 'done': {
      const n = state.kills.length
      return (
        <>
          <p>
            {n === WANTED
              ? `The ${n} best-ranked ${tree} kills ${length}. This does not change your score, findings or night summary.`
              : `Only ${plural(n, `${tree} kill`)} ${inTop}, so the median and range rest on ${n}.`}
          </p>
          <Kills kills={state.kills} />
          <h3>Where you differ</h3>
          <Notes notes={state.notes} n={n} spec={spec} />
          <h3>Everything compared</h3>
          <Rows rows={state.rows} n={n} spec={spec} />
        </>
      )
    }
  }
}

const reportUrl = ({ code, fightID }: Pick) => `${WCL_HOST}/reports/${code}#fight=${fightID}`

const Kills = ({ kills }: { kills: ComparedKill[] }) => (
  <div class="inset">
    <table class="t kills">
      <thead>
        <tr>
          <th scope="col">Rank</th>
          <th scope="col" class="left">Player</th>
          <th scope="col">Length</th>
          <th scope="col">Date</th>
          <th scope="col" class="left">Report</th>
        </tr>
      </thead>
      <tbody>
        {kills.map(({ pick }) => (
          <tr key={pick.rank}>
            <td class="num">{pick.rank}</td>
            <th scope="row" class="left">{pick.name} · {pick.server}-{pick.region}</th>
            <td class="num">{f1(pick.duration_s)} s</td>
            <td class="num">{new Date(pick.startTime).toISOString().slice(0, 10)}</td>
            <td class="left"><a href={reportUrl(pick)} target="_blank" rel="noreferrer">Warcraft Logs</a></td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)

const extraOf = (r: Row, { rules }: ComparableSpec) => (r.kind === 'extra' ? rules.spec.compare.extras[r.key] : undefined)
const isUse = (r: Row) => r.kind === 'consumable' || r.kind === 'item'

// How a row's values read; a null is "—".
function formatOf(row: Row, spec: ComparableSpec): (v: number | null) => string {
  const { rules, card } = spec
  const group = Object.entries(rules.spec.score.groups).find(([, g]) => row.kind === 'score' && row.key in g.items)?.[0]
  const format = group !== undefined ? card.scoreFormats[group][row.key]
    : extraOf(row, spec)?.unit === '%' ? pct1 : isUse(row) ? (v: number) => v.toFixed(0) : f1
  return (v) => (v === null ? '—' : format(v))
}

function rangeOf(row: Row, spec: ComparableSpec): string {
  const [min, max] = [row.min, row.max].map(formatOf(row, spec))
  return min === max ? min : `${min}–${max}`
}

function nameOf(row: Row, spec: ComparableSpec): { label: string; icon: string } {
  const { rules } = spec
  const extra = extraOf(row, spec)
  // As the score items' labels: a % is on the value, any other unit in the label.
  if (extra) return { label: extra.unit === '%' ? extra.label : `${extra.label}, ${extra.unit}`, icon: extra.icon }
  if (row.kind === 'boss_dps') return { label: 'Boss DPS', icon: 'Melee' }
  if (row.kind === 'item_level') return { label: 'Item level', icon: rules.spec.class }
  if (row.kind === 'score') return Object.values(rules.spec.score.groups).flatMap((g) => Object.entries(g.items)).find(([key]) => key === row.key)![1]
  return { label: row.key, icon: rules.spec.compare.slots[row.key]?.icon ?? row.key }
}

function Notes({ notes, n, spec }: { notes: Note[]; n: number; spec: ComparableSpec }) {
  if (!notes.length) return <p>Nothing stands out: you are close to these kills on every row.</p>
  return (
    <ul class="notes">
      {notes.map(({ tier, row }) => {
        const { label, icon } = nameOf(row, spec)
        const format = formatOf(row, spec)
        return (
          <li key={row.kind + row.key}>
            <TierChip tier={tier} />
            <Spell name={icon}>{label}{row.kind === 'casts' && ' casts a minute'}</Spell>
            <span class="note-text">
              {isUse(row) ? (
                <>not used, <strong class="num">{row.kills} of {n}</strong> kills did</>
              ) : (
                <>
                  you <strong class="num">{format(row.pull)}</strong>, median <strong class="num">{format(row.median)}</strong>{' '}
                  <span class="num muted">({rangeOf(row, spec)})</span>
                </>
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

// An extra's group depends on whether it is judged.
const GROUPS: { title: string; kinds: RowKind[]; extras?: 'judged' | 'context' }[] = [
  { title: 'Gameplay', kinds: ['score'], extras: 'judged' },
  { title: 'Casts per minute', kinds: ['casts'] },
  { title: 'Cooldowns, times used', kinds: ['item'] },
  { title: 'Consumables, times used', kinds: ['consumable'] },
  { title: 'Context, not judged', kinds: ['boss_dps', 'item_level'], extras: 'context' },
]

const worseThanAll = ({ kind, pull, min, max, better }: Row, extra: ReturnType<typeof extraOf>) =>
  (kind === 'score' || extra?.judged) && pull !== null && min !== null && max !== null && (better === 'up' ? pull < min : pull > max)

function Rows({ rows, n, spec }: { rows: Row[]; n: number; spec: ComparableSpec }) {
  // A slot that does not show in its own name what it counts.
  const slots = Object.entries(spec.rules.spec.compare.slots).filter(([name, s]) => !s.casts.includes(name) && rows.some((r) => r.key === name))
  return (
    <>
      <div class="gap-key">
        <Key width={24} label="Their range"><line class="gap-track" x1={4} x2={20} y1={7} y2={7} /></Key>
        <Key width={8} label="Their median"><line class="gap-median" x1={4} x2={4} y1={0} y2={14} /></Key>
        <Key width={14} label="You"><circle class="gap-you" cx={7} cy={7} r={4.5} /></Key>
        <span><strong class="bad">12.3</strong>{n === 1 ? 'Worse than that kill' : `Worse than all ${n}`}</span>
      </div>
      <div class="inset">
        <table class="t gaps">
          <thead>
            <tr>
              <th scope="col" class="left">Compared</th>
              <th scope="col">You</th>
              <th scope="col">Median</th>
              <th scope="col">Range</th>
              <th scope="col">Used by</th>
              <th scope="col" class="plot" aria-label="Chart" />
            </tr>
          </thead>
          {GROUPS.map(({ title, kinds, extras }) => {
            const own = rows.filter((r) => {
              const extra = extraOf(r, spec)
              return extra ? extras === (extra.judged ? 'judged' : 'context') : kinds.includes(r.kind)
            })
            return own.length > 0 && (
              <tbody key={title}>
                <tr><th scope="rowgroup" colSpan={6}>{title}</th></tr>
                {own.map((r) => {
                  const { label, icon } = nameOf(r, spec)
                  const format = formatOf(r, spec)
                  const extra = extraOf(r, spec)
                  return (
                    <tr key={r.kind + r.key}>
                      <th scope="row" class="left"><Spell name={icon}>{label}</Spell></th>
                      <td class={`num${worseThanAll(r, extra) ? ' bad' : ''}`}>{format(r.pull)}</td>
                      <td class="num">{format(r.median)}</td>
                      <td class="num muted nowrap">{rangeOf(r, spec)}</td>
                      <td class="num muted nowrap">{(r.kind === 'casts' || isUse(r) || (extra && r.kills < n)) && `${r.kills} of ${n}`}</td>
                      <td class="plot"><Plot row={r} spec={spec} /></td>
                    </tr>
                  )
                })}
              </tbody>
            )
          })}
        </table>
      </div>
      <p class="hint">
        Gear, enchants, raid buffs, consumables and hit luck all move DPS, and item level says little about how good the gear is.
        {slots.map(([name, s]) => ` ${name} counts ${and(s.casts)}.`)}
      </p>
    </>
  )
}

const Key = ({ width, label, children }: { width: number; label: string; children: ComponentChildren }) => (
  <span><svg width={width} height={14} aria-hidden="true">{children}</svg>{label}</span>
)

// The pull's value, the kills' range and their median on one line, from the least to the greatest of them.
function Plot({ row, spec }: { row: Row; spec: ComparableSpec }) {
  const { pull, median, min, max } = row
  if (median === null || min === null || max === null) return null
  const lo = Math.min(min, pull ?? min)
  const hi = Math.max(max, pull ?? max)
  const x = (v: number) => (hi === lo ? 70 : 8 + ((v - lo) / (hi - lo)) * 124)
  const format = formatOf(row, spec)
  return (
    <svg width={140} height={18} role="img" aria-label={`You ${format(pull)}, median ${format(median)}, range ${rangeOf(row, spec)}`}>
      <line class="gap-line" x1={8} x2={132} y1={9} y2={9} />
      <line class="gap-track" x1={x(min)} x2={x(max)} y1={9} y2={9} />
      <line class="gap-median" x1={x(median)} x2={x(median)} y1={2} y2={16} />
      {pull !== null && <circle class="gap-you" cx={x(pull)} cy={9} r={4.5} />}
    </svg>
  )
}
