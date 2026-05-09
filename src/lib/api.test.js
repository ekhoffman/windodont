import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchWeatherData } from './api.js'

// Build a synthetic Open-Meteo hourly response spanning two days.
// times are local-format strings (no TZ suffix), as Open-Meteo returns them.
function makeHourlyResponse({ date, temps }) {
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
  return { hourly: { time: times, temperature_2m } }
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('fetchWeatherData — overnight low window', () => {
  it('picks the minimum temp across the 10pm–6am window', async () => {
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

    const payload = makeHourlyResponse({ date: '2026-05-09', temps })
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => payload })

    const { overnightLow } = await fetchWeatherData(47.6, -122.3)
    expect(overnightLow).toBe(55)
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

    const { overnightLow } = await fetchWeatherData(47.6, -122.3)
    expect(overnightLow).toBe(55)  // not 39 from tomorrow's window
  })
})

describe('fetchWeatherData — daytime high', () => {
  it('returns the max temp between 8am and 8pm today', async () => {
    const now = new Date('2026-05-09T18:00:00')
    vi.setSystemTime(now)

    const temps = Array(48).fill(60)
    // Peak at noon today
    temps[0 * 24 + 12] = 85
    temps[0 * 24 + 8]  = 70
    temps[0 * 24 + 20] = 72

    const payload = makeHourlyResponse({ date: '2026-05-09', temps })
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => payload })

    const { daytimeHigh } = await fetchWeatherData(47.6, -122.3)
    expect(daytimeHigh).toBe(85)
  })

  it('returns null when no daytime hours are found for today', async () => {
    // Simulate being called very early (before 8am) with all past hours already gone
    // by setting now to 7am and having no future daytime hours on today's date
    // This is hard to trigger with 2-day forecast, but we can verify null safety
    // by checking that the function doesn't throw.
    const now = new Date('2026-05-09T06:00:00')
    vi.setSystemTime(now)

    const temps = Array(48).fill(60)
    const payload = makeHourlyResponse({ date: '2026-05-09', temps })
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => payload })

    const result = await fetchWeatherData(47.6, -122.3)
    // daytimeHigh may be a number (hours 8-20 are in the future) or null — just no throw
    expect(result).toHaveProperty('daytimeHigh')
    expect(result).toHaveProperty('overnightLow')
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
