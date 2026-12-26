import { describe, expect, it, vi } from 'vitest'
import { rankings, WCL_HOST } from './api.ts'
import { challenge, client, login, loginAnswer, LoginError, logout, sendAnswer, type Browser } from './auth.ts'

const HOUR = 3600
const granted = () => Response.json({ access_token: 'test-token', expires_in: HOUR, refresh_token: 'test-refresh' })

/** A page whose token endpoint, and API, give one answer. */
function fake(answer: () => Response | Promise<Response> = granted) {
  const stored = new Map<string, string>()
  const sent: { url: string; init: RequestInit }[] = []
  const popup = { location: { href: '' }, close: vi.fn() }
  const page: Browser = {
    clientId: 'test-client',
    url: 'https://example.test/app/?a=1#b',
    open: () => popup as unknown as Window,
    fetch: async (url, init) => {
      sent.push({ url: String(url), init: init! })
      return answer()
    },
    storage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => { stored.set(key, value) },
      removeItem: (key) => { stored.delete(key) },
    },
  }
  return { page, popup, stored, sent }
}

/** The query the popup was sent to Warcraft Logs with. */
async function authorized({ popup }: ReturnType<typeof fake>): Promise<URLSearchParams> {
  await vi.waitFor(() => expect(popup.location.href).not.toBe(''))
  return new URL(popup.location.href).searchParams
}

const code = (p: Promise<unknown>) => p.then(() => 'no error', (e) => e instanceof LoginError ? e.code : e)
const signal = () => new AbortController().signal

/** Logs in with the popup answering `code`, and gives the login's error code. */
async function loggedIn(f: ReturnType<typeof fake>): Promise<unknown> {
  const result = code(login(signal(), f.page))
  sendAnswer({ state: (await authorized(f)).get('state')!, code: 'test-code' })
  return result
}

describe('login', () => {
  it('succeeds: authorizes, exchanges the code and stores the token without the refresh token', async () => {
    const f = fake()
    const result = code(login(signal(), f.page))
    const query = await authorized(f)
    expect(f.popup.location.href.startsWith(`${WCL_HOST}/oauth/authorize?`)).toBe(true)
    expect(Object.fromEntries(query)).toMatchObject({
      client_id: 'test-client', code_challenge_method: 'S256', redirect_uri: 'https://example.test/app/', response_type: 'code',
    })
    sendAnswer({ state: query.get('state')!, code: 'test-code' })
    expect(await result).toBe('no error')

    expect(f.sent).toHaveLength(1)
    expect(f.sent[0].url).toBe(`${WCL_HOST}/oauth/token`)
    expect(f.sent[0].init.headers).toMatchObject({ accept: 'application/json' })
    const form = Object.fromEntries(f.sent[0].init.body as URLSearchParams)
    expect(form).toMatchObject({
      client_id: 'test-client', code: 'test-code', grant_type: 'authorization_code', redirect_uri: 'https://example.test/app/',
    })
    expect(await challenge(form.code_verifier)).toBe(query.get('code_challenge'))

    expect(client(f.page)?.token).toBe('test-token')
    expect([...f.stored.keys()]).toEqual(['flr.wcl'])
    expect(f.stored.get('flr.wcl')).not.toContain('test-refresh')
  })

  it('opens the popup before its first await', () => {
    const f = fake()
    const open = vi.fn(() => null)
    void code(login(signal(), { ...f.page, open }))
    expect(open).toHaveBeenCalledOnce()
  })

  it('reports a build without a client ID, and opens nothing', async () => {
    const f = fake()
    const open = vi.fn(() => null)
    expect(await code(login(signal(), { ...f.page, clientId: undefined, open }))).toBe('setup')
    expect(open).not.toHaveBeenCalled()
  })

  it('reports a blocked popup', async () => {
    expect(await code(login(signal(), { ...fake().page, open: () => null }))).toBe('popup')
  })

  it.each([['access_denied', 'refused'], ['invalid_request', 'exchange']])('reports the answer %s as %s', async (error, expected) => {
    const f = fake()
    const result = code(login(signal(), f.page))
    sendAnswer({ state: (await authorized(f)).get('state')!, error })
    expect(await result).toBe(expected)
    expect(f.sent).toHaveLength(0)
  })

  it('reports a wrong state, and does not exchange the code', async () => {
    const f = fake()
    const result = code(login(signal(), f.page))
    await authorized(f)
    sendAnswer({ state: 'other', code: 'test-code' })
    expect(await result).toBe('state')
    expect(f.sent).toHaveLength(0)
    expect(client(f.page)).toBeNull()
  })

  it.each<[string, () => Response, string]>([
    ['HTTP 400', () => Response.json({ error: 'invalid_grant' }, { status: 400 }), 'exchange'],
    ['HTTP 404', () => new Response('', { status: 404 }), 'unavailable'],
    ['HTTP 503', () => new Response('', { status: 503 }), 'unavailable'],
    ['no answer', () => { throw new TypeError('Failed to fetch') }, 'unavailable'],
    ['a page instead of JSON', () => new Response('<html>'), 'unavailable'],
    ['no token', () => Response.json({}), 'unavailable'],
  ])('reports an exchange that gets %s', async (_name, answer, expected) => {
    const f = fake(answer)
    expect(await loggedIn(f)).toBe(expected)
    expect(client(f.page)).toBeNull()
  })

  it('is cancelled while the popup is open, and closes it', async () => {
    const f = fake()
    const abort = new AbortController()
    const result = code(login(abort.signal, f.page))
    await authorized(f)
    abort.abort()
    expect(await result).toBe('cancelled')
    expect(f.popup.close).toHaveBeenCalled()
  })

  it('is cancelled during the exchange, and stores nothing', async () => {
    const abort = new AbortController()
    const f = fake(() => { abort.abort(); return granted() })
    const result = code(login(abort.signal, f.page))
    sendAnswer({ state: (await authorized(f)).get('state')!, code: 'test-code' })
    expect(await result).toBe('cancelled')
    expect(client(f.page)).toBeNull()
  })
})

