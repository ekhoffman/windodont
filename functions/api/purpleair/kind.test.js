import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet, upstreamUrl } from './[kind].js'

const q = (s) => new URLSearchParams(s)

describe('upstreamUrl', () => {
  it('builds a rounded bounding box around the point', () => {
    const url = new URL(upstreamUrl('sensors', q('lat=47.6012&lng=-122.3013')))
    expect(url.origin + url.pathname).toBe('https://api.purpleair.com/v1/sensors')
    expect(['nwlat', 'nwlng', 'selat', 'selng'].map((k) => url.searchParams.get(k)))
      .toEqual(['47.65', '-122.35', '47.55', '-122.25'])
  })

  it('covers whole hours up to the current one for history', () => {
    const now = 1_800_003_600_000
    const url = new URL(upstreamUrl('history', q('sensor=999&hours=9'), now + 60_000))
    expect(url.pathname).toBe('/v1/sensors/999/history')
    const [start, end] = ['start_timestamp', 'end_timestamp'].map((k) => Number(url.searchParams.get(k)))
    expect(end).toBe(now / 1000)
    expect(end - start).toBe(9 * 3600)
  })

  it.each([
    ['sensors', ''], ['sensors', 'lat=&lng='], ['sensors', 'lat=91&lng=0'], ['sensors', 'lat=a&lng=0'],
    ['history', 'sensor=1'], ['history', 'sensor=1&hours=99'], ['history', 'sensor=1/../2&hours=9'],
    ['keys', 'lat=1&lng=1'],
  ])('rejects %s?%s', (kind, params) => {
    expect(upstreamUrl(kind, q(params))).toBeNull()
  })
})

describe('onRequestGet', () => {
  const call = ({ headers = {}, env = { PURPLEAIR_KEY: 'server-key' }, query = 'lat=47.6&lng=-122.3' } = {}) =>
    onRequestGet({
      request: { url: `https://example.com/api/purpleair/sensors?${query}`, headers: new Headers(headers) },
      params: { kind: 'sensors' },
      env,
      waitUntil: () => {},
    })

  beforeEach(() => {
    vi.stubGlobal('caches', { default: { match: vi.fn().mockResolvedValue(undefined), put: vi.fn() } })
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response('{"data":[]}')))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('sends the key to PurpleAir and never returns it', async () => {
    const res = await call()
    expect(res.status).toBe(200)
    expect(fetch.mock.calls[0][1].headers['X-API-Key']).toBe('server-key')
    expect((await res.text()) + JSON.stringify([...res.headers])).not.toContain('server-key')
  })

  it('returns 503 without a key, 400 for bad input and 403 for other sites', async () => {
    expect((await call({ env: {} })).status).toBe(503)
    expect((await call({ query: 'lat=999&lng=0' })).status).toBe(400)
    expect((await call({ headers: { 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(403)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('returns 502 when PurpleAir fails', async () => {
    fetch.mockResolvedValue(new Response('nope', { status: 402 }))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await call()).status).toBe(502)
  })
})
