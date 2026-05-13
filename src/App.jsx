import { useState, useEffect } from 'react'
import LocationInput from './components/LocationInput.jsx'
import WindowDecision from './components/WindowDecision.jsx'
import WindowIllustration from './components/WindowIllustration.jsx'
import SettingsPanel from './components/SettingsPanel.jsx'
import { fetchWeatherData, fetchAQI } from './lib/api.js'
import { decide } from './lib/decision.js'

const STORAGE_KEY = 'windont_location'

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
    setCurrentTemp(null)
    setOvernightLow(null)
    setDaytimeHigh(null)
    setCurrentAQI(null)
    setForecastAQI(null)
  }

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

      {!location && <LocationInput onLocation={handleLocation} />}

      {location && loading && (
        <div className="flex flex-col items-center gap-4" aria-live="polite" aria-busy="true">
          <WindowIllustration state="idle" />
          <p className="text-slate-400 text-sm">Checking tonight's forecast…</p>
        </div>
      )}

      {location && error && (
        <div className="flex flex-col items-center gap-4 max-w-xs text-center">
          <WindowIllustration state="idle" />
          <p role="alert" className="text-red-400 text-sm">{error}</p>
          <button
            onClick={handleClearLocation}
            className="text-sm text-sky-400 hover:text-sky-500 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
          >
            Try a different location
          </button>
        </div>
      )}

      {location && !loading && !error && decision && (
        <WindowDecision
          decision={decision}
          currentTemp={currentTemp}
          overnightLow={overnightLow}
          currentAQI={currentAQI}
          forecastAQI={forecastAQI}
          locationName={location.name}
          reason={reason}
          isEditing={isEditing}
          onEdit={() => setIsEditing(true)}
          onCancelEdit={() => setIsEditing(false)}
          onLocation={handleLocation}
        />
      )}
    </div>
  )
}

function ResetIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path fillRule="evenodd" clipRule="evenodd" d="M4 10a6 6 0 1 1 1.757 4.243.75.75 0 1 0-1.06 1.06A7.5 7.5 0 1 0 2.5 10H1.25a.25.25 0 0 0-.177.427l1.75 1.75a.25.25 0 0 0 .354 0l1.75-1.75A.25.25 0 0 0 4.75 10H4z" />
    </svg>
  )
}
