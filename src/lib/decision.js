export const MIN_TEMP = 50
export const MAX_TEMP = 75
export const HOT_DAY_THRESHOLD = 80
export const SCORCHING_DAY_THRESHOLD = 95
export const COOLING_GAP_MIN = 10
export const AQI_CAP = 100
export const AQI_CAP_SCORCHING = 125  // raised cap when fresh air is most needed

export function decide(overnightLow, afternoonAvg, aqi = null, settings = {}, currentTemp = null) {
  const minTemp            = settings.minTemp ?? MIN_TEMP
  const maxTemp            = settings.maxTemp ?? MAX_TEMP
  const aqiCap             = settings.aqiCap  ?? AQI_CAP
  const hotDayThreshold    = maxTemp + 5
  const scorchingThreshold = maxTemp + 20
  const aqiCapScorching    = aqiCap  + 25

  const hotDay       = afternoonAvg != null && afternoonAvg > hotDayThreshold
  const scorchingDay = afternoonAvg != null && afternoonAvg > scorchingThreshold
  const cap = scorchingDay ? aqiCapScorching : aqiCap

  if (aqi != null && aqi > cap) {
    const reason = scorchingDay
      ? "Even with today's heat, the air quality is too bad."
      : "The air quality is too bad tonight."
    const reasonKey = scorchingDay ? 'aqi_scorching' : 'aqi'
    return { result: 'no', reason, reasonKey }
  }

  if (overnightLow > maxTemp)
    return { result: 'no', reason: "It's going to be too warm tonight.", reasonKey: 'too_warm' }

  if (afternoonAvg != null && afternoonAvg > maxTemp && (afternoonAvg - overnightLow) < COOLING_GAP_MIN)
    return { result: 'no', reason: "It won't cool down enough from today's heat.", reasonKey: 'no_cooling' }

  if (!hotDay && overnightLow <= minTemp)
    return { result: 'no', reason: "It's going to be too cold tonight.", reasonKey: 'too_cold' }

  // currentTemp reflects conditions right now, unaffected by warm pre-rain early-afternoon hours
  const coldAfternoon = !hotDay && currentTemp != null && currentTemp <= minTemp + 5
  if (coldAfternoon && overnightLow <= minTemp + 2)
    return { result: 'no', reason: "It's already cold out and tonight is borderline.", reasonKey: 'borderline_cold' }

  return { result: 'yes', reason: null, reasonKey: null }
}
