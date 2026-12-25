import type { ComponentChildren } from 'preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { buildCard } from './card.ts'
import type { Player } from './core/build.ts'
import type { LogErrorCode } from './core/parse.ts'
import { allRecords, deleteRecords, putRecords } from './db.ts'
import { plural } from './format.ts'
import {
  exportFile,
  HistoryError,
  historyGrid,
  lastNight,
  mergeImport,
  migrate,
  nightOf,
  nightReport,
  nightsOf,
  nightTimelines,
  parseImport,
  toRecords,
  type HistoryErrorCode,
  type PullRecord,
} from './history.ts'
import { Icon, Spell } from './icon.tsx'
import { HistoryView } from './history-view.tsx'
import { LeftOutTable, Night, type Folds } from './night.tsx'
import { PrivacyView } from './privacy.tsx'
import { PullCard } from './pull.tsx'
import { nightReview, reviewNights, type LeftOutPull } from './review.ts'
import { encounterSource, specs } from './rules.ts'
import { similarPull } from './similar.tsx'
import { buildSummary, leftOutRows, nightName } from './summary.ts'
import type { FromWorker, ToWorker } from './worker.ts'

type Review = Extract<FromWorker, { type: 'review' }>
type Failure = Extract<FromWorker, { type: 'error' }>
type Step = 'empty' | 'reading' | 'picking' | 'reviewed' | 'error'

const PLAYER_KEY = 'flr.player'

const mb = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`
const day = (night: string) =>
  new Date(`${night}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const importErrors: Record<HistoryErrorCode, string> = {
  'not-history': 'Not a history file.',
  'newer-schema': 'Saved by a newer version.',
  'bad-record': 'Invalid record in file.',
}
const errorText = (err: unknown) =>
  err instanceof HistoryError ? importErrors[err.code] : err instanceof Error ? err.message : String(err)
const where = (e: Failure) => (e.line !== undefined ? `line ${e.line}` : e.pull !== undefined ? `pull ${e.pull}` : '')

