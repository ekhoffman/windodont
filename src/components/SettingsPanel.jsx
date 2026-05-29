import { useState, useRef, useEffect } from 'react'
import { MIN_TEMP, MAX_TEMP, AQI_CAP, COOLING_GAP_MIN } from '../lib/decision.js'
import { version } from '../../package.json'

const DEFAULT_SETTINGS = { minTemp: MIN_TEMP, maxTemp: MAX_TEMP, aqiCap: AQI_CAP }

export default function SettingsPanel({ open, onClose, triggerRef, settings, onSettingsChange }) {
  const panelRef = useRef(null)
  const [howOpen, setHowOpen] = useState(false)
  const [tempOpen, setTempOpen] = useState(false)
  const [aqiOpen, setAqiOpen] = useState(false)

  const { minTemp, maxTemp, aqiCap } = settings
  const hotDayThreshold    = maxTemp + 5
  const scorchingThreshold = maxTemp + 20
  const aqiCapScorching    = aqiCap  + 25
  const isCustom = minTemp !== DEFAULT_SETTINGS.minTemp || maxTemp !== DEFAULT_SETTINGS.maxTemp || aqiCap !== DEFAULT_SETTINGS.aqiCap

  function step(field, delta) {
    const next = { ...settings }
    if (field === 'minTemp') next.minTemp = Math.min(Math.max(next.minTemp + delta, 35), maxTemp - 5)
    if (field === 'maxTemp') next.maxTemp = Math.min(Math.max(next.maxTemp + delta, minTemp + 5), 90)
    if (field === 'aqiCap')  next.aqiCap  = Math.min(Math.max(next.aqiCap  + delta, 25), 150)
    onSettingsChange(next, 'stepper')
  }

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

        <div className="border-t border-slate-100 pt-4 flex flex-col gap-3">
          <p className="text-sm font-medium text-slate-700">Preferences</p>
          <StepperRow icon={<ThermometerIcon />} label="Min temp" value={`${minTemp}°F`}
            onDec={() => step('minTemp', -1)} onInc={() => step('minTemp', 1)}
            decDisabled={minTemp <= 35} incDisabled={minTemp >= maxTemp - 5}
            rawValue={minTemp} min={35} max={maxTemp - 5} suffix="°F"
            onDirectChange={v => onSettingsChange({ ...settings, minTemp: v }, 'direct')}
          />
          <StepperRow icon={<ThermometerIcon />} label="Max temp" value={`${maxTemp}°F`}
            onDec={() => step('maxTemp', -1)} onInc={() => step('maxTemp', 1)}
            decDisabled={maxTemp <= minTemp + 5} incDisabled={maxTemp >= 90}
            rawValue={maxTemp} min={minTemp + 5} max={90} suffix="°F"
            onDirectChange={v => onSettingsChange({ ...settings, maxTemp: v }, 'direct')}
          />
          <StepperRow icon={<AirIcon />} label="AQI limit" value={String(aqiCap)}
            onDec={() => step('aqiCap', -5)} onInc={() => step('aqiCap', 5)}
            decDisabled={aqiCap <= 25} incDisabled={aqiCap >= 150}
            rawValue={aqiCap} min={25} max={150} suffix=""
            onDirectChange={v => onSettingsChange({ ...settings, aqiCap: v }, 'direct')}
          />
          {isCustom && (
            <button
              onClick={() => onSettingsChange(DEFAULT_SETTINGS)}
              className="text-xs text-sky-400 hover:text-sky-500 self-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
            >
              Reset to defaults
            </button>
          )}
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
                      We see if the worst overnight average temperature is within your defined sweet
                      spot ({minTemp}–{maxTemp}°F). The goal being it should be cool enough to
                      help your home breathe, but warm enough to stay comfortable.
                    </p>
                    <p className="font-medium text-slate-600 mt-1">Exceptions:</p>
                    <ol className="list-decimal list-outside pl-4 flex flex-col gap-1.5">
                      <li>
                        If this afternoon averaged above {hotDayThreshold}°F, we'll say yes even if
                        tonight dips slightly below {minTemp}°F. After a warm afternoon, fresh air is
                        almost always worth it.
                      </li>
                      <li>
                        We check that the overnight low drops at least {COOLING_GAP_MIN}°F from
                        this afternoon's average — if it doesn't cool down enough, opening up won't
                        do much.
                      </li>
                      <li>
                        If it's already cold outside (current temperature at or below {minTemp + 5}°F)
                        and tonight's low is no more than 2°F above your minimum of {minTemp}°F,
                        we'll lean toward keeping windows closed.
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
                      4 hours overnight and average them. If the average is under {aqiCap} AQI,
                      we recommend opening your windows.
                    </p>
                    <p className="font-medium text-slate-600 mt-1">Exceptions:</p>
                    <ol className="list-decimal list-outside pl-4 flex flex-col gap-1.5">
                      <li>
                        On scorching days (above {scorchingThreshold}°F) we raise that
                        to {aqiCapScorching} — when it's really hot, fresh air matters more.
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

function StepperRow({ icon, label, value, onDec, onInc, decDisabled, incDisabled, rawValue, min, max, suffix = '', onDirectChange }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])

  function startEdit() {
    setDraft(String(rawValue))
    setEditing(true)
  }

  function commit() {
    const n = parseInt(draft, 10)
    if (!isNaN(n) && onDirectChange) onDirectChange(Math.min(Math.max(n, min), max))
    setEditing(false)
  }

  function onKeyDown(e) {
    if (e.key === 'Enter') commit()
    if (e.key === 'Escape') setEditing(false)
  }

  const btnCls = 'w-6 h-6 flex items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:border-sky-400 hover:text-sky-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-30 disabled:pointer-events-none'
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="flex items-center gap-1.5 text-slate-600">{icon}{label}</span>
      <div className="flex items-center gap-2">
        <button onClick={onDec} disabled={decDisabled} aria-label={`Decrease ${label}`} className={btnCls}>−</button>
        {editing ? (
          <input
            ref={inputRef}
            type="text"
            inputMode="numeric"
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={onKeyDown}
            aria-label={`Edit ${label}`}
            className="w-12 text-center text-slate-700 border-b border-sky-400 bg-transparent focus:outline-none"
          />
        ) : (
          <button
            onClick={startEdit}
            aria-label={`Edit ${label} directly`}
            className="w-12 text-center text-slate-700 hover:text-sky-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
          >
            {value}
          </button>
        )}
        <button onClick={onInc} disabled={incDisabled} aria-label={`Increase ${label}`} className={btnCls}>+</button>
      </div>
    </div>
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
