const US_STATE_ABBR = {
  'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA',
  'Colorado':'CO','Connecticut':'CT','Delaware':'DE','Florida':'FL','Georgia':'GA',
  'Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA',
  'Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD',
  'Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO',
  'Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ',
  'New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND','Ohio':'OH',
  'Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA','Rhode Island':'RI','South Carolina':'SC',
  'South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT',
  'Virginia':'VA','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY',
  'District of Columbia':'DC','Puerto Rico':'PR','Guam':'GU','U.S. Virgin Islands':'VI',
  'American Samoa':'AS','Northern Mariana Islands':'MP',
}

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search'
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
const AQI_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'
const PURPLEAIR_URL = 'https://api.purpleair.com/v1/sensors'
const FIRMS_KEY = import.meta.env.VITE_FIRMS_KEY

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLon = (lon2 - lon1) * Math.PI / 180
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.asin(Math.sqrt(a))
}

export async function fetchNearbyFires(latitude, longitude, radiusKm = 40) {
  if (!FIRMS_KEY) return false
  const pad = 0.4
  const bbox = `${longitude - pad},${latitude - pad},${longitude + pad},${latitude + pad}`
  const url = `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${FIRMS_KEY}/VIIRS_SNPP_NRT/${bbox}/1`
  try {
    const res = await fetch(url)
    if (!res.ok) return false
    const csv = await res.text()
    const lines = csv.trim().split('\n')
    if (lines.length <= 1) return false
    const headers = lines[0].split(',')
    const latIdx = headers.indexOf('latitude')
    const lonIdx = headers.indexOf('longitude')
    const confIdx = headers.indexOf('confidence')
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',')
      const conf = cols[confIdx]
      if (conf === 'l' || conf === 'low') continue
      const fireLat = parseFloat(cols[latIdx])
      const fireLon = parseFloat(cols[lonIdx])
      if (haversineKm(latitude, longitude, fireLat, fireLon) <= radiusKm) return true
    }
    return false
  } catch {
    return false
  }
}

const PM25_BREAKPOINTS = [
  [0.0,   12.0,  0,   50],
  [12.1,  35.4,  51,  100],
  [35.5,  55.4,  101, 150],
  [55.5,  150.4, 151, 200],
  [150.5, 250.4, 201, 300],
  [250.5, 350.4, 301, 400],
  [350.5, 500.4, 401, 500],
]

const OVERNIGHT_HOURS = new Set([22, 23, 0, 1, 2, 3, 4, 5, 6])

function pm25ToAQI(pm25) {
  const match = PM25_BREAKPOINTS.find(([lo, hi]) => pm25 >= lo && pm25 <= hi)
  if (!match) return null
  const [pmLo, pmHi, aqiLo, aqiHi] = match
  return Math.round(((aqiHi - aqiLo) / (pmHi - pmLo)) * (pm25 - pmLo) + aqiLo)
}

// US EPA correction for PurpleAir's raw (cf_1) PM2.5 reading — the same
// correction PurpleAir/Paku apply, needed because raw sensor readings run
// high relative to reference monitors, especially at high humidity.
function epaCorrectPM25(cf1, humidity) {
  const rh = humidity ?? 50
  if (cf1 <= 343) return Math.max(0, 0.52 * cf1 - 0.085 * rh + 5.71)
  return 0.46 * cf1 + 3.93e-4 * cf1 ** 2 + 2.97
}

