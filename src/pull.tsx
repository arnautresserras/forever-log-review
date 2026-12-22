import { Fragment } from 'preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Article, Card, Part, Text } from './card.ts'
import type { TimelineView } from './timeline.ts'
import { f1, TIERS } from './summary.ts'
import type { Tier } from './specs/deep-sub/rules.ts'

const chip = (t: Tier, text: string = t) => <span class={`chip ${t.toLowerCase()}`}>{text}</span>

const part = (x: Part, i: number) =>
  typeof x === 'string' ? x : <strong key={i} class={x.bad ? 'bad' : undefined}>{x.strong}</strong>
const Line = ({ text }: { text: Text }) => <p>{text.map(part)}</p>

// Layout of the timeline SVG in px, as the approved mock (plan 007 reference/design-timeline.html).
const NAMES = 120
const ROW = 30
const LANE = 22
const DM_LANE = 28
const CHART = 40
const AURA = 18

function TimelineChart({ view, readyCp }: { view: TimelineView; readyCp: number }) {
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

  const laneTops: number[] = []
  let y = top + LANE
  for (const l of view.lanes) {
    laneTops.push(y)
    y += l.name === view.dm ? DM_LANE : LANE
  }
  const lanesEnd = y
  const dmTop = laneTops[view.lanes.findIndex((l) => l.name === view.dm)]
  const cpTop = lanesEnd + 18
  const cpY = (cp: number) => cpTop + CHART - (cp / view.cpMax) * CHART
  const enTop = cpTop + 60
  const enY = (e: number) => enTop + CHART - (e / view.energyMax) * CHART
  const auraTop = enTop + 76
  const bottom = view.missing ? top + 26 : auraTop + view.auras.length * AURA

  const step = (pts: { t: number; v: number }[], end?: number) =>
    pts.map((p, i) => (i ? `H${x(p.t)} V${p.v}` : `M${x(p.t)} ${p.v}`)).join(' ') + (end === undefined ? '' : ` H${end}`)
  const anchor = (px: number) => (px - NAMES < 20 ? 'start' : width - px < 20 ? 'end' : 'middle')

  return (
    <div class="tl-scroll" ref={box}>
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
                <text class="tl-name" x={0} y={laneTops[i] + (l.name === view.dm ? 16 : 15)}>{l.name}</text>
                <line class="tl-grid" x1={NAMES} x2={width} y1={laneTops[i] + (l.name === view.dm ? DM_LANE : LANE)} y2={laneTops[i] + (l.name === view.dm ? DM_LANE : LANE)} />
              </Fragment>
            ))}
            {view.windows.map((w, i) => {
              const tier = w.tier?.toLowerCase() ?? 'none'
              return (
                <Fragment key={i}>
                  <g class={`tl-window ${tier}`}>
                    <title>{w.title}</title>
                    <rect class="tl-band" x={x(w.ready)} y={top + 18} width={x(w.cast) - x(w.ready)} height={lanesEnd - top - 18} />
                    {dmTop !== undefined && <rect class="tl-ready" x={x(w.ready)} y={dmTop + 2} width={x(w.cast) - x(w.ready)} height={20} />}
                    {dmTop !== undefined && w.tier && w.held.map(([a, b], j) => (
                      <rect key={j} class="tl-held" x={x(a)} y={dmTop + 2} width={x(b) - x(a)} height={20} />
                    ))}
                  </g>
                  <text class={`tl-wait num ${tier}`} x={(x(w.ready) + x(w.cast)) / 2} y={top + 14} text-anchor="middle">
                    {f1(w.wait)} s
                  </text>
                </Fragment>
              )
            })}
            {view.lanes.map((l, i) =>
              l.marks.map((m, j) => {
                const ty = laneTops[i]
                if (l.name === view.dm) {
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
                return <rect key={`${i}-${j}`} class={`tl-mark${i === view.lanes.length - 1 ? ' other' : ''}`} x={x(m.t) - 1} y={ty + 5} width={2} height={12}><title>{m.title}</title></rect>
              }),
            )}

            <text class="tl-name" x={0} y={cpTop + 24}>Combo points</text>
            {[0, readyCp, view.cpMax].map((v) => (
              <Fragment key={v}>
                <line class={`tl-grid${v === readyCp ? ' dash' : ''}`} x1={NAMES} x2={width} y1={cpY(v)} y2={cpY(v)} />
                <text class="tl-scale num" x={NAMES - 6} y={cpY(v) + 3.5} text-anchor="end">{v}</text>
              </Fragment>
            ))}
            <path class="tl-cp" d={step(view.cp.map((p) => ({ t: p.t, v: cpY(p.cp) })), width)} />

            <text class="tl-name" x={0} y={enTop + 24}>Energy</text>
            {[0, view.energyMax].map((v) => (
              <Fragment key={v}>
                <line class="tl-grid" x1={NAMES} x2={width} y1={enY(v)} y2={enY(v)} />
                <text class="tl-scale num" x={NAMES - 6} y={enY(v) + 3.5} text-anchor="end">{v}</text>
              </Fragment>
            ))}
            {view.capped.map((c, i) => (
              <line key={i} class="tl-capped" x1={x(c.from)} x2={x(c.to)} y1={enTop} y2={enTop}><title>{c.title}</title></line>
            ))}
            <path class="tl-energy" d={step(view.energy.map((p) => ({ t: p.t, v: enY(p.energy) })))} />
            {view.energy.map((p, i) => p.title && <circle key={i} class="tl-hit" cx={x(p.t)} cy={enY(p.energy)} r={4}><title>{p.title}</title></circle>)}

            <text class="tl-head" x={0} y={auraTop - 10}>ON BOSS</text>
            {view.auras.map((a, i) => {
              const ay = auraTop + i * AURA
              return (
                <Fragment key={a.aura}>
                  <text class="tl-name" x={0} y={ay + 9}>{a.aura}</text>
                  <rect class="tl-track" x={NAMES} y={ay} width={plot} height={10} rx={2} />
                  {a.spans.map((s, j) => (
                    <rect key={j} class="tl-aura" x={x(s.from)} y={ay} width={x(s.to) - x(s.from)} height={10} fill-opacity={s.stacks === undefined ? undefined : 0.2 + (0.8 * s.stacks) / view.deadlyMax}>
                      <title>{s.title}</title>
                    </rect>
                  ))}
                </Fragment>
              )
            })}
          </>
        )}

        {view.dead.map(([a, b], i) => (
          <rect key={i} class="tl-dead" x={x(a)} y={top} width={x(b) - x(a)} height={bottom - top}><title>Dead {f1(a)}–{f1(b)} s</title></rect>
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
        {view.ticks.map((t) => (
          <Fragment key={t}>
            <line class="tl-axis" x1={x(t)} x2={x(t)} y1={bottom} y2={bottom + 5} />
            <text class="tl-tick num" x={x(t)} y={bottom + 18} text-anchor={anchor(x(t))}>{t} s</text>
          </Fragment>
        ))}
      </svg>
    </div>
  )
}

function Legend({ card }: { card: Card }) {
  const { timeline: v, readyCp, waitFix, waitNear } = card
  const items: [string, string][] = [
    ['ready', `${v.dm} ready`],
    ['fix', `At ${readyCp}+ CP ≥${waitFix} s`],
    ['watch', `At ${readyCp}+ CP ${waitNear[0]}–${waitNear[1]} s`],
    ['hl', `${v.finishers.join(' or ')} while ready`],
    ['cp', 'Combo points'],
    ['energy', 'Energy'],
    ['capped', 'Energy capped'],
    ['deadly', `Deadly stacks 1–${v.deadlyMax}`],
    ['dead', 'Dead'],
    ...(v.adds.length ? ([['adds', 'On adds']] as [string, string][]) : []),
  ]
  return (
    <div class="tl-legend">
      {items.map(([k, label]) => (
        <span key={k}>
          <span class={`sw ${k}`} />
          {label}
        </span>
      ))}
    </div>
  )
}

function Waits({ card }: { card: Card }) {
  const [nearMin, nearMax] = card.waitNear
  return (
    <div class="inset">
      <table class="t waits">
        <thead>
          <tr>
            <th scope="col" class="left">#</th>
            <th scope="col">Waited</th>
            <th scope="col">At {card.readyCp}+ CP</th>
            <th scope="col">CP at ready</th>
            <th scope="col" class="left">Rupture</th>
            <th scope="col" class="left">Cast while ready</th>
          </tr>
        </thead>
        <tbody>
          {card.pull.death_mark_waits.map((w, i) => {
            const held = w.ready_4cp_s >= card.waitFix ? 'bad' : w.ready_4cp_s >= nearMin && w.ready_4cp_s < nearMax ? 'watch-text' : ''
            return (
              <tr key={i}>
                <th scope="row" class="num left">
                  {i + 1}
                </th>
                <td class="num">{f1(w.wait_s)} s</td>
                <td class={`num ${held}`}>{f1(w.ready_4cp_s)} s</td>
                <td class="num">{w.cp_when_ready}</td>
                <td class="left">{w.rupture_while_ready ? chip('FIX', 'YES') : <span class="dim">no</span>}</td>
                <td class="left soft">
                  {w.casts_while_ready.map((s, j) => (
                    <Fragment key={j}>
                      {j > 0 && ', '}
                      {s === 'Rupture' ? <strong class="bad">{s}</strong> : s}
                    </Fragment>
                  ))}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Finding({ a, card }: { a: Article; card: Card }) {
  return (
    <article class="card finding">
      <div class="finding-head">
        {chip(a.tier)}
        <h3>{a.title}</h3>
      </div>
      {a.body.map((t, i) => (
        <Line key={i} text={t} />
      ))}
      {a.waits && <Waits card={card} />}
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
                      {h.ability}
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
                    {h.ability}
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
              <span class={`score-fill tone-${x.band.toLowerCase()}`} style={{ width: `${Math.min(x.pct, 100)}%` }} />
            </span>
            <span class="num score-pts">
              <strong>{x.points}</strong> / {x.of}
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
                {x.points} of {x.of}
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
                    <th scope="row" class="left">{it.label}</th>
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
              <span>{u.aura}</span>
              <span class={`num${u.bad ? ' bad' : ''}`}>{u.value}</span>
            </div>
            <span class="meter-track">
              <span class="meter-fill" style={{ width: `${u.width}%` }} />
              {u.line && <span class="meter-line" style={{ left: `${card.lineAt}%` }} />}
            </span>
          </div>
        ))}
      </div>
      <div class="card side-card">
        <h3>Damage share</h3>
        {card.share.map((s) => (
          <div class="share" key={s.ability}>
            <span>{s.ability}</span>
            <span class="share-track">
              <span class="share-fill" style={{ width: `${s.width}%` }} />
            </span>
            <span class="num">{s.value}</span>
          </div>
        ))}
      </div>
      <div class="card side-card">
        <h3>Passed</h3>
        {card.passed.map((line) => (
          <p key={line}>
            <span class="ok">✓</span> {line}
          </p>
        ))}
      </div>
    </aside>
  )
}

export function PullCard({ card, prefix }: { card: Card; prefix: string }) {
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
        <div class="tier-chips">{TIERS.map((t) => chip(t, `${card.tiers[t]} ${t}`))}</div>
      </div>
      <Score score={card.score} />
      <div class="kpis">
        {card.kpis.map((k) => (
          <div class="kpi" key={k.label}>
            <span class="kpi-label">{k.label}</span>
            <span class="kpi-value num">
              <span class={k.bad ? 'bad' : undefined}>{k.value}</span>
              {k.of && <span class="of">{k.of}</span>}
            </span>
          </div>
        ))}
      </div>
      <div class="card timeline">
        <div class="timeline-head">
          <strong>Timeline</strong>
          <span class="num small">{card.aliveNote}</span>
        </div>
        {!card.timeline.missing && <Legend card={card} />}
        <TimelineChart view={card.timeline} readyCp={card.readyCp} />
        {card.timeline.missing && <p class="hint">Drop this night's log to see the timeline.</p>}
      </div>
      <div class="card-body">
        <div class="articles">
          {card.articles.length === 0 && <p class="hint">No finding fired in this pull.</p>}
          {card.articles.map((a) => (
            <Finding key={a.kind} a={a} card={card} />
          ))}
        </div>
        <Side card={card} />
      </div>
    </div>
  )
}