describe('the stored login', () => {
  it('counts as logged out once expired', async () => {
    const f = fake()
    await loggedIn(f)
    vi.useFakeTimers({ now: Date.now() + HOUR * 1000 + 1, toFake: ['Date'] })
    try {
      expect(client(f.page)).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('is deleted by a 401 from a query', async () => {
    let answer = granted
    const f = fake(() => answer())
    await loggedIn(f)
    answer = () => new Response('', { status: 401 })
    await expect(rankings(client(f.page)!, { class: 'Testclass', spec: 'Testspec' }, 9001, 1)).rejects.toMatchObject({ code: 'auth' })
    expect(f.stored.size).toBe(0)
  })

  it('survives a 401 to a client made with an older token', async () => {
    const f = fake(() => new Response('', { status: 401 }))
    f.stored.set('flr.wcl', JSON.stringify({ token: 'old', expires: Date.now() + 1e6 }))
    const old = client(f.page)!
    f.stored.set('flr.wcl', JSON.stringify({ token: 'new', expires: Date.now() + 1e6 }))
    await expect(rankings(old, { class: 'Testclass', spec: 'Testspec' }, 9001, 1)).rejects.toMatchObject({ code: 'auth' })
    expect(client(f.page)?.token).toBe('new')
  })

  it('is deleted by logging out', async () => {
    const f = fake()
    await loggedIn(f)
    logout(f.page)
    expect(f.stored.size).toBe(0)
    expect(client(f.page)).toBeNull()
  })
})

it('makes the code challenge of a known verifier (RFC 7636, appendix B)', async () => {
  expect(await challenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
})

it('reads the answer from the query, and none on a normal start', () => {
  expect(loginAnswer('?code=c&state=s')).toEqual({ state: 's', code: 'c' })
  expect(loginAnswer('?error=access_denied&state=s')).toEqual({ state: 's', error: 'access_denied' })
  expect(loginAnswer('')).toBeNull()
  expect(loginAnswer('?code=c')).toBeNull()
  expect(loginAnswer('?state=s')).toBeNull()
})
