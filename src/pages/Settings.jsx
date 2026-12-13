import { RegionSelect, siteLabel } from '../context/RegionContext'
import ScreeningEditor, { prepareQuestions, ScreeningFields } from '../components/ScreeningEditor'
import { hasPremium } from '../components/PricingSection'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import CompanyBranding from '../components/CompanyBranding'
import ThemeToggle from '../components/ThemeToggle'
import QrStandeeCard from '../components/qr/QrStandeeCard'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { slugPattern, toSlug } from '../lib/toSlug'

const jobColumns = 'id, title, slug, department, location, region, is_active, custom_questions'

function SiteEditor({ job, company, busy, onSave }) {
  const [status, setStatus] = useState('')
  async function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const changes = { region: fields.get('region') }
    if (job) changes.location = fields.get('location').trim() || null
    setStatus('Saving…')
    const saved = await onSave(changes)
    setStatus(saved ? 'Saved.' : 'Could not save. Please try again.')
  }

  return (
    <form className="w-full" onSubmit={submit} onChange={() => setStatus('')}>
      <fieldset className="grid gap-3 sm:grid-cols-2" disabled={busy}>
        {job && <label>Location<input name="location" defaultValue={job.location ?? ''} /></label>}
        <RegionSelect label={job ? 'Region' : 'Default company region'} name="region"
          defaultValue={job?.region ?? company.region} />
        <button className="primary-button self-end justify-self-start" type="submit">
          {job ? 'Save location and region' : 'Save default region'}
        </button>
        <p className="self-center text-sm empty:hidden" role="status">{status}</p>
      </fieldset>
    </form>
  )
}

