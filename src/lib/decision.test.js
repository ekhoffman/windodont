import { describe, it, expect } from 'vitest'
import { decide } from './decision.js'

describe('decide', () => {
  describe('NO — too cold (normal day)', () => {
    it('rejects when overnight low is below minimum', () => {
      expect(decide(45, 70)).toEqual({ result: 'no', reason: "It's going to be too cold tonight.", reasonKey: 'too_cold' })
    })


    it('rejects at exactly one below minimum', () => {
      expect(decide(49, 70).result).toBe('no')
    })

    it('rejects at exactly the minimum (inclusive boundary)', () => {
      expect(decide(50, 70).result).toBe('no')
    })

    it('accepts just above the minimum on a warm afternoon', () => {
      expect(decide(51, 70).result).toBe('yes')
    })
  })

  describe('NO — cold afternoon (borderline overnight)', () => {
    it('rejects when current temp is cold and overnight is near minimum', () => {
      // currentTemp=54 (≤ 50+5=55), overnightLow=51 (≤ 50+2=52)
      expect(decide(51, 70, null, {}, 54)).toEqual({ result: 'no', reason: "It's already cold out and tonight is borderline.", reasonKey: 'borderline_cold' })
    })

    it('accepts when current temp is not cold even if overnight is near minimum', () => {
      // currentTemp=60 (> 55), coldAfternoon=false
      expect(decide(51, 70, null, {}, 60).result).toBe('yes')
    })

    it('accepts when overnight is comfortably above minimum despite cold current temp', () => {
      // currentTemp=54, overnightLow=53 (> minTemp+2=52), borderline check fails
      expect(decide(53, 70, null, {}, 54).result).toBe('yes')
    })

    it('does not apply cold-afternoon check on a hot day', () => {
      // hotDay=true (afternoonAvg=85>80), cold checks are bypassed
      expect(decide(51, 85, null, {}, 54).result).toBe('yes')
    })

    it('skips cold-afternoon check when current temp is unavailable', () => {
      // currentTemp=null — no signal, so borderline overnight gets Windo
      expect(decide(51, 70, null, {}, null).result).toBe('yes')
    })

    it('respects custom minTemp when computing cold-afternoon thresholds', () => {
      const settings = { minTemp: 45, maxTemp: 75, aqiCap: 100 }
      // coldAfternoon threshold shifts to 45+5=50°F, borderline to 45+2=47°F
      // currentTemp=49 (≤50), overnightLow=46 (≤47) → borderline_cold
      expect(decide(46, 70, null, settings, 49)).toEqual({ result: 'no', reason: "It's already cold out and tonight is borderline.", reasonKey: 'borderline_cold' })
      // overnightLow=48 (>47) → borderline check fails → Windo
      expect(decide(48, 70, null, settings, 49).result).toBe('yes')
    })

    it('catches a cold front — cold rainy day with borderline overnight', () => {
      // currentTemp=53 (≤55), overnightLow=52 (≤52), afternoonAvg=63 — real-world motivating case
      expect(decide(52, 63, null, {}, 53)).toEqual({ result: 'no', reason: "It's already cold out and tonight is borderline.", reasonKey: 'borderline_cold' })
    })
  })

  describe('NO — too warm', () => {
    it('rejects when overnight low is above maximum', () => {
      expect(decide(78, 70)).toEqual({ result: 'no', reason: "It's going to be too warm tonight.", reasonKey: 'too_warm' })
    })

    it('rejects at exactly one above maximum', () => {
      expect(decide(76, 70).result).toBe('no')
    })

    it('accepts at exactly the maximum', () => {
      expect(decide(75, 70).result).toBe('yes')
    })
  })

  describe('NO — insufficient cooling from afternoon heat', () => {
    it('rejects when gap between afternoon average and overnight low is too small', () => {
      // afternoonAvg=80, overnightLow=75 → 5°F gap, not enough
      expect(decide(75, 80)).toEqual({ result: 'no', reason: "It won't cool down enough from today's heat.", reasonKey: 'no_cooling' })
    })

    it('rejects at exactly the cooling gap boundary', () => {
      // afternoonAvg=85, overnightLow=76 → 9°F gap (< 10), rejected
      expect(decide(76, 85).result).toBe('no')
    })

    it('only applies cooling gap when afternoon average itself exceeds the max', () => {
      // afternoonAvg=74 is not > MAX_TEMP (75), so gap check doesn't kick in
      expect(decide(68, 74).result).toBe('yes')
    })

    it('accepts when gap is exactly at the threshold', () => {
      // afternoonAvg=84, overnightLow=74 → gap=10, low=74 ≤ MAX_TEMP=75
      expect(decide(74, 84).result).toBe('yes')
    })
  })

  describe('YES — hot afternoon bypasses minimum', () => {
    it('accepts a cold overnight low when afternoon was very hot', () => {
      expect(decide(45, 85)).toEqual({ result: 'yes', reason: null, reasonKey: null })
    })

    it('accepts at the hot day threshold boundary', () => {
      // afternoonAvg must be > 80 to trigger hot day
      expect(decide(40, 81).result).toBe('yes')
    })

    it('still rejects if overnight is too warm even on a hot afternoon', () => {
      // afternoonAvg=85, overnightLow=76: gap = 9 < 10, so cooling gap rejects
      expect(decide(76, 85).result).toBe('no')
    })

    it('does not bypass minimum when afternoon average is exactly at the threshold', () => {
      // 80 is not > 80, so hot day does not apply
      expect(decide(45, 80).result).toBe('no')
    })
  })

  describe('YES — normal comfortable night', () => {
    it('accepts a comfortable overnight low with a mild afternoon', () => {
      expect(decide(62, 70)).toEqual({ result: 'yes', reason: null, reasonKey: null })
    })

    it('accepts without afternoon average data', () => {
      expect(decide(62, null)).toEqual({ result: 'yes', reason: null, reasonKey: null })
    })

    it('accepts when afternoon data is unavailable and low is below minimum', () => {
      // No hot day bypass without afternoon data, so low at/below MIN is still rejected
      expect(decide(45, null).result).toBe('no')
    })
  })

  describe('NO — poor air quality', () => {
    it('rejects when AQI exceeds cap on a normal day', () => {
      expect(decide(62, 70, 101)).toEqual({ result: 'no', reason: 'The air quality is too bad tonight.', reasonKey: 'aqi' })
    })

    it('rejects at exactly one above the cap', () => {
      expect(decide(62, 70, 101).result).toBe('no')
    })

    it('accepts when AQI is exactly at the cap', () => {
      expect(decide(62, 70, 100).result).toBe('yes')
    })

    it('null AQI has no effect', () => {
      expect(decide(62, 70, null).result).toBe('yes')
    })

    it('undefined AQI (default) has no effect', () => {
      expect(decide(62, 70).result).toBe('yes')
    })
  })

  describe('AQI — scorching afternoon raises cap', () => {
    it('accepts AQI 120 on a scorching afternoon (afternoonAvg > 95)', () => {
      expect(decide(62, 96, 120).result).toBe('yes')
    })

    it('rejects AQI 126 even on a scorching afternoon', () => {
      expect(decide(62, 96, 126)).toEqual({ result: 'no', reason: "Even with today's heat, the air quality is too bad.", reasonKey: 'aqi_scorching' })
    })

    it('does not raise cap when afternoon average is exactly at the scorching threshold', () => {
      // 95 is not > 95, so cap stays at 100
      expect(decide(62, 95, 101).result).toBe('no')
    })

    it('accepts AQI 125 on a scorching day (at the raised cap)', () => {
      expect(decide(62, 96, 125).result).toBe('yes')
    })
  })
})