// Nearest sensor's EPA-corrected current PM2.5 reading and its sensor_index
// (for pulling real history from that same sensor), or null if no API key is
// configured or no sensor is found nearby.
export async function fetchNearestPurpleAirSensor(latitude, longitude, radiusDeg = 0.05) {
  const purpleAirKey = import.meta.env.VITE_PURPLEAIR_KEY
  if (!purpleAirKey) return null
  const url =
    `${PURPLEAIR_URL}?fields=sensor_index,latitude,longitude,pm2.5_cf_1,humidity,confidence` +
    `&location_type=0&max_age=3600` +
    `&nwlat=${latitude + radiusDeg}&nwlng=${longitude - radiusDeg}` +
    `&selat=${latitude - radiusDeg}&selng=${longitude + radiusDeg}`
  const res = await fetch(url, { headers: { 'X-API-Key': purpleAirKey } })
  if (!res.ok) return null
  const data = await res.json()
  const fields = data.fields
  const rows = data.data
  if (!fields || !rows?.length) return null

  const idxIdx = fields.indexOf('sensor_index')
  const latIdx = fields.indexOf('latitude')
  const lonIdx = fields.indexOf('longitude')
  const pmIdx = fields.indexOf('pm2.5_cf_1')
  const humIdx = fields.indexOf('humidity')
  const confIdx = fields.indexOf('confidence')

  let nearest = null
  let nearestDist = Infinity
  for (const row of rows) {
    if (row[pmIdx] == null) continue
    if (confIdx !== -1 && row[confIdx] != null && row[confIdx] < 90) continue
    const dist = haversineKm(latitude, longitude, row[latIdx], row[lonIdx])
    if (dist < nearestDist) {
      nearestDist = dist
      nearest = row
    }
  }
  if (!nearest) return null
  return {
    sensorIndex: idxIdx !== -1 ? nearest[idxIdx] : null,
    pm25: epaCorrectPM25(nearest[pmIdx], humIdx !== -1 ? nearest[humIdx] : null),
  }
}

// Nearest real-time sensor reading (EPA-corrected) near a point, or null if
// no API key is configured or no sensor is found nearby.
export async function fetchPurpleAirPM25(latitude, longitude, radiusDeg = 0.05) {
  const sensor = await fetchNearestPurpleAirSensor(latitude, longitude, radiusDeg)
  return sensor?.pm25 ?? null
}

// Real hourly-averaged PM2.5 history (EPA-corrected) for a specific sensor,
// covering the last `hours` full hours before the current, in-progress hour.
// Returns [{ hour, pm25 }] oldest-to-newest, or null on failure/no key.
export async function fetchPurpleAirHistory(sensorIndex, hours = 9) {
  const purpleAirKey = import.meta.env.VITE_PURPLEAIR_KEY
  if (!purpleAirKey || sensorIndex == null) return null
  const nowHourStart = Math.floor(Date.now() / 1000 / 3600) * 3600
  const startTimestamp = nowHourStart - hours * 3600
  const url =
    `${PURPLEAIR_URL}/${sensorIndex}/history?fields=pm2.5_cf_1,humidity` +
    `&average=60&start_timestamp=${startTimestamp}&end_timestamp=${nowHourStart}`
  const res = await fetch(url, { headers: { 'X-API-Key': purpleAirKey } })
  if (!res.ok) return null
  const data = await res.json()
  const fields = data.fields
  const rows = data.data
  if (!fields || !rows?.length) return null

  const tsIdx = fields.indexOf('time_stamp')
  const pmIdx = fields.indexOf('pm2.5_cf_1')
  const humIdx = fields.indexOf('humidity')
  if (tsIdx === -1 || pmIdx === -1) return null

  return rows
    .filter(row => row[pmIdx] != null)
    .map(row => ({
      ts: row[tsIdx],
      hour: new Date(row[tsIdx] * 1000).getHours(),
      pm25: epaCorrectPM25(row[pmIdx], humIdx !== -1 ? row[humIdx] : null),
    }))
    .sort((a, b) => a.ts - b.ts)
    .slice(-hours)
    .map(({ hour, pm25 }) => ({ hour, pm25 }))
}

