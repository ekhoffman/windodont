import { useState } from 'react'
import WindowIllustration from './WindowIllustration.jsx'
import LocationInput from './LocationInput.jsx'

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

export default function WindowDecision({ decision, currentTemp, overnightLow, currentAQI, forecastAQI, locationName, reason, onEdit, onCancelEdit, isEditing, onLocation }) {
  const isYes = decision === 'yes'
  const [showDetail, setShowDetail] = useState(false)

  return (
    <div className="flex flex-col items-center gap-2 w-full max-w-xs">
      <div className="text-center w-full">
        <h1 className="text-2xl font-semibold text-slate-700 tracking-tight">Windo or Windon't?</h1>
      </div>

      <WindowIllustration state={decision} />

      <div className="text-center flex flex-col items-center w-full">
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
        {isEditing ? (
          <div className="mt-2 w-full px-6">
            <LocationInput onLocation={onLocation} compact initialValue={locationName} onCancel={onCancelEdit} />
          </div>
        ) : (
          <>
            <div className="flex items-center justify-center gap-1 mt-3">
              <LocationPinIcon />
              <p className="text-slate-500 text-sm">{locationName}</p>
              <button
                onClick={onEdit}
                aria-label="Change location"
                className="text-slate-300 hover:text-slate-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
              >
                <PencilIcon />
              </button>
            </div>

            <div className="mt-1.5 grid gap-x-2 gap-y-0.5 items-center"
                 style={{ gridTemplateColumns: 'auto auto auto' }}>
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
          </>
        )}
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
