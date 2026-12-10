import { createContext, useContext, useEffect, useState } from 'react'

const ThemeContext = createContext(null)
const storageKey = 'walkindesk_theme'
const systemPreference = '(prefers-color-scheme: dark)'

function savedTheme() {
  try {
    const value = localStorage.getItem(storageKey)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

function applyTheme(theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#020617' : '#f8fafc')
}

export function ThemeProvider({ children }) {
  const [preferredTheme, setPreferredTheme] = useState(savedTheme)
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(systemPreference).matches)
  const theme = preferredTheme ?? (systemDark ? 'dark' : 'light')

  useEffect(() => {
    const query = window.matchMedia(systemPreference)
    const onChange = () => setSystemDark(query.matches)
    const syncTabs = (event) => {
      if (event.key === storageKey || event.key === null) setPreferredTheme(savedTheme())
    }
    query.addEventListener('change', onChange)
    window.addEventListener('storage', syncTabs)
    onChange()
    return () => {
      query.removeEventListener('change', onChange)
      window.removeEventListener('storage', syncTabs)
    }
  }, [])

  useEffect(() => applyTheme(theme), [theme])

  function setTheme(value) {
    if (value !== 'light' && value !== 'dark') return
    applyTheme(value)
    setPreferredTheme(value)
    try {
      localStorage.setItem(storageKey, value)
    } catch {
      // The switch still works for this session when storage is unavailable.
    }
  }

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark') }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