async function fetchOpenMeteoAQI(latitude, longitude) {
  const url =
    `${AQI_URL}?latitude=${latitude}&longitude=${longitude}` +
    `&current=pm2_5&hourly=pm2_5&timezone=auto&past_hours=10&forecast_days=2`
  const res = await fetch(url)
  if (!res.ok) return null
  const data = await res.json()

  const currentPM25 = data.current?.pm2_5 ?? null

  const times = data.hourly?.time
  const pm25Values = data.hourly?.pm2_5
  if (!times?.length) return { currentPM25, overnightPM25Hours: [], recentPM25Hours: [] }

  const now = new Date()
  const overnightPM25Hours = []
  let inWindow = false
  for (let i = 0; i < times.length; i++) {
    const t = new Date(times[i])
    if (t < now) continue
    const hour = parseInt(times[i].slice(11, 13), 10)
    if (OVERNIGHT_HOURS.has(hour)) {
      inWindow = true
      if (pm25Values[i] != null) overnightPM25Hours.push({ hour, pm25: pm25Values[i] })
    } else if (inWindow) {
      break
    }
  }

  const recentPM25Hours = recentHours(times, pm25Values, now).map(h => ({ hour: h.hour, pm25: h.value }))

  return { currentPM25, overnightPM25Hours, recentPM25Hours }
}

// Open-Meteo's air quality data is a coarse-resolution regional model, so its
// absolute values can drift far from what a nearby real sensor reads. When a
// PurpleAir sensor is available nearby, we compute the offset between its
// EPA-corrected current reading and Open-Meteo's current reading, then apply
// that same offset to Open-Meteo's overnight forecast — keeping the forecast
// look-ahead PurpleAir/AirNow can't provide, while grounding it in local
// conditions. For the *past* 9 hours we don't need to extrapolate: we pull
// real hourly-averaged history straight from that same sensor. If no sensor
// is available, history falls back to Open-Meteo's raw past readings.
export async function fetchAQI(latitude, longitude) {
  const [openMeteo, purpleAirSensor] = await Promise.all([
    fetchOpenMeteoAQI(latitude, longitude),
    fetchNearestPurpleAirSensor(latitude, longitude).catch(() => null),
  ])
  if (!openMeteo) return { currentAQI: null, forecastAQI: null }

  const { currentPM25, overnightPM25Hours, recentPM25Hours } = openMeteo
  const purpleAirPM25 = purpleAirSensor?.pm25 ?? null
  const offset = (purpleAirPM25 != null && currentPM25 != null) ? purpleAirPM25 - currentPM25 : 0

  const currentAQI = purpleAirPM25 != null ? pm25ToAQI(purpleAirPM25)
    : currentPM25 != null ? pm25ToAQI(currentPM25)
    : null

  let recentAQIHours = recentPM25Hours.map(h => ({ hour: h.hour, aqi: pm25ToAQI(h.pm25) }))
  if (purpleAirSensor?.sensorIndex != null) {
    const history = await fetchPurpleAirHistory(purpleAirSensor.sensorIndex, recentPM25Hours.length || 9).catch(() => null)
    if (history?.length) {
      recentAQIHours = history.map(h => ({ hour: h.hour, aqi: pm25ToAQI(h.pm25) }))
    }
  }

  if (!overnightPM25Hours.length) return { currentAQI, forecastAQI: null, overnightAQIHours: [], recentAQIHours }

  const top4 = [...overnightPM25Hours].sort((a, b) => b.pm25 - a.pm25).slice(0, 4)
  const avgPM25 = top4.reduce((sum, h) => sum + h.pm25, 0) / top4.length
  const forecastAQI = pm25ToAQI(Math.max(0, avgPM25 + offset))
  const overnightAQIHours = overnightPM25Hours.map(h => ({
    hour: h.hour,
    aqi: pm25ToAQI(Math.max(0, h.pm25 + offset)),
  }))

  return { currentAQI, forecastAQI, overnightAQIHours, recentAQIHours }
}

function formatResult(r) {
  const suffix = (r.country_code === 'US' && r.admin1 ? US_STATE_ABBR[r.admin1] : null) ?? r.country_code ?? null
  return { name: suffix ? `${r.name}, ${suffix}` : r.name, rawName: r.name, latitude: r.latitude, longitude: r.longitude }
}

export async function fetchSuggestions(query, count = 5) {
  const url = `${GEOCODING_URL}?name=${encodeURIComponent(query)}&count=20&language=en&format=json`
  const res = await fetch(url)
  if (!res.ok) return []
  const data = await res.json()
  if (!data.results?.length) return []
  return data.results
    .filter(r => r.country_code === 'US')
    .slice(0, count)
    .map(formatResult)
}

