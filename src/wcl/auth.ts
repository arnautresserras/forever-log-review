// The Warcraft Logs login: PKCE in a popup, so the page keeps the dropped log.
import { WCL_HOST, type Client } from './api.ts'

const STORAGE_KEY = 'flr.wcl'
const CHANNEL = 'flr.wcl'

export type LoginErrorCode =
  /** The build has no client ID. */
  | 'setup'
  /** The browser blocked the popup. */
  | 'popup'
  /** The user said no on the Warcraft Logs page. */
  | 'refused'
  /** The answer belongs to another login. */
  | 'state'
  /** Warcraft Logs rejected the login request or the code. */
  | 'exchange'
  | 'unavailable'
  /** The caller's signal was aborted. */
  | 'cancelled'

export class LoginError extends Error {
  code: LoginErrorCode
  constructor(code: LoginErrorCode, message: string) {
    super(message)
    this.name = 'LoginError'
    this.code = code
  }
}

/** What the login needs from the browser; tests pass their own. */
export interface Browser {
  clientId: string | undefined
  /** The page's address, which may have a query or hash. */
  url: string
  open: () => Window | null
  fetch: typeof fetch
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
}

const browser = (): Browser => ({
  clientId: import.meta.env.VITE_WCL_CLIENT_ID,
  url: location.href,
  open: () => window.open('', '_blank', 'popup,width=600,height=800'),
  fetch: (...args) => fetch(...args),
  storage: localStorage,
})

/** What Warcraft Logs put in the query when it sent the popup back. */
export interface LoginAnswer {
  state: string
  code?: string
  error?: string
}

/** The answer in the page's query, or null on a normal start. */
export function loginAnswer(search: string): LoginAnswer | null {
  const query = new URLSearchParams(search)
  const state = query.get('state')
  const code = query.get('code')
  const error = query.get('error')
  if (state === null) return null
  if (error !== null) return { state, error }
  return code === null ? null : { state, code }
}

/** Hands the popup's answer to the page that is waiting for it. */
export function sendAnswer(answer: LoginAnswer): void {
  const channel = new BroadcastChannel(CHANNEL)
  channel.postMessage(answer)
  channel.close()
}

/**
 * Logs in and stores the token, or throws a `LoginError`. Call it directly in the click handler: the popup opens
 * before the first `await`. A closed popup can't be seen from here, so the caller offers a way to abort.
 */
export async function login(signal: AbortSignal, page = browser()): Promise<void> {
  if (!page.clientId) throw new LoginError('setup', 'The Warcraft Logs login is not set up')
  const popup = page.open()
  if (!popup) throw new LoginError('popup', 'The browser blocked the login window')

  const verifier = randomText()
  const state = randomText()
  const redirect = new URL(page.url)
  redirect.search = ''
  redirect.hash = ''
  const authorize = new URL('/oauth/authorize', WCL_HOST)
  authorize.search = new URLSearchParams({
    client_id: page.clientId,
    code_challenge: await challenge(verifier),
    code_challenge_method: 'S256',
    redirect_uri: redirect.href,
    response_type: 'code',
    state,
  }).toString()

  try {
    const waiting = nextAnswer(signal)
    popup.location.href = authorize.href
    const answer = await waiting
    if (answer.state !== state) throw new LoginError('state', 'The answer belongs to another login')
    if (answer.error === 'access_denied') throw new LoginError('refused', 'The login was refused')
    if (!answer.code) throw new LoginError('exchange', `Warcraft Logs rejected the login: ${answer.error}`)
    const stored = await exchange(page, signal, {
      client_id: page.clientId,
      code: answer.code,
      code_verifier: verifier,
      grant_type: 'authorization_code',
      redirect_uri: redirect.href,
    })
    page.storage.setItem(STORAGE_KEY, JSON.stringify(stored))
  } catch (e) {
    popup.close()
    throw e
  }
}

export function logout(page = browser()): void {
  page.storage.removeItem(STORAGE_KEY)
}

/** A client for the queries, or null when logged out. A 401 to one of its requests deletes the login. */
export function client(page = browser()): Client | null {
  const token = storedToken(page)
  if (token === null) return null
  return {
    token,
    fetch: async (...args) => {
      const res = await page.fetch(...args)
      // The user may have logged in again since this client was made.
      if (res.status === 401 && storedToken(page) === token) logout(page)
      return res
    },
  }
}

/** The S256 code challenge of a verifier. */
export async function challenge(verifier: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
}

interface Stored {
  token: string
  /** Unix milliseconds. */
  expires: number
}

function storedToken({ storage }: Browser): string | null {
  const text = storage.getItem(STORAGE_KEY)
  if (text === null) return null
  const { token, expires }: Stored = JSON.parse(text)
  return expires > Date.now() ? token : null
}

const cancelled = () => new LoginError('cancelled', 'The login was cancelled')

function nextAnswer(signal: AbortSignal): Promise<LoginAnswer> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(cancelled())
    const channel = new BroadcastChannel(CHANNEL)
    const abort = () => {
      channel.close()
      reject(cancelled())
    }
    signal.addEventListener('abort', abort, { once: true })
    channel.onmessage = ({ data }: MessageEvent<LoginAnswer>) => {
      channel.close()
      signal.removeEventListener('abort', abort)
      resolve(data)
    }
  })
}

async function exchange(page: Browser, signal: AbortSignal, form: Record<string, string>): Promise<Stored> {
  let body: { access_token?: unknown; expires_in?: unknown } | null
  try {
    const res = await page.fetch(`${WCL_HOST}/oauth/token`, {
      method: 'POST',
      headers: { accept: 'application/json' },
      body: new URLSearchParams(form),
      signal,
    })
    if (res.status === 404 || res.status === 429 || res.status >= 500) {
      throw new LoginError('unavailable', `Warcraft Logs answered HTTP ${res.status}`)
    }
    if (!res.ok) throw new LoginError('exchange', `Warcraft Logs rejected the login: HTTP ${res.status}`)
    body = await res.json()
  } catch (e) {
    if (signal.aborted) throw cancelled()
    if (e instanceof LoginError) throw e
    throw new LoginError('unavailable', 'Warcraft Logs is not answering')
  }
  if (signal.aborted) throw cancelled()
  if (typeof body?.access_token !== 'string' || typeof body.expires_in !== 'number') {
    throw new LoginError('unavailable', 'Warcraft Logs answered without a token')
  }
  return { token: body.access_token, expires: Date.now() + body.expires_in * 1000 }
}

const randomText = () => base64url(crypto.getRandomValues(new Uint8Array(32)))

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
