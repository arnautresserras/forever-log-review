// Plan 007 D9: the timeline primitives agree with the oracle-checked report. Run on test-logs/ in
// CI (scripts/timeline.test.ts) and on the fixture by `npm run oracle`.
import { isOwnBuild } from '../src/core/build.ts'
import { aliveTime, inWindow, overlap, without, type Segment } from '../src/core/pull.ts'
import type { Report, SharedPull } from '../src/core/shared.ts'
import { round1 } from '../src/core/num.ts'
import type { OwnPull as BeastMasteryPull } from '../src/specs/beast-mastery/report.ts'
import type { Rules as BeastMasteryRules } from '../src/specs/beast-mastery/rules.ts'
import {
  affordable, autoShotGaps, bossSegments, cooldownHolds, petGaps, type Timeline as BeastMasteryTimeline,
} from '../src/specs/beast-mastery/timeline.ts'
import type { Pull } from '../src/specs/deep-sub/report.ts'
import type { Rules } from '../src/specs/deep-sub/rules.ts'
import { readyWindows, type Timeline } from '../src/specs/deep-sub/timeline.ts'
import { pctAfter } from '../src/core/mana.ts'
import type { OwnPull } from '../src/specs/enhancement/report.ts'
import type { Rules as EnhancementRules } from '../src/specs/enhancement/rules.ts'
import {
  maelstromHolds, stormstrikeHolds, windfuryGaps, type Hold, type Timeline as EnhancementTimeline,
} from '../src/specs/enhancement/timeline.ts'
import type { BaseRules, SharedTimeline } from '../src/specs/spec.ts'

type Fail = (key: string, msg: string) => void
type AnyTimeline = SharedTimeline & { casts: { t: number; spell: string }[] }

// The checks every spec's timeline shares, then the spec's own `checkPull`.
function checkAll<P extends SharedPull, T extends AnyTimeline>(
  report: Report, timelines: (T | undefined)[], spec: BaseRules, checkPull: (pull: P, tl: T, fail: Fail) => void,
): string[] {
  const out: string[] = []
  if (timelines.length !== report.pulls.length) {
    return [`timelines ${timelines.length} ≠ pulls ${report.pulls.length}`]
  }
  report.pulls.forEach((pull, k) => {
    const tl = timelines[k]
    const fail: Fail = (key, msg) => out.push(`pull ${pull.pull} ${key}: ${msg}`)
    const own = isOwnBuild(report.builds[k], spec)
    if (own !== (tl !== undefined)) fail('timeline', own ? 'missing' : 'present for another build')
    if (!own || !tl) return
    checkShared(pull, tl, fail)
    checkPull(pull as P, tl, fail)
  })
  return out
}

function checkShared(pull: SharedPull, tl: AnyTimeline, fail: Fail) {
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
}

const checkUptime = (key: string, spans: { from: number; to: number }[], want: number, pull: SharedPull, tl: AnyTimeline, fail: Fail) => {
  const up = spans.reduce((sum, a) => sum + overlap(a.from, a.to, without(tl.alive, tl.adds)), 0)
  const pct = (up / pull.boss_s) * 100
  if (Math.abs(pct - want) > 0.5) fail(key, `timeline ${pct.toFixed(2)} ≠ report ${want}`)
}

