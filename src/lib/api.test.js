import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fetchWeatherData, fetchAQI, fetchPurpleAirPM25, fetchPurpleAirHistory, geocode, fetchSuggestions } from './api.js'

// Build a synthetic Open-Meteo hourly response spanning two days.
// times are local-format strings (no TZ suffix), as Open-Meteo returns them.
function makeHourlyResponse({ date, temps, currentTemp = null }) {
  const times = []
  const temperature_2m = []
  for (let day = 0; day < 2; day++) {
    const d = new Date(date)
    d.setDate(d.getDate() + day)
    const dateStr = d.toISOString().slice(0, 10)
    for (let h = 0; h < 24; h++) {
      times.push(`${dateStr}T${String(h).padStart(2, '0')}:00`)
      temperature_2m.push(temps[day * 24 + h] ?? 60)
    }
  }
  const response = { hourly: { time: times, temperature_2m } }
  if (currentTemp != null) response.current = { temperature_2m: currentTemp }
  return response
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('fetchWeatherData — overnight low window', () => {
  it('averages the 4 coldest temps across the 10pm–6am window', async () => {
    // Simulate checking at 6pm on day 0. Overnight window = tonight 10pm–tomorrow 6am.
    const now = new Date('2026-05-09T18:00:00')
    vi.setSystemTime(now)

    // Set temps: daytime all 70°F, overnight window drops to 55°F at 2am
    const temps = Array(48).fill(70)
    const day0 = 0
    // overnight hours for day0: index 22 (10pm), 23 (11pm)
    temps[day0 * 24 + 22] = 58
    temps[day0 * 24 + 23] = 56
    // day1 hours 0–6 (12am–6am)
    temps[1 * 24 + 0] = 55  // coldest — should be the result
    temps[1 * 24 + 1] = 56
    temps[1 * 24 + 2] = 57
    temps[1 * 24 + 3] = 58
    temps[1 * 24 + 4] = 59
    temps[1 * 24 + 5] = 60
    temps[1 * 24 + 6] = 61

    const payload = makeHourlyResponse({ date: '2026-05-09', temps, currentTemp: 68 })
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => payload })

    const result = await fetchWeatherData(47.6, -122.3)
    expect(result.overnightLow).toBe(56)  // 4 coldest [55,56,56,57] avg = 56
    expect(result.currentTemp).toBe(68)
    expect(result.overnightTempHours).toHaveLength(9)
    expect(result.overnightTempHours[0]).toEqual({ hour: 22, temp: 58 })
    expect(result.overnightTempHours[2]).toEqual({ hour: 0, temp: 55 })
  })

  it('does not mix two overnight windows when checking late at night', async () => {
    // Simulate checking at 11pm — only hours 12am–6am tonight should be collected,
    // not hours from tomorrow night's 10pm–11pm.
    const now = new Date('2026-05-09T23:00:00')
    vi.setSystemTime(now)

    const temps = Array(48).fill(70)
    // Tonight: hours 0–6 of day1 (12am–6am tonight, which is the next 6 hours)
    temps[1 * 24 + 0] = 58
    temps[1 * 24 + 1] = 57
    temps[1 * 24 + 2] = 56
    temps[1 * 24 + 3] = 55  // coldest in tonight's window
    temps[1 * 24 + 4] = 56
    temps[1 * 24 + 5] = 57
    temps[1 * 24 + 6] = 58
    // Tomorrow night (day1 hour 22–23): set lower to prove they aren't collected
    temps[1 * 24 + 22] = 40
    temps[1 * 24 + 23] = 39

    const payload = makeHourlyResponse({ date: '2026-05-09', temps })
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => payload })

    const result = await fetchWeatherData(47.6, -122.3)
    expect(result.overnightLow).toBe(56)  // 4 coldest [55,56,56,57] avg = 56, not 39 from tomorrow's window
    expect(result.overnightTempHours).toHaveLength(8)  // 11pm is exactly now (not past), plus 0–6
    expect(result.overnightTempHours[0]).toEqual({ hour: 23, temp: 70 })
    expect(result.overnightTempHours[1]).toEqual({ hour: 0, temp: 58 })
  })
})

