// state: 'idle' | 'yes' | 'no'
export default function WindowIllustration({ state = 'idle' }) {
  return (
    <div aria-hidden="true" className="relative flex-shrink-0" style={{ width: 200, height: 220 }}>
      {[['idle', IdleWindow], ['yes', OpenWindow], ['no', ClosedWindow]].map(([s, Cmp]) => (
        <div
          key={s}
          className={`absolute inset-0 flex items-center justify-center transition-opacity duration-500 ${state === s ? 'opacity-100' : 'opacity-0'}`}
        >
          <Cmp />
        </div>
      ))}
    </div>
  )
}

function IdleWindow() {
  return (
    <svg viewBox="0 0 200 220" width="200" height="220" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Frame */}
      <rect x="20" y="20" width="160" height="180" rx="6" stroke="#94a3b8" strokeWidth="8" fill="#f8fafc" />
      {/* Cross divider */}
      <line x1="100" y1="20" x2="100" y2="200" stroke="#94a3b8" strokeWidth="4" />
      <line x1="20" y1="110" x2="180" y2="110" stroke="#94a3b8" strokeWidth="4" />
      {/* Question mark */}
      <text x="100" y="125" textAnchor="middle" fontSize="52" fill="#94a3b8" fontFamily="sans-serif" fontWeight="bold">?</text>
    </svg>
  )
}

function OpenWindow() {
  return (
    <svg viewBox="0 0 200 220" width="200" height="220" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Sky background showing through */}
      <rect x="20" y="20" width="160" height="180" rx="6" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="8" />
      {/* Left pane — swung open to the left */}
      <rect x="5" y="25" width="70" height="170" rx="4" fill="#bae6fd" stroke="#38bdf8" strokeWidth="4" />
      {/* Right pane — swung open to the right */}
      <rect x="125" y="25" width="70" height="170" rx="4" fill="#bae6fd" stroke="#38bdf8" strokeWidth="4" />
      {/* Breeze lines */}
      <line x1="80" y1="90" x2="120" y2="90" stroke="#7dd3fc" strokeWidth="3" strokeLinecap="round" />
      <line x1="75" y1="110" x2="125" y2="110" stroke="#7dd3fc" strokeWidth="3" strokeLinecap="round" />
      <line x1="82" y1="130" x2="118" y2="130" stroke="#7dd3fc" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

function ClosedWindow() {
  return (
    <svg viewBox="0 0 200 220" width="200" height="220" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Frame */}
      <rect x="20" y="20" width="160" height="180" rx="6" stroke="#64748b" strokeWidth="8" fill="#f1f5f9" />
      {/* Cross divider */}
      <line x1="100" y1="20" x2="100" y2="200" stroke="#64748b" strokeWidth="4" />
      <line x1="20" y1="110" x2="180" y2="110" stroke="#64748b" strokeWidth="4" />
      {/* Lock / latch in the center */}
      <circle cx="100" cy="110" r="8" fill="#64748b" />
    </svg>
  )
}
