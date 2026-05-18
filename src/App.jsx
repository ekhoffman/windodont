import { useState, useEffect, useRef } from 'react'
import LocationInput from './components/LocationInput.jsx'
import WindowIllustration from './components/WindowIllustration.jsx'
import SettingsPanel, { SlidersIcon } from './components/SettingsPanel.jsx'
import OvernightChart from './components/OvernightChart.jsx'
import { fetchWeatherData, fetchAQI } from './lib/api.js'
import { decide, MIN_TEMP, MAX_TEMP, AQI_CAP, AQI_CAP_SCORCHING, SCORCHING_DAY_THRESHOLD, HOT_DAY_THRESHOLD, COOLING_GAP_MIN } from './lib/decision.js'

const STORAGE_KEY = 'windont_location'
const CACHE_KEY = 'windont_cache'
const STALE_MS = 60 * 60 * 1000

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
      return cache
    } catch { return null }
  })
  const [currentTemp, setCurrentTemp]             = useState(initialCache?.currentTemp             ?? null)
  const [overnightLow, setOvernightLow]           = useState(initialCache?.overnightLow            ?? null)
  const [daytimeHigh, setDaytimeHigh]             = useState(initialCache?.daytimeHigh             ?? null)
  const [currentAQI, setCurrentAQI]               = useState(initialCache?.currentAQI              ?? null)
  const [forecastAQI, setForecastAQI]             = useState(initialCache?.forecastAQI             ?? null)
  const [decision, setDecision]                   = useState(initialCache?.decision                ?? null)
  const [reason, setReason]                       = useState(initialCache?.reason                  ?? null)
  const [reasonKey, setReasonKey]                 = useState(initialCache?.reasonKey               ?? null)
  const [overnightTempHours, setOvernightTempHours] = useState(initialCache?.overnightTempHours   ?? null)
  const [overnightAQIHours, setOvernightAQIHours]   = useState(initialCache?.overnightAQIHours    ?? null)
  const [showChart, setShowChart] = useState(null)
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

  useEffect(() => {
    if (!location) return
    let cancelled = false
    if (!decision) setLoading(true)
    setError(null)
    Promise.all([
      fetchWeatherData(location.latitude, location.longitude),
      fetchAQI(location.latitude, location.longitude).catch(() => ({ currentAQI: null, forecastAQI: null })),
    ])
      .then(([{ currentTemp: temp, overnightLow: low, daytimeHigh: high, overnightTempHours: tempHours }, { currentAQI: cur, forecastAQI: forecast, overnightAQIHours: aqiHours }]) => {
        if (cancelled) return
        const { result, reason: why, reasonKey: rKey } = decide(low, high, forecast)
        setCurrentTemp(temp)
        setOvernightLow(low)
        setDaytimeHigh(high)
        setCurrentAQI(cur)
        setForecastAQI(forecast)
        setDecision(result)
        setReason(why)
        setReasonKey(rKey)
        setOvernightTempHours(tempHours ?? null)
        setOvernightAQIHours(aqiHours ?? null)
        lastFetchedAt.current = Date.now()
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({
            locationKey: `${location.latitude},${location.longitude}`,
            currentTemp: temp,
            overnightLow: low,
            daytimeHigh: high,
            currentAQI: cur,
            forecastAQI: forecast,
            decision: result,
            reason: why,
            reasonKey: rKey,
            overnightTempHours: tempHours ?? null,
            overnightAQIHours: aqiHours ?? null,
            fetchedAt: lastFetchedAt.current,
          }))
        } catch { /* storage full — ignore */ }
        showTimerRef.current = setTimeout(() => {
          setShowResult(true)
          if (result === 'no') {
            detailTimerRef.current = setTimeout(() => setShowDetail(true), 350)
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

  function handleLocation(loc) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(loc))
    localStorage.removeItem(CACHE_KEY)
    setLocation(loc)
    setIsEditing(false)
    setDecision(null)
    setReason(null)
    setReasonKey(null)
    setShowDetail(false)
    setShowResult(false)
    setShowNumbers(null)
    setShowChart(null)
    setCurrentTemp(null)
    setOvernightLow(null)
    setDaytimeHigh(null)
    setCurrentAQI(null)
    setForecastAQI(null)
    setOvernightTempHours(null)
    setOvernightAQIHours(null)
  }

  function handleClearLocation() {
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(CACHE_KEY)
    setLocation(null)
    setIsEditing(false)
    setDecision(null)
    setReason(null)
    setReasonKey(null)
    setShowDetail(false)
    setShowResult(false)
    setShowNumbers(null)
    setShowChart(null)
    setCurrentTemp(null)
    setOvernightLow(null)
    setDaytimeHigh(null)
    setCurrentAQI(null)
    setForecastAQI(null)
    setOvernightTempHours(null)
    setOvernightAQIHours(null)
  }

  const isYes = decision === 'yes'

  function handleToggleDetail() {
    if (showDetail) { setShowDetail(false); setShowNumbers(null) }
    else setShowDetail(true)
  }

  const triggerCls = 'text-sky-500 hover:text-sky-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded'

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center px-4 pt-8 pb-4">
      <SettingsPanel open={settingsOpen} onClose={() => setSettingsOpen(false)} triggerRef={settingsTriggerRef} />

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
        <div className="relative w-full flex items-center justify-center">
          <h1 className="font-display text-2xl text-slate-700 tracking-tight">Windo or Windon't?</h1>
          <button
            ref={settingsTriggerRef}
            onClick={() => setSettingsOpen(true)}
            aria-label="Open settings"
            aria-expanded={settingsOpen}
            className="absolute right-0 p-1 text-slate-400 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
          >
            <SlidersIcon />
          </button>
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
          <div role="region" aria-label="Why?" className="relative w-full h-24 mt-2 px-2 border border-slate-200 rounded-lg">

              {/* Prose layer */}
              <div className={`absolute inset-0 flex flex-col items-center justify-center gap-2 transition-all duration-300 ${!showDetail || showNumbers != null ? 'opacity-0 translate-y-1 pointer-events-none' : 'opacity-100 translate-y-0'}`}>
                {isYes ? (
                  <>
                    <p className="text-sm text-slate-600 text-center">
                      {overnightLow != null && overnightLow < MIN_TEMP && daytimeHigh != null && daytimeHigh > HOT_DAY_THRESHOLD
                        ? <>The overnight temperature is a{' '}
                            <button onClick={() => setShowNumbers('temp')} aria-label="Show temperature details" className={triggerCls}>little cold</button>
                            , but today was{' '}
                            <button onClick={() => setShowNumbers('temp')} aria-label="Show temperature details" className={triggerCls}>warm</button>
                            {' '}so the fresh air will feel great.</>
                        : <>The overnight temperature looks{' '}
                            <button onClick={() => setShowNumbers('temp')} aria-label="Show temperature details" className={triggerCls}>comfortable</button>.</>
                      }
                    </p>
                    <p className="text-sm text-slate-600 text-center">
                      {forecastAQI == null
                        ? "Air quality data is not currently available for your location."
                        : forecastAQI <= 50
                          ? <>The air looks <button onClick={() => setShowNumbers('aqi')} aria-label="Show air quality details" className={triggerCls}>clean</button>.</>
                          : <>Air quality is <button onClick={() => setShowNumbers('aqi')} aria-label="Show air quality details" className={triggerCls}>fine</button>.</>
                      }
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-slate-600 text-center px-2">
                    {reasonKey === 'too_cold' && <>It's going to be <button onClick={() => setShowNumbers('reason')} aria-label="Show details" className={triggerCls}>too cold</button> tonight.</>}
                    {reasonKey === 'too_warm' && <>It's going to be <button onClick={() => setShowNumbers('reason')} aria-label="Show details" className={triggerCls}>too warm</button> tonight.</>}
                    {reasonKey === 'no_cooling' && <>It won't <button onClick={() => setShowNumbers('reason')} aria-label="Show details" className={triggerCls}>cool down enough</button> from today's heat.</>}
                    {reasonKey === 'aqi' && <>The air quality is <button onClick={() => setShowNumbers('reason')} aria-label="Show details" className={triggerCls}>too bad</button> tonight.</>}
                    {reasonKey === 'aqi_scorching' && <>Even with today's heat, the air quality is <button onClick={() => setShowNumbers('reason')} aria-label="Show details" className={triggerCls}>too bad</button>.</>}
                  </p>
                )}
              </div>

              {/* Numbers layer */}
              {(() => {
                const scorching = daytimeHigh != null && daytimeHigh > SCORCHING_DAY_THRESHOLD
                const cap = scorching ? AQI_CAP_SCORCHING : AQI_CAP

                let numbersContent = null
                if (isYes) {
                  if (showNumbers === 'temp') {
                    const isHotDayException = overnightLow != null && overnightLow < MIN_TEMP
                      && daytimeHigh != null && daytimeHigh > HOT_DAY_THRESHOLD
                    const tempPosition = overnightLow != null
                      ? (overnightLow - MIN_TEMP) / (MAX_TEMP - MIN_TEMP)
                      : 0.5
                    const tempDesc = isHotDayException
                      ? `The overnight low dips just below the comfortable range (${MIN_TEMP}–${MAX_TEMP}°F), but after a warm day the fresh air will feel great.`
                      : tempPosition < 0.33
                        ? `The overnight low is on the cooler side of the comfortable range (${MIN_TEMP}–${MAX_TEMP}°F).`
                        : tempPosition > 0.67
                          ? `The overnight low is on the warmer side of the comfortable range (${MIN_TEMP}–${MAX_TEMP}°F).`
                          : `The overnight low is well within the comfortable range (${MIN_TEMP}–${MAX_TEMP}°F).`
                    numbersContent = <p className="text-sm text-slate-400 text-center px-2">{tempDesc}</p>
                  } else if (showNumbers === 'aqi') {
                    const aqiDesc = forecastAQI == null ? null
                      : forecastAQI <= 50
                        ? 'Overnight peak AQI looks excellent.'
                        : `Overnight peak AQI is acceptable, within our limit of ${cap}.`
                    numbersContent = aqiDesc && <p className="text-sm text-slate-400 text-center px-2">{aqiDesc}</p>
                  }
                } else {
                  const noDesc =
                    reasonKey === 'too_cold'        ? `The overnight low falls below the comfortable range (${MIN_TEMP}–${MAX_TEMP}°F).`
                    : reasonKey === 'too_warm'      ? `The overnight low stays above the comfortable range (${MIN_TEMP}–${MAX_TEMP}°F).`
                    : reasonKey === 'no_cooling'    ? `There isn't enough cooling between today's high and tonight's low. We look for at least ${COOLING_GAP_MIN}°F.`
                    : reasonKey === 'aqi'           ? `Overnight peak AQI is above our recommended limit of ${AQI_CAP}.`
                    : reasonKey === 'aqi_scorching' ? `Overnight peak AQI exceeds our limit of ${AQI_CAP_SCORCHING}, even accounting for the heat.`
                    : null
                  numbersContent = noDesc && <p className="text-sm text-slate-400 text-center px-2">{noDesc}</p>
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
          )}
        </>
        )}
        </div>
        </div>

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
              />
            </div>
          </div>

          {/* Display layer */}
          <div className={`absolute inset-0 flex flex-col items-center justify-start transition-opacity duration-300 ${location && !isEditing ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
            <div className="flex items-center justify-center gap-1 mt-1">
              <LocationPinIcon />
              <p className="text-slate-700 text-base">{location?.name}</p>
              <button
                onClick={() => { setIsEditing(true); setShowDetail(false); setShowNumbers(null); setShowChart(null) }}
                aria-label="Change location"
                className="text-slate-300 hover:text-slate-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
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
              <div className="mt-1.5 grid grid-cols-[auto_auto_auto] gap-x-2 gap-y-0.5 items-center">
                {currentTemp != null && (
                  <>
                    <span className="flex items-center justify-end gap-1 text-slate-600 text-sm"><ClockIcon />Now</span>
                    <span className="flex items-center gap-0.5 text-slate-600 text-sm">
                      <ThermometerIcon />{Math.round(currentTemp)}°F
                    </span>
                    {currentAQI != null
                      ? <span className={`flex items-center gap-0.5 text-sm ${aqiLabel(currentAQI).color}`}><AirIcon />{currentAQI}</span>
                      : <span />}
                  </>
                )}
                <button onClick={() => setShowChart(v => v === 'temp' ? null : 'temp')} aria-label="Show overnight temperature chart" className="flex items-center justify-end gap-1 text-slate-600 text-sm hover:text-sky-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"><MoonIcon />Tonight</button>
                <button onClick={() => setShowChart(v => v === 'temp' ? null : 'temp')} aria-label={`Tonight's low: ${Math.round(overnightLow)}°F — show chart`} className="flex items-center gap-0.5 text-slate-600 text-sm hover:text-sky-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded">
                  <ThermometerIcon />{Math.round(overnightLow)}°F
                </button>
                {forecastAQI != null
                  ? <button onClick={() => setShowChart(v => v === 'aqi' ? null : 'aqi')} aria-label={`Tonight's air quality: AQI ${forecastAQI} — show chart`} className={`flex items-center gap-0.5 text-sm ${aqiLabel(forecastAQI).color} hover:opacity-70 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded`}><AirIcon />{forecastAQI}</button>
                  : <span />}
              </div>
            )}
          </div>

        </div>

      </div>

      {showChart && !isEditing && (() => {
        const chartHours = showChart === 'temp' ? overnightTempHours : overnightAQIHours
        if (!chartHours?.length) return null
        return (
          <div className="w-full max-w-sm mt-2">
            <OvernightChart type={showChart} hours={chartHours} onSwitch={overnightAQIHours?.length ? setShowChart : null} onClose={() => setShowChart(null)} />
          </div>
        )
      })()}

      <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-2">
        <span>Powered by</span>
        <a
          href="https://open-meteo.com"
          target="_blank"
          rel="noopener noreferrer"
          className="border border-slate-200 rounded-full px-2 py-0.5 hover:border-sky-300 hover:text-sky-500 transition-colors"
        >
          Open-Meteo{' '}<span aria-hidden="true">☄️</span>
        </a>
      </div>

    </div>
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