function CompanySettings({ company }) {
  const { updateCompany } = useAuth()
  const [newRegion, setNewRegion] = useState(null)
  const [jobs, setJobs] = useState(null)
  const [newQuestions, setNewQuestions] = useState([])
  const [questionError, setQuestionError] = useState('')
  const canScreen = hasPremium(company)
  const [title, setTitle] = useState('')
  const [customSlug, setCustomSlug] = useState(null)
  const [selectedJobId, setSelectedJobId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const slug = customSlug ?? toSlug(title)
  const activeJobs = jobs?.filter((job) => job.is_active) ?? []
  const selectedJob = activeJobs.find((job) => job.id === selectedJobId)

  useEffect(() => {
    const controller = new AbortController()

    async function loadJobs() {
      try {
        const { data, error } = await supabase.from('job_openings')
          .select(jobColumns).eq('company_id', company.id)
          .order('created_at', { ascending: false }).order('id')
          .abortSignal(controller.signal)
        if (error) throw error
        if (!controller.signal.aborted) setJobs(data)
      } catch (error) {
        if (!controller.signal.aborted) setError(error.message)
      }
    }

    void loadJobs()
    return () => controller.abort()
  }, [company.id])

  async function saveJob(query, updateJobs) {
    setBusy(true)
    setError('')
    try {
      const { data, error } = await query.select(jobColumns).single()
      if (error?.code === '23505') throw new Error('This company already has a job with that URL slug.')
      if (error) throw error
      setJobs((current) => updateJobs(current, data))
      return data
    } catch (error) {
      setError(error.message)
      return null
    } finally {
      setBusy(false)
    }
  }

  async function saveRegion(changes) {
    setBusy(true)
    try {
      const { data, error } = await supabase.from('companies').update(changes)
        .eq('id', company.id).select('region').single()
      if (error) return false
      updateCompany(company.id, data)
      return true
    } finally {
      setBusy(false)
    }
  }

  async function createJob(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    if (!title.trim()) {
      setError('Enter a job title.')
      return
    }

    const { questions, error } = prepareQuestions(canScreen ? newQuestions : [])
    if (error) return setQuestionError(error)

    const job = await saveJob(supabase.from('job_openings').insert({
      company_id: company.id,
      title: title.trim(),
      custom_questions: questions,
      region: newRegion ?? company.region,
      slug,
      department: fields.get('department').trim() || null,
      location: fields.get('location').trim() || null,
    }), (jobs, created) => [created, ...jobs])

    if (job) {
      form.reset()
      setNewRegion(null)
      setNewQuestions([])
      setQuestionError('')
      setTitle('')
      setCustomSlug(null)
    }
  }

  function updateJob(job, changes) {
    return saveJob(supabase.from('job_openings')
      .update(changes)
      .eq('company_id', company.id).eq('id', job.id),
    (jobs, updated) => jobs.map((item) => item.id === updated.id ? updated : item))
  }

  async function toggleJob(job) {
    const updated = await updateJob(job, { is_active: !job.is_active })
    if (updated && !updated.is_active) {
      setSelectedJobId((current) => current === updated.id ? '' : current)
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 print:max-w-none print:p-0">
      <header className="mb-8 print:hidden">
        <div className="flex items-center justify-between gap-3">
          <Link className="underline underline-offset-4" to="/dashboard">Dashboard</Link>
          <Link className="underline" to="/#pricing">Pricing</Link>
          <ThemeToggle />
        </div>
        <h1 className="mt-3 text-3xl font-bold">Settings</h1>
        <p className="mt-1">{company.name}</p>
      </header>
      <div className="grid items-start gap-8 lg:grid-cols-2 print:block">
        <div className="grid min-w-0 gap-6 print:hidden">
          <CompanyBranding company={company} />
          <section className="form-panel">
            <SiteEditor company={company} busy={busy} onSave={saveRegion} />
            <p className="mt-2 text-sm">Applies to new openings and general walk-ins. Existing openings keep their region.</p>
          </section>
          <section className="form-panel">
            <h2 className="text-xl font-semibold">Create job opening</h2>
            <form className="mt-4" onSubmit={createJob}>
              <fieldset className="grid gap-4" disabled={!jobs || busy}>
                <label>Job title<input value={title} onChange={(event) => setTitle(event.target.value)} required /></label>
                <label>URL slug
                  <input value={slug} onChange={(event) => setCustomSlug(event.target.value)}
                    pattern={slugPattern} title="Use lowercase letters, numbers, and single hyphens." required />
                </label>
                <label>Department<input name="department" /></label>
                <label>Location<input name="location" /></label>
                <RegionSelect value={newRegion ?? company.region} onChange={(event) => setNewRegion(event.target.value)} />
                {canScreen ? (
                  <ScreeningFields items={newQuestions} setItems={(next) => {
                    setQuestionError('')
                    setNewQuestions(next)
                  }} />
                ) : <Link className="underline" to="/#pricing">Start a trial to add pre-screening questions</Link>}
                {questionError && <p className="form-error" role="alert">{questionError}</p>}
                <button className="primary-button">Create job opening</button>
              </fieldset>
            </form>
          </section>
          <section className="form-panel">
            <h2 className="text-xl font-semibold">Job openings</h2>
            {error && <p className="form-error mt-3" role="alert">{error}</p>}
            {!jobs && !error && <p className="mt-3" role="status">Loading job openings…</p>}
            {jobs?.length === 0 && <p className="mt-3">No job openings yet.</p>}
            <ul className="mt-3 divide-y divide-slate-300 dark:divide-slate-600">
              {jobs?.map((job) => (
                <li key={job.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 break-words">
                    <p className="font-semibold">{job.title}</p>
                    <p className="text-sm">{[job.is_active ? 'Active' : 'Inactive', job.department, siteLabel(job.region, job.location)].filter(Boolean).join(' · ')}</p>
                  </div>
                  <button type="button" className="underline underline-offset-4" disabled={busy}
                    aria-label={`${job.is_active ? 'Deactivate' : 'Activate'} ${job.title}`}
                    onClick={() => toggleJob(job)}>
                    {job.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                  <SiteEditor job={job} busy={busy} onSave={(changes) => updateJob(job, changes)} />
                  {canScreen ? (
                    <ScreeningEditor job={job} busy={busy}
                      onSave={(questions) => updateJob(job, { custom_questions: questions })} />
                  ) : (
                    <Link className="w-full text-sm underline" to="/#pricing">Start a trial to edit pre-screening questions</Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>
        <div className="min-w-0">
          <label className="mb-5 block print:hidden">QR standee
            <select value={selectedJob?.id ?? ''} onChange={(event) => setSelectedJobId(event.target.value)}>
              <option value="">General Walk-In</option>
              {activeJobs.map((job) => <option key={job.id} value={job.id}>{job.title} · {siteLabel(job.region, job.location)}</option>)}
            </select>
          </label>
          <QrStandeeCard company={company} job={selectedJob} />
        </div>
      </div>
    </main>
  )
}

export default function Settings() {
  const { company } = useAuth()
  return <CompanySettings key={company.id} company={company} />
}
