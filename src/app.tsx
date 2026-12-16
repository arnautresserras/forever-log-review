import type { ComponentChildren } from 'preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { buildCard } from './card.ts'
import type { LogErrorCode } from './core/parse.ts'
import { allRecords, putRecords } from './db.ts'
import { toRecords, type PullRecord } from './history.ts'
import { Night } from './night.tsx'
import { PullCard } from './pull.tsx'
import { encounterSource, rules } from './rules.ts'
import { buildSummary } from './summary.ts'
import type { FromWorker, ToWorker } from './worker.ts'

type Rogue = { guid: string; name: string }
type Review = Extract<FromWorker, { type: 'review' }>
type Failure = Extract<FromWorker, { type: 'error' }>
type Step = 'empty' | 'reading' | 'picking' | 'reviewed' | 'error'

const PLAYER_KEY = 'flr.player'

const mb = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`
const where = (e: Failure) => (e.line !== undefined ? `line ${e.line}` : e.pull !== undefined ? `pull ${e.pull}` : '')

const messages: Record<LogErrorCode | 'unexpected', (e: Failure, player?: string) => ComponentChildren> = {
  'advanced-logging-off': (e) => (
    <>
      <h2>Advanced Combat Logging was off</h2>
      <p class="lede">
        The header on {where(e)}, <code>COMBAT_LOG_VERSION,…,ADVANCED_LOG_ENABLED,0</code>, says this log was
        recorded without Advanced Combat Logging. Energy and combo points exist only in the advanced fields, so
        this night can't be reviewed.
      </p>
      <p class="lede">To turn it on:</p>
      <ol>
        <li>In game, press Esc and open Options.</li>
        <li>Under System → Network, tick <strong>Advanced Combat Logging</strong>.</li>
        <li>Start logging with <code>/combatlog</code> before the first pull.</li>
      </ol>
      <p class="hint">The setting can't be added to an old log. Log again next raid and drop the new file.</p>
    </>
  ),
  'bad-line': (e) => (
    <>
      <h2>A line of this log could not be read</h2>
      <p class="lede">
        {where(e)} is not a combat log line ({e.message}). The file may be cut off, edited, or not a{' '}
        <code>WoWCombatLog*.txt</code>.
      </p>
    </>
  ),
  'no-combatant-info': (e) => (
    <>
      <h2>A pull has no raid roster</h2>
      <p class="lede">
        {where(e)} has no <code>COMBATANT_INFO</code> lines, so its raid members are unknown, and the raid
        comparisons need them. The game writes these lines at every boss pull; a log that was cut or edited can
        lack them.
      </p>
    </>
  ),
  'player-not-in-pull': (e, player) => (
    <>
      <h2>{player ?? 'This player'} is missing from a pull</h2>
      <p class="lede">
        {where(e)} has no <code>COMBATANT_INFO</code> line for {player ?? 'them'}, so they weren't in its raid.
        The review covers every pull of the log. Pick another rogue, or drop a log of a night they raided in full.
      </p>
    </>
  ),
  'player-not-found': () => (
    <>
      <h2>Player not found</h2>
      <p class="lede">No player of that name appears in this log. Pick one of the rogues it lists.</p>
    </>
  ),
  unexpected: (e) => (
    <>
      <h2>Something went wrong</h2>
      <p class="lede">
        The review failed on this log: <code>{e.message}</code>. That is a bug in the review, not a problem with
        your log.
      </p>
    </>
  ),
}

export function App() {
  const worker = useRef<Worker>(undefined)
  const timing = useRef({ drop: 0, readMs: 0, pick: 0 })
  const persistAsked = useRef(false)
  const [, setRecords] = useState<PullRecord[]>([])
  const [saveError, setSaveError] = useState<string>()
  const [step, setStep] = useState<Step>('empty')
  const [file, setFile] = useState<{ name: string; size: number }>()
  const [progress, setProgress] = useState(0)
  const [rogues, setRogues] = useState<Rogue[]>()
  const [player, setPlayer] = useState<Rogue>()
  const [review, setReview] = useState<Review>()
  const [elapsedMs, setElapsedMs] = useState(0)
  const [failure, setFailure] = useState<Failure>()
  const [startedAt, setStartedAt] = useState<number>()
  const [hash, setHash] = useState(location.hash)
  const summary = useMemo(
    () => review && buildSummary({ ...review, rules, source: encounterSource, startedAt }),
    [review, startedAt],
  )
  const pullNo = /^#pull-(\d+)$/.exec(hash)?.[1]
  // An unknown pull number has no card, so the summary shows.
  const card = useMemo(
    () => (review && pullNo !== undefined ? buildCard({ ...review, rules, pull: Number(pullNo) }) : undefined),
    [review, pullNo],
  )

  useEffect(() => {
    const onHash = () => {
      setHash(location.hash)
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    void allRecords().then(setRecords)
  }, [])

  function save(msg: Review): void {
    if (!persistAsked.current) {
      persistAsked.current = true
      void navigator.storage.persist()
    }
    const meta = { savedAt: new Date().toISOString(), commit: __COMMIT__ }
    putRecords(toRecords(msg.report, msg.starts, meta))
      .then(() => {
        setSaveError(undefined)
        return allRecords()
      })
      .then(setRecords)
      .catch((err: unknown) => setSaveError(err instanceof Error ? err.message : String(err)))
  }

  const send = (msg: ToWorker) => worker.current?.postMessage(msg)

  function pick(rogue: Rogue): void {
    setPlayer(rogue)
    setReview(undefined)
    setFailure(undefined)
    setStep('picking')
    localStorage.setItem(PLAYER_KEY, rogue.name)
    timing.current.pick = performance.now()
    send({ type: 'review', guid: rogue.guid })
  }

  function receive(msg: FromWorker): void {
    if (msg.type === 'progress') {
      setProgress(msg.bytes / msg.total)
    } else if (msg.type === 'rogues') {
      timing.current.readMs = performance.now() - timing.current.drop
      setStartedAt(msg.startedAt)
      if (msg.startedAt !== undefined) {
        const date = new Date(msg.startedAt * 1000).toLocaleDateString('en-GB', {
          day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
        })
        document.title = `Forever Log Review · ${date}`
      }
      setRogues(msg.rogues)
      setStep('picking')
      const remembered = msg.rogues.find((r) => r.name === localStorage.getItem(PLAYER_KEY))
      if (remembered) pick(remembered)
    } else if (msg.type === 'review') {
      setElapsedMs(timing.current.readMs + performance.now() - timing.current.pick)
      setReview(msg)
      setStep('reviewed')
      save(msg)
    } else {
      setFailure(msg)
      setStep('error')
    }
  }

  function open(f: File | undefined): void {
    if (!f) return
    worker.current?.terminate()
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<FromWorker>) => receive(e.data)
    worker.current = w
    timing.current.drop = performance.now()
    document.title = 'Forever Log Review'
    history.replaceState(null, '', location.pathname + location.search)
    setHash('')
    setFile({ name: f.name, size: f.size })
    setProgress(0)
    setRogues(undefined)
    setPlayer(undefined)
    setReview(undefined)
    setFailure(undefined)
    setSaveError(undefined)
    setStep('reading')
    send({ type: 'open', file: f })
  }

  const chooser = (label: string, primary: boolean) => (
    <label class={`btn pick${primary ? ' primary' : ''}`}>
      {label}
      <input
        type="file"
        accept=".txt"
        onChange={(e) => {
          open(e.currentTarget.files?.[0])
          e.currentTarget.value = ''
        }}
      />
    </label>
  )

  return (
    <div
      class="page"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        open(e.dataTransfer?.files[0])
      }}
    >
      <header class="bar">
        <div class="bar-left">
          <span class="brand">Forever Log Review</span>
          {file && (
            <span class="file num">
              {file.name} · {mb(file.size)} · read locally, nothing uploaded
              {step === 'reviewed' && review && (
                <span title={`review built in ${review.ms} ms in the worker`}>
                  {' '}· read and reviewed in {(elapsedMs / 1000).toFixed(1)} s
                </span>
              )}
              {saveError && <span> · not saved: {saveError}</span>}
            </span>
          )}
        </div>
        {file && (
          <div class="bar-right">
            {rogues && rogues.length > 0 && (
              <button type="button" class="btn" onClick={() => setStep('picking')}>
                {player ? player.name : 'Pick a rogue'} ▾
              </button>
            )}
            {chooser('Open another log', true)}
          </div>
        )}
      </header>

      <main>
        {step === 'empty' && (
          <div class="card drop">
            <span class="eyebrow">Deep Sub review</span>
            <h1>Drop a combat log</h1>
            <p class="lede">
              Drop <code>WoWCombatLog*.txt</code> anywhere on this page, or choose it. Advanced Combat Logging must
              be on.
            </p>
            {chooser('Choose a log', true)}
            <p class="hint">The log is read in this browser. Nothing is uploaded.</p>
          </div>
        )}

        {step === 'reading' && (
          <div class="card">
            <h2>Reading the log</h2>
            <div class="progress" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${progress * 100}%` }} />
            </div>
            <p class="hint num">{Math.round(progress * 100)}% · read locally, nothing uploaded</p>
          </div>
        )}

        {step === 'picking' && rogues && (
          <div class="card">
            <h2>Whose night is it?</h2>
            {rogues.length === 0 ? (
              <p class="lede">No rogue casting the Deep Sub spells was found in this log.</p>
            ) : (
              <>
                <p class="hint">Rogues found in this log. The choice is remembered for the next log.</p>
                <div class="rogues">
                  {rogues.map((r) => (
                    <button
                      key={r.guid}
                      type="button"
                      class={`btn${r.guid === player?.guid ? ' primary' : ''}`}
                      disabled={r.guid === player?.guid && !review && !failure}
                      onClick={() => pick(r)}
                    >
                      {r.name}
                    </button>
                  ))}
                </div>
                {player && !review && !failure && <p class="hint">Reviewing {player.name}…</p>}
              </>
            )}
          </div>
        )}

        {step === 'reviewed' && (card ? <PullCard card={card} /> : summary && <Night summary={summary} />)}

        {step === 'error' && failure && <div class="card error">{messages[failure.code](failure, player?.name)}</div>}
      </main>

      <footer>
        v{__APP_VERSION__} · {__COMMIT__}
      </footer>
    </div>
  )
}
