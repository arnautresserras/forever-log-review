import { Fragment } from 'preact'
import type { Article, Card, Part, Text } from './card.ts'
import type { Pull } from './specs/deep-sub/report.ts'
import { f1, TIERS } from './summary.ts'
import type { Tier } from './specs/deep-sub/rules.ts'

const chip = (t: Tier, text: string = t) => <span class={`chip ${t.toLowerCase()}`}>{text}</span>

const part = (x: Part, i: number) =>
  typeof x === 'string' ? x : <strong key={i} class={x.bad ? 'bad' : undefined}>{x.strong}</strong>
const Line = ({ text }: { text: Text }) => <p>{text.map(part)}</p>

// Marker labels of nearby markers go on a second row so they don't overlap.
const CROWDED_PCT = 14

function AliveBar({ p }: { p: Pull }) {
  const d = p.duration_s
  const at = (s: number) => (d ? (s / d) * 100 : 0)
  const step = [10, 15, 30, 60, 120].find((s) => d / s <= 7) ?? 300
  const ticks = Array.from({ length: Math.floor(d / step) + 1 }, (_, i) => i * step)
  const marks = [
    ...p.deaths.map((x) => ({ kind: 'death', s: x.at_s, label: `Died ${f1(x.at_s)} s`, sub: x.killing_blow?.ability ?? 'no recap' })),
    // A rez's segment starts at the first cast after it, so the rez time is approximate.
    ...p.alive_segments.slice(1).map(([start]) => {
      const died = p.deaths.findLast((x) => x.at_s <= start)
      return { kind: 'rez', s: start, label: `Battle-rez ≈${f1(start)} s`, sub: died ? `dead ${f1(start - died.at_s)} s` : '' }
    }),
  ].sort((a, b) => a.s - b.s)
  const rows: number[] = []
  marks.forEach((m, i) => {
    rows.push(i > 0 && at(m.s) - at(marks[i - 1].s) < CROWDED_PCT && rows[i - 1] === 0 ? 1 : 0)
  })
  const edge = (pct: number) => (pct < 8 ? ' start' : pct > 92 ? ' end' : '')
  return (
    <div class="lane" style={{ height: `${(marks.length ? 96 : 52) + Math.max(0, ...rows) * 34}px` }}>
      <span class="track" />
      {p.alive_segments.map(([a, b], i) => (
        <span key={i} class="seg" style={{ left: `${at(a)}%`, width: `${at(b - a)}%` }} />
      ))}
      {marks.map((m, i) => (
        <span key={`l${i}`} class={`flag ${m.kind}`} style={{ left: `${at(m.s)}%` }} />
      ))}
      {ticks.map((t) => (
        <span key={t} class={`tick num${edge(at(t))}`} style={{ left: `${at(t)}%` }}>
          {t} s
        </span>
      ))}
      {marks.map((m, i) => (
        <div key={`m${i}`} class={`mark ${m.kind}${edge(at(m.s))}`} style={{ left: `${at(m.s)}%`, top: `${52 + rows[i] * 34}px` }}>
          <span class="mark-label">{m.label}</span>
          {m.sub && <span class="mark-sub">{m.sub}</span>}
        </div>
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
          <p class="small">{d.note}</p>
        </div>
      ))}
      {a.hits && a.hits.length > 0 && (
        <div class="inset">
          <table class="t">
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
      {a.notes.map((n) => (
        <p key={n} class="muted">
          {n}
        </p>
      ))}
    </article>
  )
}

function Side({ card }: { card: Card }) {
  return (
    <aside class="side">
      <div class="card side-card">
        <div class="side-head">
          <h3>Uptime on boss</h3>
          <span class="small">{card.uptimeNote}</span>
        </div>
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
        <p class="dim">{card.cpCheck}</p>
      </div>
    </aside>
  )
}

export function PullCard({ card }: { card: Card }) {
  return (
    <div class="pullcard">
      <div class="nav-row">
        <a href="#">← Night summary</a>
        <nav aria-label="Pulls" class="pager">
          {card.prev !== undefined && <a href={`#pull-${card.prev}`}>‹ Pull {card.prev}</a>}
          <span>{card.position}</span>
          {card.next !== undefined && <a href={`#pull-${card.next}`}>Pull {card.next} ›</a>}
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
      <div class="kpis">
        {card.kpis.map((k) => (
          <div class="kpi" key={k.label}>
            <span class="kpi-label">{k.label}</span>
            <span class="kpi-value num">
              <span class={k.bad ? 'bad' : undefined}>{k.value}</span>
              {k.of && <span class="of">{k.of}</span>}
            </span>
            <span class="kpi-sub">{k.sub}</span>
          </div>
        ))}
      </div>
      <div class="card timeline">
        <div class="timeline-head">
          <strong>Alive segments</strong>
          <span class="num small">{card.aliveNote}</span>
        </div>
        <AliveBar p={card.pull} />
        <div class="placeholder">Cast timeline with Death Mark ready windows goes here (M5)</div>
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
