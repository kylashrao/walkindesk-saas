import { createContext, useContext, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

export const regions = {
  US: {
    name: 'USA', phone: '+1 (555) 234-5678', dial: '1',
    sms: 'Message frequency varies. Message and data rates may apply.',
  },
  UK: {
    name: 'UK', phone: '+44 7700 900123', dial: '44',
    sms: 'I consent to my mobile number being used for these updates only, without marketing.',
  },
  CA: {
    name: 'Canada', phone: '+1 (416) 555-0192', dial: '1',
    sms: 'I give express consent for these interview updates only. This excludes promotional texts.',
  },
  AU: {
    name: 'Australia', phone: '+61 412 345 678', dial: '61',
    sms: 'I consent to the use of my mobile number for interview updates only. No advertising.',
  },
  IN: {
    name: 'India', phone: '+91 98765 43210', dial: '91',
    sms: 'I voluntarily consent to the use of my mobile number for these service messages only, without promotions.',
  },
}

const RegionContext = createContext(null)
const storageKey = 'walkindesk_region'

export function validRegion(value) {
  const code = value?.trim().toUpperCase()
  return Object.hasOwn(regions, code) ? code : null
}

function initialRegion() {
  try {
    const saved = validRegion(localStorage.getItem(storageKey))
    if (saved) return saved
  } catch {
    // Storage may be disabled.
  }
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''
  if (['Asia/Kolkata', 'Asia/Calcutta'].includes(zone)) return 'IN'
  if (zone === 'Europe/London') return 'UK'
  if (zone.startsWith('Australia/')) return 'AU'
  if (/^America\/(Toronto|Vancouver|Edmonton|Halifax|Winnipeg|St_Johns|Regina)$/.test(zone)) return 'CA'
  const country = navigator.language.split('-').slice(1).at(-1)
  return country === 'GB' ? 'UK' : validRegion(country) ?? 'US'
}

export function RegionProvider({ children }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [preferred, setPreferred] = useState(initialRegion)
  const queryRegion = validRegion(new URLSearchParams(location.search).get('region'))
  const region = queryRegion ?? preferred

  useEffect(() => {
    if (location.pathname.startsWith('/apply/')) return
    setPreferred(region)
    try {
      localStorage.setItem(storageKey, region)
    } catch {
      // Keep the in-memory selection.
    }
  }, [region, location.pathname])

  function setRegion(value) {
    setPreferred(value)
    if (queryRegion) {
      const params = new URLSearchParams(location.search)
      params.set('region', value)
      navigate({ ...location, search: params.toString() }, { replace: true, state: location.state })
    }
  }

  return <RegionContext.Provider value={{ region, setRegion, queryRegion }}>{children}</RegionContext.Provider>
}

export function useRegion() {
  return useContext(RegionContext)
}

export function RegionSelect({ label = 'Region', all, ...props }) {
  return (
    <label>{label}
      <select {...props}>
        {all && <option value="">All regions</option>}
        {Object.entries(regions).map(([code, { name }]) => <option key={code} value={code}>{name}</option>)}
      </select>
    </label>
  )
}

export function siteLabel(region, location) {
  return [location, regions[region].name].filter(Boolean).join(' · ')
}

export function siteLocation(company, job, region) {
  return job?.location?.trim() || (region === company.region ? company.city : null)
}

// The three additional markets use the published USD price list.
export function currencyFor(region) {
  return region === 'IN' ? 'INR' : 'USD'
}

export function formatPrice(prices, region) {
  const currency = currencyFor(region)
  return new Intl.NumberFormat(region === 'IN' ? 'en-IN' : 'en-US', {
    style: 'currency', currency, maximumFractionDigits: 0,
  }).format(prices[currency])
}

// Reuse formatters across the queue. Calendar dates must never shift a day.
const dateFormats = new Map()

export function formatDate(value, region, timeZone) {
  const dayOnly = /^\d{4}-\d{2}-\d{2}$/.test(value)
  const locale = region === 'US' ? 'en-US' : 'en-GB'
  const key = [locale, dayOnly, timeZone].join('/')
  if (!dateFormats.has(key)) {
    dateFormats.set(key, new Intl.DateTimeFormat(locale, {
      year: 'numeric', month: '2-digit', day: '2-digit',
      timeZone: dayOnly ? 'UTC' : timeZone,
      ...(!dayOnly && { hour: '2-digit', minute: '2-digit' }),
    }))
  }
  return dateFormats.get(key).format(new Date(value))
}
