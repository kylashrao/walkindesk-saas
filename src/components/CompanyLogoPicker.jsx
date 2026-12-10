import { useEffect, useId, useState } from 'react'
import CompanyLogo from './CompanyLogo'
import { logoAccept, validateLogo } from '../lib/companyBranding'

export default function CompanyLogoPicker({ companyName, logoUrl, file, onChange, optional = false }) {
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)
  const helpId = useId()
  const errorId = useId()

  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    setPreview({ file, url })
    return () => URL.revokeObjectURL(url)
  }, [file])

  function selectFile(event) {
    const input = event.currentTarget
    const selected = input.files[0] ?? null
    const invalid = selected ? validateLogo(selected) : ''
    if (invalid) input.value = ''
    setError(invalid)
    onChange(invalid ? null : selected)
  }

  return (
    <div className="flex items-start gap-3">
      <CompanyLogo logoUrl={file && preview?.file === file ? preview.url : logoUrl} companyName={companyName} />
      <div className="min-w-0 flex-1">
        <label className="block">Company logo{optional && ' (optional)'}
          <input type="file" accept={logoAccept} onChange={selectFile}
            aria-describedby={error ? `${helpId} ${errorId}` : helpId} aria-invalid={Boolean(error)} />
        </label>
        <p id={helpId} className="mt-1 text-sm text-slate-600 dark:text-slate-300">PNG, JPG, WebP, or SVG, up to 2 MB.</p>
        {error && <p id={errorId} className="form-error mt-1" role="alert">{error}</p>}
      </div>
    </div>
  )
}
