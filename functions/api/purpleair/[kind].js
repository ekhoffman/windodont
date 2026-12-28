// Cloudflare Pages Function: asks PurpleAir on the browser's behalf, so the API
// key stays on the server. Only the two lookups the app needs are allowed.
//
//   GET /api/purpleair/sensors?lat=..&lng=..      sensors near a point
//   GET /api/purpleair/history?sensor=..&hours=.. hourly history for one sensor
//
// Needs the PURPLEAIR_KEY secret. Without it this returns 503 and the app falls
// back to Open-Meteo alone.
const PURPLEAIR_URL = 'https://api.purpleair.com/v1/sensors'
const RADIUS_DEG = 0.05
const CACHE_SECONDS = 600 // shared by nearby visitors, to save API quota

const fail = (status, error) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })

const number = (value) => (value == null || value.trim() === '' ? NaN : Number(value))

/** Builds the PurpleAir URL for a request, or returns null if the input is invalid. */
export function upstreamUrl(kind, params, nowMs = Date.now()) {
  if (kind === 'sensors') {
    const lat = number(params.get('lat'))
    const lng = number(params.get('lng'))
    if (!(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) return null
    // Rounding to about 1 km lets neighbors share a cached answer.
    const at = (n) => (Math.round(n * 100) / 100).toFixed(2)
    return (
      `${PURPLEAIR_URL}?fields=sensor_index,latitude,longitude,pm2.5_cf_1,humidity,confidence` +
      `&location_type=0&max_age=3600` +
      `&nwlat=${at(lat + RADIUS_DEG)}&nwlng=${at(lng - RADIUS_DEG)}` +
      `&selat=${at(lat - RADIUS_DEG)}&selng=${at(lng + RADIUS_DEG)}`
    )
  }
  if (kind === 'history') {
    const sensor = number(params.get('sensor'))
    const hours = number(params.get('hours'))
    if (!Number.isInteger(sensor) || sensor < 0) return null
    if (!Number.isInteger(hours) || hours < 1 || hours > 24) return null
    const end = Math.floor(nowMs / 1000 / 3600) * 3600 // start of the current hour
    return (
      `${PURPLEAIR_URL}/${sensor}/history?fields=pm2.5_cf_1,humidity` +
      `&average=60&start_timestamp=${end - hours * 3600}&end_timestamp=${end}`
    )
  }
  return null
}

export async function onRequestGet({ request, params, env, waitUntil }) {
  // Browsers send this header; it stops other sites from using the endpoint.
  const site = request.headers.get('Sec-Fetch-Site')
  if (site && site !== 'same-origin') return fail(403, 'Not allowed.')
  if (!env.PURPLEAIR_KEY) return fail(503, 'PurpleAir is not configured.')

  const url = upstreamUrl(params.kind, new URL(request.url).searchParams)
  if (!url) return fail(400, 'Invalid request.')

  const cache = caches.default
  const cacheKey = new Request(url)
  const cached = await cache.match(cacheKey)
  if (cached) return cached

  let upstream
  try {
    upstream = await fetch(url, { headers: { 'X-API-Key': env.PURPLEAIR_KEY } })
  } catch {
    return fail(502, 'PurpleAir is unavailable.')
  }
  if (!upstream.ok) {
    console.error('PurpleAir request failed', upstream.status)
    return fail(502, 'PurpleAir is unavailable.')
  }
  const response = new Response(await upstream.text(), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${CACHE_SECONDS}` },
  })
  waitUntil(cache.put(cacheKey, response.clone()))
  return response
}
