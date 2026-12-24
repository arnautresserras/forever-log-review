import { useEffect } from 'preact/hooks'
import { Icon, Spell, TierChip } from './icon.tsx'
import type { BossSection, DiedTo, FindingRow, LeftOutRow, OtherRow, OverviewRow, PullRow, ScoreRow, Summary, TierTable, Trend } from './summary.ts'
import { plural } from './format.ts'
import { TIERS } from './summary.ts'
import type { Tier } from './specs/spec.ts'
import type { Band } from './specs/score.ts'

const legend: Record<Tier, string> = { FIX: 'mistake to fix', WATCH: 'near-miss', INFO: 'context, not a mistake' }
const tally = (t: Record<Tier, number>) => TIERS.map((k) => t[k]).join('·')

const tone = (band: Band | undefined) => (band ? `tone-${band.toLowerCase()}` : 'dim')

function Delta({ d }: { d: ScoreRow['delta'] }) {
  return d ? <span class={`delta ${d.sign}`}>{d.text}</span> : null
}

function Kpis({ s }: { s: BossSection }) {
  const { night, delta } = s.score
  return (
    <div class="kpis">
      <div class="kpi lead">
        <span class="kpi-label">Night score</span>
        <span class="kpi-value num">
          <span class={tone(night.band)}>{night.value}</span> <Delta d={delta} />
        </span>
      </div>
      {s.kpis.map((k) => (
        <div class="kpi" key={k.label}>
          <span class="kpi-label">{k.icon ? <Spell name={k.icon} size={16}>{k.label}</Spell> : k.label}</span>
          <span class="kpi-value num">{k.value}</span>
        </div>
      ))}
    </div>
  )
}

