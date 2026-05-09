import { useState } from 'react'
import { geocode } from '../lib/api.js'

export default function LocationInput({ onLocation, compact = false, initialValue = '', onCancel }) {
  const [query, setQuery] = useState(initialValue)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    const trimmed = query.trim()
    if (!trimmed) return
    setLoading(true)
    setError(null)
    try {
      const location = await geocode(trimmed)
      onLocation(location)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  if (compact) {
    return (
      <div className="flex flex-col items-center gap-2 w-full max-w-xs">
        <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full">
          <label htmlFor="location-edit" className="sr-only">City or zip code</label>
          <input
            id="location-edit"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="City or zip code"
            disabled={loading}
            autoFocus
            onKeyDown={(e) => e.key === 'Escape' && onCancel?.()}
            className="flex-1 bg-transparent text-slate-500 text-sm placeholder-slate-300 border-b border-slate-200 focus:outline-none focus:border-slate-400 py-1 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            aria-label="Update location"
            className="text-slate-300 hover:text-slate-500 disabled:opacity-30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
          >
            {loading ? <SpinnerIcon /> : <ArrowIcon />}
          </button>
        </form>
        {error && <p role="alert" className="text-red-400 text-xs text-center">{error}</p>}
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center gap-6 w-full max-w-xs">
      <div className="text-center">
        <h1 className="text-2xl font-semibold text-slate-700 tracking-tight">Windon't</h1>
        <p className="text-slate-400 text-sm mt-1">Windo or Windon't?</p>
      </div>

      <form onSubmit={handleSubmit} className="w-full flex flex-col gap-3">
        <label htmlFor="location-search" className="sr-only">City or zip code</label>
        <input
          id="location-search"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Enter city or zip code"
          disabled={loading}
          className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-slate-700 placeholder-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-sky-300 disabled:opacity-50"
          autoFocus
        />
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="w-full py-3 rounded-xl bg-sky-400 text-white font-medium text-base hover:bg-sky-500 active:bg-sky-600 disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
        >
          {loading ? 'Looking up…' : 'Check my windows'}
        </button>
      </form>

      {error && (
        <p role="alert" className="text-red-400 text-sm text-center">{error}</p>
      )}
    </div>
  )
}

function ArrowIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path fillRule="evenodd" clipRule="evenodd" d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z" />
    </svg>
  )
}

function SpinnerIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" xmlns="http://www.w3.org/2000/svg" className="animate-spin">
      <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
      <path d="M12 2a10 10 0 0110 10" />
    </svg>
  )
}
