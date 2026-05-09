import { describe, it, expect } from 'vitest'
import { decide } from './decision.js'

describe('decide', () => {
  describe('NO — too cold (normal day)', () => {
    it('rejects when overnight low is below minimum', () => {
      expect(decide(45, 70)).toEqual({ result: 'no', reason: "It's going to be too cold tonight." })
    })

    it('rejects at exactly one below minimum', () => {
      expect(decide(49, 70).result).toBe('no')
    })

    it('accepts at exactly the minimum', () => {
      expect(decide(50, 70).result).toBe('yes')
    })
  })

  describe('NO — too warm', () => {
    it('rejects when overnight low is above maximum', () => {
      expect(decide(78, 70)).toEqual({ result: 'no', reason: "It's going to be too warm overnight." })
    })

    it('rejects at exactly one above maximum', () => {
      expect(decide(76, 70).result).toBe('no')
    })

    it('accepts at exactly the maximum', () => {
      expect(decide(75, 70).result).toBe('yes')
    })
  })

  describe('NO — insufficient cooling from daytime heat', () => {
    it('rejects when gap between daytime high and overnight low is too small', () => {
      // 80 high, 75 low → 5°F gap, not enough
      expect(decide(75, 80)).toEqual({ result: 'no', reason: "The air won't cool down enough from today's heat." })
    })

    it('rejects at exactly the cooling gap boundary', () => {
      // 85 high, 76 low → 9°F gap (< 10), rejected
      expect(decide(76, 85).result).toBe('no')
    })

    it('only applies cooling gap when daytime high itself exceeds the max', () => {
      // 74 high is not > MAX_TEMP (75), so gap check doesn't kick in
      expect(decide(68, 74).result).toBe('yes')
    })

    it('accepts when gap is exactly at the threshold', () => {
      // 86 high, 76 low → 10°F gap — but 76 > MAX_TEMP so this is still no
      // Use a case where low is in range: 85 high, 75 low → 10°F gap, passes gap check,
      // but 75 == MAX_TEMP so result depends on gap only
      expect(decide(74, 84).result).toBe('yes') // gap = 10, low = 74 ≤ 75
    })
  })

  describe('YES — hot day bypasses minimum', () => {
    it('accepts a cold overnight low when daytime was very hot', () => {
      expect(decide(45, 85)).toEqual({ result: 'yes', reason: 'The fresh air will help cool things down.' })
    })

    it('accepts at the hot day threshold boundary', () => {
      // daytimeHigh must be > 80 to trigger hot day
      expect(decide(40, 81).result).toBe('yes')
    })

    it('still rejects if overnight is too warm even on a hot day', () => {
      // 85 high, 76 low: gap = 9 < 10, so cooling gap rejects
      expect(decide(76, 85).result).toBe('no')
    })

    it('does not bypass minimum when daytime high is exactly at the threshold', () => {
      // 80 is not > 80, so hot day does not apply
      expect(decide(45, 80).result).toBe('no')
    })
  })

  describe('YES — normal comfortable night', () => {
    it('accepts a comfortable overnight low with a mild day', () => {
      expect(decide(62, 70)).toEqual({ result: 'yes', reason: null })
    })

    it('accepts without daytime high data', () => {
      expect(decide(62, null)).toEqual({ result: 'yes', reason: null })
    })

    it('accepts when daytime high is unavailable and low is below minimum', () => {
      // No hot day bypass without daytime data, so low < MIN is still rejected
      expect(decide(45, null).result).toBe('no')
    })
  })
})
