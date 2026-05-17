import { useState, useRef, useEffect } from 'react'
import { MIN_TEMP, MAX_TEMP, HOT_DAY_THRESHOLD, SCORCHING_DAY_THRESHOLD, COOLING_GAP_MIN, AQI_CAP, AQI_CAP_SCORCHING } from '../lib/decision.js'
import { version } from '../../package.json'

export default function SettingsPanel({ open, onClose, triggerRef }) {
  const panelRef = useRef(null)
  const [howOpen, setHowOpen] = useState(false)
  const [tempOpen, setTempOpen] = useState(false)
  const [aqiOpen, setAqiOpen] = useState(false)

  function close() {
    onClose()
    triggerRef.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    function onKeyDown(e) {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKeyDown)
    panelRef.current?.focus()
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/20"
        onClick={close}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        tabIndex={-1}
        className="relative w-72 max-w-full h-full bg-white shadow-xl flex flex-col p-6 gap-4 overflow-y-auto focus:outline-none"
      >
        <div className="flex items-center justify-between">
          <h2 id="settings-title" className="text-lg font-semibold text-slate-700">Settings</h2>
          <button
            onClick={close}
            aria-label="Close settings"
            className="text-slate-400 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <button
            onClick={() => setHowOpen(v => !v)}
            className="flex items-center justify-between w-full text-sm font-medium text-slate-700 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
            aria-expanded={howOpen}
          >
            <span aria-hidden="true">🤷‍♀️</span> How does this work?
            <ChevronIcon open={howOpen} />
          </button>

          {howOpen && (
            <div className="mt-3 flex flex-col gap-3 text-sm text-slate-600">
              <p>
                We check two overnight forecasted metrics before making our recommendation:
                temperature and air quality.
              </p>
              <p>
                For both of these, we look for the worst (lowest temperature and highest AQI)
                hours overnight (between 10pm and 6am) and get their average.
              </p>
              <div className="border-t border-slate-100 pt-2">
                <button
                  onClick={() => setTempOpen(v => !v)}
                  className="flex items-center justify-between w-full text-sm font-medium text-slate-700 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
                  aria-expanded={tempOpen}
                >
                  <span aria-hidden="true">🌡️</span> Temperature
                  <ChevronIcon open={tempOpen} />
                </button>
                {tempOpen && (
                  <div className="mt-2 flex flex-col gap-1.5 text-sm text-slate-600">
                    <p>
                      We see if the worst overnight average temperature is within our defined sweet
                      spot ({MIN_TEMP}–{MAX_TEMP}°F). The goal being it should be cool enough to
                      help your home breathe, but warm enough to stay comfortable.
                    </p>
                    <p className="font-medium text-slate-600 mt-1">Exceptions:</p>
                    <ol className="list-decimal list-outside pl-4 flex flex-col gap-1.5">
                      <li>
                        If today topped {HOT_DAY_THRESHOLD}°F, we'll say yes even if tonight dips
                        slightly below {MIN_TEMP}°F. After a warm day, fresh air is almost always
                        worth it.
                      </li>
                      <li>
                        We also check that the overnight low drops at least {COOLING_GAP_MIN}°F
                        from today's high — if it doesn't cool down enough, opening up won't do much.
                      </li>
                    </ol>
                  </div>
                )}
              </div>
              <div className="border-t border-slate-100 pt-2">
                <button
                  onClick={() => setAqiOpen(v => !v)}
                  className="flex items-center justify-between w-full text-sm font-medium text-slate-700 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
                  aria-expanded={aqiOpen}
                >
                  <span aria-hidden="true">😷</span> Air quality
                  <ChevronIcon open={aqiOpen} />
                </button>
                {aqiOpen && (
                  <div className="mt-2 flex flex-col gap-1.5 text-sm text-slate-600">
                    <p>
                      We convert overnight PM2.5 readings to AQI, then we look for the worst{' '}
                      4 hours overnight and average them. If the average is under {AQI_CAP} AQI,
                      we recommend opening your windows.
                    </p>
                    <p className="font-medium text-slate-600 mt-1">Exceptions:</p>
                    <ol className="list-decimal list-outside pl-4 flex flex-col gap-1.5">
                      <li>
                        On scorching days (above {SCORCHING_DAY_THRESHOLD}°F) we raise that
                        to {AQI_CAP_SCORCHING} — when it's really hot, fresh air matters more.
                      </li>
                    </ol>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <p className="text-slate-400 text-xs mt-auto text-center">v{version}</p>
      </div>
    </div>
  )
}

export function SlidersIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path d="M3 5a1 1 0 000 2h1.586l.017.017A3.001 3.001 0 009.83 7h.34a3.001 3.001 0 005.227.017L15.414 7H17a1 1 0 000-2h-1.586A3.001 3.001 0 0010.17 5h-.34A3.001 3.001 0 004.586 5H3zm7 0a1 1 0 110 2 1 1 0 010-2zM3 13a1 1 0 000 2h4.586A3.001 3.001 0 0013 15h.34a3.001 3.001 0 005.246 0H17a1 1 0 000-2h-3.586a3.001 3.001 0 00-5.828 0H3zm10 0a1 1 0 110 2 1 1 0 010-2z" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path fillRule="evenodd" clipRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" />
    </svg>
  )
}

function ChevronIcon({ open }) {
  return (
    <svg
      width="16" height="16" viewBox="0 0 20 20" fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
    >
      <path fillRule="evenodd" clipRule="evenodd"
        d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
      />
    </svg>
  )
}