describe('fetchWeatherData — afternoon average', () => {
  it('returns the average of 2pm–9pm temperatures today', async () => {
    const now = new Date('2026-05-09T18:00:00')
    vi.setSystemTime(now)

    const temps = Array(48).fill(60)
    // Set all 8 afternoon hours (14–21) to 80
    for (let h = 14; h <= 21; h++) temps[0 * 24 + h] = 80

    const payload = makeHourlyResponse({ date: '2026-05-09', temps, currentTemp: 72 })
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => payload })

    const result = await fetchWeatherData(47.6, -122.3)
    expect(result.afternoonAvg).toBe(80)
    expect(result.currentTemp).toBe(72)
  })

  it('returns afternoon average from forecast hours when checked in the morning', async () => {
    // At 6am, afternoon hours 14–21 are all forecast but still computed
    const now = new Date('2026-05-09T06:00:00')
    vi.setSystemTime(now)

    const temps = Array(48).fill(60)
    const payload = makeHourlyResponse({ date: '2026-05-09', temps })
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => payload })

    const result = await fetchWeatherData(47.6, -122.3)
    expect(result).toHaveProperty('afternoonAvg')
    expect(result.afternoonAvg).toBe(60)
    expect(result).toHaveProperty('overnightLow')
    expect(result).toHaveProperty('currentTemp')
  })
})

describe('fetchWeatherData — recent hours', () => {
  it('returns the last 9 hours before the current (in-progress) hour, oldest to newest', async () => {
    const now = new Date('2026-05-09T18:00:00')
    vi.setSystemTime(now)

    const temps = Array(48).fill(60)
    for (let h = 9; h <= 17; h++) temps[h] = 50 + h  // distinct value per hour, 9am–5pm

    const payload = makeHourlyResponse({ date: '2026-05-09', temps })
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => payload })

    const result = await fetchWeatherData(47.6, -122.3)
    expect(result.recentTempHours).toHaveLength(9)
    expect(result.recentTempHours[0]).toEqual({ hour: 9, temp: 59 })
    expect(result.recentTempHours[8]).toEqual({ hour: 17, temp: 67 })  // excludes the 18:00 (current) hour
  })
})

describe('fetchWeatherData — error handling', () => {
  it('throws when no overnight temps are found', async () => {
    const now = new Date('2026-05-09T18:00:00')
    vi.setSystemTime(now)

    // Return only daytime hours, no overnight hours at all
    const payload = {
      hourly: {
        time:  ['2026-05-09T10:00', '2026-05-09T12:00'],
        temperature_2m: [70, 72],
      },
    }
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => payload })

    await expect(fetchWeatherData(47.6, -122.3)).rejects.toThrow('No overnight forecast data found')
  })

  it('throws when the fetch itself fails', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false })
    await expect(fetchWeatherData(47.6, -122.3)).rejects.toThrow('Weather request failed')
  })
})

describe('fetchAQI', () => {
  // Build a synthetic Open-Meteo air quality response spanning two days.
  function makeAQIResponse({ date, pm25ByHour }) {
    const times = []
    const pm2_5 = []
    for (let day = 0; day < 2; day++) {
      const d = new Date(date)
      d.setDate(d.getDate() + day)
      const dateStr = d.toISOString().slice(0, 10)
      for (let h = 0; h < 24; h++) {
        times.push(`${dateStr}T${String(h).padStart(2, '0')}:00`)
        pm2_5.push(pm25ByHour[day * 24 + h] ?? 5)
      }
    }
    return { hourly: { time: times, pm2_5 } }
  }

  it('returns currentAQI from current block and forecastAQI from overnight top-4 average', async () => {
    vi.setSystemTime(new Date('2026-05-09T18:00:00'))
    const pm25 = Array(48).fill(5)
    pm25[0 * 24 + 22] = 25
    pm25[0 * 24 + 23] = 30
    pm25[1 * 24 + 0]  = 40
    pm25[1 * 24 + 1]  = 35
    pm25[1 * 24 + 2]  = 20

    const payload = makeAQIResponse({ date: '2026-05-09', pm25ByHour: pm25 })
    payload.current = { time: '2026-05-09T18:00', pm2_5: 8 }
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => payload })

    const { currentAQI, forecastAQI, overnightAQIHours } = await fetchAQI(47.6, -122.3)
    expect(currentAQI).toBe(33)          // pm25=8 → AQI 33
    expect(forecastAQI).toBeGreaterThan(80)
    expect(forecastAQI).toBeLessThan(101)
    expect(overnightAQIHours).toHaveLength(9)
    expect(overnightAQIHours.every(h => 'hour' in h && 'aqi' in h)).toBe(true)
    expect(overnightAQIHours[0].hour).toBe(22)
    expect(overnightAQIHours[2].hour).toBe(0)
  })

  it('currentAQI is null when current block is missing', async () => {
    vi.setSystemTime(new Date('2026-05-09T18:00:00'))
    const payload = makeAQIResponse({ date: '2026-05-09', pm25ByHour: Array(48).fill(10) })
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => payload })

    const { currentAQI } = await fetchAQI(47.6, -122.3)
    expect(currentAQI).toBeNull()
  })

  it('forecastAQI is null when no overnight hours are found', async () => {
    vi.setSystemTime(new Date('2026-05-09T18:00:00'))
    const payload = {
      current: { pm2_5: 8 },
      hourly: {
        time:  ['2026-05-09T10:00', '2026-05-09T12:00'],
        pm2_5: [5, 5],
      },
    }
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => payload })
    const { forecastAQI } = await fetchAQI(47.6, -122.3)
    expect(forecastAQI).toBeNull()
  })

  it('returns both null when fetch fails', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false })
    const result = await fetchAQI(47.6, -122.3)
    expect(result).toEqual({ currentAQI: null, forecastAQI: null })
  })

  it('falls back to raw Open-Meteo history for recentAQIHours when no PurpleAir sensor is available', async () => {
    vi.setSystemTime(new Date('2026-05-09T18:00:00'))
    const pm25 = Array(48).fill(5)
    for (let h = 9; h <= 17; h++) pm25[h] = h  // distinct ascending values, 9am–5pm

    const payload = makeAQIResponse({ date: '2026-05-09', pm25ByHour: pm25 })
    payload.current = { pm2_5: 8 }
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => payload })

    const { recentAQIHours } = await fetchAQI(47.6, -122.3)
    expect(recentAQIHours).toHaveLength(9)
    expect(recentAQIHours[0].hour).toBe(9)
    expect(recentAQIHours[8].hour).toBe(17)
    expect(recentAQIHours[8].aqi).toBe(61)  // pm25ToAQI(17)
  })
})

