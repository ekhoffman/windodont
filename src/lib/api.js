const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search'
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'

export async function geocode(query) {
  const url = `${GEOCODING_URL}?name=${encodeURIComponent(query)}&count=1&language=en&format=json`
  const res = await fetch(url)
  if (!res.ok) throw new Error('Geocoding request failed')
  const data = await res.json()
  if (!data.results?.length) throw new Error(`No location found for "${query}"`)
  const { name, latitude, longitude } = data.results[0]
  return { name, latitude, longitude }
}

// Returns { overnightLow, daytimeHigh } for the current day / coming overnight window.
export async function fetchWeatherData(latitude, longitude) {
  const url =
    `${FORECAST_URL}?latitude=${latitude}&longitude=${longitude}` +
    `&hourly=temperature_2m&temperature_unit=fahrenheit&timezone=auto&forecast_days=2`

  const res = await fetch(url)
  if (!res.ok) throw new Error('Weather request failed')
  const data = await res.json()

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

  // Daytime high: max temp between 8am–8pm today.
  const daytimeHours = new Set([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
  const daytimeTemps = []
  for (let i = 0; i < times.length; i++) {
    if (times[i].slice(0, 10) !== todayStr) continue
    const hour = parseInt(times[i].slice(11, 13), 10)
    if (daytimeHours.has(hour)) daytimeTemps.push(temps[i])
  }
  const daytimeHigh = daytimeTemps.length ? Math.max(...daytimeTemps) : null

  // Overnight low: min temp in the next 10pm–6am window.
  // We collect hours from the first overnight window we enter, then stop when
  // we exit it (i.e. hit a daytime hour after having already collected some temps).
  const overnightHours = new Set([22, 23, 0, 1, 2, 3, 4, 5, 6])
  const overnightTemps = []
  let inWindow = false
  for (let i = 0; i < times.length; i++) {
    const t = new Date(times[i])
    if (t < now) continue
    const hour = parseInt(times[i].slice(11, 13), 10)
    if (overnightHours.has(hour)) {
      inWindow = true
      overnightTemps.push(temps[i])
    } else if (inWindow) {
      break  // exited the overnight window, stop
    }
  }

  if (!overnightTemps.length) throw new Error('No overnight forecast data found')
  return { overnightLow: Math.min(...overnightTemps), daytimeHigh }
}