const messages: Record<LogErrorCode | 'unexpected', (e: Failure, player?: string) => ComponentChildren> = {
  'advanced-logging-off': (e) => (
    <>
      <h2>Advanced Combat Logging was off</h2>
      <p class="lede">
        The header on {where(e)}, <code>COMBAT_LOG_VERSION,…,ADVANCED_LOG_ENABLED,0</code>, says this log was
        recorded without Advanced Combat Logging. Resources such as energy and mana exist only in the advanced
        fields, so this night can't be reviewed.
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
  'player-not-found': () => (
    <>
      <h2>Player not found</h2>
      <p class="lede">No player of that name appears in this log. Pick one of the players it lists.</p>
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
  const [records, setRecords] = useState<PullRecord[]>([])
  const [saveError, setSaveError] = useState<string>()
  const [historyNote, setHistoryNote] = useState<string>()
  const [step, setStep] = useState<Step>('empty')
  const [file, setFile] = useState<{ name: string; size: number }>()
  const [progress, setProgress] = useState(0)
  const [players, setPlayers] = useState<Player[]>()
  const [noRaid, setNoRaid] = useState<LeftOutPull[]>()
  const [pickedNight, setPickedNight] = useState<string>()
  const [player, setPlayer] = useState<Player>()
  const [review, setReview] = useState<Review>()
  const [elapsedMs, setElapsedMs] = useState(0)
  const [failure, setFailure] = useState<Failure>()
  const [hash, setHash] = useState(location.hash)
  const spec = review && specs[review.spec]
  // Plan 009 D6: with two or more nights in the file, the picked one; nothing until one is picked.
  const fileNights = useMemo(() => (review ? reviewNights(review, encounterSource) : []), [review])
  const choosing = fileNights.length > 1 && pickedNight === undefined
  const shown = useMemo(
    () => (review && spec && !choosing ? nightReview(review, pickedNight ?? fileNights[0]?.night, spec) : undefined),
    [review, spec, choosing, pickedNight, fileNights],
  )
  const summary = useMemo(() => {
    if (!shown || !spec) return undefined
    // A night with no reviewed pull has no start, so no night to compare.
    const startedAt = shown.starts[0]
    const previous = startedAt !== undefined ? lastNight(records, shown.report.guid, nightOf(startedAt), spec) : undefined
    return buildSummary({ ...shown, spec, source: encounterSource, startedAt, previous })
  }, [shown, spec, records])
  const pullNo = /^#pull-(\d+)$/.exec(hash)?.[1]
  // An unknown pull number has no card, so the summary shows.
  const card = useMemo(
    () => (shown && spec && pullNo !== undefined ? buildCard({ ...shown, spec, pull: Number(pullNo) }) : undefined),
    [shown, spec, pullNo],
  )
  const similar = useMemo(
    () => (shown && spec && pullNo !== undefined ? similarPull({ ...shown, spec, pull: Number(pullNo) }) : undefined),
    [shown, spec, pullNo],
  )

  const rememberedGuid = useMemo(() => {
    const newest = (rs: PullRecord[]) => rs.reduce<PullRecord | undefined>((a, r) => (a && a.start >= r.start ? a : r), undefined)
    const remembered = localStorage.getItem(PLAYER_KEY)
    return (newest(records.filter((r) => r.player === remembered)) ?? newest(records))?.guid
  }, [records])
  const nights = useMemo(() => (rememberedGuid ? nightsOf(records, rememberedGuid) : []), [records, rememberedGuid])
  const route = /^#night-(\d{4}-\d{2}-\d{2})(?:\/(?:pull-(\d+))?)?$/.exec(hash)
  const storedNight = nights.find((n) => n.night === route?.[1])
  const stored = useMemo(() => {
    if (!storedNight) return undefined
    const spec = specs[storedNight.records[0].spec]
    const report = nightReport(storedNight)
    const findings = spec.buildFindings(report, spec.rules)
    const prefix = `night-${storedNight.night}/`
    const startedAt = storedNight.records[0].start
    const previous = lastNight(records, report.guid, nightOf(startedAt), spec)
    const zones = storedNight.records.map((r) => r.zone)
    const summary = buildSummary({ report, findings, unclassified: [], spec, source: encounterSource, startedAt, previous, zones })
    const starts = storedNight.records.map((r) => r.start)
    return { prefix, spec, report, findings, summary, starts, timelines: nightTimelines(storedNight) }
  }, [storedNight, records])
  // Plan 006 D4: the picked player when a log is reviewed, otherwise the remembered one.
  const historyGuid = hash === '#history' ? (review?.report.guid ?? rememberedGuid) : undefined
  const historyPage = useMemo(() => {
    const newest = historyGuid === undefined ? undefined : nightsOf(records, historyGuid)[0]
    if (!newest) return undefined
    const { guid, spec: id } = newest.records[0]
    return { grid: historyGrid(records, guid, specs[id]), player: newest.player, spec: specs[id] }
  }, [records, historyGuid])
  const overlay = stored !== undefined || hash === '#history' || hash === '#privacy'
  const storedPull = route?.[2]
  const storedCard = useMemo(
    () => (stored && storedPull !== undefined ? buildCard({ ...stored, pull: Number(storedPull) }) : undefined),
    [stored, storedPull],
  )
  const storedSimilar = useMemo(
    () => (stored && storedPull !== undefined ? similarPull({ ...stored, pull: Number(storedPull) }) : undefined),
    [stored, storedPull],
  )
  const cardBoss = card
    ? shown?.report.pulls.find((p) => p.pull === Number(pullNo))?.encounter_id
    : storedCard
      ? stored?.report.pulls.find((p) => p.pull === Number(storedPull))?.encounter_id
      : undefined

  // Plan 010 D5, D6: which bosses are unfolded, and the one to scroll to once the summary renders.
  const [openBosses, setOpenBosses] = useState<ReadonlySet<string>>(new Set())
  const [focusBoss, setFocusBoss] = useState<string>()
  const folds: Folds = {
    open: openBosses,
    onToggle: (id) =>
      setOpenBosses((s) => {
        const next = new Set(s)
        if (!next.delete(id)) next.add(id)
        return next
      }),
    onOpen: (id) => {
      setOpenBosses((s) => new Set(s).add(id))
      setFocusBoss(id)
    },
    focus: focusBoss,
    onFocused: () => setFocusBoss(undefined),
  }

  // Must stay above the card effect: opening a stored pull's URL directly fires both at once.
  // `shown` does not change when records refresh after a save, so a save keeps the folds.
  useEffect(() => {
    setOpenBosses(new Set())
    setFocusBoss(undefined)
  }, [shown, storedNight?.night])

  useEffect(() => {
    if (cardBoss === undefined) return
    setOpenBosses((s) => new Set(s).add(cardBoss))
    setFocusBoss(cardBoss)
  }, [cardBoss])

  useEffect(() => {
    const onHash = () => {
      setHash(location.hash)
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  // The title names the shown night's first pull, not the file's first encounter (plan 009 T02).
  useEffect(() => {
    const first = shown?.starts[0]
    if (first === undefined) return
    const date = new Date(first * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    document.title = `Forever Log Review · ${date}`
  }, [shown])

  useEffect(() => {
    allRecords()
      .then((rs) => setRecords(rs.map(migrate)))
      .catch((err: unknown) => setHistoryNote(errorText(err)))
  }, [])

  function save(msg: Review): void {
    if (!persistAsked.current) {
      persistAsked.current = true
      void navigator.storage.persist()
    }
    const meta = { savedAt: new Date().toISOString(), commit: __COMMIT__ }
    putRecords(toRecords(msg.report, msg.starts, msg.zones, meta, msg.timelines, msg.spec))
      .then(() => {
        setSaveError(undefined)
        return allRecords()
      })
      .then((rs) => setRecords(rs.map(migrate)))
      .catch((err: unknown) => setSaveError(err instanceof Error ? err.message : String(err)))
  }

  function remove(night: string, keys: string[]): void {
    if (!confirm(`Delete night ${day(night)}?`)) return
    deleteRecords(keys)
      .then(allRecords)
      .then((rs) => setRecords(rs.map(migrate)))
      .catch((err: unknown) => setHistoryNote(errorText(err)))
  }

  // A local download through a Blob URL: nothing leaves the browser (roadmap D12).
  function download(): void {
    const now = new Date()
    const url = URL.createObjectURL(new Blob([JSON.stringify(exportFile(records, now.toISOString()))], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `flr-history-${now.toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function load(f: File | undefined): Promise<void> {
    if (!f) return
    try {
      const { put, added, replaced, kept } = mergeImport(records, parseImport(await f.text()))
      await putRecords(put)
      setRecords((await allRecords()).map(migrate))
      setHistoryNote(`${added} added, ${replaced} replaced, ${kept} kept`)
    } catch (err) {
      setHistoryNote(errorText(err))
    }
  }

  const send = (msg: ToWorker) => worker.current?.postMessage(msg)

  // `night` undefined goes back to the night list.
  function chooseNight(night: string | undefined): void {
    setPickedNight(night)
    history.replaceState(null, '', location.pathname + location.search)
    setHash('')
    window.scrollTo(0, 0)
  }

  function pick(picked: Player): void {
    setPlayer(picked)
    setReview(undefined)
    setPickedNight(undefined)
    setFailure(undefined)
    setStep('picking')
    localStorage.setItem(PLAYER_KEY, picked.name)
    timing.current.pick = performance.now()
    send({ type: 'review', guid: picked.guid, spec: picked.spec })
  }

  function receive(msg: FromWorker): void {
    if (msg.type === 'progress') {
      setProgress(msg.bytes / msg.total)
    } else if (msg.type === 'players') {
      timing.current.readMs = performance.now() - timing.current.drop
      setPlayers(msg.players)
      setNoRaid(msg.noRaid)
      setStep('picking')
      const remembered = msg.players.find((p) => p.name === localStorage.getItem(PLAYER_KEY))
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
    setPlayers(undefined)
    setNoRaid(undefined)
    setPickedNight(undefined)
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
          <a class="brand" href="#">
            Forever Log Review
          </a>
          {storedNight && (
            <span class="file num label-row">
              <Icon name={specs[storedNight.records[0].spec].rules.spec.class} size={16} />
              {storedNight.player} · stored night {day(storedNight.night)}
            </span>
          )}
          {file && !storedNight && (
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
        {(file || records.length > 0) && (
          <div class="bar-right">
            <nav class="nav">
              <a href="#" aria-current={hash === '#history' || hash === '#privacy' ? undefined : 'page'}>
                Review
              </a>
              <a href="#history" aria-current={hash === '#history' ? 'page' : undefined}>
                History
              </a>
            </nav>
            {file && players && players.length > 0 && (
              <button type="button" class="btn" onClick={() => setStep('picking')}>
                {player ? <Spell name={specs[player.spec].rules.spec.class}>{player.name} ▾</Spell> : 'Pick a player ▾'}
              </button>
            )}
            {file && chooser('Open another log', true)}
          </div>
        )}
      </header>

      <main>
        {hash === '#history' && <HistoryView grid={historyPage?.grid ?? []} player={historyPage?.player} spec={historyPage?.spec} />}

        {hash === '#privacy' && <PrivacyView />}

        {stored &&
          (storedCard ? (
            <PullCard card={storedCard} prefix={stored.prefix} similar={storedSimilar} />
          ) : (
            <Night summary={stored.summary} prefix={stored.prefix} {...folds} />
          ))}

        {step === 'empty' && !overlay && (
          <div class="card drop">
            <Icon name="Combat log" size={56} />
            <span class="eyebrow">Raid log review</span>
            <h1>Drop a combat log</h1>
            <p class="lede">
              Drop <code>WoWCombatLog*.txt</code> anywhere on this page, or choose it. Advanced Combat Logging must
              be on.
            </p>
            {chooser('Choose a log', true)}
            <p class="hint">The log is read in this browser. Nothing is uploaded.</p>
          </div>
        )}

        {step === 'empty' && !overlay && (
          <div class="card">
            <h2>Nights</h2>
            {nights.length > 0 && (
              <table class="t">
                <tbody>
                  {nights.map((n) => (
                    <tr key={n.night}>
                      <th scope="row" class="left">
                        <a href={`#night-${n.night}`}>{day(n.night)}</a>
                      </th>
                      <td class="left soft">
                        {nightName(n.records.map((r) => ({ zone: r.zone, encounterId: r.pull.encounter_id, encounter: r.pull.encounter })), encounterSource)}
                      </td>
                      <td class="num">
                        {n.records.length} {n.records.length === 1 ? 'pull' : 'pulls'},{' '}
                        {n.records.filter((r) => r.pull.kill).length} kills
                      </td>
                      <td>
                        <button type="button" class="btn" onClick={() => remove(n.night, n.records.map((r) => r.key))}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div class="rogues">
              {records.length > 0 && (
                <button type="button" class="btn" onClick={download}>
                  Export
                </button>
              )}
              {records.length > 0 && (
                <a href="#history" class="btn">
                  History
                </a>
              )}
              <label class="btn pick">
                Import
                <input
                  type="file"
                  accept=".json"
                  onChange={(e) => {
                    void load(e.currentTarget.files?.[0])
                    e.currentTarget.value = ''
                  }}
                />
              </label>
            </div>
            {historyNote && <p class="hint num">{historyNote}</p>}
          </div>
        )}

        {step === 'reading' && !overlay && (
          <div class="card">
            <h2>Reading the log</h2>
            <div class="progress" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${progress * 100}%` }} />
            </div>
            <p class="hint num">{Math.round(progress * 100)}% · read locally, nothing uploaded</p>
          </div>
        )}

        {step === 'picking' && !overlay && players && (
          <div class="card">
            <h2>Pick a player</h2>
            {players.length === 0 && noRaid ? (
              <>
                <p class="lede">No raid pulls in this log.</p>
                <p class="hint">Only raid pulls are reviewed. The log holds:</p>
                <LeftOutTable rows={leftOutRows(noRaid)} />
              </>
            ) : players.length === 0 ? (
              <p class="lede">No Deep Sub Rogue, Enhancement Shaman or Beast Mastery Hunter raid pull was found in this log.</p>
            ) : (
              <>
                <p class="hint">Players found in this log. The choice is remembered for the next log.</p>
                <div class="rogues">
                  {players.map((p) => (
                    <button
                      key={p.guid}
                      type="button"
                      class={`btn${p.guid === player?.guid ? ' primary' : ''}`}
                      disabled={p.guid === player?.guid && !review && !failure}
                      onClick={() => pick(p)}
                    >
                      <Spell name={specs[p.spec].rules.spec.class}>
                        {p.name} · {specs[p.spec].rules.spec.spec}
                      </Spell>
                    </button>
                  ))}
                </div>
                {player && !review && !failure && <p class="hint">Reviewing {player.name}…</p>}
              </>
            )}
          </div>
        )}

        {step === 'reviewed' && !overlay && choosing && (
          <div class="card">
            <h2>Which night?</h2>
            <p class="hint">
              {player?.name ?? 'This player'} raided on {fileNights.length} nights in this log. All of them are saved to
              History.
            </p>
            <div class="rogues">
              {fileNights.map((n) => (
                <button key={n.night} type="button" class="btn" onClick={() => chooseNight(n.night)}>
                  {day(n.night)} · {n.name} · {plural(n.pulls, 'pull')}
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 'reviewed' && !overlay && !card && fileNights.length > 1 && pickedNight !== undefined && (
          <p class="hint">
            <button type="button" class="btn" onClick={() => chooseNight(undefined)}>
              Other nights in this log
            </button>
          </p>
        )}

        {step === 'reviewed' && !overlay && (card ? <PullCard card={card} prefix="" similar={similar} /> : summary && <Night summary={summary} prefix="" {...folds} />)}

        {step === 'error' && !overlay && failure && <div class="card error">{messages[failure.code](failure, player?.name)}</div>}
      </main>

      <footer>
        v{__APP_VERSION__} · {__COMMIT__} · Icons © Blizzard Entertainment · <a href="#privacy">Privacy</a>
      </footer>
    </div>
  )
}
