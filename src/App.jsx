import { useState, useEffect } from 'react'
import LocationInput from './components/LocationInput.jsx'
import WindowIllustration from './components/WindowIllustration.jsx'
import SettingsPanel from './components/SettingsPanel.jsx'
import { fetchWeatherData, fetchAQI } from './lib/api.js'
import { decide } from './lib/decision.js'

const STORAGE_KEY = 'windont_location'

function aqiLabel(aqi) {
  if (aqi <= 50)  return { color: 'text-green-500' }
  if (aqi <= 100) return { color: 'text-yellow-500' }
  if (aqi <= 150) return { color: 'text-orange-500' }
  return           { color: 'text-red-500' }
}

function yesDetailLines(forecastAQI) {
  const tempLine = "The overnight temperature looks comfortable."
  const airLine = forecastAQI == null
    ? "Air quality data isn't available for your area."
    : forecastAQI <= 50 ? "The air looks clean."
    : "Air quality is moderate."
  return { tempLine, airLine }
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
  const [currentTemp, setCurrentTemp] = useState(null)
  const [overnightLow, setOvernightLow] = useState(null)
  const [daytimeHigh, setDaytimeHigh] = useState(null)
  const [currentAQI, setCurrentAQI] = useState(null)
  const [forecastAQI, setForecastAQI] = useState(null)
  const [decision, setDecision] = useState(null)
  const [reason, setReason] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [isEditing, setIsEditing] = useState(false)
  const [showDetail, setShowDetail] = useState(false)

  useEffect(() => {
    if (!location) return
    let cancelled = false
    setLoading(true)
    setError(null)
    Promise.all([
      fetchWeatherData(location.latitude, location.longitude),
      fetchAQI(location.latitude, location.longitude).catch(() => ({ currentAQI: null, forecastAQI: null })),
    ])
      .then(([{ currentTemp: temp, overnightLow: low, daytimeHigh: high }, { currentAQI: cur, forecastAQI: forecast }]) => {
        if (cancelled) return
        const { result, reason: why } = decide(low, high, forecast)
        setCurrentTemp(temp)
        setOvernightLow(low)
        setDaytimeHigh(high)
        setCurrentAQI(cur)
        setForecastAQI(forecast)
        setDecision(result)
        setReason(why)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [location])

  function handleLocation(loc) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(loc))
    setLocation(loc)
    setIsEditing(false)
    setDecision(null)
    setReason(null)
    setShowDetail(false)
    setCurrentTemp(null)
    setOvernightLow(null)
    setDaytimeHigh(null)
    setCurrentAQI(null)
    setForecastAQI(null)
  }

  function handleClearLocation() {
    localStorage.removeItem(STORAGE_KEY)
    setLocation(null)
    setIsEditing(false)
    setDecision(null)
    setReason(null)
    setShowDetail(false)
    setCurrentTemp(null)
    setOvernightLow(null)
    setDaytimeHigh(null)
    setCurrentAQI(null)
    setForecastAQI(null)
  }

  const isYes = decision === 'yes'

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4 py-8">
      <SettingsPanel />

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
        <div className="text-center w-full">
          <h1 className="text-2xl font-semibold text-slate-700 tracking-tight">Windo or Windon't?</h1>
        </div>

        {/* Illustration — always visible, cross-fades between states */}
        <WindowIllustration state={decision ?? 'idle'} />

        {/* Result — always reserves space; content fades in/out so justify-center never shifts */}
        <div className="w-full min-h-[4rem] flex flex-col items-center justify-center">
        <div
          aria-live="polite"
          aria-hidden={!(decision && !isEditing)}
          className={`transition-opacity duration-500 w-full text-center flex flex-col items-center ${decision && !isEditing ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        >
          <div className="flex items-center justify-center gap-2">
            <p className={`text-lg font-semibold ${isYes ? 'text-sky-500' : 'text-slate-500'}`}>
              {isYes ? 'Windo!' : "Windon't."}
            </p>
            {isYes && (
              <button
                onClick={() => setShowDetail(v => !v)}
                aria-label="Why?"
                className="inline-flex items-center justify-center w-[18px] h-[18px] rounded-full border-2 border-sky-400 text-sky-400 hover:border-sky-500 hover:text-sky-500 text-[10px] font-bold leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                ?
              </button>
            )}
          </div>
          {reason && (
            <p className="text-slate-400 text-sm mt-0.5">{reason}</p>
          )}
          <div className={`overflow-hidden transition-all duration-300 w-full ${showDetail ? 'max-h-24' : 'max-h-0'}`}>
            {(() => {
              const { tempLine, airLine } = yesDetailLines(forecastAQI)
              return (
                <div className="text-xs text-center mt-2 px-2 flex flex-col gap-0.5">
                  <p className="text-slate-400">{tempLine}</p>
                  {airLine && <p className="text-slate-400">{airLine}</p>}
                </div>
              )
            })()}
          </div>
        </div>
        </div>

        {/* Bottom section — fixed min-height so justify-center never shifts the illustration */}
        <div className="w-full min-h-20 flex flex-col items-center">

          {/* No location yet: compact input form */}
          {!location && (
            <div className="w-full px-6">
              <LocationInput onLocation={handleLocation} />
            </div>
          )}

          {/* Has location, editing: compact input with current value */}
          {location && isEditing && (
            <div className="w-full px-6">
              <LocationInput
                onLocation={handleLocation}
                initialValue={location.rawName ?? location.name}
                onCancel={() => setIsEditing(false)}
              />
            </div>
          )}

          {/* Has location, not editing: location row + status */}
          {location && !isEditing && (
            <>
              <div className="flex items-center justify-center gap-1 mt-1">
                <LocationPinIcon />
                <p className="text-slate-500 text-sm">{location.name}</p>
                <button
                  onClick={() => { setIsEditing(true); setShowDetail(false) }}
                  aria-label="Change location"
                  className="text-slate-300 hover:text-slate-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
                >
                  <PencilIcon />
                </button>
              </div>

              {loading && (
                <p className="text-slate-400 text-sm animate-pulse mt-1" aria-live="polite" aria-busy="true">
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
                <div
                  className="mt-1.5 grid gap-x-2 gap-y-0.5 items-center"
                  style={{ gridTemplateColumns: 'auto auto auto' }}
                >
                  {currentTemp != null && (
                    <>
                      <span className="text-slate-400 text-xs text-right">Now |</span>
                      <span className="flex items-center gap-0.5 text-slate-400 text-xs">
                        <ThermometerIcon />{Math.round(currentTemp)}°F
                      </span>
                      {currentAQI != null
                        ? <span className={`flex items-center gap-0.5 text-xs ${aqiLabel(currentAQI).color}`}><AirIcon />{currentAQI}</span>
                        : <span />}
                    </>
                  )}
                  <span className="text-slate-400 text-xs text-right">Tonight |</span>
                  <span className="flex items-center gap-0.5 text-slate-400 text-xs">
                    <ThermometerIcon />{Math.round(overnightLow)}°F
                  </span>
                  {forecastAQI != null
                    ? <span className={`flex items-center gap-0.5 text-xs ${aqiLabel(forecastAQI).color}`}><AirIcon />{forecastAQI}</span>
                    : <span />}
                </div>
              )}
            </>
          )}

        </div>
      </div>
    </div>
  )
}

function LocationPinIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg" className="text-slate-400">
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

function ResetIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path fillRule="evenodd" clipRule="evenodd" d="M4 10a6 6 0 1 1 1.757 4.243.75.75 0 1 0-1.06 1.06A7.5 7.5 0 1 0 2.5 10H1.25a.25.25 0 0 0-.177.427l1.75 1.75a.25.25 0 0 0 .354 0l1.75-1.75A.25.25 0 0 0 4.75 10H4z" />
    </svg>
  )
}
