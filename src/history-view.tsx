import type { BossHistory } from './history.ts'
import { Icon, TierChip } from './icon.tsx'
import type { Spec } from './specs/spec.ts'

const short = (night: string) =>
  new Date(`${night}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export function HistoryView({ grid, player, spec }: { grid: BossHistory[]; player: string | undefined; spec: Spec | undefined }) {
  return (
    <>
      <div class="intro">
        <span class="eyebrow">History</span>
        {player && spec && (
          <h1 class="label-row">
            <Icon name={spec.rules.spec.class} size={36} />
            {player}
          </h1>
        )}
      </div>
      {grid.length === 0 && <p class="lede">No stored nights.</p>}
      {grid.map((b) => (
        <section class="block" key={b.encounterId}>
          <div class="head">
            <h2>{b.encounter}</h2>
          </div>
          <div class="box">
            <table class="t history">
              <thead>
                <tr>
                  <th scope="col" class="left">Finding</th>
                  {b.nights.map((n) => (
                    <th scope="col" key={n}>
                      <a href={`#night-${n}`}>{short(n)}</a>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr class="score-row">
                  <th scope="row" class="left">
                    <span class="label-main">Score vs sim</span> <span class="small">· night average</span>
                  </th>
                  {b.score.map((v, i) => (
                    <td key={b.nights[i]} class={`num heavy ${v.band ? `tone-${v.band.toLowerCase()}` : 'dim'}`}>
                      {v.value}
                    </td>
                  ))}
                </tr>
                {b.rows.map((r) => (
                  <tr key={r.kind}>
                    <th scope="row" class="left">
                      <div class="label-row">
                        <TierChip tier={r.tier} quiet={r.cells.every((c) => !c.fired)} />
                        <Icon name={r.icon} size={20} />
                        {r.label}
                      </div>
                    </th>
                    {r.cells.map((c, i) => (
                      <td key={b.nights[i]} class={`num${c.fired ? '' : ' dim'}`}>
                        {c.fired === null ? '—' : `${c.fired}/${c.pulls}`}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </>
  )
}
