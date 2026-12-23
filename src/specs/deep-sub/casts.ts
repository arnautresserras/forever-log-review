import { count } from '../../core/casts.ts'
import { round1 } from '../../core/num.ts'
import type { Ev } from '../../core/parse.ts'
import type { PullCtx } from './report.ts'

// The CP element of a finisher's powerCost; a builder (power type 3 only) spends none.
export const cpSpent = (e: Ev): number => ((e.powerTypes as number[]).length > 1 ? Math.trunc((e.powerCost as number[])[1]) : 0)

export function finisherMetrics({ casts, enc, spec }: PullCtx) {
  const firstDeathMark = casts.find((c) => c.spell === 'Death Mark')?.t ?? enc.end
  return {
    finisher_cp: Object.fromEntries(spec.tracked_finishers.map((s) => [s, count(casts.filter((c) => c.spell === s).map((c) => cpSpent(c.ev)))])),
    first_death_mark_s: round1(firstDeathMark - enc.start),
  }
}