describe('fetchAQI — PurpleAir calibration', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  function makeAQIResponse({ date, pm25ByHour }) {
    const times = []
    const pm2_5 = []
    for (let day = 0; day < 2; day++) {
      const d = new Date(date)
      d.setDate(d.getDate() + day)
      const dateStr = d.toISOString().slice(0, 10)
      for (let h = 0; h < 24; h++) {
        times.push(`${dateStr}T${String(h).padStart(2, '0')}:00`)
        pm2_5.push(pm25ByHour[day * 24 + h] ?? 5)
      }
    }
    return { hourly: { time: times, pm2_5 } }
  }

  function mockFetchWithPurpleAir(openMeteoPayload, purpleAirRows) {
    global.fetch = vi.fn((url) => {
      if (String(url).includes('purpleair.com')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            fields: ['latitude', 'longitude', 'pm2.5_cf_1', 'humidity', 'confidence'],
            data: purpleAirRows,
          }),
        })
      }
      return Promise.resolve({ ok: true, json: async () => openMeteoPayload })
    })
  }

  it('offsets current and forecast AQI by the gap between PurpleAir and Open-Meteo current readings', async () => {
    vi.stubEnv('VITE_PURPLEAIR_KEY', 'test-key')
    vi.setSystemTime(new Date('2026-05-09T18:00:00'))

    const pm25 = Array(48).fill(5)
    pm25[0 * 24 + 22] = 10
    pm25[1 * 24 + 0] = 12
    pm25[1 * 24 + 1] = 8
    pm25[1 * 24 + 2] = 6

    const payload = makeAQIResponse({ date: '2026-05-09', pm25ByHour: pm25 })
    payload.current = { pm2_5: 4 }  // Open-Meteo says PM2.5 4 right now

    // epaCorrectPM25(20, 40) = 0.52*20 - 0.085*40 + 5.71 = 12.71 → offset ≈ 8.71 over Open-Meteo's 4
    mockFetchWithPurpleAir(payload, [
      [47.601, -122.301, 20, 40, 95],
    ])

    const { currentAQI, forecastAQI, overnightAQIHours } = await fetchAQI(47.6, -122.3)

    expect(currentAQI).toBe(52)  // pm25ToAQI(12.71), Moderate bracket
    expect(overnightAQIHours[0].aqi).toBe(65)  // pm25ToAQI(10 + 8.71) = pm25ToAQI(18.71)
    expect(forecastAQI).not.toBeNull()
  })

  it('falls back to Open-Meteo alone when no PurpleAir sensor is nearby', async () => {
    vi.stubEnv('VITE_PURPLEAIR_KEY', 'test-key')
    vi.setSystemTime(new Date('2026-05-09T18:00:00'))

    const payload = makeAQIResponse({ date: '2026-05-09', pm25ByHour: Array(48).fill(5) })
    payload.current = { pm2_5: 8 }
    mockFetchWithPurpleAir(payload, [])  // no sensors in range

    const { currentAQI } = await fetchAQI(47.6, -122.3)
    expect(currentAQI).toBe(33)  // unchanged from the plain Open-Meteo test above
  })

  it('ignores low-confidence PurpleAir sensors', async () => {
    vi.stubEnv('VITE_PURPLEAIR_KEY', 'test-key')
    vi.setSystemTime(new Date('2026-05-09T18:00:00'))

    const payload = makeAQIResponse({ date: '2026-05-09', pm25ByHour: Array(48).fill(5) })
    payload.current = { pm2_5: 8 }
    mockFetchWithPurpleAir(payload, [
      [47.601, -122.301, 50, 40, 60],  // confidence below the 90 threshold
    ])

    const { currentAQI } = await fetchAQI(47.6, -122.3)
    expect(currentAQI).toBe(33)  // low-confidence sensor excluded, falls back to Open-Meteo
  })
})

