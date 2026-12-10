import { useState } from 'react'

const sizes = {
  sm: 'size-9 text-sm',
  md: 'size-12 text-base',
  lg: 'size-20 text-2xl',
  xl: 'size-24 text-3xl',
}

function LogoContent({ logoUrl, companyName }) {
  const [failed, setFailed] = useState(false)

  if (logoUrl && !failed) {
    return <img className="size-full rounded-md bg-white object-contain p-1" src={logoUrl} alt="" onError={() => setFailed(true)} />
  }

  const words = companyName.trim().split(/\s+/)
  const initials = words.length > 1 ? [words[0], words.at(-1)].map((word) => [...word][0]).join('') : [...words[0]].slice(0, 2).join('')
  return initials.toLocaleUpperCase() || 'WI'
}

export default function CompanyLogo({ logoUrl, companyName, size = 'md', className = '' }) {
  const source = logoUrl?.trim()
  return (
    <span aria-hidden="true" className={`company-logo grid shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-300 bg-slate-100 font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 ${sizes[size]} ${className}`}>
      <LogoContent key={source} logoUrl={source} companyName={companyName} />
    </span>
  )
}
