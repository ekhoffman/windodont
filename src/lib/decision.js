const MIN_TEMP = 50
const MAX_TEMP = 75
const HOT_DAY_THRESHOLD = 80  // above this, skip the min check — flush the heat
const COOLING_GAP_MIN = 10    // overnight must be at least this many °F cooler than the day's high

export function decide(overnightLow, daytimeHigh) {
  const hotDay = daytimeHigh != null && daytimeHigh > HOT_DAY_THRESHOLD

  if (overnightLow > MAX_TEMP)
    return { result: 'no', reason: "It's going to be too warm overnight." }

  if (daytimeHigh != null && daytimeHigh > MAX_TEMP && (daytimeHigh - overnightLow) < COOLING_GAP_MIN)
    return { result: 'no', reason: "The air won't cool down enough from today's heat." }

  if (!hotDay && overnightLow < MIN_TEMP)
    return { result: 'no', reason: "It's going to be too cold tonight." }

  if (hotDay)
    return { result: 'yes', reason: "The fresh air will help cool things down." }

  return { result: 'yes', reason: null }
}