describe('fetchAQI — PurpleAir real history', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  function makeAQIResponse({ date, pm25ByHour }) {
    const times = []
    const pm2_5 = []
    for (let day = 0; day < 2; day++) {
      const d = new Date(date)
      d.setDate(d.getDate() + day)
      const dateStr = d.toISOString().slice(0, 10)
      for (let h = 0; h < 24; h++) {
        times.push(`${dateStr}T${String(h).padStart(2, '0')}:00`)
        pm2_5.push(pm25ByHour[day * 24 + h] ?? 5)
      }
    }
    return { hourly: { time: times, pm2_5 } }
  }

  it('uses real PurpleAir sensor history for recentAQIHours instead of Open-Meteo history', async () => {
    vi.stubEnv('VITE_PURPLEAIR_KEY', 'test-key')
    vi.setSystemTime(new Date('2026-05-09T18:00:00'))

    const payload = makeAQIResponse({ date: '2026-05-09', pm25ByHour: Array(48).fill(5) })
    payload.current = { pm2_5: 4 }

    const ts17 = Math.floor(new Date('2026-05-09T17:00:00').getTime() / 1000)
    const historyRows = [
      [ts17 - 7200, 20, 40],  // 3pm
      [ts17 - 3600, 25, 40],  // 4pm
      [ts17,        30, 40],  // 5pm
    ]

    global.fetch = vi.fn((url) => {
      const u = String(url)
      if (u.includes('/history')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ fields: ['time_stamp', 'pm2.5_cf_1', 'humidity'], data: historyRows }),
        })
      }
      if (u.includes('purpleair.com')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            fields: ['sensor_index', 'latitude', 'longitude', 'pm2.5_cf_1', 'humidity', 'confidence'],
            data: [[999, 47.601, -122.301, 20, 40, 95]],
          }),
        })
      }
      return Promise.resolve({ ok: true, json: async () => payload })
    })

    const { recentAQIHours } = await fetchAQI(47.6, -122.3)
    expect(recentAQIHours).toHaveLength(3)
    expect(recentAQIHours[0].hour).toBe(15)
    expect(recentAQIHours[2].hour).toBe(17)
    // epaCorrectPM25(30, 40) = 0.52*30 - 0.085*40 + 5.71 = 15.6 - 3.4 + 5.71 = 17.91 → pm25ToAQI ≈ 63
    expect(recentAQIHours[2].aqi).toBe(63)
  })
})

describe('fetchPurpleAirPM25', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('returns null when no API key is configured', async () => {
    vi.stubEnv('VITE_PURPLEAIR_KEY', '')  // override any real key from a local .env
    global.fetch = vi.fn()
    expect(await fetchPurpleAirPM25(47.6, -122.3)).toBeNull()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('picks the nearest high-confidence sensor and applies the EPA correction', async () => {
    vi.stubEnv('VITE_PURPLEAIR_KEY', 'test-key')
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        fields: ['latitude', 'longitude', 'pm2.5_cf_1', 'humidity', 'confidence'],
        data: [
          [47.9, -122.9, 20, 40, 95],   // far away
          [47.601, -122.301, 15, 40, 95],  // nearest
        ],
      }),
    })
    const result = await fetchPurpleAirPM25(47.6, -122.3)
    // epaCorrectPM25(15, 40) = 0.52*15 - 0.085*40 + 5.71 = 7.8 - 3.4 + 5.71 = 10.11
    expect(result).toBeCloseTo(10.11, 2)
  })
})

