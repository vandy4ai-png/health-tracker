import { useState } from 'react'
import { useSessionRequest } from '../hooks/useSessionRequest.js'
import FormField from './FormField.jsx'

/**
 * A search box with its matches, for foods and activities. It sits inside a form,
 * so it has no form of its own. `url` is the API path the words are added to,
 * `describe` gives a match its text, and `onPick` gets the chosen match.
 */
export default function SearchPicker({
  label,
  name,
  url,
  listLabel,
  emptyText,
  describe,
  disabled,
  onPick,
}) {
  const request = useSessionRequest()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null)
  const [error, setError] = useState('')
  const [searching, setSearching] = useState(false)

  async function search() {
    if (searching) return
    const words = query.trim()
    setResults(null)
    setError('')
    if (words.length < 2) {
      setError('Enter at least 2 letters to search')
      return
    }
    setSearching(true)
    try {
      setResults(await request(`${url}?q=${encodeURIComponent(words)}`))
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSearching(false)
    }
  }

  async function pick(match) {
    setError('')
    try {
      await onPick(match)
      setResults(null)
      setQuery('')
    } catch (failure) {
      setError(failure.message)
    }
  }

  function handleKeyDown(event) {
    if (event.key !== 'Enter') return
    event.preventDefault() // Enter must search, not save the form.
    search()
  }

  return (
    <div className="search-picker field">
      <FormField
        label={label}
        name={name}
        type="search"
        maxLength={100}
        required={false}
        announce
        error={error}
        value={query}
        onKeyDown={handleKeyDown}
        onChange={(event) => {
          // The matches belong to the old words.
          setQuery(event.target.value)
          setResults(null)
          setError('')
        }}
      />
      <button type="button" className="secondary" disabled={searching} onClick={search}>
        {searching ? 'Searching…' : 'Search'}
      </button>
      {results?.length === 0 && (
        <p role="status">{emptyText}</p>
      )}
      {results?.length > 0 && (
        <ul className="entries" aria-label={listLabel}>
          {results.map((match, index) => (
            <li key={index}>
              <button
                type="button"
                className="secondary"
                disabled={disabled}
                onClick={() => pick(match)}
              >
                {describe(match)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