export const checkTimelines = (report: Report, timelines: (Timeline | undefined)[], rules: Rules): string[] =>
  checkAll<Pull, Timeline>(report, timelines, rules.spec, (pull, tl, fail) => {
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
        for (const [k, held] of [['ready_4cp_s', aliveTime(w.held)], ['ready_5cp_s', aliveTime(w.heldAtCap)]] as const) {
          const s = want[k]
          if (s === null || Math.abs(held - s) > 0.1) fail(`${key}.${k}`, `timeline ${held.toFixed(2)} ≠ report ${s}`)
        }
        const finisher = w.between.some((c) => finishers.includes(c.spell))
        if (finisher !== want.rupture_while_ready) fail(`${key}.rupture_while_ready`, `timeline ${finisher} ≠ report ${want.rupture_while_ready}`)
      })
    }

    const alive = tl.alive as Segment[]
    // As resourceMetrics: the whole span between two capped samples counts if it touches alive
    // time, minus its parts on adds and with free casts.
    let capped = 0
    for (let i = 1; i < tl.energy.length; i++) {
      const a = tl.energy[i - 1]
      const b = tl.energy[i]
      if (a.energy >= rules.spec.energy_cap && b.energy >= rules.spec.energy_cap && overlap(a.t, b.t, alive) > 0) {
        capped += b.t - a.t - overlap(a.t, b.t, tl.adds) - overlap(a.t, b.t, tl.free)
      }
    }
    if (Math.abs(capped - pull.energy_capped_s) > 0.1) fail('energy_capped_s', `timeline ${capped.toFixed(2)} ≠ report ${pull.energy_capped_s}`)
    const free = tl.free.reduce((sum, [a, b]) => sum + overlap(a, b, without(alive, tl.adds)), 0)
    if (Math.abs(free - pull.free_casts_s) > 0.1) fail('free_casts_s', `timeline ${free.toFixed(2)} ≠ report ${pull.free_casts_s}`)

    if (pull.boss_s === 0) return
    for (const aura of rules.spec.uptime_auras) {
      checkUptime(`uptime_pct.${aura}`, tl.auras.filter((a) => a.aura === aura), pull.uptime_pct[aura], pull, tl, fail)
    }
  })

export const checkEnhancementTimelines = (report: Report, timelines: (EnhancementTimeline | undefined)[], { spec }: EnhancementRules): string[] =>
  checkAll<OwnPull, EnhancementTimeline>(report, timelines, spec, (pull, tl, fail) => {
    const near = (key: string, got: number, want: number) => {
      if (Math.abs(got - want) > 0.1001) fail(key, `timeline ${got.toFixed(2)} ≠ report ${want}`)
    }
    const holds = (key: 'stormstrike_holds' | 'maelstrom_holds', got: Hold[]) => {
      if (got.length !== pull[key].length) fail(key, `timeline ${got.length} ≠ report ${pull[key].length}`)
      else got.forEach((h, i) => near(`${key}[${i}].held_s`, h.held_s, pull[key][i].held_s))
    }
    holds('stormstrike_holds', stormstrikeHolds(tl, spec))
    holds('maelstrom_holds', maelstromHolds(tl, spec))

    if (tl.procs.length !== pull.windfury.procs) fail('windfury.procs', `timeline ${tl.procs.length} ≠ report ${pull.windfury.procs}`)
    near('windfury.longest_gap_s', Math.max(...windfuryGaps(tl, pull.duration_s).map((g) => g.held_s)), pull.windfury.longest_gap_s)

    const mana = tl.mana.map(pctAfter)
    if ((mana.length === 0) !== (pull.mana.min_pct === null)) fail('mana', `timeline ${mana.length} samples, report ${pull.mana.min_pct}`)
    else if (pull.mana.min_pct !== null && pull.mana.end_pct !== null) {
      near('mana.min_pct', Math.min(...mana), pull.mana.min_pct)
      near('mana.end_pct', mana[mana.length - 1], pull.mana.end_pct)
    }

    const names = (xs: { spell: string }[]) => xs.map((x) => x.spell).join(', ')
    if (names(tl.totems) !== names(pull.totems)) fail('totems', `timeline ${names(tl.totems)} ≠ report ${names(pull.totems)}`)
    else tl.totems.forEach((x, i) => near(`totems[${i}].at_s`, x.t, pull.totems[i].at_s))

    if (pull.boss_s === 0) return
    for (const aura of spec.uptime_auras) {
      checkUptime(`uptime_pct.${aura}`, tl.auras.filter((a) => a.aura === aura), pull.uptime_pct[aura], pull, tl, fail)
    }
    for (const aura of spec.self_auras) {
      checkUptime(`self_uptime_pct.${aura}`, tl.buffs.filter((a) => a.aura === aura), pull.self_uptime_pct[aura], pull, tl, fail)
    }
  })

