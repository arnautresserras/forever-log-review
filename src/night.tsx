import type { BossSection, FindingRow, Summary, TierTable } from './summary.ts'
import { TIERS } from './summary.ts'
import type { Tier } from './specs/deep-sub/rules.ts'

const chip = (t: Tier) => <span class={`chip ${t.toLowerCase()}`}>{t}</span>
const legend: Record<Tier, string> = { FIX: 'mistake to fix', WATCH: 'near-miss', INFO: 'context, not a mistake' }
const tierNote: Record<Tier, string> = { FIX: 'thresholds from the rules config', WATCH: 'near-misses', INFO: 'shown with their caveats' }
const tally = (t: Record<Tier, number>) => TIERS.map((k) => t[k]).join('·')

function Kpis({ s }: { s: BossSection }) {
  return (
    <div class="kpis">
      {s.kpis.map((k) => (
        <div class="kpi" key={k.label}>
          <span class="kpi-label">{k.label}</span>
          <span class="kpi-value num">{k.value}</span>
          <span class="kpi-sub">{k.sub}</span>
        </div>
      ))}
    </div>
  )
}

function Chart({ s }: { s: BossSection }) {
  return (
    <section class="block">
      <div class="head">
        <h3>Findings per pull</h3>
        <span class="hint">FIX · WATCH · INFO kinds per pull. Select a pull to open its card.</span>
      </div>
      <div class="card">
        <div class="legend-row">
          <div class="legend">
            {TIERS.map((t) => (
              <span key={t}>
                {chip(t)}
                {legend[t]}
              </span>
            ))}
          </div>
          <span class="small">{s.chartNote}</span>
        </div>
        <div class="columns">
          {s.chart.map((c) => (
            <a
              key={c.pull}
              href={`#pull-${c.pull}`}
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

function Row({ r, tier, s }: { r: FindingRow; tier: Tier; s: BossSection }) {
  const hit = { FIX: 'hit', WATCH: 'w', INFO: 'i' }[tier]
  return (
    <tr class={r.fired ? '' : 'quiet'}>
      <th scope="row">
        <div class="label">
          <span class="label-main">{r.label}</span>
          <span class="label-sub">{r.sub}</span>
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
      <td class="left nowrap">
        {r.trend ? (
          <>
            <span class="num soft">{r.trend.from}</span> <span class="dim">→</span>{' '}
            <span class={`num ${r.trend.worse ? 'worse' : 'soft'}`}>
              {r.trend.to} {r.trend.arrow}
            </span>
          </>
        ) : (
          <span class="dim">—</span>
        )}
      </td>
    </tr>
  )
}

function Tiers({ t, s }: { t: TierTable; s: BossSection }) {
  return (
    <section class="block">
      <div class="head">
        <h3>
          {chip(t.tier)}
          {t.fired} of {t.rows.length} fired
        </h3>
        <span class="hint">
          {t.rows.length} kinds checked · {tierNote[t.tier]}
        </span>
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

function Pulls({ s }: { s: BossSection }) {
  return (
    <section class="block">
      <div class="head">
        <h3>Pulls</h3>
        <span class="hint">{s.uptimeNote}</span>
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
                  {a} %
                </th>
              ))}
              <th scope="col">{s.castsSpell} casts</th>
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
            {s.rows.map((r) => (
              <tr key={r.pull}>
                <th scope="row" class="num left">
                  {r.pull}
                </th>
                <td class="left">
                  <div class="alive">
                    <span class="bar-track">
                      {r.segments.map((g, i) => (
                        <span key={i} class="bar-fill" style={{ left: `${g.left}%`, width: `${g.width}%` }} />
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
                <td class="left soft">{r.diedTo ?? <span class="dim">survived</span>}</td>
                <td class="num fix-text">{r.tiers.FIX}</td>
                <td class="num watch-text">{r.tiers.WATCH}</td>
                <td class="num info-text">{r.tiers.INFO}</td>
                <td>
                  <a href={`#pull-${r.pull}`}>Open</a>
                </td>
              </tr>
            ))}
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
        <span class="hint">Creature spells that hit the raid and have no tag in the encounter rules.</span>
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
            Paste into <code>{u.target}</code>, then change each <code>"unavoidable"</code> tag that is wrong.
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

export function Night({ summary }: { summary: Summary }) {
  const many = summary.sections.length > 1
  return (
    <>
      <div class="intro">
        <span class="eyebrow">{summary.eyebrow}</span>
        <h1>{summary.title}</h1>
        <span class="lede">{summary.sub}</span>
      </div>
      {summary.sections.map((s) => (
        <section class="boss" key={s.encounterId}>
          {many && (
            <div class="head">
              <h2>{s.encounter}</h2>
              <span class="hint">{s.note}</span>
            </div>
          )}
          <Kpis s={s} />
          <Chart s={s} />
          {s.tables.map((t) => (
            <Tiers key={t.tier} t={t} s={s} />
          ))}
          <Pulls s={s} />
          <Unclassified s={s} />
        </section>
      ))}
      <footer class="notes">
        {summary.footer.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </footer>
    </>
  )
}
