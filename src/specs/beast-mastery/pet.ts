import { round1 } from '../../core/num.ts'
import type { Ev } from '../../core/parse.ts'
import { BOSS_DAMAGE, isCreature } from '../../core/pull.ts'
import { gaps } from './gaps.ts'
import type { PullCtx } from './report.ts'

const isPet = (guid: string): boolean => guid.startsWith('Pet-')

// A pet's time in the pull, and whether its death ended it.
interface PetLife { from: number; to: number; died: boolean; unit: string }

// The player's pets and hawks in the whole log. The owner is in the advanced block of the pet's own swings
// and casts, and in its summon.
export function units({ log, guid, spec }: PullCtx) {
  const pets = new Set<string>()
  const hawks = new Set<string>()
  for (const e of log) {
    if (e.kind === 'SPELL_SUMMON' && e.src === guid) {
      if (isPet(e.dst)) pets.add(e.dst)
      else if (e.spell === spec.pet.hawk_summon) hawks.add(e.dst)
    } else if ((e.kind === 'SWING_DAMAGE' || e.kind === 'SPELL_CAST_SUCCESS') && isPet(e.src) && e.owner === guid) pets.add(e.src)
  }
  return { pets, hawks }
}

// Each pet's lives in the pull, and the times it swung or cast. A dead or dismissed pet comes back only by a
// summon or as another unit: its last hits can be logged after it is gone.
export function petLives({ log, enc, guid, spec }: PullCtx, pets: Set<string>) {
  const lives: PetLife[] = []
  const acts: number[] = []
  const gone = new Set<string>()
  let on: number | null = null
  let unit = ''
  const close = (t: number, died: boolean) => {
    if (on !== null && t >= enc.start) lives.push({ from: Math.max(on, enc.start), to: t, died, unit })
    on = null
    gone.add(unit)
  }
  for (const e of log) {
    if (e.t > enc.end) break
    if (e.kind === 'SPELL_SUMMON' && e.src === guid && isPet(e.dst)) {
      close(e.t, false)
      on = e.t
      unit = e.dst
      gone.delete(unit)
    } else if ((e.kind === 'SWING_DAMAGE' || e.kind === 'SWING_MISSED' || e.kind === 'SPELL_CAST_SUCCESS') && pets.has(e.src)) {
      if (gone.has(e.src)) continue
      if (e.src !== unit || on === null) {
        close(e.t, false)
        // No summon in the log: it was out when the pull began, unless the pull has already had a pet.
        on = lives.length ? e.t : Math.min(e.t, enc.start)
        unit = e.src
      }
      if (e.t >= enc.start) acts.push(e.t)
    } else if (e.kind === 'UNIT_DIED' && e.dst === unit) close(e.t, true)
    else if (e.kind === 'SPELL_CAST_SUCCESS' && e.src === guid && e.spell === spec.pet.dismiss) close(e.t, false)
  }
  if (on !== null) close(enc.end, false)
  return { lives, acts }
}

// The last hit the pet took. Plan 014 D13: a player or a pet is not named, so no player name is stored.
function killingBlow(events: Ev[], unit: string, died: number) {
  const hit = events.findLast((e) => BOSS_DAMAGE.has(e.kind) && e.dst === unit && e.t <= died)
  if (!hit) return null
  return {
    source: isCreature(hit.src) ? hit.srcName : null,
    ability: hit.kind === 'SWING_DAMAGE' ? 'Melee' : (hit.spell as string),
    amount: Math.trunc(hit.amount as number),
  }
}

export function petMetrics(ctx: PullCtx) {
  const { events, enc, guid, bosses, segs, alive, spec } = ctx
  const { pets, hawks } = units(ctx)
  let own = 0
  let byPet = 0
  let byHawks = 0
  for (const e of events) {
    if (!BOSS_DAMAGE.has(e.kind) || !bosses.has(e.dst)) continue
    const amount = e.amount as number
    // As the shared damage: a damage shield is not the player's own.
    if (e.src === guid && e.kind !== 'DAMAGE_SHIELD') own += amount
    else if (pets.has(e.src)) byPet += amount
    else if (hawks.has(e.src)) byHawks += amount
  }
  const total = own + byPet + byHawks
  const pct = (amount: number) => (total ? round1((amount / total) * 100) : 0)

  const { lives, acts } = petLives(ctx, pets)
  return {
    pet: {
      damage_pct: pct(byPet),
      hawk_damage_pct: pct(byHawks),
      dps_alive: round1(total / alive),
      // Plan 014 D10: only while the hunter is alive.
      deaths: lives.flatMap(({ to, died, unit }, i) => {
        if (!died || !segs.some(([a, b]) => a <= to && to < b)) return []
        const back = lives[i + 1]
        return [{
          at_s: round1(to - enc.start),
          back_s: back ? round1(back.from - enc.start) : null,
          killing_blow: killingBlow(events, unit, to),
        }]
      }),
      idle_gaps: lives.flatMap(({ from, to }) => gaps(ctx, acts, from, to, spec.pet.min_idle_s)),
    },
  }
}
