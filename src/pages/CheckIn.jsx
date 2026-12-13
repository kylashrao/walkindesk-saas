import { formatDate, regions, RegionSelect, siteLabel, siteLocation, useRegion } from '../context/RegionContext'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import CompanyLogo from '../components/CompanyLogo'
import ThemeToggle from '../components/ThemeToggle'
import { publicSupabase } from '../lib/supabase'
import { maxResumeSize, parseResume } from '../utils/resumeParser'

const companyColumns = 'id, name, slug, logo_url, city, region, is_active'
const jobColumns = 'id, title, slug, department, location, region, is_active, custom_questions'
const resumeTypes = {
  pdf: 'application/pdf',
  txt: 'text/plain',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

function resumeExtension(file) {
  return /\.(pdf|docx?|txt)$/i.exec(file.name)?.[1].toLowerCase()
}

function TokenConfirmation({ company, confirmation }) {
  const heading = useRef(null)
  const [copyFeedback, setCopyFeedback] = useState('')
  useEffect(() => heading.current?.focus(), [])

  async function copyToken() {
    try {
      await navigator.clipboard.writeText(confirmation.token)
      setCopyFeedback('Token copied.')
    } catch {
      setCopyFeedback('Could not copy the token. Press and hold the number to select it.')
    }
  }

  return (
    <section className="form-panel mx-auto max-w-md text-center">
      <CompanyLogo logoUrl={company.logo_url} companyName={company.name} size="lg" className="mx-auto" />
      <p className="mt-3 font-semibold">{company.name}</p>
      <h1 ref={heading} tabIndex={-1} className="mt-1 text-2xl font-bold">Walk-In Pass</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">You’re checked in. Show this screen at the interview desk.</p>
      <div className="mt-5 rounded-xl bg-blue-50 p-4 text-blue-950 dark:bg-blue-950 dark:text-blue-100">
        <p className="text-sm font-semibold">Walk-in token</p>
        <p className="mt-1 select-all break-words font-mono text-[clamp(1.5rem,7vw,2.5rem)] font-bold tracking-tight">{confirmation.token}</p>
      </div>
      <button type="button" className="primary-button mt-4 min-h-11" onClick={copyToken}>Copy token</button>
      <p className="mt-2 text-sm empty:hidden" role="status">{copyFeedback}</p>
      <dl className="mt-5 grid gap-2 text-sm text-slate-600 dark:text-slate-300">
        <div><dt className="inline font-semibold">Location </dt><dd className="inline">{confirmation.site}</dd></div>
        <div><dt className="inline font-semibold">Applied for </dt><dd className="inline">{confirmation.role}</dd></div>
        <div>
          <dt className="inline font-semibold">Arrival time </dt>
          <dd className="inline"><time dateTime={confirmation.arrival}>{formatDate(confirmation.arrival, confirmation.region)}</time></dd>
        </div>
      </dl>
    </section>
  )
}

function ApplicationForm({ company, jobs, jobSlug }) {
  const initialJob = jobs.find((job) => job.slug === jobSlug)
  const [jobId, setJobId] = useState(initialJob?.id ?? '')
  const job = jobs.find((item) => item.id === jobId)
  const { queryRegion } = useRegion()
  const [selectedRegion, setSelectedRegion] = useState(null)
  const region = job?.region ?? selectedRegion ?? queryRegion ?? company.region
  const site = siteLabel(region, siteLocation(company, job, region))
  const orderedJobs = [...jobs].sort((a, b) => Number(b.region === region) - Number(a.region === region))
  const questions = job?.custom_questions ?? []
  const [confirmation, setConfirmation] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [parseNotice, setParseNotice] = useState('')
  const selection = useRef(0)
  const preview = useRef('')
  const autoFilled = useRef(new Map())
  const editedDuringParse = useRef(new Set())
  const submitting = useRef(false)
  const uploadedResume = useRef(null)

  useEffect(() => () => { selection.current += 1 }, [])

  async function selectResume(event) {
    const input = event.currentTarget
    const form = input.form
    const file = input.files[0]
    const current = ++selection.current
    uploadedResume.current = null
    preview.current = ''
    setParseNotice('')
    setParsing(false)
    for (const [name, value] of autoFilled.current) {
      const field = form.elements.namedItem(name)
      if (field.value === value) field.value = ''
    }
    autoFilled.current.clear()
    editedDuringParse.current.clear()
    if (!file) return
    if (!file.size || file.size > maxResumeSize || !Object.hasOwn(resumeTypes, resumeExtension(file))) {
      input.value = ''
      setParseNotice('Choose a PDF, DOC, DOCX, or TXT resume between 1 byte and 5 MB.')
      return
    }
    if (resumeExtension(file) === 'doc') {
      setParseNotice('DOC resume attached. Enter your details below.')
      return
    }

    setParsing(true)
    try {
      const parsed = await parseResume(file)
      if (selection.current !== current) return
      preview.current = parsed.rawTextPreview
      const values = {
        full_name: parsed.fullName, phone: parsed.phone, email: parsed.email,
        total_experience_yrs: parsed.experienceYears, skills: parsed.skills,
      }
      for (const [name, value] of Object.entries(values)) {
        const field = form.elements.namedItem(name)
        if (!field.value.trim() && !editedDuringParse.current.has(name) && value != null && value !== '') {
          field.value = value
          autoFilled.current.set(name, field.value)
        }
      }
      setParseNotice(autoFilled.current.size ? 'Review the details filled in from your resume.' : 'Resume attached. Review or enter your details.')
    } catch {
      if (selection.current === current) setParseNotice('We couldn’t read this resume. You can still attach it and enter your details manually.')
    } finally {
      if (selection.current === current) setParsing(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (submitting.current || parsing) return
    const fields = new FormData(event.currentTarget)
    const fullName = fields.get('full_name').trim()
    const phone = fields.get('phone').trim()
    const email = fields.get('email').trim().toLowerCase()
    const consent = fields.has('consent_accepted')
    const resume = fields.get('resume')
    const extension = resumeExtension(resume)

    setError('')
    if (!fullName || !/\d/.test(phone) || !email || !consent) {
      setError('Enter your name, phone, and email, and confirm your consent.')
      return
    }
    if (resume.name && (!Object.hasOwn(resumeTypes, extension) || resume.size > maxResumeSize || resume.size === 0)) {
      setError('Choose a PDF, DOC, DOCX, or TXT resume between 1 byte and 5 MB.')
      return
    }

    submitting.current = true
    setBusy(true)

    try {
      if (resume.name && !uploadedResume.current) {
        const safeFileName = resume.name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(-150)
        const path = `walkins/${company.id}/${crypto.randomUUID()}-${safeFileName}`
        const { error } = await publicSupabase.storage.from('resumes')
          .upload(path, resume, { contentType: resumeTypes[extension] })
        if (error) throw new Error('Could not upload your resume. Try again or remove the file to continue.')
        uploadedResume.current = path
      }

      const number = (field) => fields.get(field) === '' ? null : Number(fields.get(field))
      const arrival = new Date().toISOString()
      const candidate = {
        company_id: company.id,
        region,
        job_opening_id: jobId || null,
        full_name: fullName,
        phone,
        email,
        total_experience_yrs: number('total_experience_yrs'),
        current_ctc: number('current_ctc'),
        expected_ctc: number('expected_ctc'),
        notice_period_days: number('notice_period_days'),
        skills: fields.get('skills').split(',').map((skill) => skill.trim()).filter(Boolean),
        resume_path: resume.name ? uploadedResume.current : null,
        ...(preview.current && { resume_text_preview: preview.current }),
        consent_accepted: consent,
        sms_consent: fields.has('sms_consent'),
        screening_answers: Object.fromEntries(questions.map(({ label, type }, index) => {
          const value = fields.get('answer-' + index)
          return [label, type === 'boolean' && value ? value === 'Yes' : value]
        })),
      }

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const { data: token, error } = await publicSupabase.rpc('public_check_in', {
          p_company_slug: company.slug, p_job_slug: job?.slug ?? null, p_candidate: candidate,
        })
        if (!error) {
          setConfirmation({
            token,
            arrival,
            site,
            region,
            role: job?.title ?? 'General Walk-In',
          })
          return
        }
        if (error.code === '23505' && /candidates_daily_(email|phone)_key/.test(error.message)) {
          throw new Error('You may already be checked in today. Ask the hiring team for help finding your token.')
        }
        if (error.code !== '23505' || !error.message.includes('candidates_token_code_key')) {
          throw new Error('Could not check you in. Try again or ask the hiring team for help.')
        }
      }
      throw new Error('Could not assign a token. Please try again.')
    } catch (error) {
      setError(error.message)
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  if (confirmation) return <TokenConfirmation company={company} confirmation={confirmation} />

  return (
    <section className="form-panel">
      <header className="mb-6 flex items-center gap-4">
        <CompanyLogo logoUrl={company.logo_url} companyName={company.name} />
        <div>
          <p className="font-semibold">{company.name} · {site}</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Walk-in check-in</h1>
        </div>
      </header>
      {jobSlug && !initialJob && (
        <p className="mb-5" role="status">This opening is no longer available. You can still check in for a general walk-in{jobs.length > 0 && ' or choose an available role'}.</p>
      )}
      <form onSubmit={submit} onInput={(event) => {
        const { name } = event.target
        if (name === 'resume') return
        autoFilled.current.delete(name)
        if (parsing) editedDuringParse.current.add(name)
      }}>
        <fieldset disabled={busy} className="grid min-w-0 gap-4">
          <RegionSelect value={region} onChange={(event) => {
            setSelectedRegion(event.target.value)
            setJobId('')
          }} />
          {jobs.length > 0 && (
            <label>Job opening
              <select name="job_opening_id" value={jobId} onChange={(event) => {
                setSelectedRegion(region)
                setJobId(event.target.value)
              }}>
                <option value="">General Walk-In</option>
                {orderedJobs.map((job) => <option key={job.id} value={job.id}>{job.title} · {siteLabel(job.region, job.location)}</option>)}
              </select>
            </label>
          )}
          <label>Full name<input name="full_name" autoComplete="name" required /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>Phone<input name="phone" placeholder={regions[region].phone} type="tel" autoComplete="tel" required /></label>
            <label>Email<input name="email" type="email" autoComplete="email" required /></label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>Total experience (years)<input name="total_experience_yrs" type="number" min="0" step="any" inputMode="decimal" /></label>
            <label>Notice period (days)<input name="notice_period_days" type="number" min="0" step="1" inputMode="numeric" /></label>
            <label>Current CTC<input name="current_ctc" type="number" min="0" step="any" inputMode="decimal" /></label>
            <label>Expected CTC<input name="expected_ctc" type="number" min="0" step="any" inputMode="decimal" /></label>
          </div>
          {questions.map(({ label, type, options }, index) => (
            <label key={jobId + label}>{label}
              {type === 'short-text' ? <input name={'answer-' + index} maxLength={250} /> : (
                <select name={'answer-' + index}>
                  <option value="">Choose an answer</option>
                  {(type === 'boolean' ? ['Yes', 'No'] : options).map((option) =>
                    <option key={option}>{option}</option>)}
                </select>
              )}
            </label>
          ))}
          <label>Skills (comma-separated)<input name="skills" /></label>
          <label>Resume (optional)
            <input name="resume" type="file" accept=".pdf,.doc,.docx,.txt" aria-describedby="resume-help"
              onChange={selectResume} />
          </label>
          <p id="resume-help" className="-mt-3 text-sm">PDF, DOC, DOCX, or TXT, up to 5 MB.</p>
          <p className="text-sm empty:hidden" role="status">{parsing ? 'Parsing resume…' : parseNotice}</p>
          <label key={'privacy-' + region} className="flex items-start gap-3">
            <input name="consent_accepted" type="checkbox" required className="size-5 shrink-0 accent-blue-700" />
            <span>I agree that {company.name} may process my contact details, application information, and resume to manage this walk-in interview and follow up about my application.{' '}
              {region === 'US' ? 'Ask the hiring team how your information is used and shared.' :
                'Contact the hiring team to ask about access, corrections or withdrawing consent.'}</span>
          </label>
          <label key={'sms-' + region} className="flex items-start gap-3">
            <input name="sms_consent" type="checkbox" className="size-5 shrink-0 accent-blue-700" />
            <span>I agree to receive SMS status updates from {company.name} about my walk-in interview.
              {' '}{regions[region].sms} SMS is optional. Ask the hiring team to stop messages at any time.</span>
          </label>
          <button className="primary-button" disabled={parsing}>{busy ? 'Checking in…' : 'Check in'}</button>
        </fieldset>
        {error && <p className="form-error mt-3" role="alert">{error}</p>}
      </form>
    </section>
  )
}

function CompanyCheckIn({ companySlug, jobSlug }) {
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (!publicSupabase) return
    const controller = new AbortController()
    const { signal } = controller

    async function load() {
      try {
        const { data: company, error } = await publicSupabase.from('companies')
          .select(companyColumns).eq('slug', companySlug).eq('is_active', true)
          .maybeSingle().abortSignal(signal)
        if (error) throw error
        if (!company) {
          if (!signal.aborted) setResult({ unavailable: true })
          return
        }

        const { data: jobs, error: jobError } = await publicSupabase.from('job_openings')
          .select(jobColumns).eq('company_id', company.id).eq('is_active', true)
          .order('title').abortSignal(signal)
        if (jobError) throw jobError
        if (!signal.aborted) setResult({ company, jobs })
      } catch {
        if (!signal.aborted) setResult({ error: true })
      }
    }

    void load()
    return () => controller.abort()
  }, [companySlug])

  if (!publicSupabase || result?.error) {
    return <p role="alert" className="form-panel">Check-in could not be loaded. Try refreshing or ask the hiring team for help.</p>
  }
  if (!result) return <p role="status">Loading check-in…</p>
  if (result.unavailable) {
    return <section className="form-panel">
      <h1 className="text-xl font-bold">Check-in link unavailable</h1>
      <p className="mt-2">This company link is invalid or inactive. Ask the hiring team for the current link.</p>
    </section>
  }
  return <ApplicationForm company={result.company} jobs={result.jobs} jobSlug={jobSlug} />
}

export default function CheckIn() {
  const { companySlug, jobSlug } = useParams()

  return (
    <main className="mx-auto max-w-2xl px-4 py-6 sm:py-12">
      <header className="mb-3 flex justify-end"><ThemeToggle /></header>
      <CompanyCheckIn key={JSON.stringify([companySlug, jobSlug])} companySlug={companySlug} jobSlug={jobSlug} />
    </main>
  )
}