describe('fetchPurpleAirHistory', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('returns null when no API key is configured', async () => {
    vi.stubEnv('VITE_PURPLEAIR_KEY', '')  // override any real key from a local .env
    global.fetch = vi.fn()
    expect(await fetchPurpleAirHistory(999)).toBeNull()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('returns null when no sensor index is given', async () => {
    vi.stubEnv('VITE_PURPLEAIR_KEY', 'test-key')
    global.fetch = vi.fn()
    expect(await fetchPurpleAirHistory(null)).toBeNull()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('sorts by timestamp and applies the EPA correction to each hour', async () => {
    vi.stubEnv('VITE_PURPLEAIR_KEY', 'test-key')
    const ts2 = 1_800_003_600
    const ts1 = ts2 - 3600
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        fields: ['time_stamp', 'pm2.5_cf_1', 'humidity'],
        // returned out of order — function must sort ascending
        data: [
          [ts2, 30, 40],
          [ts1, 20, 40],
        ],
      }),
    })
    const result = await fetchPurpleAirHistory(999, 9)
    expect(result).toHaveLength(2)
    expect(result[0].hour).toBe(new Date(ts1 * 1000).getHours())
    expect(result[1].hour).toBe(new Date(ts2 * 1000).getHours())
    expect(result[0].pm25).toBeCloseTo(12.71, 2)  // epaCorrectPM25(20, 40) = 0.52*20 - 0.085*40 + 5.71
    expect(result[1].pm25).toBeCloseTo(17.91, 2)  // epaCorrectPM25(30, 40) = 0.52*30 - 0.085*40 + 5.71
  })
})

describe('geocode — display name formatting', () => {
  function mockGeocode(fields) {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ results: [{ latitude: 30.3, longitude: -97.7, ...fields }] }),
    })
  }

  it('appends US state abbreviation for known states', async () => {
    mockGeocode({ name: 'Austin', admin1: 'Texas', country_code: 'US' })
    const loc = await geocode('Austin')
    expect(loc.name).toBe('Austin, TX')
    expect(loc.rawName).toBe('Austin')
  })

  it('falls back to country_code when US state name is unrecognized', async () => {
    mockGeocode({ name: 'Somewhere', admin1: 'Unknownterritory', country_code: 'US' })
    const loc = await geocode('Somewhere')
    expect(loc.name).toBe('Somewhere, US')
  })

  it('uses country_code for international locations', async () => {
    mockGeocode({ name: 'Paris', admin1: 'Île-de-France', country_code: 'FR' })
    const loc = await geocode('Paris')
    expect(loc.name).toBe('Paris, FR')
  })

  it('returns bare city name when neither admin1 nor country_code are present', async () => {
    mockGeocode({ name: 'Nowhere' })
    const loc = await geocode('Nowhere')
    expect(loc.name).toBe('Nowhere')
  })

  it('throws when no results are returned', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ results: [] }) })
    await expect(geocode('????')).rejects.toThrow('No location found')
  })

  it('throws when fetch fails', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false })
    await expect(geocode('Austin')).rejects.toThrow('Geocoding request failed')
  })
})

describe('fetchSuggestions', () => {
  function mockSuggestions(results) {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ results }),
    })
  }

  it('filters to US results only', async () => {
    mockSuggestions([
      { name: 'Springfield', admin1: 'Illinois', country_code: 'US', latitude: 39.8, longitude: -89.6 },
      { name: 'Springfield', admin1: null, country_code: 'GB', latitude: 51.9, longitude: -1.6 },
    ])
    const results = await fetchSuggestions('Springfield')
    expect(results).toHaveLength(1)
    expect(results[0].name).toBe('Springfield, IL')
  })

  it('limits results to the requested count', async () => {
    const manyUS = Array.from({ length: 10 }, (_, i) => ({
      name: `City${i}`, admin1: 'Texas', country_code: 'US', latitude: 30 + i, longitude: -97,
    }))
    mockSuggestions(manyUS)
    const results = await fetchSuggestions('City', 3)
    expect(results).toHaveLength(3)
  })

  it('returns empty array when fetch fails', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false })
    expect(await fetchSuggestions('anything')).toEqual([])
  })

  it('returns empty array when no results', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) })
    expect(await fetchSuggestions('nowhere')).toEqual([])
  })
})
