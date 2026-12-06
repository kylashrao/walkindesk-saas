import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import CandidateMessaging from '../components/CandidateMessaging'
import Modal from '../components/Modal'

const stages = {
  checked_in: 'Checked In',
  screening: 'Screening',
  interview: 'In Interview',
  selected: 'Selected',
  on_hold: 'On Hold',
  rejected: 'Rejected',
}

const candidateColumns = [
  'id', 'job_opening_id', 'token_code', 'full_name', 'phone', 'email', 'created_at',
  'check_in_date', 'is_possible_duplicate', 'stage', 'rating', 'hr_notes', 'resume_path',
  'total_experience_yrs', 'current_ctc', 'expected_ctc', 'notice_period_days', 'skills', 'resume_text_preview',
].join(', ')
const pageSize = 500

async function readAll(queryForPage) {
  const rows = []
  for (let offset = 0; ; offset = rows.length) {
    const { data, error } = await queryForPage().range(offset, offset + pageSize - 1)
    if (error) throw error
    if (data.length === 0) return rows
    rows.push(...data)
  }
}

function useCandidateQueue(companyId) {
  const [queue, setQueue] = useState(null)
  const [error, setError] = useState('')
  const [live, setLive] = useState(false)
  const refresh = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let running = false
    let queued = false

    async function reload() {
      if (signal.aborted) return
      if (running) {
        queued = true
        return
      }

      running = true
      do {
        queued = false
        try {
          const [candidates, jobs, companyResult] = await Promise.all([
            readAll(() => supabase.from('candidates').select(candidateColumns)
              .eq('company_id', companyId).order('created_at', { ascending: false })
              .order('id', { ascending: false }).abortSignal(signal)),
            readAll(() => supabase.from('job_openings').select('id, title')
              .eq('company_id', companyId).order('title').order('id').abortSignal(signal)),
            supabase.from('companies').select('time_zone').eq('id', companyId).single().abortSignal(signal),
          ])
          if (companyResult.error) throw companyResult.error
          if (!signal.aborted) {
            setQueue({ candidates, jobs, timeZone: companyResult.data.time_zone })
            setError('')
          }
        } catch {
          if (!signal.aborted) setError('Could not load the candidate queue.')
        }
      } while (queued && !signal.aborted)
      running = false
    }

    refresh.current = reload
    const change = { schema: 'public', table: 'candidates', filter: `company_id=eq.${companyId}` }
    const channel = supabase.channel(`dashboard:${companyId}:${crypto.randomUUID()}`)
      .on('postgres_changes', { ...change, event: 'INSERT' }, reload)
      .on('postgres_changes', { ...change, event: 'UPDATE' }, reload)
      .subscribe((status) => {
        if (signal.aborted) return
        setLive(status === 'SUBSCRIBED')
        if (status === 'SUBSCRIBED') void reload()
      })

    void reload()
    return () => {
      controller.abort()
      refresh.current = null
      void supabase.removeChannel(channel)
    }
  }, [companyId])

  return { queue, error, live, reload: () => refresh.current?.() }
}

function calendarDate(value, timeZone) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(value)
}

function csvCell(value) {
  let text = String(value ?? '')
  // Spreadsheet apps can execute formulas in CSV cells, including quoted cells.
  if (/^\s*[=+@-]|^[\t\r\n]/u.test(text)) text = "'" + text
  return '"' + text.replaceAll('"', '""') + '"'
}

