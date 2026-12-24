import { pyRound, round1 } from '../../core/num.ts'
import { overlap } from '../../core/pull.ts'
import type { PullCtx } from './report.ts'

export interface Gap { from_s: number; gap_s: number }

// Stretches of boss time without an act, both ends included. Rounded so a gap of exactly `minS` counts.
export function gaps({ enc, bossSegs }: PullCtx, acts: number[], start: number, end: number, minS: number): Gap[] {
  const points = [start, ...acts.filter((t) => start < t && t < end), end]
  return points.slice(1)
    .map((b, i) => ({ from: points[i], s: overlap(points[i], b, bossSegs) }))
    .filter(({ s }) => pyRound(s, 3) >= minS)
    .map(({ from, s }) => ({ from_s: round1(from - enc.start), gap_s: round1(s) }))
}
