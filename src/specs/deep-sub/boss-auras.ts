// The player's auras across a pull's boss units (plan 011 D2), shared by the report and the timeline
// so both pair APPLIED and REMOVED the same way.
import type { Ev } from '../../core/parse.ts'

export class BossAuras {
  // Open auras: name → when the first current holder got it.
  readonly open = new Map<string, number>()
  private holders = new Map<string, Set<string>>()
  private dead = new Set<string>()
  private bosses: Set<string>
  private closed: (name: string, from: number, to: number) => void

  constructor(bosses: Set<string>, closed: (name: string, from: number, to: number) => void) {
    this.bosses = bosses
    this.closed = closed
  }

  // An APPLIED while no other unit holds the aura (re)starts the interval.
  apply(name: string, unit: string, t: number): void {
    let on = this.holders.get(name)
    if (!on) this.holders.set(name, (on = new Set()))
    if (on.size === 0 || (on.size === 1 && on.has(unit))) this.open.set(name, t)
    on.add(unit)
  }

  remove(name: string, unit: string, t: number): void {
    const on = this.holders.get(name)
    if (!on?.delete(unit) || on.size > 0) return
    const from = this.open.get(name) as number
    this.open.delete(name)
    this.closed(name, from, t)
  }

  // The auras of a dead boss unit end with it, unless it was the last one (the pull is over).
  // Returns whether they ended.
  died(e: Ev): boolean {
    if (e.kind !== 'UNIT_DIED' || !this.bosses.has(e.dst)) return false
    this.dead.add(e.dst)
    if (this.dead.size === this.bosses.size) return false
    for (const name of this.holders.keys()) this.remove(name, e.dst, e.t)
    return true
  }
}

// Deadly Poison stacks per boss unit; the pull's stacks are the highest of them.
export class DeadlyStacks {
  private on = new Map<string, number>()
  get max(): number {
    return Math.max(0, ...this.on.values())
  }
  of(unit: string): number {
    return this.on.get(unit) ?? 0
  }
  set(unit: string, stacks: number): void {
    this.on.set(unit, stacks)
  }
}