function exportCandidates(candidates, jobTitle) {
  const rows = [['Token', 'Name', 'Phone', 'Email', 'Job opening', 'Stage', 'Rating',
    'HR notes', 'Possible duplicate', 'Check-in time', 'Experience (years)', 'Current CTC',
    'Expected CTC', 'Notice (days)', 'Skills']]
  for (const candidate of candidates) {
    rows.push([
      candidate.token_code, candidate.full_name, candidate.phone, candidate.email,
      jobTitle(candidate.job_opening_id), stages[candidate.stage], candidate.rating, candidate.hr_notes,
      candidate.is_possible_duplicate ? 'Yes' : 'No', candidate.created_at, candidate.total_experience_yrs,
      candidate.current_ctc, candidate.expected_ctc, candidate.notice_period_days, candidate.skills?.join(', '),
    ])
  }
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'walkindesk-candidates.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function ResumeLinks({ path }) {
  const [links, setLinks] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!links) return
    const timeout = setTimeout(() => setLinks(null), 55_000)
    return () => clearTimeout(timeout)
  }, [links])

  async function prepareResume() {
    setBusy(true)
    setError('')
    try {
      const bucket = supabase.storage.from('resumes')
      const [view, download] = await Promise.all([
        bucket.createSignedUrl(path, 60),
        bucket.createSignedUrl(path, 60, { download: true }),
      ])
      if (view.error || download.error) throw view.error ?? download.error
      setLinks({ view: view.data.signedUrl, download: download.data.signedUrl })
    } catch {
      setError('Could not open this resume. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-4 text-sm">
      {links ? (
        <>
          <a className="underline" href={links.view} target="_blank" rel="noopener noreferrer">View resume</a>
          <a className="underline" href={links.download} referrerPolicy="no-referrer">Download resume</a>
        </>
      ) : (
        <button type="button" className="underline" onClick={prepareResume} disabled={busy}>
          {busy ? 'Getting resume…' : 'Get resume links'}
        </button>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  )
}

function CandidateCard({ candidate, companyId, companyName, jobTitle, reload }) {
  const [showDetails, setShowDetails] = useState(false)
  const messagingProps = { candidate, companyName, jobTitle, status: stages[candidate.stage] ?? candidate.stage }
  const [draft, setDraft] = useState({})
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState(null)

  function edit(field, value) {
    setFeedback(null)
    setDraft((current) => ({ ...current, [field]: value }))
  }

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setFeedback(null)
    try {
      const { data, error } = await supabase.from('candidates')
        .update(draft).eq('company_id', companyId).eq('id', candidate.id)
        .select('id').single()
      if (error) throw error
      if (!data) throw new Error('The candidate is unavailable.')
      await reload()
      setDraft({})
      setFeedback({ text: 'Changes saved.' })
    } catch {
      setFeedback({ error: true, text: 'Could not save the changes. Try again.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <article className="form-panel grid min-w-0 gap-4">
      <header>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h3 className="break-all text-lg font-bold">{candidate.full_name}</h3>
          <span className="break-all font-mono text-sm">{candidate.token_code}</span>
          {candidate.is_possible_duplicate && (
            <span className="rounded-md bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-950">Possible duplicate</span>
          )}
        </div>
        <p className="mt-1 text-sm">{jobTitle} · <time dateTime={candidate.created_at}>{new Date(candidate.created_at).toLocaleString()}</time></p>
        <p className="mt-1 break-all text-sm">{[candidate.phone, candidate.email].filter(Boolean).join(' · ')}</p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <CandidateMessaging {...messagingProps} />
        <button type="button" className="text-sm underline underline-offset-4"
          onClick={() => setShowDetails(true)}>Candidate details</button>
      </div>
      {showDetails && (
        <Modal title={candidate.full_name} onClose={() => setShowDetails(false)}>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="font-semibold">Job opening</dt><dd>{jobTitle}</dd></div>
            <div><dt className="font-semibold">Stage</dt><dd>{messagingProps.status}</dd></div>
            <div><dt className="font-semibold">Phone</dt><dd>{candidate.phone || 'Unavailable'}</dd></div>
            <div><dt className="font-semibold">Email</dt><dd className="break-all">{candidate.email || 'Unavailable'}</dd></div>
            <div><dt className="font-semibold">Experience (years)</dt><dd>{candidate.total_experience_yrs ?? 'Unavailable'}</dd></div>
            <div><dt className="font-semibold">Skills</dt><dd className="break-words">{candidate.skills?.join(', ') || 'Unavailable'}</dd></div>
          </dl>
          <CandidateMessaging {...messagingProps} />
          {candidate.resume_text_preview && (
            <div>
              <h3 className="font-semibold">Resume text preview</h3>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm">{candidate.resume_text_preview}</p>
            </div>
          )}
          {candidate.resume_path && <ResumeLinks key={candidate.resume_path} path={candidate.resume_path} />}
        </Modal>
      )}

      <form onSubmit={save}>
        <fieldset className="grid gap-3" disabled={saving}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Stage
              <select value={draft.stage ?? candidate.stage} onChange={(event) => edit('stage', event.target.value)}>
                {Object.entries(stages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label>Rating
              <select value={Object.hasOwn(draft, 'rating') ? draft.rating ?? '' : candidate.rating ?? ''}
                onChange={(event) => edit('rating', event.target.value ? Number(event.target.value) : null)}>
                <option value="">Unrated</option>
                {[1, 2, 3, 4, 5].map((rating) => <option key={rating} value={rating}>{rating} / 5</option>)}
              </select>
            </label>
          </div>
          <label>HR notes
            <textarea className="mt-1 block w-full rounded-md border border-slate-500 bg-white px-3 py-2 text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-slate-950 dark:text-white dark:focus-visible:outline-blue-300"
              rows={3} value={draft.hr_notes ?? candidate.hr_notes ?? ''} onChange={(event) => edit('hr_notes', event.target.value)} />
          </label>
          <button className="primary-button justify-self-start" disabled={!Object.keys(draft).length}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </fieldset>
        {feedback && <p className={feedback.error ? 'form-error mt-2' : 'mt-2 text-sm'} role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
      </form>

      {candidate.resume_path && <ResumeLinks key={candidate.resume_path} path={candidate.resume_path} />}
    </article>
  )
}

function TodaySummary({ candidates, timeZone }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])

  const today = calendarDate(now, timeZone)
  const totals = { total: 0, checked_in: 0, interview: 0, selected: 0 }
  for (const candidate of candidates) {
    if ((candidate.check_in_date ?? calendarDate(new Date(candidate.created_at), timeZone)) !== today) continue
    totals.total += 1
    if (Object.hasOwn(totals, candidate.stage)) totals[candidate.stage] += 1
  }

  return (
    <section aria-label="Today's check-ins">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Object.entries({ total: 'Total Today', checked_in: 'Checked-In', interview: 'In Interview', selected: 'Selected' })
          .map(([key, label]) => (
            <div className="form-panel" key={key}>
              <dt className="text-sm font-semibold">{label}</dt>
              <dd className="mt-2 text-3xl font-bold tabular-nums">{totals[key]}</dd>
            </div>
          ))}
      </dl>
    </section>
  )
}

function CandidateQueue({ company }) {
  const { signOut } = useAuth()
  const { queue, error, live, reload } = useCandidateQueue(company.id)
  const [search, setSearch] = useState('')
  const [stage, setStage] = useState('')
  const [job, setJob] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState('')
  const jobs = queue?.jobs ?? []
  const jobTitles = new Map(jobs.map(({ id, title }) => [id, title]))
  const jobTitle = (id) => id ? jobTitles.get(id) ?? 'Unavailable opening' : 'General Walk-In'
  const term = search.trim().toLowerCase()
  const filtered = (queue?.candidates ?? []).filter((candidate) =>
    (!stage || candidate.stage === stage) &&
    (!job || (candidate.job_opening_id ?? 'general') === job) &&
    (!term || [candidate.full_name, candidate.phone, candidate.email, candidate.token_code]
      .some((field) => field?.toLowerCase().includes(term))))

  async function leave() {
    setSigningOut(true)
    setSignOutError('')
    try {
      const { error } = await signOut()
      if (error) throw error
    } catch {
      setSignOutError('Could not sign out. Try again.')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-semibold">{company.name}</p>
          <h1 className="mt-1 text-3xl font-bold">Dashboard</h1>
        </div>
        <nav aria-label="Dashboard" className="flex flex-wrap items-center gap-4 text-sm">
          <Link className="underline underline-offset-4" to="/settings">Job Openings &amp; QR Standees</Link>
          <button className="underline underline-offset-4" type="button" disabled={signingOut} onClick={leave}>
            {signingOut ? 'Signing out…' : 'Sign Out'}
          </button>
        </nav>
      </header>
      {signOutError && <p className="form-error mb-4" role="alert">{signOutError}</p>}
      {error && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <p className="form-error" role="alert">{error}</p>
          <button type="button" className="underline" onClick={reload}>Retry</button>
        </div>
      )}
      {!queue && !error && <p role="status">Loading candidates…</p>}
      {queue && (
        <>
          <TodaySummary candidates={queue.candidates} timeZone={queue.timeZone} />
          <section className="mt-8" aria-labelledby="candidates-title">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="candidates-title" className="text-2xl font-bold">Candidates</h2>
                <p className="text-sm" role="status">{live ? 'Live updates connected' : 'Live updates disconnected'}</p>
              </div>
              <button className="primary-button" type="button" disabled={!filtered.length}
                onClick={() => exportCandidates(filtered, jobTitle)}>Download CSV</button>
            </div>
            <div className="my-5 grid gap-3 sm:grid-cols-3">
              <label>Search
                <input type="search" placeholder="Name, phone, email, or token" value={search}
                  onChange={(event) => setSearch(event.target.value)} />
              </label>
              <label>Stage
                <select value={stage} onChange={(event) => setStage(event.target.value)}>
                  <option value="">All stages</option>
                  {Object.entries(stages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label>Job opening
                <select value={job} onChange={(event) => setJob(event.target.value)}>
                  <option value="">All job openings</option>
                  <option value="general">General Walk-In</option>
                  {jobs.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
                </select>
              </label>
            </div>
            <p className="mb-3 text-sm" role="status">{filtered.length} of {queue.candidates.length} candidates</p>
            {filtered.length === 0 && <p>{queue.candidates.length ? 'No candidates match these filters.' : 'New walk-in arrivals will appear here.'}</p>}
            <div className="grid gap-4 xl:grid-cols-2">
              {filtered.map((candidate) => (
                <CandidateCard key={candidate.id} candidate={candidate} companyId={company.id} companyName={company.name}
                  jobTitle={jobTitle(candidate.job_opening_id)} reload={reload} />
              ))}
            </div>
          </section>
        </>
      )}
    </main>
  )
}

export default function Dashboard() {
  const { user, company } = useAuth()
  return <CandidateQueue key={`${user.id}:${company.id}`} company={company} />
}
