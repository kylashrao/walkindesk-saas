import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { saveCompanyLogo } from '../lib/companyBranding'
import CompanyLogoPicker from './CompanyLogoPicker'
import Modal from './Modal'

export default function CompanyBranding({ company, onClose }) {
  const { updateCompanyBranding } = useAuth()
  const [file, setFile] = useState(null)
  const [pickerVersion, setPickerVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function save(nextFile) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { branding, warning } = await saveCompanyLogo(company, nextFile)
      updateCompanyBranding(company.id, branding)
      setFile(null)
      setPickerVersion((value) => value + 1)
      setNotice(warning || (nextFile ? 'Company logo saved.' : 'Company logo removed.'))
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  const form = (
    <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); if (file && !busy) void save(file) }}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        <CompanyLogoPicker key={pickerVersion} companyName={company.name} logoUrl={company.logo_url} file={file} onChange={setFile} />
        <div className="flex flex-wrap items-center gap-4">
          <button className="primary-button" disabled={!file}>{busy ? 'Saving…' : 'Save logo'}</button>
          {(company.logo_url || company.logo_path) && (
            <button type="button" className="underline underline-offset-4" onClick={() => save(null)}>Remove logo</button>
          )}
        </div>
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      <p className="text-sm empty:hidden" role="status">{notice}</p>
    </form>
  )

  return onClose ? (
    <Modal title="Company branding" onClose={() => { if (!busy) onClose() }}>{form}</Modal>
  ) : (
    <section className="form-panel grid gap-4">
      <h2 className="text-xl font-semibold">Company branding</h2>
      {form}
    </section>
  )
}
