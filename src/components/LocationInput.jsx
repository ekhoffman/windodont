import { useState, useEffect, useRef } from 'react'
import { geocode, fetchSuggestions } from '../lib/api.js'

function filterSuggestions(results, query) {
  const firstWord = query.split(/[,\s]/)[0]
  const filtered = /^[a-zA-Z]/.test(firstWord)
    ? results.filter(s => s.rawName.toLowerCase().startsWith(firstWord.toLowerCase()))
    : results
  return filtered.filter((s, i, arr) => arr.findIndex(x => x.name === s.name) === i)
}

export default function LocationInput({ onLocation, initialValue = '', onCancel }) {
  const [query, setQuery] = useState(initialValue)
  const [suggestions, setSuggestions] = useState([])
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const inputRef = useRef(null)

  useEffect(() => {
    if (window.innerWidth >= 640) return
    const t = setTimeout(() => {
      inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 350)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setSuggestions([])
      return
    }
    const t = setTimeout(async () => {
      const results = await fetchSuggestions(trimmed)
      setSuggestions(filterSuggestions(results, trimmed))
      setHighlightedIndex(-1)
    }, 300)
    return () => clearTimeout(t)
  }, [query])

  function selectSuggestion(s) {
    setSuggestions([])
    setHighlightedIndex(-1)
    onLocation(s)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const highlighted = suggestions[highlightedIndex] ?? suggestions[0]
    if (highlighted) {
      selectSuggestion(highlighted)
      return
    }
    const trimmed = query.trim()
    if (!trimmed) return
    setLoading(true)
    setError(null)
    setSuggestions([])
    try {
      const [cityPart, ...rest] = trimmed.split(',')
      const searchCity = cityPart.trim()
      const typedState = rest.length ? rest.join(',').trim().toUpperCase() : null
      const results = await fetchSuggestions(searchCity)
      const unique = filterSuggestions(results, searchCity)
      const best = (typedState && unique.find(s => s.name.toUpperCase().endsWith(`, ${typedState}`)))
        ?? unique[0]
      if (best) {
        selectSuggestion(best)
      } else {
        onLocation(await geocode(searchCity))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape') {
      if (suggestions.length > 0) {
        setSuggestions([])
      } else {
        onCancel?.()
      }
      return
    }
    if (suggestions.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIndex(i => Math.min(i + 1, suggestions.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIndex(i => Math.max(i - 1, -1))
    }
  }

  return (
    <div className="flex flex-col items-center gap-2 w-full">
      <label htmlFor="location-input" className="font-display text-2xl text-slate-400 text-center">{onCancel ? 'Edit your location below.' : 'Enter your location below.'}</label>
      <div className="relative w-full">
        <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full">
          <input
            ref={inputRef}
            id="location-input"
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={suggestions.length > 0}
            aria-activedescendant={highlightedIndex >= 0 ? `suggestion-${highlightedIndex}` : undefined}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setError(null) }}
            placeholder="City, State or zip code"
            disabled={loading}
            autoFocus
            onFocus={(e) => e.target.select()}
            onKeyDown={handleKeyDown}
            className="flex-1 bg-transparent text-slate-500 text-[16px] placeholder-slate-300 border-b border-slate-200 focus:outline-none focus:border-slate-400 py-1 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            aria-label="Search location"
            className="text-sky-400 hover:text-sky-500 disabled:opacity-30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
          >
            {loading ? <SpinnerIcon /> : <ArrowIcon />}
          </button>
        </form>

        {suggestions.length > 0 && (
          <ul
            role="listbox"
            aria-label="Location suggestions"
            className="absolute left-0 right-0 top-full mt-1 z-10 bg-white border border-slate-200 rounded-lg shadow-md overflow-hidden"
          >
            {suggestions.map((s, i) => (
              <li
                key={`${s.latitude},${s.longitude}`}
                id={`suggestion-${i}`}
                role="option"
                aria-selected={i === highlightedIndex}
                onMouseDown={(e) => { e.preventDefault(); selectSuggestion(s) }}
                className={`px-3 py-2 text-sm cursor-pointer ${
                  i === highlightedIndex
                    ? 'bg-sky-50 text-sky-600'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {s.name}
              </li>
            ))}
          </ul>
        )}
      </div>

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