export const checkBeastMasteryTimelines = (report: Report, timelines: (BeastMasteryTimeline | undefined)[], { spec }: BeastMasteryRules): string[] =>
  checkAll<BeastMasteryPull, BeastMasteryTimeline>(report, timelines, spec, (pull, tl, fail) => {
    const near = (key: string, got: number, want: number) => {
      if (Math.abs(got - want) > 0.1001) fail(key, `timeline ${got.toFixed(2)} ≠ report ${want}`)
    }
    // Entry by entry, every number named in `keys`.
    const list = <K extends string>(key: string, keys: K[], got: Record<K, number>[], want: Record<K, number>[]) => {
      if (got.length !== want.length) fail(key, `timeline ${got.length} ≠ report ${want.length}`)
      else got.forEach((g, i) => keys.forEach((k) => near(`${key}[${i}].${k}`, g[k], want[i][k])))
    }
    list('auto_shot_gaps', ['from_s', 'gap_s'], autoShotGaps(tl, spec).map((g) => ({ from_s: g.from, gap_s: g.held_s })), pull.auto_shot_gaps)
    list('pet.idle_gaps', ['from_s', 'gap_s'], petGaps(tl, spec.pet.min_idle_s).map((g) => ({ from_s: g.from, gap_s: g.held_s })), pull.pet.idle_gaps)
    const deaths = tl.pet_lives.filter(({ to, died }) => died && tl.alive.some(([a, b]) => a <= to && to < b))
    list('pet.deaths', ['at_s'], deaths.map((l) => ({ at_s: l.to })), pull.pet.deaths)

    for (const spell of spec.held_cooldowns) {
      const holds = cooldownHolds(tl, pull, spell, spec)
      const want = pull.cooldown_holds[spell]
      const key = `cooldown_holds.${spell}`
      list(key, ['ready_s', 'held_s', 'affordable_s'], holds.map((h) => ({ ready_s: h.from, held_s: h.held_s, affordable_s: h.affordable_s })), want)
      const used = (hs: { used: boolean }[]) => hs.map((h) => h.used).join(', ')
      if (used(holds) !== used(want)) fail(`${key}.used`, `timeline ${used(holds)} ≠ report ${used(want)}`)
    }

    const boss = bossSegments(tl)
    const spansOf = (spans: { aura: string; from: number; to: number }[], aura: string) => spans.filter((a) => a.aura === aura)
    const down = without(boss, spansOf(tl.auras, spec.sting).map(({ from, to }): Segment => [from, to]))
    const seconds = (segs: Segment[]) => round1(down.reduce((sum, [a, b]) => sum + overlap(a, b, segs), 0))
    near('sting.down_s', seconds(boss), pull.sting.down_s)
    near('sting.down_affordable_s', seconds(affordable(tl, spec.mana_costs[spec.sting])), pull.sting.down_affordable_s)

    // The samples from before the pull are not in the report's mana.
    const mana = tl.mana.filter((s) => s.t >= 0).map(pctAfter)
    if ((mana.length === 0) !== (pull.mana.min_pct === null)) fail('mana', `timeline ${mana.length} samples, report ${pull.mana.min_pct}`)
    else if (pull.mana.min_pct !== null && pull.mana.end_pct !== null) {
      near('mana.min_pct', Math.min(...mana), pull.mana.min_pct)
      near('mana.end_pct', mana[mana.length - 1], pull.mana.end_pct)
    }

    if (pull.boss_s === 0) return
    const { mark, trueshot, aspect_prefix } = spec.support
    checkUptime('support.hunters_mark_pct', spansOf(tl.auras, mark), pull.support.hunters_mark_pct, pull, tl, fail)
    checkUptime('support.trueshot_pct', spansOf(tl.buffs, trueshot), pull.support.trueshot_pct, pull, tl, fail)
    const aspects = tl.buffs.map((b) => b.aura).filter((name) => name.startsWith(aspect_prefix))
    for (const name of new Set([...aspects, ...Object.keys(pull.support.aspects)])) {
      checkUptime(`support.aspects.${name}`, spansOf(tl.buffs, name), pull.support.aspects[name] ?? 0, pull, tl, fail)
    }
  })
