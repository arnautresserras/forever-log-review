// Plan 007 D9: the timeline primitives agree with the oracle-checked report. Run on test-logs/ in
// CI (scripts/timeline.test.ts) and on the fixture by `npm run oracle`.
import { isOwnBuild } from '../src/core/build.ts'
import { inWindow, overlap, without, type Segment } from '../src/core/pull.ts'
import type { Report } from '../src/core/shared.ts'
import type { Pull } from '../src/specs/deep-sub/report.ts'
import type { Rules } from '../src/specs/deep-sub/rules.ts'
import { readyWindows, type Timeline } from '../src/specs/deep-sub/timeline.ts'

export function checkTimelines(report: Report, timelines: (Timeline | undefined)[], rules: Rules): string[] {
  const out: string[] = []
  if (timelines.length !== report.pulls.length) {
    return [`timelines ${timelines.length} ≠ pulls ${report.pulls.length}`]
  }
  report.pulls.forEach((p, k) => {
    const tl = timelines[k]
    const fail = (key: string, msg: string) => out.push(`pull ${p.pull} ${key}: ${msg}`)
    const own = isOwnBuild(report.builds[k], rules.spec)
    if (own !== (tl !== undefined)) fail('timeline', own ? 'missing' : 'present for another build')
    if (!own || !tl) return
    const pull = p as Pull

    const casts: Record<string, number> = {}
    for (const c of tl.casts) casts[c.spell] = (casts[c.spell] ?? 0) + 1
    for (const spell of new Set([...Object.keys(casts), ...Object.keys(pull.casts)])) {
      if (casts[spell] !== pull.casts[spell]) fail(`casts.${spell}`, `timeline ${casts[spell] ?? 0} ≠ report ${pull.casts[spell] ?? 0}`)
    }

    if (tl.alive.length !== pull.alive_segments.length) {
      fail('alive_segments', `timeline ${tl.alive.length} segments ≠ report ${pull.alive_segments.length}`)
    } else {
      // The report rounds to 0.1 and the timeline to 0.0001, so one time can differ by 0.05 plus
      // half a stored unit plus float noise: 196.8512 is 196.9 in the report.
      tl.alive.forEach(([a, b], i) => {
        const [x, y] = pull.alive_segments[i]
        if (Math.abs(a - x) > 0.051 || Math.abs(b - y) > 0.051) fail(`alive_segments[${i}]`, `timeline [${a}, ${b}] ≠ report [${x}, ${y}]`)
      })
    }

    if (tl.adds.length !== pull.add_segments.length) {
      fail('add_segments', `timeline ${tl.adds.length} segments ≠ report ${pull.add_segments.length}`)
    } else {
      tl.adds.forEach(([a, b], i) => {
        const [x, y] = pull.add_segments[i]
        if (Math.abs(a - x) > 0.051 || Math.abs(b - y) > 0.051) fail(`add_segments[${i}]`, `timeline [${a}, ${b}] ≠ report [${x}, ${y}]`)
      })
    }
    for (const [spell, want] of Object.entries(pull.casts_on_boss)) {
      const n = tl.casts.filter((c) => c.spell === spell && !inWindow(tl.adds, c.t)).length
      if (n !== want) fail(`casts_on_boss.${spell}`, `timeline ${n} ≠ report ${want}`)
    }

    const windows = readyWindows(tl, rules.spec)
    const finishers = rules.spec.tracked_finishers.filter((s) => s !== 'Death Mark')
    if (windows.length !== pull.death_mark_waits.length) {
      fail('death_mark_waits', `timeline ${windows.length} windows ≠ report ${pull.death_mark_waits.length}`)
    } else {
      windows.forEach((w, i) => {
        const want = pull.death_mark_waits[i]
        const key = `death_mark_waits[${i}]`
        if (Math.abs(w.wait - want.wait_s) > 0.1) fail(`${key}.wait_s`, `timeline ${w.wait.toFixed(2)} ≠ report ${want.wait_s}`)
        if (w.cpAtReady !== want.cp_when_ready) fail(`${key}.cp_when_ready`, `timeline ${w.cpAtReady} ≠ report ${want.cp_when_ready}`)
        const held = w.held.reduce((sum, [a, b]) => sum + (b - a), 0)
        if (Math.abs(held - want.ready_4cp_s) > 0.1) fail(`${key}.ready_4cp_s`, `timeline ${held.toFixed(2)} ≠ report ${want.ready_4cp_s}`)
        const finisher = w.between.some((c) => finishers.includes(c.spell))
        if (finisher !== want.rupture_while_ready) fail(`${key}.rupture_while_ready`, `timeline ${finisher} ≠ report ${want.rupture_while_ready}`)
      })
    }

    const alive = tl.alive as Segment[]
    // As resourceMetrics: the whole span between two capped samples counts if it touches alive
    // time, minus its part on adds.
    let capped = 0
    for (let i = 1; i < tl.energy.length; i++) {
      const a = tl.energy[i - 1]
      const b = tl.energy[i]
      if (a.energy >= rules.spec.energy_cap && b.energy >= rules.spec.energy_cap && overlap(a.t, b.t, alive) > 0) capped += b.t - a.t - overlap(a.t, b.t, tl.adds)
    }
    if (Math.abs(capped - pull.energy_capped_s) > 0.1) fail('energy_capped_s', `timeline ${capped.toFixed(2)} ≠ report ${pull.energy_capped_s}`)

    if (pull.boss_s === 0) return
    const onBoss = without(alive, tl.adds)
    for (const aura of rules.spec.uptime_auras) {
      const up = tl.auras.filter((a) => a.aura === aura).reduce((sum, a) => sum + overlap(a.from, a.to, onBoss), 0)
      const pct = (up / pull.boss_s) * 100
      const want = pull.uptime_pct[aura]
      if (Math.abs(pct - want) > 0.5) fail(`uptime_pct.${aura}`, `timeline ${pct.toFixed(2)} ≠ report ${want}`)
    }
  })
  return out
}
