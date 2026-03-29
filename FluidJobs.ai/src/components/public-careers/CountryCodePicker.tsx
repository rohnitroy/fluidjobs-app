import React, { useState, useRef, useEffect, useCallback } from 'react'
import './CountryCodePicker.css'

export interface Country {
  code: string
  flag: string
  name: string
  iso: string
}

export const COUNTRY_CODES: Country[] = [
  { code: '+91',  flag: '🇮🇳', name: 'India',        iso: 'IN' },
  { code: '+1',   flag: '🇺🇸', name: 'USA / Canada', iso: 'US' },
  { code: '+44',  flag: '🇬🇧', name: 'United Kingdom', iso: 'GB' },
  { code: '+61',  flag: '🇦🇺', name: 'Australia',    iso: 'AU' },
  { code: '+971', flag: '🇦🇪', name: 'UAE',          iso: 'AE' },
  { code: '+65',  flag: '🇸🇬', name: 'Singapore',    iso: 'SG' },
  { code: '+60',  flag: '🇲🇾', name: 'Malaysia',     iso: 'MY' },
  { code: '+49',  flag: '🇩🇪', name: 'Germany',      iso: 'DE' },
  { code: '+33',  flag: '🇫🇷', name: 'France',       iso: 'FR' },
  { code: '+81',  flag: '🇯🇵', name: 'Japan',        iso: 'JP' },
  { code: '+86',  flag: '🇨🇳', name: 'China',        iso: 'CN' },
  { code: '+7',   flag: '🇷🇺', name: 'Russia',       iso: 'RU' },
  { code: '+55',  flag: '🇧🇷', name: 'Brazil',       iso: 'BR' },
  { code: '+27',  flag: '🇿🇦', name: 'South Africa', iso: 'ZA' },
  { code: '+92',  flag: '🇵🇰', name: 'Pakistan',     iso: 'PK' },
  { code: '+880', flag: '🇧🇩', name: 'Bangladesh',   iso: 'BD' },
  { code: '+94',  flag: '🇱🇰', name: 'Sri Lanka',    iso: 'LK' },
  { code: '+977', flag: '🇳🇵', name: 'Nepal',        iso: 'NP' },
]

interface CountryCodePickerProps {
  value: string
  onChange: (code: string) => void
  hasError?: boolean
}

const CountryCodePicker: React.FC<CountryCodePickerProps> = ({ value, onChange, hasError }) => {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const selected = COUNTRY_CODES.find(c => c.code === value) || COUNTRY_CODES[0]

  const filtered = search.trim()
    ? COUNTRY_CODES.filter(c =>
        c.name.toLowerCase().includes(search.toLowerCase()) ||
        c.code.includes(search) ||
        c.iso.toLowerCase().includes(search.toLowerCase())
      )
    : COUNTRY_CODES

  const handleOpen = () => {
    setOpen(true)
    setSearch('')
    setTimeout(() => searchRef.current?.focus(), 50)
  }

  const handleSelect = useCallback((code: string) => {
    onChange(code)
    setOpen(false)
    setSearch('')
  }, [onChange])

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
        setSearch('')
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); setSearch('') }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [])

  return (
    <div className={`ccp-root${hasError ? ' ccp-error' : ''}`} ref={containerRef}>
      {/* Trigger button */}
      <button
        type="button"
        className={`ccp-trigger${open ? ' ccp-trigger--open' : ''}`}
        onClick={open ? () => setOpen(false) : handleOpen}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Country code: ${selected.name} ${selected.code}`}
      >
        <span className="ccp-flag">{selected.flag}</span>
        <span className="ccp-code">{selected.code}</span>
        <svg
          className={`ccp-chevron${open ? ' ccp-chevron--up' : ''}`}
          width="12" height="12" viewBox="0 0 12 12" fill="none"
        >
          <path d="M2 4L6 8L10 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>

      {/* Dropdown panel */}
      {open && (
        <div className="ccp-dropdown" role="listbox">
          {/* Search */}
          <div className="ccp-search-wrap">
            <svg className="ccp-search-icon" width="14" height="14" viewBox="0 0 14 14" fill="none">
              <circle cx="6" cy="6" r="4.5" stroke="#9ca3af" strokeWidth="1.5"/>
              <path d="M9.5 9.5L12 12" stroke="#9ca3af" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
            <input
              ref={searchRef}
              className="ccp-search"
              type="text"
              placeholder="Search country..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Search country"
            />
            {search && (
              <button type="button" className="ccp-search-clear" onClick={() => setSearch('')} aria-label="Clear search">
                ×
              </button>
            )}
          </div>

          {/* List */}
          <ul className="ccp-list">
            {filtered.length === 0 ? (
              <li className="ccp-empty">No results for "{search}"</li>
            ) : (
              filtered.map(c => (
                <li
                  key={c.code + c.iso}
                  role="option"
                  aria-selected={c.code === value}
                  className={`ccp-item${c.code === value ? ' ccp-item--active' : ''}`}
                  onClick={() => handleSelect(c.code)}
                >
                  <span className="ccp-item-flag">{c.flag}</span>
                  <span className="ccp-item-name">{c.name}</span>
                  <span className="ccp-item-code">{c.code}</span>
                  {c.code === value && (
                    <svg className="ccp-item-check" width="14" height="14" viewBox="0 0 14 14" fill="none">
                      <path d="M2.5 7L5.5 10L11.5 4" stroke="#4169e1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  )}
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  )
}

export default CountryCodePicker
