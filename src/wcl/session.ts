// The comparisons of this tab, by pull. In memory only: Warcraft Logs' terms bar stored copies (plan 015 D6).
import { encounterRules } from '../core/rules.ts'
import { kill, noProgress, rankings, WclError, type Client, type Kill, type KillProgress, type RankingsPage } from './api.ts'
import * as auth from './auth.ts'
import { compare, notes, type ComparableSpec, type Note, type Row, type Side } from './compare.ts'
import { pickKills, type Pick } from './pick.ts'

export type SessionState =
  | { step: 'idle' }
  /** Ranks read and kills found so far. */
  | { step: 'ranks'; read: number; found: number }
  /** Loading kill `n` of `of`. */
  | { step: 'kills'; n: number; of: number }
  /** `kills` are those compared, best rank first. */
  | { step: 'done'; read: number; kills: ComparedKill[]; rows: Row[]; notes: Note[] }
  /** No kill to compare with, after `read` ranks. */
  | { step: 'none'; read: number }
  | { step: 'failed'; code: 'auth' | 'limit' | 'unavailable' }

export type ComparedKill = { pick: Pick } & Side

/** The pull to compare. `key` is its `pullKey`, `player` the combat log's name. */
export interface Target { key: string; player: string; side: Side; spec: ComparableSpec }

const IDLE: SessionState = { step: 'idle' }

/** `login` is the Warcraft Logs login; tests pass their own. */
export function createSession(login: { client: () => Client | null; logout: () => void } = auth) {
  const states = new Map<string, SessionState>()
  const listeners = new Set<() => void>()
  // Ranking pages read, by Warcraft Logs class, spec and encounter ID.
  const pages = new Map<string, RankingsPage[]>()
  // What an unfinished comparison has read of each kill, in pick order; null for a refused one.
  const unfinished = new Map<string, (KillProgress | null)[]>()
  let running: { key: string; abort: AbortController } | null = null

  function set(key: string, state: SessionState) {
    states.set(key, state)
    for (const listener of listeners) listener()
  }

  function stop() {
    if (!running) return
    const { key, abort } = running
    running = null
    abort.abort()
    set(key, IDLE)
  }

  async function run({ key, player, side, spec }: Target, signal: AbortSignal): Promise<void> {
    const update = (state: SessionState) => {
      signal.throwIfAborted()
      set(key, state)
    }
    const loggedIn = login.client()
    if (!loggedIn) throw new WclError('auth', 'Not logged in to Warcraft Logs')
    const client: Client = {
      token: loggedIn.token,
      fetch: (url, init) => {
        signal.throwIfAborted()
        return loggedIn.fetch(url, { ...init, signal })
      },
    }

    const { pull } = side
    const id = encounterRules(spec.rules, pull.encounter_id, pull.encounter)?.wcl_id ?? Number(pull.encounter_id)
    const { wcl } = spec.rules.spec.compare
    const ranked = `${wcl.class} ${wcl.spec} ${id}`
    const known = pages.get(ranked) ?? []
    pages.set(ranked, known)
    update({ step: 'ranks', read: 0, found: 0 })
    const { picks, read } = await pickKills(
      async (page) => (known[page - 1] ??= await rankings(client, wcl, id, page)),
      { player, duration_s: pull.duration_s, kill: pull.kill },
      (read, found) => update({ step: 'ranks', read, found }))

    signal.throwIfAborted()
    const progress = unfinished.get(key) ?? []
    unfinished.set(key, progress)
    const fetched: { pick: Pick; kill: Kill }[] = []
    for (const [i, pick] of picks.entries()) {
      update({ step: 'kills', n: i + 1, of: picks.length })
      const soFar = progress[i] === undefined ? (progress[i] = noProgress()) : progress[i]
      if (!soFar) continue
      try {
        fetched.push({ pick, kill: await kill(client, pick.code, pick.fightID, pick.name, wcl.raid_spells, soFar) })
      } catch (e) {
        if (!(e instanceof WclError) || e.code !== 'refused') throw e
        progress[i] = null
      }
    }

    signal.throwIfAborted()
    const comparison = compare(side, fetched.map((f) => f.kill), spec)
    unfinished.delete(key)
    if (!comparison.used.length) return update({ step: 'none', read })
    update({
      step: 'done', read, rows: comparison.rows, notes: notes(comparison, spec),
      kills: comparison.used.map(({ index, pull, timeline }) => ({ pick: fetched[index].pick, pull, timeline })),
    })
  }

  return {
    state: (key: string): SessionState => states.get(key) ?? IDLE,

    /** Calls `listener` on every change of any pull's state. Returns how to stop it. */
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },

    /** Compares a pull that is idle or failed; for any other it does nothing. Stops the comparison of another pull. */
    async start(target: Target): Promise<void> {
      const { step } = states.get(target.key) ?? IDLE
      if (step !== 'idle' && step !== 'failed') return
      stop()
      const abort = new AbortController()
      running = { key: target.key, abort }
      try {
        await run(target, abort.signal)
      } catch (e) {
        if (abort.signal.aborted) return
        // Refused rankings say nothing about the kills there are, so that is not `none`.
        const code = e instanceof WclError && e.code !== 'refused' ? e.code : 'unavailable'
        set(target.key, { step: 'failed', code })
        if (!(e instanceof WclError)) throw e
      } finally {
        if (running?.abort === abort) running = null
      }
    },

    /** Logs out of Warcraft Logs, stops the running comparison and forgets everything read. */
    logout(): void {
      login.logout()
      running?.abort.abort()
      running = null
      states.clear()
      pages.clear()
      unfinished.clear()
      for (const listener of listeners) listener()
    },
  }
}

export const session = createSession()
