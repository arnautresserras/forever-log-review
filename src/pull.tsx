import { Fragment } from 'preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Article, Card, Cell, Part, Table, Text } from './card.ts'
import { Icon, iconUrl, Spell, TierChip } from './icon.tsx'
import { ticksOf, timelineView, type AuraRow, type Lane, type TimelineView } from './timeline.ts'
import { f1 } from './format.ts'
import { Similar, useSession, type SimilarPull } from './similar.tsx'
import type { Spec } from './specs/spec.ts'
import { TIERS } from './summary.ts'
import type { ComparedKill } from './wcl/session.ts'

const part = (x: Part, i: number) =>
  typeof x === 'string' ? x : 'spell' in x ? <Spell key={i} name={x.spell} /> : <strong key={i} class={x.bad ? 'bad' : undefined}>{x.strong}</strong>
const Line = ({ text }: { text: Text }) => <p>{text.map(part)}</p>

// Layout of the timeline SVG in px, as the approved mock (plan 007 reference/design-timeline.html).
const NAMES = 144
const ICON = 16
const NAME_X = ICON + 7
const ROW = 30
const LANE = 22
const TALL_LANE = 28
const EVENT_LANE = 30
const CHART = 40
const CHART_ROW = 60
const AURA = 20

// `longest` is the length in seconds that fills the card, when several charts share one time scale.
function TimelineChart({ view, longest }: { view: TimelineView; longest?: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(0)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    setRoom(el.clientWidth)
    const ro = new ResizeObserver(() => setRoom(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const plot = Math.max(room - NAMES, view.minWidth)
  const width = NAMES + plot
  const d = view.duration
  const x = (t: number) => NAMES + (d ? (t / d) * plot : 0)
  const top = 38 + Math.max(0, ...view.markers.map((m) => m.row)) * ROW

  const laneHeight = (l: Lane) => (l.kind === 'tall' ? TALL_LANE : LANE)
  const laneTops: number[] = []
  let y = top + LANE
  for (const l of view.lanes) {
    laneTops.push(y)
    y += laneHeight(l)
  }
  const lanesEnd = y
  const tallTop = laneTops[view.lanes.findIndex((l) => l.kind === 'tall')]
  const events = view.eventLane
  const chartsTop = lanesEnd + (events ? EVENT_LANE : 0) + 18
  const auraTop = chartsTop + view.charts.length * CHART_ROW + 16
  const aurasEnd = auraTop + view.auras.length * AURA
  const selfTop = aurasEnd + 20
  const bottom = view.missing ? top + 26 : view.selfAuras ? selfTop + view.selfAuras.length * AURA : aurasEnd

  const step = (pts: { t: number; v: number }[], end?: number) =>
    pts.map((p, i) => (i ? `H${x(p.t)} V${p.v}` : `M${x(p.t)} ${p.v}`)).join(' ') + (end === undefined || !pts.length ? '' : ` H${end}`)
  const label = (name: string, textY: number, icon?: string) => (
    <>
      {icon && <image href={iconUrl(icon)} x={0} y={textY - 12} width={ICON} height={ICON} />}
      <text class="tl-name" x={NAME_X} y={textY}>{name}</text>
    </>
  )
  const auraRow = (a: AuraRow, ay: number) => (
    <Fragment key={a.aura}>
      {label(a.aura, ay + 9, a.aura)}
      <rect class="tl-track" x={NAMES} y={ay} width={plot} height={10} rx={2} />
      {a.spans.map((s, j) => (
        <rect key={j} class="tl-aura" x={x(s.from)} y={ay} width={x(s.to) - x(s.from)} height={10} fill-opacity={s.stacks === undefined || a.max === undefined ? undefined : 0.2 + (0.8 * s.stacks) / a.max}>
          <title>{s.title}</title>
        </rect>
      ))}
    </Fragment>
  )
  // Marks of one moment sit side by side: the totems from before the pull, or those one cast drops,
  // which the log writes 1 ms apart.
  const eventX = (marks: { t: number }[], i: number) => {
    let first = i
    while (first > 0 && marks[first].t - marks[first - 1].t < 0.05) first--
    return Math.min(Math.max(NAMES, x(marks[first].t) - ICON / 2) + (i - first) * ICON, width - ICON)
  }
  const anchor = (px: number) => (px - NAMES < 20 ? 'start' : width - px < 20 ? 'end' : 'middle')

  return (
    <div class="tl-scroll" ref={box} style={longest === undefined ? undefined : { width: `calc(${NAMES}px + (100% - ${NAMES}px) * ${d / longest})` }}>
      <svg class="tl" width={width} height={bottom + 22} role="img" aria-label={`Pull timeline over ${f1(d)} s`}>
        {view.missing ? (
          <rect class="tl-track" x={NAMES} y={top + 8} width={plot} height={10} rx={2} />
        ) : (
          <>
            {view.adds.map((a, i) => (
              <rect key={i} class="tl-adds" x={x(a.from)} y={top} width={x(a.to) - x(a.from)} height={bottom - top}><title>{a.title}</title></rect>
            ))}
            <text class="tl-head" x={0} y={top + 12}>CASTS</text>
            {view.lanes.map((l, i) => (
              <Fragment key={l.name}>
                {label(l.name, laneTops[i] + (l.kind === 'tall' ? 16 : 15), l.kind === 'icons' ? undefined : l.name)}
                <line class="tl-grid" x1={NAMES} x2={width} y1={laneTops[i] + laneHeight(l)} y2={laneTops[i] + laneHeight(l)} />
              </Fragment>
            ))}
            {view.windows.map((w, i) => {
              const tier = w.tier?.toLowerCase() ?? 'none'
              return (
                <Fragment key={i}>
                  <g class={`tl-window ${tier}`}>
                    <title>{w.title}</title>
                    <rect class="tl-band" x={x(w.from)} y={top + 18} width={x(w.to) - x(w.from)} height={lanesEnd - top - 18} />
                    {tallTop !== undefined && <rect class="tl-ready" x={x(w.from)} y={tallTop + 2} width={x(w.to) - x(w.from)} height={20} />}
                    {tallTop !== undefined && w.tier && w.held.map(([a, b], j) => (
                      <rect key={j} class="tl-held" x={x(a)} y={tallTop + 2} width={x(b) - x(a)} height={20} />
                    ))}
                  </g>
                  <text class={`tl-wait num ${tier}`} x={(x(w.from) + x(w.to)) / 2} y={top + 14} text-anchor="middle">
                    {w.label}
                  </text>
                </Fragment>
              )
            })}
            {view.lanes.map((l, i) =>
              l.shaded?.map((s, j) => {
                const h = laneHeight(l) - (l.kind === 'tall' ? 8 : 4)
                return (
                  <g key={`${i}-${j}`} class={`tl-window ${s.tier?.toLowerCase() ?? 'none'}`}>
                    <title>{s.title}</title>
                    <rect class="tl-ready" x={x(s.from)} y={laneTops[i] + 2} width={x(s.to) - x(s.from)} height={h} />
                    {s.tier && s.held.map(([a, b], k) => (
                      <rect key={k} class="tl-held" x={x(a)} y={laneTops[i] + 2} width={x(b) - x(a)} height={h} />
                    ))}
                  </g>
                )
              }),
            )}
            {view.lanes.map((l, i) =>
              l.marks.map((m, j) => {
                const ty = laneTops[i]
                if (l.kind === 'tall') {
                  return <rect key={`${i}-${j}`} class="tl-dm" x={x(m.t) - 2} y={ty - 1} width={4} height={26} rx={1}><title>{m.title}</title></rect>
                }
                if (m.highlight) {
                  return (
                    <g key={`${i}-${j}`} class="tl-hl">
                      <title>{m.title}</title>
                      <rect x={x(m.t) - 1.5} y={ty + 2} width={3} height={18} />
                      <circle cx={x(m.t)} cy={ty + 3} r={3.5} />
                    </g>
                  )
                }
                if (l.kind === 'icons') {
                  return <image key={`${i}-${j}`} href={iconUrl(m.spell)} x={Math.min(x(m.t), width - ICON / 2) - ICON / 2} y={ty + 3} width={ICON} height={ICON}><title>{m.title}</title></image>
                }
                return <rect key={`${i}-${j}`} class="tl-mark" x={x(m.t) - 1} y={ty + 5} width={2} height={12}><title>{m.title}</title></rect>
              }),
            )}

            {events && (
              <>
                {label(events.name, lanesEnd + 15, events.icon)}
                {events.gaps.map((g, i) => (
                  <rect key={i} class="tl-gap" x={x(g.from)} y={lanesEnd + 1} width={x(g.to) - x(g.from)} height={EVENT_LANE - 2}><title>{g.title}</title></rect>
                ))}
                {events.marks.map((m, i) => (
                  <image key={i} href={iconUrl(m.spell)} x={eventX(events.marks, i)} y={lanesEnd + 3} width={ICON} height={ICON}><title>{m.title}</title></image>
                ))}
                {events.ticks.map((t, i) => (
                  <rect key={i} class="tl-tick-mark" x={x(t.t) - 1} y={lanesEnd + 21} width={2} height={7}><title>{t.title}</title></rect>
                ))}
                <line class="tl-grid" x1={NAMES} x2={width} y1={lanesEnd + EVENT_LANE} y2={lanesEnd + EVENT_LANE} />
              </>
            )}

            {view.charts.map((c, i) => {
              const cy = chartsTop + i * CHART_ROW
              const vy = (v: number) => cy + CHART - (v / c.max) * CHART
              return (
                <Fragment key={c.label}>
                  {label(c.label, cy + 24, c.icon)}
                  {c.scale.map((s) => (
                    <Fragment key={s.value}>
                      <line class={`tl-grid${s.dash ? ' dash' : ''}`} x1={NAMES} x2={width} y1={vy(s.value)} y2={vy(s.value)} />
                      <text class="tl-scale num" x={NAMES - 6} y={vy(s.value) + 3.5} text-anchor="end">{s.value}</text>
                    </Fragment>
                  ))}
                  {c.spans.map((s, j) => (
                    <line key={j} class="tl-capped" x1={x(s.from)} x2={x(s.to)} y1={cy} y2={cy}><title>{s.title}</title></line>
                  ))}
                  <path class={c.class} d={step(c.points.map((p) => ({ t: p.t, v: vy(p.value) })), c.toEnd ? width : undefined)} />
                  {c.points.map((p, j) => p.title && <circle key={j} class="tl-hit" cx={x(p.t)} cy={vy(p.value)} r={4}><title>{p.title}</title></circle>)}
                </Fragment>
              )
            })}

            <text class="tl-head" x={0} y={auraTop - 10}>ON BOSS</text>
            {view.auras.map((a, i) => auraRow(a, auraTop + i * AURA))}
            {view.selfAuras && <text class="tl-head" x={0} y={selfTop - 10}>ON YOU</text>}
            {view.selfAuras?.map((a, i) => auraRow(a, selfTop + i * AURA))}
          </>
        )}

        {view.dead.map(([a, b], i) => (
          <rect key={i} class="tl-dead" x={x(a)} y={top} width={x(b) - x(a)} height={bottom - top}><title>Dead {f1(a)}–{f1(b)} s</title></rect>
        ))}
        {view.feigns.map((a, i) => (
          <rect key={i} class="tl-feign" x={x(a.from)} y={top} width={x(a.to) - x(a.from)} height={bottom - top}><title>{a.title}</title></rect>
        ))}
        {view.markers.map((m, i) => {
          const mx = x(m.s)
          const right = m.kind === 'death' ? mx - 6 >= 130 : mx + 6 > width - 140
          const lx = right ? mx - 6 : mx + 6
          const ly = 14 + m.row * ROW
          return (
            <g key={i} class={`tl-marker ${m.kind}`}>
              <line x1={mx} x2={mx} y1={4} y2={bottom} />
              <text class="tl-label" x={lx} y={ly} text-anchor={right ? 'end' : 'start'}>{m.label}</text>
              {m.sub && <text class="tl-sub" x={lx} y={ly + 15} text-anchor={right ? 'end' : 'start'}>{m.sub}</text>}
            </g>
          )
        })}
        {(longest === undefined ? view.ticks : ticksOf(d, longest)).map((t) => (
          <Fragment key={t}>
            <line class="tl-axis" x1={x(t)} x2={x(t)} y1={bottom} y2={bottom + 5} />
            <text class="tl-tick num" x={x(t)} y={bottom + 18} text-anchor={anchor(x(t))}>{t} s</text>
          </Fragment>
        ))}
      </svg>
    </div>
  )
}

const Legend = ({ entries }: { entries: TimelineView['legend'] }) => (
  <div class="tl-legend">
    {entries.map((e) => (
      <span key={e.class}>
        <span class={`sw ${e.class}`} />
        {e.label}
      </span>
    ))}
  </div>
)

interface TheirProps { kills: ComparedKill[]; spec: Spec; longest: number }

function TheirTimeline(props: TheirProps) {
  const [at, setAt] = useState(0)
  return <TheirTimelineView {...props} at={at} onPick={setAt} />
}

export function TheirTimelineView({ kills, spec, longest, at, onPick }: TheirProps & { at: number; onPick: (at: number) => void }) {
  const { pick, pull, timeline } = kills[at]
  return (
    <div class="theirs">
      <div class="timeline-head">
        <strong>Best similar kills: their timeline</strong>
        <span class="num small">rank {pick.rank} · {f1(pull.duration_s)} s</span>
      </div>
      <div class="seg" role="group" aria-label="Whose timeline">
        {kills.map((k, i) => (
          <button type="button" key={k.pick.rank} aria-pressed={i === at} onClick={() => onPick(i)}>
            {k.pick.name} <span class="num">#{k.pick.rank}</span>
          </button>
        ))}
      </div>
      <TimelineChart view={timelineView(pull, timeline, spec)} longest={longest} />
    </div>
  )
}

function Timeline({ card: { timeline, aliveNote }, similar }: { card: Card; similar?: SimilarPull }) {
  const state = useSession(similar?.key)
  const kills = state?.step === 'done' ? state.kills : undefined
  const longest = kills && Math.max(timeline.duration, ...kills.map((k) => k.pull.duration_s))
  return (
    <div class="card timeline">
      <div class="timeline-head">
        <strong>Timeline</strong>
        <span class="num small">{aliveNote}</span>
      </div>
      {!timeline.missing && <Legend entries={timeline.legend} />}
      <TimelineChart view={timeline} longest={longest} />
      {timeline.missing && <p class="hint">Drop this night's log to see the timeline.</p>}
      {similar && kills && longest && <TheirTimeline key={similar.key} kills={kills} spec={similar.spec as Spec} longest={longest} />}
    </div>
  )
}

function cellContent(c: Cell) {
  if ('chip' in c) return <TierChip tier={c.chip} text={c.text} />
  if ('text' in c) return c.dim ? <span class="dim">{c.text}</span> : c.text
  return (
    <div class="spells">
      {c.spells.map((s, i) => (
        <Spell key={i} name={s.name}>{s.bad ? <strong class="bad">{s.name}</strong> : s.name}</Spell>
      ))}
    </div>
  )
}

const EvidenceTable = ({ table }: { table: Table }) => (
  <div class="inset">
    <table class={`t ${table.class}`}>
      <thead>
        <tr>
          {table.columns.map((c) => (
            <th key={c.label} scope="col" class={c.left ? 'left' : undefined}>{c.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row, i) => (
          <tr key={i}>
            {row.map((c, j) =>
              j === 0 ? <th key={j} scope="row" class={c.class}>{cellContent(c)}</th> : <td key={j} class={c.class}>{cellContent(c)}</td>,
            )}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)

function Finding({ a }: { a: Article }) {
  return (
    <article class={`card finding tier-${a.tier.toLowerCase()}`}>
      <div class="finding-head">
        <TierChip tier={a.tier} />
        <span class="finding-icons">
          {a.icons.map((n) => (
            <Icon key={n} name={n} size={32} />
          ))}
        </span>
        <h3>{a.title}</h3>
      </div>
      {a.body.map((t, i) => (
        <Line key={i} text={t} />
      ))}
      {a.table && <EvidenceTable table={a.table} />}
      {a.deaths?.map((d) => (
        <div class="death-block" key={d.at}>
          {d.title && <h4>{d.title}</h4>}
          <Line text={d.text} />
          <div class="inset">
            <table class="t">
              <thead>
                <tr>
                  <th scope="col">Before death</th>
                  <th scope="col" class="left">Ability</th>
                  <th scope="col">Damage</th>
                  <th scope="col" class="left">Tag</th>
                </tr>
              </thead>
              <tbody>
                {d.recap.map((h, i) => (
                  <tr key={i}>
                    <td class="num">{h.dt}</td>
                    <th scope="row" class={`left${h.avoidable ? ' bad' : ''}`}>
                      <Spell name={h.ability} />
                    </th>
                    <td class="num">{h.amount}</td>
                    <td class={`left ${h.avoidable ? 'bad' : 'dim'}`}>{h.tag}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      {a.hits && a.hits.length > 0 && (
        <div class="inset">
          <table class="t hits">
            <thead>
              <tr>
                <th scope="col" class="left">Avoidable ability</th>
                <th scope="col">You</th>
                <th scope="col">Raid median</th>
                <th scope="col">Raid max</th>
              </tr>
            </thead>
            <tbody>
              {a.hits.map((h) => (
                <tr key={h.ability}>
                  <th scope="row" class="left">
                    <Spell name={h.ability} />
                  </th>
                  <td class={`num${h.bad ? ' bad' : ''}`}>{h.me}</td>
                  <td class="num">{h.median}</td>
                  <td class="num">{h.max}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  )
}

// Group rows are 36 px tall with 4 px between them; the caret points at the active one (T06 mock).
const GROUP_ROW = 40

function Score({ score }: { score: Card['score'] }) {
  const [active, setActive] = useState(0)
  if (!('groups' in score)) {
    return (
      <section class="card score" aria-label="Score">
        <div class="score-total">
          <span class="kpi-label">Score</span>
          <span class="score-value dim">—</span>
        </div>
        <div class="score-short">
          <strong>{score.note}</strong>
          <p>
            Alive on the boss <span class="num">{score.alive}</span>; a score needs <span class="num">{score.needs}</span>. Findings
            below still apply.
          </p>
        </div>
      </section>
    )
  }
  const g = score.groups[Math.min(active, score.groups.length - 1)]
  return (
    <section class="card score" aria-label="Score">
      <div class="score-total">
        <span class="kpi-label">Score</span>
        <div class="score-line">
          <span class={`score-value num tone-${score.band.toLowerCase()}`}>{score.value}</span>
          <span class="num score-of">/100</span>
        </div>
        <span class="small">against the sim baseline, play only, not gear</span>
      </div>
      <div class="score-groups">
        {score.groups.map((x, i) => (
          <button
            type="button"
            key={x.label}
            class={`score-group${x === g ? ' active' : ''}`}
            aria-pressed={x === g}
            aria-controls="score-items"
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onClick={() => setActive(i)}
          >
            <span class="score-label">{x.label}</span>
            <span class="score-track">
              {x.band && <span class={`score-fill tone-${x.band.toLowerCase()}`} style={{ width: `${Math.min(x.pct ?? 0, 100)}%` }} />}
            </span>
            <span class="num score-pts">
              <strong>{x.points}</strong>{x.of !== undefined && <> / {x.of}</>}
            </span>
          </button>
        ))}
        <span class="small dim">Hover a group for its items.</span>
      </div>
      <div class="score-pop" id="score-items" aria-live="polite">
        <span class="score-caret" aria-hidden="true" style={{ top: `${score.groups.indexOf(g) * GROUP_ROW + 12}px` }} />
        {/* Every group's panel is laid out in one grid cell so the card keeps the tallest one's height on hover. */}
        {score.groups.map((x) => (
          <div class={`score-panel${x === g ? '' : ' idle'}`} key={x.label}>
            <div class="score-panel-head">
              <span>{x.label}</span>
              <span class="num">
                {x.points}{x.of !== undefined && <> of {x.of}</>}
              </span>
            </div>
            <table class="t score-items">
              <thead>
                <tr>
                  <th scope="col" class="left">Item</th>
                  <th scope="col">You</th>
                  <th scope="col">Sim</th>
                  <th scope="col">Points</th>
                </tr>
              </thead>
              <tbody>
                {x.items.map((it) => (
                  <tr key={it.label}>
                    <th scope="row" class="left"><Spell name={it.icon} size={16}>{it.label}</Spell></th>
                    <td class={it.band === undefined ? 'muted nowrap' : `num${it.band === 'FIX' ? ' short' : ''}`}>{it.value}</td>
                    <td class="num muted">{it.baseline}</td>
                    <td class="num">
                      {it.points}
                      {it.of !== undefined && <span class="dim">/{it.of}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <span class="small">Full points at the sim's value.</span>
          </div>
        ))}
      </div>
    </section>
  )
}

function Side({ card }: { card: Card }) {
  return (
    <aside class="side">
      <div class="card side-card">
        <h3>Uptime on boss</h3>
        {card.uptimes.length === 0 && <p class="dim">— not alive in this pull</p>}
        {card.uptimes.map((u) => (
          <div class="meter" key={u.aura}>
            <div class="meter-head">
              <Spell name={u.aura} />
              <span class={`num${u.bad ? ' bad' : ''}`}>{u.value}</span>
            </div>
            <span class="meter-track">
              <span class="meter-fill" style={{ width: `${u.width}%` }} />
              {u.line !== undefined && <span class="meter-line" style={{ left: `${u.line}%` }} />}
            </span>
          </div>
        ))}
      </div>
      <div class="card side-card">
        <h3>Damage share</h3>
        {card.share.map((s) => (
          <div class="share" key={s.ability}>
            <Spell name={s.ability} />
            <span class="share-track">
              <span class="share-fill" style={{ width: `${s.width}%` }} />
            </span>
            <span class="num">{s.value}</span>
          </div>
        ))}
      </div>
      <div class="card side-card">
        <h3>Passed</h3>
        <ul class="passed">
          {card.passed.map((r) => (
            <li key={r.label}>
              <span class="ok">✓</span>
              <Spell name={r.icon}>{r.label}</Spell>
            </li>
          ))}
        </ul>
      </div>
      {card.facts.length > 0 && (
        <div class="card side-card">
          <h3>Not judged</h3>
          <table class="t facts">
            {card.facts.map((g) => (
              <tbody key={g.title}>
                <tr>
                  <th scope="rowgroup" class="left" colSpan={2}>{g.title}</th>
                </tr>
                {g.rows.map((r) => (
                  <tr key={r.label}>
                    <th scope="row" class="left"><Spell name={r.icon}>{r.label}</Spell></th>
                    <td class="num">{r.value}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </aside>
  )
}

// `similar` is undefined for a spec without a comparison.
export function PullCard({ card, prefix, similar }: { card: Card; prefix: string; similar?: SimilarPull }) {
  return (
    <div class="pullcard">
      <div class="nav-row">
        <a href={`#${prefix}`}>← Night summary</a>
        <nav aria-label="Pulls" class="pager">
          {card.prev !== undefined && <a href={`#${prefix}pull-${card.prev}`}>‹ Pull {card.prev}</a>}
          <span>{card.position}</span>
          {card.next !== undefined && <a href={`#${prefix}pull-${card.next}`}>Pull {card.next} ›</a>}
        </nav>
      </div>
      <div class="card-head">
        <div class="intro">
          <span class="eyebrow">Pull card</span>
          <h1>{card.title}</h1>
          <span class="lede">{card.outcome}</span>
        </div>
        <div class="tier-chips">{TIERS.map((t) => <TierChip key={t} tier={t} text={`${card.tiers[t]} ${t}`} quiet={card.tiers[t] === 0} />)}</div>
      </div>
      <Score score={card.score} />
      <div class="kpis">
        {card.kpis.map((k) => (
          <div class="kpi" key={k.label}>
            <span class="kpi-label">{k.icon ? <Spell name={k.icon} size={16}>{k.label}</Spell> : k.label}</span>
            <span class="kpi-value num">
              <span class={k.bad ? 'bad' : undefined}>{k.value}</span>
              {k.of && <span class="of">{k.of}</span>}
            </span>
          </div>
        ))}
      </div>
      <Timeline card={card} similar={similar} />
      <div class="card-body">
        <div class="articles">
          {card.articles.length === 0 && <p class="hint">No finding fired in this pull.</p>}
          {card.articles.map((a) => (
            <Finding key={a.kind} a={a} />
          ))}
        </div>
        <Side card={card} />
      </div>
      {similar && <Similar key={similar.key} of={similar} />}
    </div>
  )
}
