import { useState } from 'react'
import { geocode } from '../lib/api.js'

export default function LocationInput({ onLocation, initialValue = '', onCancel }) {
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

  return (
    <div className="flex flex-col items-center gap-2 w-full">
      <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full">
        <label htmlFor="location-input" className="sr-only">City or zip code</label>
        <input
          id="location-input"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="City or zip code"
          disabled={loading}
          autoFocus
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => e.key === 'Escape' && onCancel?.()}
          className="flex-1 bg-transparent text-slate-500 text-sm placeholder-slate-300 border-b border-slate-200 focus:outline-none focus:border-slate-400 py-1 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={loading || !query.trim()}
          aria-label="Update location"
          className="text-sky-400 hover:text-sky-500 disabled:opacity-30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
        >
          {loading ? <SpinnerIcon /> : <ArrowIcon />}
        </button>
      </form>
      {error && <p role="alert" className="text-red-400 text-xs text-center">{error}</p>}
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
