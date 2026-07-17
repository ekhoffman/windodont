import { useState, useEffect } from 'react'

function formatHour(h) {
  if (h === 0) return '12a'
  if (h === 12) return '12p'
  return h < 12 ? `${h}a` : `${h - 12}p`
}

const CHART_W = 260
const CHART_H = 60
const LABEL_H = 14
const BAR_GAP = 2

function TempIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor">
      <path fillRule="evenodd" clipRule="evenodd" d="M10 2a2 2 0 00-2 2v7.126A4 4 0 1010 18a4 4 0 002-7.374V4a2 2 0 00-2-2zm0 2v7.5a.5.5 0 00.277.447A2.5 2.5 0 1110 16.5v-5a.5.5 0 00-1 0v5a2.5 2.5 0 01-.277-4.553A.5.5 0 009 11.5V4a1 1 0 012 0z" />
    </svg>
  )
}

function AirIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor">
      <path fillRule="evenodd" clipRule="evenodd" d="M3 7a.75.75 0 01.75-.75h9a2.25 2.25 0 010 4.5H3.75a.75.75 0 010-1.5h9a.75.75 0 000-1.5H3.75A.75.75 0 013 7zM3 12a.75.75 0 01.75-.75h6a2.25 2.25 0 010 4.5H3.75a.75.75 0 010-1.5h6a.75.75 0 000-1.5H3.75A.75.75 0 013 12z" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor">
      <path fillRule="evenodd" clipRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" />
    </svg>
  )
}

export default function OvernightChart({ type, hours, onSwitch, onClose, rangeLabel = 'overnight' }) {
  const [hoveredHour, setHoveredHour] = useState(null)
  const [selectedHour, setSelectedHour] = useState(null)

  useEffect(() => {
    setHoveredHour(null)
    setSelectedHour(null)
  }, [type])

  if (!hours?.length) return null

  const values = hours.map(h => type === 'temp' ? h.temp : h.aqi)
  const n = hours.length
  const barW = (CHART_W - BAR_GAP * (n - 1)) / n

  const minV = Math.min(...values)
  const maxV = Math.max(...values)
  const spread = maxV - minV || 1
  const lo = minV - spread * 0.15
  const hi = maxV + spread * 0.15
  const scale = (v) => Math.max(2, ((v - lo) / (hi - lo)) * CHART_H)

  const sorted = [...hours].sort((a, b) => {
    const aVal = type === 'temp' ? a.temp : a.aqi
    const bVal = type === 'temp' ? b.temp : b.aqi
    const diff = type === 'temp' ? aVal - bVal : bVal - aVal
    if (diff !== 0) return diff
    return hours.indexOf(b) - hours.indexOf(a)
  })
  const worstHours = new Set(sorted.slice(0, 4).map(h => h.hour))

  const dimColor = '#e2e8f0'
  function aqiStyle(value) {
    if (value <= 50)  return { bar: '#22c55e', tab: 'text-green-500 border-green-400' }
    if (value <= 100) return { bar: '#eab308', tab: 'text-yellow-500 border-yellow-400' }
    if (value <= 150) return { bar: '#f97316', tab: 'text-orange-500 border-orange-400' }
    return              { bar: '#ef4444',  tab: 'text-red-500 border-red-400' }
  }

  const top4 = sorted.slice(0, Math.min(4, sorted.length))
  const avgTop4AQI = type === 'aqi'
    ? top4.reduce((sum, h) => sum + h.aqi, 0) / top4.length
    : 0

  const activeTabCls = type === 'temp'
    ? 'flex items-center gap-1 text-xs font-medium border-b-2 pb-0.5 text-sky-500 border-sky-400'
    : `flex items-center gap-1 text-xs font-medium border-b-2 pb-0.5 ${aqiStyle(avgTop4AQI).tab}`
  const inactiveTabCls = 'flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded'

  const srSummary = type === 'temp'
    ? `4 coldest ${rangeLabel} hours: ${top4.map(h => `${formatHour(h.hour)} ${Math.round(h.temp)}°`).join(', ')}`
    : `4 worst ${rangeLabel} hours: ${top4.map(h => `${formatHour(h.hour)} AQI ${Math.round(h.aqi)}`).join(', ')}`

  return (
    <div className="w-full flex flex-col mt-1 border border-slate-200 rounded-lg" aria-live="polite">
      <div className="w-full flex items-center justify-between px-2 pt-2 pb-1">
        <div role="tablist" aria-label="Chart type" className="flex gap-3">
          {onSwitch && type !== 'temp'
            ? <button role="tab" aria-selected="false" onClick={() => onSwitch('temp')} className={inactiveTabCls} aria-controls="chart-tabpanel"><TempIcon /> Temp</button>
            : <span role="tab" aria-selected="true" className={activeTabCls} aria-controls="chart-tabpanel"><TempIcon /> Temp</span>
          }
          {onSwitch && (
            type !== 'aqi'
              ? <button role="tab" aria-selected="false" onClick={() => onSwitch('aqi')} className={inactiveTabCls} aria-controls="chart-tabpanel"><AirIcon /> Air</button>
              : <span role="tab" aria-selected="true" className={activeTabCls} aria-controls="chart-tabpanel"><AirIcon /> Air</span>
          )}
        </div>
        <button
          onClick={onClose}
          aria-label="Close chart"
          className="text-slate-400 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
        >
          <CloseIcon />
        </button>
      </div>

      <div id="chart-tabpanel" role="tabpanel" aria-label={type === 'temp' ? 'Temperature chart' : 'Air quality chart'}>
        <p className="sr-only">{srSummary}</p>
        <svg
          viewBox={`-6 -10 ${CHART_W + 12} ${CHART_H + LABEL_H + 12}`}
          width="100%"
          style={{ display: 'block', marginBottom: '6px', cursor: 'pointer', touchAction: 'manipulation' }}
          aria-hidden="true"
        >
          {hours.map((h, i) => {
            const value = Math.round(type === 'temp' ? h.temp : h.aqi)
            const bh = scale(value)
            const x = i * (barW + BAR_GAP)
            const y = CHART_H - bh
            const highlight = worstHours.has(h.hour)
            const hovered = hoveredHour === h.hour
            const selected = selectedHour === h.hour
            const showValue = highlight || hovered || selected
            const label = formatHour(h.hour)
            const displayValue = type === 'temp' ? `${value}°` : String(value)
            const color = type === 'temp' ? '#38bdf8' : aqiStyle(value).bar
            return (
              <g
                key={h.hour}
                onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHoveredHour(h.hour) }}
                onPointerLeave={(e) => { if (e.pointerType === 'mouse') setHoveredHour(null) }}
                onClick={() => setSelectedHour(prev => prev === h.hour ? null : h.hour)}
              >
                {/* transparent hit area covering full column height for easy hover */}
                <rect x={x} y={0} width={barW} height={CHART_H} fill="transparent" />
                <rect
                  x={x} y={y} width={barW} height={bh}
                  fill={highlight ? color : (hovered || selected) ? '#cbd5e1' : dimColor}
                  rx="1"
                />
                {showValue && (
                  <text
                    x={x + barW / 2}
                    y={y - 2}
                    textAnchor="middle"
                    fontSize="7"
                    fontWeight="600"
                    fill={highlight ? color : '#94a3b8'}
                    fontFamily="sans-serif"
                  >
                    {displayValue}
                  </text>
                )}
                <text
                  x={x + barW / 2}
                  y={CHART_H + LABEL_H}
                  textAnchor="middle"
                  fontSize="8"
                  fill="#94a3b8"
                  fontFamily="sans-serif"
                >
                  {label}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}
