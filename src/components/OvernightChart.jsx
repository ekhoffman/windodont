const HOUR_LABEL = {
  22: '10p', 23: '11p',
  0: '12a', 1: '1a', 2: '2a', 3: '3a', 4: '4a', 5: '5a', 6: '6a',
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

export default function OvernightChart({ type, hours, onSwitch, onClose }) {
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

  const sorted = [...hours].sort((a, b) =>
    type === 'temp' ? a.temp - b.temp : b.aqi - a.aqi
  )
  const worstHours = new Set(sorted.slice(0, 4).map(h => h.hour))

  const dimColor = '#e2e8f0'
  function barColor(value) {
    if (type === 'temp') return '#38bdf8'
    if (value <= 50)  return '#22c55e'
    if (value <= 100) return '#eab308'
    if (value <= 150) return '#f97316'
    return '#ef4444'
  }

  function aqiTabCls(value) {
    if (value <= 50)  return 'text-green-500 border-green-400'
    if (value <= 100) return 'text-yellow-500 border-yellow-400'
    if (value <= 150) return 'text-orange-500 border-orange-400'
    return 'text-red-500 border-red-400'
  }

  const top4 = sorted.slice(0, Math.min(4, sorted.length))
  const avgTop4AQI = type === 'aqi'
    ? top4.reduce((sum, h) => sum + h.aqi, 0) / top4.length
    : 0

  const activeTabCls = type === 'temp'
    ? 'flex items-center gap-1 text-xs font-medium border-b-2 pb-0.5 text-sky-500 border-sky-400'
    : `flex items-center gap-1 text-xs font-medium border-b-2 pb-0.5 ${aqiTabCls(avgTop4AQI)}`
  const inactiveTabCls = 'flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded'

  const srSummary = type === 'temp'
    ? `4 coldest overnight hours: ${top4.map(h => `${HOUR_LABEL[h.hour] ?? h.hour} ${Math.round(h.temp)}°`).join(', ')}`
    : `4 worst overnight hours: ${top4.map(h => `${HOUR_LABEL[h.hour] ?? h.hour} AQI ${Math.round(h.aqi)}`).join(', ')}`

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
          className="text-slate-400 hover:text-slate-600 transition-colors text-base leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
        >
          ×
        </button>
      </div>

      <div id="chart-tabpanel" role="tabpanel" aria-label={type === 'temp' ? 'Temperature chart' : 'Air quality chart'}>
        <p className="sr-only">{srSummary}</p>
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H + LABEL_H + 2}`}
          width="100%"
          style={{ display: 'block', marginBottom: '6px' }}
          aria-hidden="true"
        >
          {hours.map((h, i) => {
            const value = type === 'temp' ? h.temp : h.aqi
            const bh = scale(value)
            const x = i * (barW + BAR_GAP)
            const y = CHART_H - bh
            const highlight = worstHours.has(h.hour)
            const label = HOUR_LABEL[h.hour] ?? String(h.hour)

            const displayValue = type === 'temp'
              ? `${Math.round(value)}°`
              : String(Math.round(value))

            const color = barColor(value)
            return (
              <g key={h.hour}>
                <rect
                  x={x} y={y} width={barW} height={bh}
                  fill={highlight ? color : dimColor}
                  rx="1"
                />
                {highlight && (
                  <text
                    x={x + barW / 2}
                    y={y - 2}
                    textAnchor="middle"
                    fontSize="7"
                    fontWeight="600"
                    fill={color}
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
