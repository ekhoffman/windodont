export const MIN_TEMP = 50
export const MAX_TEMP = 75
export const HOT_DAY_THRESHOLD = 80
export const SCORCHING_DAY_THRESHOLD = 95
export const COOLING_GAP_MIN = 10
export const AQI_CAP = 100
export const AQI_CAP_SCORCHING = 125  // raised cap when fresh air is most needed

export function decide(overnightLow, daytimeHigh, aqi = null) {
  const hotDay = daytimeHigh != null && daytimeHigh > HOT_DAY_THRESHOLD
  const scorchingDay = daytimeHigh != null && daytimeHigh > SCORCHING_DAY_THRESHOLD
  const aqiCap = scorchingDay ? AQI_CAP_SCORCHING : AQI_CAP

  if (aqi != null && aqi > aqiCap) {
    const reason = scorchingDay
      ? "Even with today's heat, the air quality is too bad."
      : "The air quality is too bad tonight."
    const reasonKey = scorchingDay ? 'aqi_scorching' : 'aqi'
    return { result: 'no', reason, reasonKey }
  }

  if (overnightLow > MAX_TEMP)
    return { result: 'no', reason: "It's going to be too warm tonight.", reasonKey: 'too_warm' }

  if (daytimeHigh != null && daytimeHigh > MAX_TEMP && (daytimeHigh - overnightLow) < COOLING_GAP_MIN)
    return { result: 'no', reason: "It won't cool down enough from today's heat.", reasonKey: 'no_cooling' }

  if (!hotDay && overnightLow < MIN_TEMP)
    return { result: 'no', reason: "It's going to be too cold tonight.", reasonKey: 'too_cold' }

  return { result: 'yes', reason: null, reasonKey: null }
}
