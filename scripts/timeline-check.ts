// Plan 007 D9: the timeline primitives agree with the oracle-checked report. Run on test-logs/ in
// CI (scripts/timeline.test.ts) and on the fixture by `npm run oracle`.
import { overlap, type Segment } from '../src/core/pull.ts'
import type { Report } from '../src/specs/deep-sub/report.ts'
import type { Rules } from '../src/specs/deep-sub/rules.ts'
import type { Timeline } from '../src/specs/deep-sub/timeline.ts'

export function checkTimelines(report: Report, timelines: Timeline[], rules: Rules): string[] {
  const out: string[] = []
  if (timelines.length !== report.pulls.length) {
    return [`timelines ${timelines.length} ≠ pulls ${report.pulls.length}`]
  }
  report.pulls.forEach((pull, k) => {
    const tl = timelines[k]
    const fail = (key: string, msg: string) => out.push(`pull ${pull.pull} ${key}: ${msg}`)

    const casts: Record<string, number> = {}
    for (const c of tl.casts) casts[c.spell] = (casts[c.spell] ?? 0) + 1
    for (const spell of new Set([...Object.keys(casts), ...Object.keys(pull.casts)])) {
      if (casts[spell] !== pull.casts[spell]) fail(`casts.${spell}`, `timeline ${casts[spell] ?? 0} ≠ report ${pull.casts[spell] ?? 0}`)
    }

    if (tl.alive.length !== pull.alive_segments.length) {
      fail('alive_segments', `timeline ${tl.alive.length} segments ≠ report ${pull.alive_segments.length}`)
    } else {
      tl.alive.forEach(([a, b], i) => {
        const [x, y] = pull.alive_segments[i]
        if (Math.abs(a - x) > 0.05 || Math.abs(b - y) > 0.05) fail(`alive_segments[${i}]`, `timeline [${a}, ${b}] ≠ report [${x}, ${y}]`)
      })
    }

    if (pull.alive_s === 0) return
    const alive = tl.alive as Segment[]
    for (const aura of rules.spec.uptime_auras) {
      const up = tl.auras.filter((a) => a.aura === aura).reduce((sum, a) => sum + overlap(a.from, a.to, alive), 0)
      const pct = (up / pull.alive_s) * 100
      const want = pull.uptime_pct[aura]
      if (Math.abs(pct - want) > 0.5) fail(`uptime_pct.${aura}`, `timeline ${pct.toFixed(2)} ≠ report ${want}`)
    }
  })
  return out
}
