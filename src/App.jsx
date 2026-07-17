import { useState, useEffect, useRef } from 'react'
import posthog from 'posthog-js'
import LocationInput from './components/LocationInput.jsx'
import WindowIllustration from './components/WindowIllustration.jsx'
import SettingsPanel, { SlidersIcon } from './components/SettingsPanel.jsx'
import OvernightChart from './components/OvernightChart.jsx'
import { fetchWeatherData, fetchAQI, fetchNearbyFires } from './lib/api.js'
import { decide, MIN_TEMP, MAX_TEMP, AQI_CAP, COOLING_GAP_MIN } from './lib/decision.js'

const STORAGE_KEY = 'windont_location'
const CACHE_KEY = 'windont_cache'
const SETTINGS_KEY = 'windont_settings'
const STALE_MS = 60 * 60 * 1000
const DEFAULT_SETTINGS = { minTemp: MIN_TEMP, maxTemp: MAX_TEMP, aqiCap: AQI_CAP }

const FAVICON = {
  idle: `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
      <rect x="2" y="2" width="28" height="28" rx="3" stroke="#94a3b8" stroke-width="3" fill="#f8fafc"/>
      <line x1="16" y1="2" x2="16" y2="30" stroke="#94a3b8" stroke-width="2"/>
      <line x1="2" y1="16" x2="30" y2="16" stroke="#94a3b8" stroke-width="2"/>
      <text x="16" y="21" text-anchor="middle" font-size="13" fill="#94a3b8" font-family="sans-serif" font-weight="bold">?</text>
    </svg>`
  )}`,
  yes: `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
      <rect x="2" y="2" width="28" height="28" rx="3" fill="#e0f2fe" stroke="#38bdf8" stroke-width="3"/>
      <rect x="1" y="4" width="11" height="24" rx="2" fill="#bae6fd" stroke="#38bdf8" stroke-width="2"/>
      <rect x="20" y="4" width="11" height="24" rx="2" fill="#bae6fd" stroke="#38bdf8" stroke-width="2"/>
      <line x1="12" y1="14" x2="20" y2="14" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round"/>
      <line x1="12" y1="18" x2="20" y2="18" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round"/>
    </svg>`
  )}`,
  no: `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
      <rect x="2" y="2" width="28" height="28" rx="3" stroke="#ef4444" stroke-width="3" fill="#fef2f2"/>
      <line x1="16" y1="2" x2="16" y2="30" stroke="#ef4444" stroke-width="2"/>
      <line x1="2" y1="16" x2="30" y2="16" stroke="#ef4444" stroke-width="2"/>
      <circle cx="16" cy="16" r="3" fill="#ef4444"/>
    </svg>`
  )}`,
}

function aqiLabel(aqi) {
  if (aqi <= 50)  return { color: 'text-green-500' }
  if (aqi <= 100) return { color: 'text-yellow-500' }
  if (aqi <= 150) return { color: 'text-orange-500' }
  return           { color: 'text-red-500' }
}

export default function App() {
  const [location, setLocation] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })
  const [initialCache] = useState(() => {
    try {
      const locRaw = localStorage.getItem(STORAGE_KEY)
      if (!locRaw) return null
      const loc = JSON.parse(locRaw)
      const cacheRaw = localStorage.getItem(CACHE_KEY)
      if (!cacheRaw) return null
      const cache = JSON.parse(cacheRaw)
      if (cache.locationKey !== `${loc.latitude},${loc.longitude}`) return null
      if (cache.overnightLow != null && (cache.afternoonAvg != null || cache.daytimeHigh != null)) {
        const settingsRaw = localStorage.getItem(SETTINGS_KEY)
        const s = settingsRaw ? { ...DEFAULT_SETTINGS, ...JSON.parse(settingsRaw) } : DEFAULT_SETTINGS
        const { result, reason, reasonKey } = decide(cache.overnightLow, cache.afternoonAvg ?? cache.daytimeHigh, cache.forecastAQI, s)
        return { ...cache, decision: result, reason, reasonKey }
      }
      return cache
    } catch { return null }
  })
  const [currentTemp, setCurrentTemp]             = useState(initialCache?.currentTemp             ?? null)
  const [overnightLow, setOvernightLow]           = useState(initialCache?.overnightLow            ?? null)
  const [afternoonAvg, setAfternoonAvg]           = useState(initialCache?.afternoonAvg ?? initialCache?.daytimeHigh ?? null)
  const [currentAQI, setCurrentAQI]               = useState(initialCache?.currentAQI              ?? null)
  const [forecastAQI, setForecastAQI]             = useState(initialCache?.forecastAQI             ?? null)
  const [decision, setDecision]                   = useState(initialCache?.decision                ?? null)
  const [reason, setReason]                       = useState(initialCache?.reason                  ?? null)
  const [reasonKey, setReasonKey]                 = useState(initialCache?.reasonKey               ?? null)
  const [overnightTempHours, setOvernightTempHours] = useState(initialCache?.overnightTempHours   ?? null)
  const [overnightAQIHours, setOvernightAQIHours]   = useState(initialCache?.overnightAQIHours    ?? null)
  const [recentTempHours, setRecentTempHours]       = useState(initialCache?.recentTempHours      ?? null)
  const [recentAQIHours, setRecentAQIHours]         = useState(initialCache?.recentAQIHours       ?? null)
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_KEY)
      return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS
    } catch { return DEFAULT_SETTINGS }
  })
  const [nearbyFire, setNearbyFire] = useState(false)
  const [showChart, setShowChart] = useState(null)
  const [chartRange, setChartRange] = useState(null) // 'overnight' | 'recent'
  const [chartClosing, setChartClosing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [isEditing, setIsEditing] = useState(false)
  const [showDetail, setShowDetail] = useState(initialCache?.decision === 'no')
  const [showResult, setShowResult] = useState(initialCache?.decision != null)
  const [showNumbers, setShowNumbers] = useState(null)
  const [fetchKey, setFetchKey] = useState(0)
  const lastFetchedAt = useRef(initialCache?.fetchedAt ?? null)
  const showTimerRef = useRef(null)
  const detailTimerRef = useRef(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsTriggerRef = useRef(null)
  const chartRef = useRef(null)
  const titleRef = useRef(null)
  const topRef = useRef(null)
  const showChartInitRef = useRef(true)
  const isEditingInitRef = useRef(true)

  useEffect(() => {
    if (!location) return
    let cancelled = false
    if (!decision) setLoading(true)
    setError(null)
    fetchNearbyFires(location.latitude, location.longitude)
      .then(hasFire => { if (!cancelled) setNearbyFire(hasFire) })

    Promise.all([
      fetchWeatherData(location.latitude, location.longitude),
      fetchAQI(location.latitude, location.longitude).catch(() => ({ currentAQI: null, forecastAQI: null })),
    ])
      .then(([
        { currentTemp: temp, overnightLow: low, afternoonAvg: avg, overnightTempHours: tempHours, recentTempHours: recentTemp },
        { currentAQI: cur, forecastAQI: forecast, overnightAQIHours: aqiHours, recentAQIHours: recentAqi },
      ]) => {
        if (cancelled) return
        const { result, reason: why, reasonKey: rKey } = decide(low, avg, forecast, settings, temp)
        setCurrentTemp(temp)
        setOvernightLow(low)
        setAfternoonAvg(avg)
        setCurrentAQI(cur)
        setForecastAQI(forecast)
        setDecision(result)
        setReason(why)
        setReasonKey(rKey)
        setOvernightTempHours(tempHours ?? null)
        setOvernightAQIHours(aqiHours ?? null)
        setRecentTempHours(recentTemp ?? null)
        setRecentAQIHours(recentAqi ?? null)
        lastFetchedAt.current = Date.now()
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({
            locationKey: `${location.latitude},${location.longitude}`,
            currentTemp: temp,
            overnightLow: low,
            afternoonAvg: avg,
            currentAQI: cur,
            forecastAQI: forecast,
            decision: result,
            reason: why,
            reasonKey: rKey,
            overnightTempHours: tempHours ?? null,
            overnightAQIHours: aqiHours ?? null,
            recentTempHours: recentTemp ?? null,
            recentAQIHours: recentAqi ?? null,
            fetchedAt: lastFetchedAt.current,
          }))
        } catch { /* storage full — ignore */ }
        showTimerRef.current = setTimeout(() => {
          posthog.capture('result_shown', {
            result,
            reason_key: rKey,
            is_custom_settings: settings.minTemp !== MIN_TEMP || settings.maxTemp !== MAX_TEMP || settings.aqiCap !== AQI_CAP,
            fire_warning: nearbyFire,
            aqi_anomaly: !nearbyFire && cur != null && forecast != null && cur > settings.aqiCap && forecast < settings.aqiCap,
          })
          setShowResult(true)
          if (result === 'no') {
            detailTimerRef.current = setTimeout(() => {
              posthog.capture('detail_opened', { result, trigger: 'auto' })
              setShowDetail(true)
            }, 350)
          }
        }, 350)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
      clearTimeout(showTimerRef.current)
      clearTimeout(detailTimerRef.current)
    }
  }, [location, fetchKey])

  useEffect(() => {
    if (!location) return
    function onVisibilityChange() {
      if (document.visibilityState !== 'visible') return
      if (!lastFetchedAt.current) return
      if (Date.now() - lastFetchedAt.current > STALE_MS) {
        setFetchKey(k => k + 1)
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [location])

  useEffect(() => {
    if (decision === 'yes') document.title = `Windo! — ${location.name}`
    else if (decision === 'no') document.title = `Windon't. — ${location.name}`
    else document.title = "Windo or Windon't?"
  }, [location, decision])

  useEffect(() => {
    const state = decision === 'yes' ? 'yes' : decision === 'no' ? 'no' : 'idle'
    document.getElementById('favicon').href = FAVICON[state]
  }, [decision])

  useEffect(() => {
    if (showChartInitRef.current) { showChartInitRef.current = false; return }
    if (window.innerWidth >= 640) return
    if (showChart) {
      setTimeout(() => {
        const el = chartRef.current
        if (!el) return
        const bottom = el.getBoundingClientRect().bottom
        if (bottom > window.innerHeight - 8) {
          window.scrollTo({ top: window.scrollY + bottom - window.innerHeight + 8, behavior: 'smooth' })
        }
      }, 50)
    }
  }, [showChart, chartRange])

  useEffect(() => {
    if (overnightLow == null || afternoonAvg == null) return
    const { result, reason: why, reasonKey: rKey } = decide(overnightLow, afternoonAvg, forecastAQI, settings, currentTemp)
    setDecision(result)
    setReason(why)
    setReasonKey(rKey)
    setShowDetail(result === 'no')
    setShowNumbers(null)
  }, [settings])

  function handleSettingsChange(newSettings, method = 'stepper') {
    const isReset = newSettings.minTemp === DEFAULT_SETTINGS.minTemp
      && newSettings.maxTemp === DEFAULT_SETTINGS.maxTemp
      && newSettings.aqiCap === DEFAULT_SETTINGS.aqiCap
    if (isReset) {
      posthog.capture('settings_reset')
    } else {
      for (const field of ['minTemp', 'maxTemp', 'aqiCap']) {
        if (newSettings[field] !== settings[field]) {
          posthog.capture('settings_changed', { field, value: newSettings[field], method })
        }
      }
    }
    setSettings(newSettings)
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(newSettings)) } catch {}
  }

  function openChart(type, range = 'overnight') {
    posthog.capture('chart_opened', { type, range })
    setShowChart(type)
    setChartRange(range)
  }

  function closeChart() {
    if (window.innerWidth < 640) window.scrollTo(0, 0)
    setChartClosing(true)
    setTimeout(() => { setChartClosing(false); setShowChart(null); setChartRange(null) }, 300)
  }

  useEffect(() => {
    if (isEditingInitRef.current) { isEditingInitRef.current = false; return }
    if (window.innerWidth >= 640) return
    if (!isEditing) setTimeout(() => window.scrollTo(0, 0), 50)
  }, [isEditing])

  function resetWeatherState() {
    setDecision(null)
    setReason(null)
    setReasonKey(null)
    setShowDetail(false)
    setShowResult(false)
    setShowNumbers(null)
    setShowChart(null)
    setChartRange(null)
    setCurrentTemp(null)
    setOvernightLow(null)
    setAfternoonAvg(null)
    setCurrentAQI(null)
    setForecastAQI(null)
    setOvernightTempHours(null)
    setOvernightAQIHours(null)
    setRecentTempHours(null)
    setRecentAQIHours(null)
    setNearbyFire(false)
  }

  function handleLocation(loc) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(loc))
    localStorage.removeItem(CACHE_KEY)
    setLocation(loc)
    setIsEditing(false)
    resetWeatherState()
  }

  function handleClearLocation() {
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(CACHE_KEY)
    setLocation(null)
    setIsEditing(false)
    resetWeatherState()
  }

  const isYes = decision === 'yes'
  const fireWarning = nearbyFire
  const aqiAnomaly = !nearbyFire
    && currentAQI != null && forecastAQI != null
    && currentAQI > settings.aqiCap && forecastAQI < settings.aqiCap

  function handleToggleDetail() {
    if (showDetail) { setShowDetail(false); setShowNumbers(null) }
    else {
      posthog.capture('detail_opened', { result: decision, trigger: 'user' })
      setShowDetail(true)
    }
  }

  const triggerCls = 'text-sky-500 hover:text-sky-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded'

  return (
    <>
    <div ref={topRef} />
    <div className="min-h-screen bg-gray-50 flex flex-col items-center px-4 pt-8 pb-4">
      <SettingsPanel open={settingsOpen} onClose={() => setSettingsOpen(false)} triggerRef={settingsTriggerRef} settings={settings} onSettingsChange={handleSettingsChange} />

      {import.meta.env.DEV && location && (
        <button
          onClick={handleClearLocation}
          aria-label="Dev: reset location"
          className="fixed bottom-4 left-4 text-slate-300 hover:text-slate-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
        >
          <ResetIcon />
        </button>
      )}

      <div className="flex flex-col items-center gap-2 w-full max-w-xs">

        {/* Title — always visible */}
        <div className="w-full flex items-center justify-center">
          <div className="relative flex items-center">
            <h1 ref={titleRef} className="font-display text-2xl text-slate-700 tracking-tight">Windo or Windon't?</h1>
            <button
              ref={settingsTriggerRef}
              onClick={() => setSettingsOpen(true)}
              aria-label="Open settings"
              aria-expanded={settingsOpen}
              className="absolute left-full ml-1.5 p-1 text-slate-400 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
            >
              <SlidersIcon />
            </button>
          </div>
        </div>

        {/* Illustration — always visible, cross-fades between states */}
        <WindowIllustration state={decision ?? 'idle'} />

        {/* Result — wrapper always rendered to reserve space and prevent h-24 from jumping */}
        <div className="w-full min-h-9 flex flex-col items-center">
        <div aria-live="polite" className={`w-full text-center flex flex-col items-center transition-opacity duration-300 ${showResult && !isEditing ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        {decision && (
        <>
          <div className="flex items-center justify-center gap-2">
            <p className={`font-display text-2xl ${isYes ? 'text-sky-500' : 'text-red-500'}`}>
              {isYes ? 'Windo!' : "Windon't."}
            </p>
            {isYes && (
              <button
                onClick={handleToggleDetail}
                aria-label="Why?"
                className="inline-flex items-center justify-center w-[18px] h-[18px] rounded-full border-2 text-[10px] font-bold leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 border-sky-400 text-sky-400 hover:border-sky-500 hover:text-sky-500"
              >
                ?
              </button>
            )}
          </div>
          {showDetail && (
          <div role="region" aria-label="Why?" className="w-full h-24 mt-3 border border-slate-200 rounded-lg relative">
              {isYes && (
                <button
                  onClick={() => { setShowDetail(false); setShowNumbers(null) }}
                  aria-label="Close explanation"
                  className="absolute top-1.5 right-1.5 z-10 text-slate-400 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
                >
                  <CloseIcon />
                </button>
              )}
              <div className="absolute inset-0">

              {/* Prose layer */}
              <div className={`absolute inset-0 flex flex-col items-center justify-center gap-2 transition-all duration-300 ${!showDetail || showNumbers != null ? 'opacity-0 translate-y-1 pointer-events-none' : 'opacity-100 translate-y-0'}`}>
                {isYes ? (
                  <>
                    <p className="text-sm text-slate-600 text-center">
                      {overnightLow != null && overnightLow < settings.minTemp && afternoonAvg != null && afternoonAvg > settings.maxTemp + 5
                        ? <>The overnight temperature is a{' '}
                            <button onClick={() => { posthog.capture('numbers_drilldown', { view: 'temp', result: decision }); setShowNumbers('temp') }} aria-label="Show temperature details" className={triggerCls}>little cold</button>
                            , but today was{' '}
                            <button onClick={() => { posthog.capture('numbers_drilldown', { view: 'temp', result: decision }); setShowNumbers('temp') }} aria-label="Show temperature details" className={triggerCls}>warm</button>
                            {' '}so the fresh air will feel great.</>
                        : <>The overnight temperature looks{' '}
                            <button onClick={() => { posthog.capture('numbers_drilldown', { view: 'temp', result: decision }); setShowNumbers('temp') }} aria-label="Show temperature details" className={triggerCls}>comfortable</button>.</>
                      }
                    </p>
                    <p className="text-sm text-slate-600 text-center">
                      {forecastAQI == null
                        ? "Air quality data is not currently available for your location."
                        : forecastAQI <= 50
                          ? <>The air looks <button onClick={() => { posthog.capture('numbers_drilldown', { view: 'aqi', result: decision }); setShowNumbers('aqi') }} aria-label="Show air quality details" className={triggerCls}>clean</button>.</>
                          : <>Air quality is <button onClick={() => { posthog.capture('numbers_drilldown', { view: 'aqi', result: decision }); setShowNumbers('aqi') }} aria-label="Show air quality details" className={triggerCls}>fine</button>.</>
                      }
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-slate-600 text-center px-2">
                    {reasonKey === 'too_cold' && <>It's going to be <button onClick={() => { posthog.capture('numbers_drilldown', { view: 'reason', result: decision }); setShowNumbers('reason') }} aria-label="Show details" className={triggerCls}>too cold</button> tonight.</>}
                    {reasonKey === 'borderline_cold' && <>It's already cold out and tonight is <button onClick={() => { posthog.capture('numbers_drilldown', { view: 'reason', result: decision }); setShowNumbers('reason') }} aria-label="Show details" className={triggerCls}>too borderline</button>.</>}
                    {reasonKey === 'too_warm' && <>It's going to be <button onClick={() => { posthog.capture('numbers_drilldown', { view: 'reason', result: decision }); setShowNumbers('reason') }} aria-label="Show details" className={triggerCls}>too warm</button> tonight.</>}
                    {reasonKey === 'no_cooling' && <>It won't <button onClick={() => { posthog.capture('numbers_drilldown', { view: 'reason', result: decision }); setShowNumbers('reason') }} aria-label="Show details" className={triggerCls}>cool down enough</button> from today's heat.</>}
                    {reasonKey === 'aqi' && <>The air quality is <button onClick={() => { posthog.capture('numbers_drilldown', { view: 'reason', result: decision }); setShowNumbers('reason') }} aria-label="Show details" className={triggerCls}>too bad</button> tonight.</>}
                    {reasonKey === 'aqi_scorching' && <>Even with today's heat, the air quality is <button onClick={() => { posthog.capture('numbers_drilldown', { view: 'reason', result: decision }); setShowNumbers('reason') }} aria-label="Show details" className={triggerCls}>too bad</button>.</>}
                  </p>
                )}
              </div>

              {/* Numbers layer */}
              {(() => {
                const { minTemp, maxTemp, aqiCap } = settings
                const scorching = afternoonAvg != null && afternoonAvg > maxTemp + 20
                const cap = scorching ? aqiCap + 25 : aqiCap

                let numbersContent = null
                if (isYes) {
                  if (showNumbers === 'temp') {
                    const isHotDayException = overnightLow != null && overnightLow < minTemp
                      && afternoonAvg != null && afternoonAvg > maxTemp + 5
                    const tempPosition = overnightLow != null
                      ? (overnightLow - minTemp) / (maxTemp - minTemp)
                      : 0.5
                    const tempDesc = isHotDayException
                      ? `The overnight low dips just below the comfortable range (${minTemp}–${maxTemp}°F), but after a warm day the fresh air will feel great.`
                      : tempPosition < 0.33
                        ? `The overnight low is on the cooler side of the comfortable range (${minTemp}–${maxTemp}°F).`
                        : tempPosition > 0.67
                          ? `The overnight low is on the warmer side of the comfortable range (${minTemp}–${maxTemp}°F).`
                          : `The overnight low is well within the comfortable range (${minTemp}–${maxTemp}°F).`
                    numbersContent = <p className="text-sm text-slate-600 text-center px-2">{tempDesc}</p>
                  } else if (showNumbers === 'aqi') {
                    const aqiDesc = forecastAQI == null ? null
                      : forecastAQI <= 50
                        ? 'Overnight peak AQI looks excellent.'
                        : `Overnight peak AQI is acceptable, within our limit of ${cap}.`
                    numbersContent = aqiDesc && <p className="text-sm text-slate-600 text-center px-2">{aqiDesc}</p>
                  }
                } else {
                  const noDesc =
                    reasonKey === 'too_cold'          ? `The overnight low (${Math.round(overnightLow)}°F) is at or below your comfortable minimum (${minTemp}°F).`
                    : reasonKey === 'borderline_cold' ? `It's currently ${currentTemp != null ? Math.round(currentTemp) + '°F' : 'cold'} outside. The overnight low (${Math.round(overnightLow)}°F) is too close to your comfortable minimum (${minTemp}°F).`
                    : reasonKey === 'too_warm'        ? `The overnight low stays above the comfortable range (${minTemp}–${maxTemp}°F).`
                    : reasonKey === 'no_cooling'      ? `This afternoon averaged ${afternoonAvg != null ? Math.round(afternoonAvg) : '?'}°F and the overnight low won't drop ${COOLING_GAP_MIN}°F from that.`
                    : reasonKey === 'aqi'             ? `Overnight peak AQI is above our recommended limit of ${aqiCap}.`
                    : reasonKey === 'aqi_scorching'   ? `Overnight peak AQI exceeds our limit of ${aqiCap + 25}, even accounting for the heat.`
                    : null
                  numbersContent = noDesc && <p className="text-sm text-slate-600 text-center px-2">{noDesc}</p>
                }

                return (
                  <div className={`absolute inset-0 flex flex-col items-center justify-center gap-0.5 transition-all duration-300 ${showDetail && showNumbers != null ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-1 pointer-events-none'}`}>
                    {numbersContent}
                    <button onClick={() => setShowNumbers(null)} aria-label="Back" className="text-xs text-sky-400 hover:text-sky-500 mt-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded">
                      ← back
                    </button>
                  </div>
                )
              })()}

              </div>
          </div>
          )}
        </>
        )}
        </div>
        </div>

        {fireWarning && !isEditing && (
          <div className="w-full rounded-lg bg-orange-50 border border-orange-300 px-4 py-3 text-sm text-orange-900">
            🔥 An active fire has been detected within 25 miles. Air quality may be worsening rapidly — consider keeping windows closed regardless of tonight's forecast.
          </div>
        )}
        {aqiAnomaly && !isEditing && (
          <div className="w-full rounded-lg bg-amber-50 border border-amber-300 px-4 py-3 text-sm text-amber-900">
            ⚠️ Current air quality (AQI {currentAQI}) is worse than tonight's forecast. A nearby event may be affecting the air — check conditions before opening windows.
          </div>
        )}

        {/* Bottom section — fixed height, crossfades between edit and display so y-position never shifts */}
        <div className="w-full relative h-24">

          {/* Edit/input layer */}
          <div className={`absolute inset-0 flex flex-col items-center justify-start pt-1 transition-opacity duration-300 ${!location || isEditing ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
            <div className="w-full px-6">
              <LocationInput
                key={isEditing && location ? location.name : 'new'}
                onLocation={handleLocation}
                initialValue={location && isEditing ? location.name : ''}
                onCancel={isEditing ? () => setIsEditing(false) : undefined}
                isActive={!location || isEditing}
              />
            </div>
          </div>

          {/* Display layer */}
          <div className={`absolute inset-0 flex flex-col items-center justify-start transition-opacity duration-300 ${location && !isEditing ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
            <div className="relative flex items-center mt-1">
              <span className="absolute right-full mr-1 flex items-center text-slate-600">
                <LocationPinIcon />
              </span>
              <p className="text-slate-700 text-base">{location?.name}</p>
              <button
                onClick={() => { setIsEditing(true); setShowDetail(false); setShowNumbers(null); setShowChart(null) }}
                aria-label="Change location"
                className="absolute left-full ml-1 text-slate-300 hover:text-slate-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
              >
                <PencilIcon />
              </button>
            </div>

            {loading && (
              <p className="text-slate-600 text-sm animate-pulse mt-1" aria-live="polite" aria-busy="true">
                Checking tonight's forecast…
              </p>
            )}

            {error && (
              <div className="flex flex-col items-center gap-1 mt-1 text-center">
                <p role="alert" className="text-red-400 text-sm">{error}</p>
                <button
                  onClick={handleClearLocation}
                  className="text-sm text-sky-400 hover:text-sky-500 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
                >
                  Try a different location
                </button>
              </div>
            )}

            {!loading && !error && decision && overnightLow != null && (
              <div className="mt-3 grid grid-cols-[auto_auto] gap-y-1 w-fit text-sm">
                {currentTemp != null && (
                  <>
                    <button
                      onClick={() => (showChart === 'temp' && chartRange === 'recent') ? closeChart() : openChart('temp', 'recent')}
                      aria-label="Show last 9 hours temperature chart"
                      className={`flex items-center gap-1.5 px-2 py-0.5 bg-slate-500 text-white rounded-l-full border border-r-0 hover:bg-slate-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${showChart && chartRange === 'recent' ? 'border-sky-400' : 'border-slate-200'}`}
                    >
                      <ClockIcon />Now
                    </button>
                    <div className={`flex items-center gap-3 px-2 py-0.5 bg-gray-50 text-slate-600 rounded-r-full border border-l-0 transition-colors ${showChart && chartRange === 'recent' ? 'border-sky-400' : 'border-slate-200'}`}>
                      <button
                        onClick={() => (showChart === 'temp' && chartRange === 'recent') ? closeChart() : openChart('temp', 'recent')}
                        aria-label={`Current temperature: ${Math.round(currentTemp)}°F — show last 9 hours`}
                        className="flex items-center gap-0.5 hover:text-sky-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
                      >
                        <ThermometerIcon />{Math.round(currentTemp)}°F
                      </button>
                      {currentAQI != null && (
                        <button
                          onClick={() => (showChart === 'aqi' && chartRange === 'recent') ? closeChart() : openChart('aqi', 'recent')}
                          aria-label={`Current air quality: AQI ${currentAQI} — show last 9 hours`}
                          className={`flex items-center gap-0.5 hover:opacity-70 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded ${aqiLabel(currentAQI).color}`}
                        >
                          <AirIcon />{currentAQI}
                        </button>
                      )}
                    </div>
                  </>
                )}
                <button
                  onClick={() => (showChart === 'temp' && chartRange === 'overnight') ? closeChart() : openChart('temp', 'overnight')}
                  aria-label="Show overnight temperature chart"
                  className={`flex items-center gap-1.5 px-2 py-0.5 bg-slate-500 text-white rounded-l-full border border-r-0 hover:bg-slate-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${showChart && chartRange === 'overnight' ? 'border-sky-400' : 'border-slate-200'}`}
                >
                  <MoonIcon />Tonight
                </button>
                <div className={`flex items-center gap-3 px-2 py-0.5 bg-gray-50 text-slate-600 rounded-r-full border border-l-0 transition-colors ${showChart && chartRange === 'overnight' ? 'border-sky-400' : 'border-slate-200'}`}>
                  <button
                    onClick={() => (showChart === 'temp' && chartRange === 'overnight') ? closeChart() : openChart('temp', 'overnight')}
                    aria-label={`Tonight's low: ${Math.round(overnightLow)}°F — show chart`}
                    className="flex items-center gap-0.5 hover:text-sky-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
                  >
                    <ThermometerIcon />{Math.round(overnightLow)}°F
                  </button>
                  {forecastAQI != null && (
                    <button
                      onClick={() => (showChart === 'aqi' && chartRange === 'overnight') ? closeChart() : openChart('aqi', 'overnight')}
                      aria-label={`Tonight's air quality: AQI ${forecastAQI} — show chart`}
                      className={`flex items-center gap-0.5 hover:opacity-70 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded ${aqiLabel(forecastAQI).color}`}
                    >
                      <AirIcon />{forecastAQI}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

        </div>

      </div>

      {(showChart || chartClosing) && !isEditing && (() => {
        const isRecent = chartRange === 'recent'
        const chartHours = isRecent
          ? (showChart === 'temp' ? recentTempHours : recentAQIHours)
          : (showChart === 'temp' ? overnightTempHours : overnightAQIHours)
        if (!chartHours?.length) return null
        const switchableHours = isRecent ? recentAQIHours : overnightAQIHours
        return (
          <div ref={chartRef} className={`w-full max-w-sm mt-2 transition-opacity duration-200 ${chartClosing ? 'opacity-0 pointer-events-none' : ''}`}>
            <OvernightChart
              type={showChart}
              hours={chartHours}
              onSwitch={switchableHours?.length ? (type) => openChart(type, chartRange) : null}
              onClose={closeChart}
              rangeLabel={isRecent ? 'recent' : 'overnight'}
            />
          </div>
        )
      })()}

      <div className="flex flex-col items-center gap-1 text-xs text-slate-400 mt-6">
        <span>Powered by</span>
        <div className="grid grid-cols-2 gap-1">
          <a href="https://open-meteo.com" target="_blank" rel="noopener noreferrer"
            className="border border-slate-200 rounded-full px-2 py-0.5 flex items-center justify-center gap-1 hover:border-sky-300 hover:text-sky-500 transition-colors">
            <OpenMeteoIcon />Open-Meteo
          </a>
          <a href="https://claude.ai" target="_blank" rel="noopener noreferrer"
            className="border border-slate-200 rounded-full px-2 py-0.5 flex items-center justify-center gap-1 hover:border-sky-300 hover:text-sky-500 transition-colors">
            <ClaudeIcon />Claude
          </a>
          <a href="https://github.com/ekhoffman/windont" target="_blank" rel="noopener noreferrer"
            className="border border-slate-200 rounded-full px-2 py-0.5 flex items-center justify-center gap-1 hover:border-sky-300 hover:text-sky-500 transition-colors">
            <GitHubIcon />GitHub
          </a>
          <a href="https://pages.cloudflare.com" target="_blank" rel="noopener noreferrer"
            className="border border-slate-200 rounded-full px-2 py-0.5 flex items-center justify-center gap-1 hover:border-sky-300 hover:text-sky-500 transition-colors">
            <CloudflareIcon />Cloudflare
          </a>
          <a href="https://firms.modaps.eosdis.nasa.gov/" target="_blank" rel="noopener noreferrer"
            className="col-span-2 justify-self-center border border-slate-200 rounded-full px-2 py-0.5 flex items-center justify-center gap-1 hover:border-sky-300 hover:text-sky-500 transition-colors">
            <NASAIcon />NASA FIRMS
          </a>
        </div>
      </div>

    </div>
    </>
  )
}

function LocationPinIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg" className="text-slate-600">
      <path fillRule="evenodd" clipRule="evenodd" d="M10 2a6 6 0 00-6 6c0 4.418 6 10 6 10s6-5.582 6-10a6 6 0 00-6-6zm0 8a2 2 0 110-4 2 2 0 010 4z" />
    </svg>
  )
}

function PencilIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
    </svg>
  )
}

function ThermometerIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path fillRule="evenodd" clipRule="evenodd" d="M10 2a2 2 0 00-2 2v7.126A4 4 0 1010 18a4 4 0 002-7.374V4a2 2 0 00-2-2zm0 2v7.5a.5.5 0 00.277.447A2.5 2.5 0 1110 16.5v-5a.5.5 0 00-1 0v5a2.5 2.5 0 01-.277-4.553A.5.5 0 009 11.5V4a1 1 0 012 0z" />
    </svg>
  )
}

function AirIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path fillRule="evenodd" clipRule="evenodd" d="M3 7a.75.75 0 01.75-.75h9a2.25 2.25 0 010 4.5H3.75a.75.75 0 010-1.5h9a.75.75 0 000-1.5H3.75A.75.75 0 013 7zM3 12a.75.75 0 01.75-.75h6a2.25 2.25 0 010 4.5H3.75a.75.75 0 010-1.5h6a.75.75 0 000-1.5H3.75A.75.75 0 013 12z" />
    </svg>
  )
}

function ClockIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path fillRule="evenodd" clipRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
    </svg>
  )
}

function ResetIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path fillRule="evenodd" clipRule="evenodd" d="M4 10a6 6 0 1 1 1.757 4.243.75.75 0 1 0-1.06 1.06A7.5 7.5 0 1 0 2.5 10H1.25a.25.25 0 0 0-.177.427l1.75 1.75a.25.25 0 0 0 .354 0l1.75-1.75A.25.25 0 0 0 4.75 10H4z" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path fillRule="evenodd" clipRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" />
    </svg>
  )
}

function OpenMeteoIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M5.5 16C3.567 16 2 14.433 2 12.5C2 10.6916 3.37146 9.20358 5.13102 9.01922C5.04553 8.69382 5 8.35223 5 8C5 5.79086 6.79086 4 9 4C10.8788 4 12.4551 5.29538 12.8845 7.04175C13.0857 7.01422 13.2912 7 13.5 7C15.9853 7 18 9.01472 18 11.5C18 13.9853 15.9853 16 13.5 16H5.5Z" />
    </svg>
  )
}

function GitHubIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  )
}

function CloudflareIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M16.5088 16.8447c.1475-.5068.0908-.9707-.1553-1.3154-.2246-.3164-.6045-.499-1.0615-.5205l-8.6592-.1123a.1559.1559 0 0 1-.1333-.0713c-.0283-.042-.0351-.0986-.021-.1553.0278-.084.1123-.1484.2036-.1562l8.7359-.1123c1.0351-.0489 2.1601-.8868 2.5537-1.9136l.499-1.3013c.0215-.0561.0293-.1128.0147-.168-.5625-2.5463-2.835-4.4453-5.5499-4.4453-2.5039 0-4.6284 1.6177-5.3876 3.8614-.4927-.3658-1.1187-.5625-1.794-.499-1.2026.119-2.1665 1.083-2.2861 2.2856-.0283.31-.0069.6128.0635.894C1.5683 13.171 0 14.7754 0 16.752c0 .1748.0142.3515.0352.5273.0141.083.0844.1475.1689.1475h15.9814c.0909 0 .1758-.0645.2032-.1553l.12-.4268zm2.7568-5.5634c-.0771 0-.1611 0-.2383.0112-.0566 0-.1054.0415-.127.0976l-.3378 1.1744c-.1475.5068-.0918.9707.1543 1.3164.2256.3164.6055.498 1.0625.5195l1.8437.1133c.0557 0 .1055.0263.1329.0703.0283.043.0351.1074.0214.1562-.0283.084-.1132.1485-.204.1553l-1.921.1123c-1.041.0488-2.1582.8867-2.5527 1.914l-.1406.3585c-.0283.0713.0215.1416.0986.1416h6.5977c.0771 0 .1474-.0489.169-.126.1122-.4082.1757-.837.1757-1.2803 0-2.6025-2.125-4.727-4.7344-4.727" />
    </svg>
  )
}

function NASAIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2a1 1 0 011 1v1.07A8.001 8.001 0 0119.93 11H21a1 1 0 010 2h-1.07A8.001 8.001 0 0113 19.93V21a1 1 0 01-2 0v-1.07A8.001 8.001 0 014.07 13H3a1 1 0 010-2h1.07A8.001 8.001 0 0111 4.07V3a1 1 0 011-1zm0 4a6 6 0 100 12A6 6 0 0012 6zm0 2a4 4 0 110 8 4 4 0 010-8zm0 2a2 2 0 100 4 2 2 0 000-4z" />
    </svg>
  )
}

function ClaudeIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z" />
    </svg>
  )
}
