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

export async function fetchAQI(latitude, longitude) {
  const url =
    `${AQI_URL}?latitude=${latitude}&longitude=${longitude}` +
    `&current=pm2_5&hourly=pm2_5&timezone=auto&forecast_days=2`
  const res = await fetch(url)
  if (!res.ok) return { currentAQI: null, forecastAQI: null }
  const data = await res.json()

  const currentAQI = data.current?.pm2_5 != null
    ? pm25ToAQI(data.current.pm2_5)
    : null

  const times = data.hourly?.time
  const pm25Values = data.hourly?.pm2_5
  if (!times?.length) return { currentAQI, forecastAQI: null }

  const now = new Date()
  const overnightPM25 = []
  const overnightAQIHours = []
  let inWindow = false
  for (let i = 0; i < times.length; i++) {
    const t = new Date(times[i])
    if (t < now) continue
    const hour = parseInt(times[i].slice(11, 13), 10)
    if (OVERNIGHT_HOURS.has(hour)) {
      inWindow = true
      if (pm25Values[i] != null) {
        overnightPM25.push(pm25Values[i])
        const aqi = pm25ToAQI(pm25Values[i])
        if (aqi != null) overnightAQIHours.push({ hour, aqi })
      }
    } else if (inWindow) {
      break
    }
  }

  if (!overnightPM25.length) return { currentAQI, forecastAQI: null, overnightAQIHours: [] }
  const top4 = [...overnightPM25].sort((a, b) => b - a).slice(0, 4)
  const avgPM25 = top4.reduce((sum, v) => sum + v, 0) / top4.length
  return { currentAQI, forecastAQI: pm25ToAQI(avgPM25), overnightAQIHours }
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

// Returns { currentTemp, overnightLow, afternoonAvg, overnightTempHours } for the current day / coming overnight window.
export async function fetchWeatherData(latitude, longitude) {
  const url =
    `${FORECAST_URL}?latitude=${latitude}&longitude=${longitude}` +
    `&current=temperature_2m&hourly=temperature_2m&temperature_unit=fahrenheit&timezone=auto&forecast_days=2`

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
  return { currentTemp, overnightLow, afternoonAvg, overnightTempHours }
}