export async function geocode(query) {
  const url = `${GEOCODING_URL}?name=${encodeURIComponent(query)}&count=1&language=en&format=json`
  const res = await fetch(url)
  if (!res.ok) throw new Error('Geocoding request failed')
  const data = await res.json()
  if (!data.results?.length) throw new Error(`No location found for "${query}"`)
  return formatResult(data.results[0])
}

// Last N full hourly buckets strictly before the current hour (i.e. not including
// the in-progress hour), given ascending `times` local-time strings and matching values.
function recentHours(times, values, now, count = 9) {
  const nowHourStart = new Date(now)
  nowHourStart.setMinutes(0, 0, 0)
  let cutoffIdx = times.length
  for (let i = 0; i < times.length; i++) {
    if (new Date(times[i]) >= nowHourStart) { cutoffIdx = i; break }
  }
  const startIdx = Math.max(0, cutoffIdx - count)
  const result = []
  for (let i = startIdx; i < cutoffIdx; i++) {
    if (values[i] == null) continue
    result.push({ hour: parseInt(times[i].slice(11, 13), 10), value: values[i] })
  }
  return result
}

// Returns { currentTemp, overnightLow, afternoonAvg, overnightTempHours, recentTempHours } for
// the current day / coming overnight window.
export async function fetchWeatherData(latitude, longitude) {
  const url =
    `${FORECAST_URL}?latitude=${latitude}&longitude=${longitude}` +
    `&current=temperature_2m&hourly=temperature_2m&temperature_unit=fahrenheit&timezone=auto` +
    `&past_hours=10&forecast_days=2`

  const res = await fetch(url)
  if (!res.ok) throw new Error('Weather request failed')
  const data = await res.json()

  const currentTemp = data.current?.temperature_2m ?? null

  const times = data.hourly.time
  const temps = data.hourly.temperature_2m

  const now = new Date()

  // Open-Meteo returns local-time strings like "2026-05-09T22:00" (no TZ suffix).
  // Slicing the first 10 chars gives the local date, safe to compare directly.
  const todayStr = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')

  // Afternoon average: 2pm–9pm today (mix of actuals and forecast).
  // Captures how the afternoon actually felt rather than a single peak.
  const afternoonHours = new Set([14, 15, 16, 17, 18, 19, 20, 21])
  const afternoonTemps = []
  for (let i = 0; i < times.length; i++) {
    if (times[i].slice(0, 10) !== todayStr) continue
    const hour = parseInt(times[i].slice(11, 13), 10)
    if (afternoonHours.has(hour)) afternoonTemps.push(temps[i])
  }
  const afternoonAvg = afternoonTemps.length
    ? afternoonTemps.reduce((sum, v) => sum + v, 0) / afternoonTemps.length
    : null

  // Overnight low: min temp in the next 10pm–6am window.
  // We collect hours from the first overnight window we enter, then stop when
  // we exit it (i.e. hit a daytime hour after having already collected some temps).
  const overnightTemps = []
  const overnightTempHours = []
  let inWindow = false
  for (let i = 0; i < times.length; i++) {
    const t = new Date(times[i])
    if (t < now) continue
    const hour = parseInt(times[i].slice(11, 13), 10)
    if (OVERNIGHT_HOURS.has(hour)) {
      inWindow = true
      overnightTemps.push(temps[i])
      overnightTempHours.push({ hour, temp: temps[i] })
    } else if (inWindow) {
      break  // exited the overnight window, stop
    }
  }

  if (!overnightTemps.length) throw new Error('No overnight forecast data found')
  const bottom4 = [...overnightTemps].sort((a, b) => a - b).slice(0, 4)
  const overnightLow = bottom4.reduce((sum, v) => sum + v, 0) / bottom4.length

  // Last 9 hours (not including the current, still-in-progress hour) for the history chart.
  const recentTempHours = recentHours(times, temps, now).map(h => ({ hour: h.hour, temp: h.value }))

  return { currentTemp, overnightLow, afternoonAvg, overnightTempHours, recentTempHours }
}
