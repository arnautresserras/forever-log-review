import { pyRound, round1 } from '../../core/num.ts'
import { overlap, type Segment } from '../../core/pull.ts'
import type { PullCtx } from './report.ts'

export interface Gap { from_s: number; gap_s: number }

// Stretches of boss time without an act, both ends included. Rounded so a gap of exactly `minS` counts.
export function idleStretches(bossSegs: Segment[], acts: number[], start: number, end: number, minS: number) {
  const points = [start, ...acts.filter((t) => start < t && t < end), end]
  return points.slice(1)
    .map((b, i) => ({ from: points[i], to: b, s: overlap(points[i], b, bossSegs) }))
    .filter(({ s }) => pyRound(s, 3) >= minS)
}

export const gaps = ({ enc, bossSegs }: PullCtx, acts: number[], start: number, end: number, minS: number): Gap[] =>
  idleStretches(bossSegs, acts, start, end, minS).map(({ from, s }) => ({ from_s: round1(from - enc.start), gap_s: round1(s) }))