function Chart({ s, prefix }: { s: BossSection; prefix: string }) {
  return (
    <section class="block">
      <div class="head">
        <h3>Findings per pull</h3>
      </div>
      <div class="card">
        <div class="legend-row">
          <div class="legend">
            {TIERS.map((t) => (
              <span key={t}>
                <TierChip tier={t} />
                {legend[t]}
              </span>
            ))}
          </div>
        </div>
        <div class="columns">
          {s.chart.map((c) => (
            <a
              key={c.pull}
              href={`#${prefix}pull-${c.pull}`}
              class="column"
              aria-label={`Pull ${c.pull}: ${TIERS.map((t) => `${c.tiers[t]} ${t}`).join(', ')}`}
            >
              <span class="stack">
                {TIERS.flatMap((t) => Array.from({ length: c.tiers[t] }, (_, i) => <span key={`${t}${i}`} class={`blk ${t.toLowerCase()}`} />))}
              </span>
              <span class="num tally-n">{tally(c.tiers)}</span>
              <span class="pull-n">{c.pull}</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}

function TrendCell({ trend }: { trend: Trend | undefined }) {
  return (
    <td class="left nowrap">
      {trend ? (
        <>
          <span class="num soft">{trend.from}</span> <span class="dim">→</span>{' '}
          <span class={`num ${trend.worse ? 'worse' : 'soft'}`}>
            {trend.to} {trend.arrow}
          </span>
        </>
      ) : (
        <span class="dim">—</span>
      )}
    </td>
  )
}

// Sparkline box in px, as the T06 mock; scored pulls span the y range between the pads.
const SPARK_W = 220
const SPARK_H = 48
const SPARK_X = 4
const SPARK_TOP = 12
const SPARK_BOTTOM = 41

function Spark({ score, axis }: { score: ScoreRow; axis: number[] }) {
  const pts = score.spark
  const scored = pts.flatMap((p) => (p.score === null ? [] : [p.score]))
  const lo = Math.min(...scored)
  const hi = Math.max(...scored)
  const x = (i: number) => (pts.length > 1 ? SPARK_X + (i * (SPARK_W - 2 * SPARK_X)) / (pts.length - 1) : SPARK_W / 2)
  const y = (v: number) => (hi > lo ? SPARK_BOTTOM - ((v - lo) / (hi - lo)) * (SPARK_BOTTOM - SPARK_TOP) : (SPARK_TOP + SPARK_BOTTOM) / 2)
  // A pull too short to score breaks the line.
  const runs: string[][] = [[]]
  pts.forEach((p, i) => {
    if (p.score === null) runs.push([])
    else (runs.at(-1) as string[]).push(`${x(i).toFixed(1)},${y(p.score).toFixed(1)}`)
  })
  const night = Number(score.night.value)
  return (
    <div class="strip">
      <svg class="spark" width={SPARK_W} height={SPARK_H} role="img" aria-label={`Score per pull: ${pts.map((p) => p.score ?? '—').join(', ')}`}>
        {scored.length > 0 && <line class="spark-night" x1={0} x2={SPARK_W} y1={y(night)} y2={y(night)} />}
        {runs.filter((r) => r.length > 1).map((r, i) => (
          <polyline key={i} class="spark-line" points={r.join(' ')} />
        ))}
        {pts.map((p, i) =>
          p.score === null ? null : (
            <circle key={p.pull} class={`spark-dot ${tone(p.band)}`} cx={x(i)} cy={y(p.score)} r={2.5}>
              <title>
                Pull {p.pull}: {p.score}
              </title>
            </circle>
          ),
        )}
      </svg>
      <div class="axis">
        {axis.map((n) => (
          <span key={n}>{n}</span>
        ))}
      </div>
    </div>
  )
}

function ScoreBlock({ s }: { s: BossSection }) {
  const sc = s.score
  return (
    <section class="block">
      <div class="head">
        <h3>Score</h3>
      </div>
      <div class="box">
        <table class="t findings">
          <thead>
            <tr>
              <th scope="col" class="left">Measure</th>
              <th scope="col" class="left">{s.span}</th>
              <th scope="col">Pulls</th>
              <th scope="col" class="left">Evidence</th>
              <th scope="col" class="left">{s.halves ?? 'Trend'}</th>
              {s.lastNight && <th scope="col">Last night · {s.lastNight}</th>}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">
                <div class="label">
                  <span class="label-main">Score vs sim</span>
                  <span class="small">night = average weighted by time on the boss</span>
                </div>
              </th>
              <td class="left">
                <Spark score={sc} axis={s.axis} />
              </td>
              <td>
                <span class="num count strong">{sc.scored}</span>
                <span class="num dim">/{sc.spark.length}</span>
              </td>
              <td class="left soft">
                {sc.night.band && (
                  <>
                    night <span class={`num ${tone(sc.night.band)} heavy`}>{sc.night.value}</span>;{' '}
                  </>
                )}
                {sc.evidence}
              </td>
              <TrendCell trend={sc.trend} />
              {s.lastNight && (
                <td class="num soft">
                  {sc.last ? <span class={tone(sc.last.band)}>{sc.last.value}</span> : <span class="dim">—</span>}
                  {sc.delta && (
                    <>
                      {' '}
                      <span class={`delta ${sc.delta.sign}`}>({sc.delta.text})</span>
                    </>
                  )}
                </td>
              )}
            </tr>
          </tbody>
        </table>
      </div>
      <span class="small dim">Dashed line: the night score. Pulls too short to score break the line and stay out of every average.</span>
    </section>
  )
}

function Row({ r, tier, s }: { r: FindingRow; tier: Tier; s: BossSection }) {
  const hit = { FIX: 'hit', WATCH: 'w', INFO: 'i' }[tier]
  return (
    <tr class={r.fired ? '' : 'quiet'}>
      <th scope="row">
        <div class="label-row">
          <Icon name={r.icon} size={24} />
          <span class="label-main">{r.label}</span>
        </div>
      </th>
      <td class="left">
        <div class="strip">
          <div class="squares">
            {r.strip.map((x) => (
              <span key={x.pull} class={`sq${x.hit ? ` ${hit}` : ''}`} title={`Pull ${x.pull}`} />
            ))}
          </div>
          <div class="axis">
            {s.axis.map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
        </div>
      </td>
      <td>
        <span class={`num count ${tier.toLowerCase()}-text`}>{r.fired}</span>
        <span class="num dim">/{r.strip.length}</span>
      </td>
      <td class="left soft">{r.evidence}</td>
      <TrendCell trend={r.trend} />
      {s.lastNight && <td class={`num${r.last && r.last !== '—' ? ' soft' : ' dim'}`}>{r.last ?? '—'}</td>}
    </tr>
  )
}

function Tiers({ t, s }: { t: TierTable; s: BossSection }) {
  return (
    <section class="block">
      <div class="head">
        <h3>
          <TierChip tier={t.tier} quiet={t.fired === 0} />
          {t.fired} of {t.rows.length} fired
        </h3>
      </div>
      <div class="box">
        <table class="t findings">
          <thead>
            <tr>
              <th scope="col" class="left">Finding</th>
              <th scope="col" class="left">{s.span}</th>
              <th scope="col">Pulls</th>
              <th scope="col" class="left">Evidence</th>
              <th scope="col" class="left">{s.halves ?? 'Trend'}</th>
              {s.lastNight && <th scope="col">Last night · {s.lastNight}</th>}
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r) => (
              <Row key={r.kind} r={r} tier={t.tier} s={s} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function DiedToCell({ d }: { d: DiedTo }) {
  return (
    <td class="left soft">
      {d ? (
        <Spell name={d.ability}>
          {d.ability} · {d.at}
        </Spell>
      ) : (
        <span class="dim">survived</span>
      )}
    </td>
  )
}

function ReviewedRow({ r, prefix }: { r: PullRow; prefix: string }) {
  return (
    <tr>
      <th scope="row" class="num left">
        {r.pull}
      </th>
      <td class="left">
        <div class="alive">
          <span class="bar-track">
            {r.segments.map((g, i) => (
              <span key={i} class="bar-fill" style={{ left: `${g.left}%`, width: `${g.width}%` }} />
            ))}
            {r.feigns.map((g, i) => (
              <span key={i} class="bar-fill feign" style={{ left: `${g.left}%`, width: `${g.width}%` }} title={g.title} />
            ))}
          </span>
          <span class="num muted nowrap">{r.alive}</span>
        </div>
      </td>
      <td class="num">{r.dps}</td>
      <td class="num">{r.rank}</td>
      {r.uptimes.map((u, i) => (
        <td class="num" key={i}>
          <span class={u.bad ? 'bad' : ''}>{u.value}</span>
        </td>
      ))}
      <td class="num">
        {r.casts}
        <span class="dim">/{r.possible}</span>
      </td>
      <DiedToCell d={r.diedTo} />
      <td class="num fix-text">{r.tiers.FIX}</td>
      <td class="num watch-text">{r.tiers.WATCH}</td>
      <td class="num info-text">{r.tiers.INFO}</td>
      <td>
        <a href={`#${prefix}pull-${r.pull}`}>Open</a>
      </td>
    </tr>
  )
}

// The build takes the columns from Alive to casts, the hits those from FIX to the card link.
function NotReviewedRow({ r, s }: { r: OtherRow; s: BossSection }) {
  return (
    <tr>
      <th scope="row" class="num left dim">
        {r.pull}
      </th>
      <td class="left dim" colSpan={4 + s.uptimeAuras.length}>{r.build} · not reviewed</td>
      <DiedToCell d={r.diedTo} />
      <td class="dim" colSpan={TIERS.length + 1}>{plural(r.avoidable, 'avoidable hit')}</td>
    </tr>
  )
}

function Pulls({ s, prefix }: { s: BossSection; prefix: string }) {
  return (
    <section class="block">
      <div class="head">
        <h3>Pulls</h3>
      </div>
      <div class="box">
        <table class="t pulls">
          <thead>
            <tr>
              <th scope="col" class="left">Pull</th>
              <th scope="col" class="left">Alive</th>
              <th scope="col">DPS</th>
              <th scope="col">Rank</th>
              {s.uptimeAuras.map((a) => (
                <th scope="col" key={a}>
                  <Spell name={a} size={16}>{a} %</Spell>
                </th>
              ))}
              <th scope="col">
                <Spell name={s.castsSpell} size={16}>{s.castsSpell} casts</Spell>
              </th>
              <th scope="col" class="left">Died to</th>
              {TIERS.map((t) => (
                <th scope="col" key={t}>
                  {t}
                </th>
              ))}
              <th scope="col">
                <span class="sr">Card</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {s.rows.map((r) =>
              'build' in r ? <NotReviewedRow key={r.pull} r={r} s={s} /> : <ReviewedRow key={r.pull} r={r} prefix={prefix} />,
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Unclassified({ s }: { s: BossSection }) {
  const u = s.unclassified
  if (!u) return null
  return (
    <section class="block">
      <div class="head">
        <h3>Unclassified abilities</h3>
      </div>
      <div class="box">
        <table class="t">
          <thead>
            <tr>
              <th scope="col" class="left">Spell</th>
              <th scope="col">Spell ID</th>
              <th scope="col">Hits</th>
              <th scope="col">Pulls</th>
            </tr>
          </thead>
          <tbody>
            {u.spells.map((sp) => (
              <tr key={sp.spellId}>
                <th scope="row" class="left">
                  {sp.name}
                </th>
                <td class="num">{sp.spellId}</td>
                <td class="num">{sp.hits}</td>
                <td class="num">{sp.pulls}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div class="card">
        <div class="legend-row">
          <span class="hint">
            Paste into <code>{u.target}</code>,{' '}
            {u.rekey && (
              <>
                replace the key <code>"{u.rekey.from}"</code> with <code>"{u.rekey.to}"</code>,{' '}
              </>
            )}
            then fix wrong tags.
          </span>
          <button type="button" class="btn" onClick={() => void navigator.clipboard.writeText(u.snippet)}>
            Copy
          </button>
        </div>
        <pre class="snippet">{u.snippet}</pre>
      </div>
    </section>
  )
}

// The pulls of the log that are not reviewed, with why (plan 009 D7).
export function LeftOutTable({ rows }: { rows: LeftOutRow[] }) {
  return (
    <table class="t">
      <thead>
        <tr>
          <th scope="col" class="left">Boss</th>
          <th scope="col">Time</th>
          <th scope="col" class="left">Why</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key}>
            <th scope="row" class="left">
              {r.encounter}
            </th>
            <td class="num">{r.time}</td>
            <td class="left soft">{r.reason}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function LeftOut({ rows }: { rows: LeftOutRow[] }) {
  if (rows.length === 0) return null
  return (
    <details class="card left-out">
      <summary class="hint">{plural(rows.length, 'pull')} left out</summary>
      <LeftOutTable rows={rows} />
    </details>
  )
}

function Overview({ rows, onOpen }: { rows: OverviewRow[]; onOpen: (id: string) => void }) {
  return (
    <div class="box">
      <table class="t overview">
        <thead>
          <tr>
            <th scope="col" class="left">Boss</th>
            <th scope="col">Pulls</th>
            <th scope="col">Kills</th>
            <th scope="col">Score</th>
            {TIERS.map((t) => (
              <th scope="col" key={t}>
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.encounterId}>
              <th scope="row" class="left">
                <button type="button" class="link" onClick={() => onOpen(r.encounterId)}>
                  {r.encounter}
                </button>
              </th>
              <td class="num">{r.pulls}</td>
              <td class="num">{r.kills}</td>
              <td class="num">
                <span class={tone(r.score.band)}>{r.score.value}</span> <Delta d={r.delta} />
              </td>
              {r.tiers.map((t) => (
                <td class={`num ${t.tier.toLowerCase()}-text`} key={t.tier}>
                  {t.fired}/{t.of}
                </td>
              ))}
              {r.tiers.length === 0 && TIERS.map((t) => <td class="num dim" key={t}>—</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export interface Folds {
  open: ReadonlySet<string>
  onToggle: (id: string) => void
  onOpen: (id: string) => void
  // The boss to scroll to after render; `onFocused` clears it once scrolled.
  focus: string | undefined
  onFocused: () => void
}

// `prefix` is '' for a dropped log, `night-<date>/` for a stored night.
export function Night({ summary, prefix, open, onToggle, onOpen, focus, onFocused }: { summary: Summary; prefix: string } & Folds) {
  useEffect(() => {
    if (focus === undefined) return
    document.getElementById(`boss-${focus}`)?.scrollIntoView({ block: 'start' })
    onFocused()
  }, [focus, onFocused])
  return (
    <>
      <div class="intro">
        <span class="eyebrow">{summary.eyebrow}</span>
        <h1>{summary.title}</h1>
        <span class="lede">{summary.sub}</span>
      </div>
      <LeftOut rows={summary.leftOut} />
      <Overview rows={summary.overview} onOpen={onOpen} />
      {summary.sections.map((s) => {
        const isOpen = open.has(s.encounterId)
        return (
          <section class={`boss${isOpen ? ' open' : ''}`} id={`boss-${s.encounterId}`} key={s.encounterId}>
            <h2>
              <button type="button" class="fold" aria-expanded={isOpen} onClick={() => onToggle(s.encounterId)}>
                <span class="fold-mark" aria-hidden="true">
                  {isOpen ? '▾' : '▸'}
                </span>
                {s.encounter}
                <span class="hint">{s.note}</span>
              </button>
            </h2>
            {isOpen && (
              <>
                <Kpis s={s} />
                {s.pulls.length > 0 && (
                  <>
                    <ScoreBlock s={s} />
                    <Chart s={s} prefix={prefix} />
                  </>
                )}
                {s.tables.map((t) => (
                  <Tiers key={t.tier} t={t} s={s} />
                ))}
                <Pulls s={s} prefix={prefix} />
                <Unclassified s={s} />
              </>
            )}
          </section>
        )
      })}
    </>
  )
}
