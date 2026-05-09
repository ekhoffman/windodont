import { useState, useEffect } from 'react'
import LocationInput from './components/LocationInput.jsx'
import WindowDecision from './components/WindowDecision.jsx'
import WindowIllustration from './components/WindowIllustration.jsx'
import SettingsPanel from './components/SettingsPanel.jsx'
import { fetchWeatherData } from './lib/api.js'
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
  const [overnightLow, setOvernightLow] = useState(null)
  const [daytimeHigh, setDaytimeHigh] = useState(null)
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
    fetchWeatherData(location.latitude, location.longitude)
      .then(({ overnightLow: low, daytimeHigh: high }) => {
        if (cancelled) return
        const { result, reason: why } = decide(low, high)
        setOvernightLow(low)
        setDaytimeHigh(high)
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
    setOvernightLow(null)
    setDaytimeHigh(null)
  }

  function handleClearLocation() {
    localStorage.removeItem(STORAGE_KEY)
    setLocation(null)
    setIsEditing(false)
    setDecision(null)
    setReason(null)
    setOvernightLow(null)
    setDaytimeHigh(null)
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4 py-8">
      <SettingsPanel />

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
          overnightLow={overnightLow}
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
