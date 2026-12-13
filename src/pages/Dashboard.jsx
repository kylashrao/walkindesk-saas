import { formatDate, regions, RegionSelect, siteLabel } from '../context/RegionContext'
import { hasPremium } from '../components/PricingSection'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import CandidateMessaging from '../components/CandidateMessaging'
import Modal from '../components/Modal'
import BulkOutcomeNotification from '../components/BulkOutcomeNotification'
import CompanyBranding from '../components/CompanyBranding'
import CompanyLogo from '../components/CompanyLogo'
import ThemeToggle from '../components/ThemeToggle'
import DriveReport from '../components/DriveReport'

const stages = {
  checked_in: 'Checked In',
  screening: 'Screening',
  interview: 'In Interview',
  selected: 'Selected',
  on_hold: 'On Hold',
  rejected: 'Rejected',
  no_show: 'No-Show',
}

const datePresets = { today: 'Today', yesterday: 'Yesterday', week: 'Last 7 Days', all: 'All Time' }
const activeButton = ' aria-pressed:border-blue-600 aria-pressed:bg-blue-800 aria-pressed:text-white'
const dispositionReasons = [
  'Salary Mismatch', 'Shift Availability', 'Lacks Experience',
  'Failed Assessment', 'No-Show / Walked Away', 'Strong Fit',
]
const secondaryButton = 'rounded-lg border border-slate-500 px-3 py-2 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800'

const candidateColumns = [
  'id', 'job_opening_id', 'token_code', 'full_name', 'phone', 'email', 'created_at',
  'region', 'check_in_location', 'check_in_date', 'is_possible_duplicate', 'stage', 'rating', 'hr_notes', 'resume_path',
  'disposition_reason', 'screening_at', 'in_interview_at', 'completed_at',
  'is_locked_overage', 'sms_consent', 'screening_answers',
  'last_notified_at', 'last_notification_type',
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
            readAll(() => supabase.from('job_openings').select('id, title, location, region')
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
    timeZone: timeZone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(value)
}

function offsetDate(date, days) {
  const midnight = new Date(date + 'T00:00:00Z')
  midnight.setUTCDate(midnight.getUTCDate() + days)
  return midnight.toISOString().slice(0, 10)
}

function csvCell(value) {
  let text = String(value ?? '').replaceAll('\0', '')
  // Spreadsheet apps can execute formulas in CSV cells, including quoted cells.
  if (/^\s*[=+@-]|^[\t\r\n]/u.test(text)) text = "'" + text
  return '"' + text.replaceAll('"', '""') + '"'
}

function exportCandidates(candidates, jobTitle) {
  const rows = [['Token', 'Name', 'Phone', 'Email', 'Job opening', 'Stage', 'Rating',
    'HR notes', 'Possible duplicate', 'Check-in time', 'Experience (years)', 'Current CTC',
    'Expected CTC', 'Notice (days)', 'Skills', 'disposition_reason', 'screening_at', 'in_interview_at', 'completed_at']]
  for (const candidate of candidates) {
    rows.push([
      candidate.token_code, candidate.full_name, candidate.phone, candidate.email,
      jobTitle(candidate.job_opening_id), stages[candidate.stage], candidate.rating, candidate.hr_notes,
      candidate.is_possible_duplicate ? 'Yes' : 'No', candidate.created_at, candidate.total_experience_yrs,
      candidate.current_ctc, candidate.expected_ctc, candidate.notice_period_days, candidate.skills?.join(', '),
      candidate.disposition_reason, candidate.screening_at, candidate.in_interview_at, candidate.completed_at,
    ])
  }
  downloadCsv(rows, 'walkindesk-candidates.csv')
}

function exportAts(candidates, jobTitle) {
  const labels = [...new Set(candidates.flatMap((candidate) => Object.keys(candidate.screening_answers)))]
  const rows = [['Token/ID', 'First Name', 'Last Name', 'Email', 'Phone', 'Branch/Location',
    'Drive', 'Role', 'Stage', 'Rating', 'Notes', 'SMS Opt-In', 'Check-In Timestamp', 'Region', ...labels]]
  for (const candidate of candidates) {
    const [first, ...last] = candidate.full_name.trim().split(/\s+/)
    const answers = candidate.screening_answers
    rows.push([
      candidate.token_code, first, last.join(' '), candidate.email, candidate.phone,
      candidate.check_in_location, candidate.checkInDate,
      jobTitle(candidate.job_opening_id), stages[candidate.stage], candidate.rating, candidate.hr_notes,
      candidate.sms_consent ? 'Yes' : 'No', candidate.created_at, regions[candidate.region].name,
      ...labels.map((label) => Object.hasOwn(answers, label) ? answers[label] : ''),
    ])
  }
  downloadCsv(rows, 'walkindesk-ats.csv')
}

function downloadCsv(rows, filename) {
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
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

function SelectionCheckbox({ checked, onChange, label, mixed = false }) {
  return (
    <input type="checkbox" className="m-0 inline-block size-4 shrink-0 accent-blue-600"
      aria-label={label} checked={checked} onChange={onChange}
      ref={(element) => { if (element) element.indeterminate = mixed }} />
  )
}

function ReasonSelect({ value, onChange, emptyLabel }) {
  return (
    <label>Disposition / hold reason
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{emptyLabel}</option>
        {dispositionReasons.map((reason) => <option key={reason}>{reason}</option>)}
      </select>
    </label>
  )
}

function CandidateCard({ candidate, companyId, companyName, jobTitle, reload, selection }) {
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
          {selection}
          <h3 className="break-all text-lg font-bold">{candidate.full_name}</h3>
          <span className="break-all font-mono text-sm">{candidate.token_code}</span>
          {candidate.is_possible_duplicate && (
            <span className="rounded-md bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-950 dark:bg-amber-950 dark:text-amber-100">Possible duplicate</span>
          )}
        </div>
        <p className="mt-1 text-sm">{jobTitle} · {candidate.site} · <time dateTime={candidate.created_at}>{candidate.arrival}</time></p>
        {candidate.is_locked_overage && <p className="font-semibold">Phone, email and resume locked</p>}
        <span className="text-sm">{candidate.sms_consent ? 'SMS opted in' : 'No SMS opt-in'}</span>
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
            {Object.entries(candidate.screening_answers).map(([label, answer]) => (
              <div className="break-words" key={label}><dt className="font-semibold">{label}</dt>
                <dd>{typeof answer === 'boolean' ? (answer ? 'Yes' : 'No') : String(answer || '—')}</dd></div>
            ))}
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
          <ReasonSelect value={(Object.hasOwn(draft, 'disposition_reason')
            ? draft.disposition_reason : candidate.disposition_reason) ?? ''}
            onChange={(value) => edit('disposition_reason', value || null)} emptyLabel="No reason" />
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

function CandidateSummary({ candidates, dateLabel }) {
  const totals = { total: candidates.length, checked_in: 0, interview: 0, selected: 0 }
  for (const candidate of candidates) {
    if (Object.hasOwn(totals, candidate.stage)) totals[candidate.stage] += 1
  }

  return (
    <section aria-label={'Check-ins · ' + dateLabel}>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Object.entries({ total: 'Total ' + dateLabel, checked_in: 'Checked-In', interview: 'In Interview', selected: 'Selected' })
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

function CompactTable({ candidates, jobTitle, selectionFor, openCandidate }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-300 dark:border-slate-700" tabIndex={0}
      role="region" aria-label="Compact candidate table">
      <table className="w-full min-w-[48rem] text-left text-sm">
        <thead className="bg-slate-100 dark:bg-slate-900">
          <tr>
            {['Select', 'Candidate', 'Job opening', 'Check-in date', 'Stage', 'Rating', 'Reason'].map((label) => (
              <th key={label} scope="col" className="whitespace-nowrap px-3 py-2">{label}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
          {candidates.map((candidate) => (
            <tr key={candidate.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
              <td className="px-3 py-2">{selectionFor(candidate)}</td>
              <th scope="row" className="px-3 py-2 font-medium">
                <button className="text-left underline underline-offset-4" type="button"
                  onClick={() => openCandidate(candidate.id)}>{candidate.full_name}</button>
                <span className="block text-xs">{candidate.token_code}</span>
                {candidate.is_locked_overage && <span className="block text-xs">Contact locked</span>}
                {candidate.is_possible_duplicate && <span className="block text-xs">Possible duplicate</span>}
              </th>
              <td className="px-3 py-2">{jobTitle(candidate.job_opening_id)}<span className="block text-xs">{candidate.site}</span></td>
              <td className="whitespace-nowrap px-3 py-2">{candidate.arrival}</td>
              <td className="whitespace-nowrap px-3 py-2">{stages[candidate.stage]}</td>
              <td className="whitespace-nowrap px-3 py-2">{candidate.rating == null ? 'Unrated' : candidate.rating + ' / 5'}</td>
              <td className="px-3 py-2">{candidate.disposition_reason || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CandidateQueue({ company }) {
  const { signOut } = useAuth()
  const { queue, error, live, reload } = useCandidateQueue(company.id)
  const [dateFilter, setDateFilter] = useState('')
  const [customDate, setCustomDate] = useState('')
  const [now, setNow] = useState(() => new Date())
  const [mode, setMode] = useState('live')
  const [view, setView] = useState('cards')
  const [silverMedalists, setSilverMedalists] = useState(false)
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const [bulkStage, setBulkStage] = useState('')
  const [bulkReason, setBulkReason] = useState('')
  const [brandingOpen, setBrandingOpen] = useState(false)
  const [modal, setModal] = useState('')
  const [notificationIds, setNotificationIds] = useState(null)
  const [candidateId, setCandidateId] = useState(null)
  const [updating, setUpdating] = useState(false)
  const [bulkFeedback, setBulkFeedback] = useState(null)
  const [wrapError, setWrapError] = useState('')
  const [search, setSearch] = useState('')
  const [stage, setStage] = useState('')
  const [region, setRegion] = useState('')
  const dateRegion = region || company.region
  const [job, setJob] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState('')
  const jobs = queue?.jobs ?? []
  const jobTitles = new Map(jobs.map(({ id, title }) => [id, title]))
  const jobTitle = (id) => id ? jobTitles.get(id) ?? 'Unavailable opening' : 'General Walk-In'
  const term = search.trim().toLowerCase()
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])

  const today = queue ? calendarDate(now, queue.timeZone) : ''
  const datedCandidates = useMemo(() => queue?.candidates.map((candidate) => ({
    ...candidate,
    site: siteLabel(candidate.region, candidate.check_in_location),
    arrival: formatDate(candidate.created_at, candidate.region, queue.timeZone),
    timeZone: queue.timeZone,
    checkInDate: candidate.check_in_date ?? calendarDate(new Date(candidate.created_at), queue.timeZone),
  })) ?? [], [queue])
  const activeDateFilter = dateFilter || (datedCandidates.some((candidate) => candidate.checkInDate === today) ? 'today' : 'all')

  useEffect(() => {
    if (queue) setDateFilter((current) => current || activeDateFilter)
  }, [queue, activeDateFilter])

  const dateLabel = activeDateFilter === 'custom' && customDate ? formatDate(customDate, dateRegion) : datePresets[activeDateFilter]
  const dates = {
    today: [today, today],
    yesterday: today && [offsetDate(today, -1), offsetDate(today, -1)],
    week: today && [offsetDate(today, -6), today],
    custom: [customDate, customDate],
  }
  const [startDate, endDate] = dates[activeDateFilter] || []
  const drive = useMemo(() => datedCandidates.filter((candidate) =>
    (!region || candidate.region === region) &&
    (!startDate || (candidate.checkInDate >= startDate && candidate.checkInDate <= endDate))),
  [datedCandidates, startDate, endDate, region])
  const jobDrive = useMemo(() => job ? drive.filter((candidate) =>
    (candidate.job_opening_id ?? 'general') === job) : drive, [drive, job])
  const reportDateLabel = startDate && activeDateFilter !== 'custom'
    ? dateLabel + ' (' + (startDate === endDate ? formatDate(startDate, dateRegion) : formatDate(startDate, dateRegion) + ' to ' + formatDate(endDate, dateRegion)) + ')'
    : dateLabel
  const filtered = jobDrive.filter((candidate) =>
    (!stage || candidate.stage === stage) &&
    (!silverMedalists || (candidate.rating >= 4 && candidate.stage !== 'selected')) &&
    (!term || [candidate.full_name, candidate.phone, candidate.email, candidate.token_code]
      .some((field) => field?.toLowerCase().includes(term))))

  const lockedCount = jobDrive.filter((candidate) => candidate.is_locked_overage).length
  const selected = filtered.filter((candidate) => selectedIds.has(candidate.id))
  const waiting = filtered.filter(({ stage }) => stage === 'checked_in' || stage === 'screening')
  const allSelected = filtered.length > 0 && selected.length === filtered.length
  const activeCandidate = datedCandidates.find(({ id }) => id === candidateId)

  function changeFilter(setFilter, value) {
    setFilter(value)
    setSelectedIds(new Set())
  }

  function showSilverMedalists() {
    setSearch('')
    setStage('')
    changeFilter(setSilverMedalists, true)
    setMode('live')
  }

  function selectionFor(candidate) {
    return (
      <SelectionCheckbox checked={selectedIds.has(candidate.id)} label={'Select ' + candidate.full_name}
        onChange={(event) => {
          const checked = event.target.checked
          setSelectedIds((current) => {
            const next = new Set(current)
            if (checked) next.add(candidate.id)
            else next.delete(candidate.id)
            return next
          })
        }} />
    )
  }

  async function updateCandidates(candidates, targetStage, onlyWaiting = false) {
    setUpdating(true)
    setBulkFeedback(null)
    setWrapError('')
    try {
      const { data: count, error } = await supabase.rpc('update_candidate_drive', {
        target_company_id: company.id,
        candidate_ids: candidates.map(({ id }) => id),
        target_stage: targetStage,
        reason: bulkReason || null,
        only_waiting: onlyWaiting,
      })
      if (error) throw error
      await reload()
      setBulkFeedback({ text: count + ' of ' + candidates.length + ' candidates updated.' })
      setSelectedIds(new Set())
      setBulkStage('')
      setBulkReason('')
      if (onlyWaiting) setModal('')
    } catch {
      const message = 'Could not update the candidates. Try again.'
      if (onlyWaiting) setWrapError(message)
      else setBulkFeedback({ error: true, text: message })
    } finally {
      setUpdating(false)
    }
  }

  function openWrapUp() {
    setWrapError('')
    setModal('wrap')
  }

  function candidateCard(candidate, selection) {
    return <CandidateCard key={candidate.id} candidate={candidate} companyId={company.id} companyName={company.name}
      jobTitle={jobTitle(candidate.job_opening_id)} reload={reload} selection={selection} />
  }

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
    <main className="dashboard-page mx-auto max-w-6xl px-4 py-8 sm:px-8 print:bg-white print:text-black">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <CompanyLogo logoUrl={company.logo_url} companyName={company.name} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="font-semibold break-words">{company.name}</p>
              <button type="button" className="text-sm underline underline-offset-4" onClick={() => setBrandingOpen(true)}>Company branding</button>
            </div>
            <h1 className="mt-1 text-3xl font-bold">Dashboard</h1>
          </div>
        </div>
        <nav aria-label="Dashboard" className="flex flex-wrap items-center gap-4 text-sm">
          <Link className="underline underline-offset-4" to="/#pricing">Pricing</Link>
          <Link className="underline underline-offset-4" to="/settings">Job Openings &amp; QR Standees</Link>
          <button className="underline underline-offset-4" type="button" disabled={signingOut} onClick={leave}>
            {signingOut ? 'Signing out…' : 'Sign Out'}
          </button>
          <ThemeToggle />
        </nav>
      </header>
      {brandingOpen && <CompanyBranding company={company} onClose={() => setBrandingOpen(false)} />}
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
          <div className="mb-5 flex flex-wrap gap-2 print:hidden" role="group" aria-label="Dashboard view">
            {Object.entries({ live: 'Live Queue', analytics: 'Analytics & Drive Report' }).map(([value, label]) => (
              <button type="button" key={value} aria-pressed={mode === value}
                className={secondaryButton + activeButton} onClick={() => setMode(value)}>{label}</button>
            ))}
          </div>
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4 print:hidden">
            <div className="flex flex-wrap items-end gap-3" role="group" aria-label="Drive date">
              {Object.entries(datePresets).map(([value, label]) => (
                <button type="button" key={value} aria-pressed={value === activeDateFilter}
                  className={secondaryButton + activeButton}
                  onClick={() => changeFilter(setDateFilter, value)}>{label}</button>
              ))}
              <label className="text-sm">Custom date
                <input type="date" value={activeDateFilter === 'custom' ? customDate : ''} min="0001-01-01" max="9999-12-31"
                  onChange={(event) => {
                    setCustomDate(event.target.value)
                    changeFilter(setDateFilter, event.target.value ? 'custom' : 'all')
                  }} />
              </label>
            </div>
            <RegionSelect all value={region} onChange={(event) => changeFilter(setRegion, event.target.value)} />
            <label>Job opening
              <select value={job} onChange={(event) => changeFilter(setJob, event.target.value)}>
                <option value="">All job openings</option>
                <option value="general">General Walk-In</option>
                {jobs.map(({ id, title, region, location }) => <option key={id} value={id}>{title} · {siteLabel(region, location)}</option>)}
              </select>
            </label>
          </div>
        </>
      )}
      {queue && mode === 'analytics' && (
        <DriveReport candidates={jobDrive} company={company} dateLabel={region ? reportDateLabel + ' · ' + regions[region].name : reportDateLabel}
          jobLabel={job ? jobTitle(job === 'general' ? null : job) : 'All job openings'}
          timeZone={queue.timeZone} jobTitle={jobTitle} onSilverMedalists={showSilverMedalists} />
      )}
      {queue && mode === 'live' && (
        <>
          {lockedCount > 0 && (
            <p className="mb-5 rounded-xl bg-amber-100 p-4 text-amber-950 dark:bg-amber-950 dark:text-amber-100" role="status">
              {lockedCount} walk-in candidates checked in beyond your {company.plan_tier === 'growth' && hasPremium(company) ? 'Growth' : 'Starter'} limit.{' '}
              <Link className="underline" to="/#pricing">Start a free Event Pass or Growth trial to unlock their contact details.</Link>
            </p>
          )}
          <CandidateSummary candidates={drive} dateLabel={dateLabel} />
          <section className="mt-8" aria-labelledby="candidates-title">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="candidates-title" className="text-2xl font-bold">Candidates</h2>
                <p className="text-sm" role="status">{live ? 'Live updates connected' : 'Live updates disconnected'}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className={secondaryButton} type="button" disabled={!filtered.length && hasPremium(company)}
                  onClick={() => hasPremium(company)
                    ? exportAts(selected.length ? selected : filtered, jobTitle)
                    : setModal('upgrade')}>Export ATS CSV</button>
                {selected.length === 0 && <button className={secondaryButton} type="button" onClick={openWrapUp}>Close Today's Drive</button>}
                <button className="primary-button" type="button" disabled={!filtered.length}
                  onClick={() => selected.length ? setModal('csv') : exportCandidates(filtered, jobTitle)}>Download CSV</button>
              </div>
            </div>
            <div className="my-5 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label>Search
                <input type="search" placeholder="Name, phone, email, or token" value={search}
                  onChange={(event) => changeFilter(setSearch, event.target.value)} />
              </label>
              <label>Stage
                <select value={stage} onChange={(event) => changeFilter(setStage, event.target.value)}>
                  <option value="">All stages</option>
                  {Object.entries(stages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Candidate view">
                {Object.entries({ cards: 'Cards', table: 'Compact Table' }).map(([value, label]) => (
                  <button type="button" key={value} aria-pressed={view === value}
                    className={secondaryButton + activeButton}
                    onClick={() => setView(value)}>{label}</button>
                ))}
              </div>
            </div>
            <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              {filtered.length > 0 && (
                <label className="flex items-center gap-2">
                  <SelectionCheckbox checked={allSelected} mixed={selected.length > 0 && !allSelected}
                    onChange={() => setSelectedIds(new Set(allSelected ? [] : filtered.map(({ id }) => id)))} />
                  Select All Filtered
                </label>
              )}
              <p role="status">{filtered.length} of {drive.length} candidates</p>
              {silverMedalists && (
                <button type="button" className={secondaryButton}
                  onClick={() => changeFilter(setSilverMedalists, false)}>Clear 4★+ Silver Medalists filter</button>
              )}
            </div>
            {bulkFeedback && <p className={bulkFeedback.error ? 'form-error mb-3' : 'mb-3 text-sm'}
              role={bulkFeedback.error ? 'alert' : 'status'}>{bulkFeedback.text}</p>}
            {filtered.length === 0 && <p>{queue.candidates.length ? 'No candidates match these filters.' : 'New walk-in arrivals will appear here.'}</p>}
            {view === 'cards' ? (
              <div className="grid gap-4 xl:grid-cols-2">
                {filtered.map((candidate) => candidateCard(candidate, selectionFor(candidate)))}
              </div>
            ) : filtered.length > 0 && (
              <CompactTable candidates={filtered} jobTitle={jobTitle} selectionFor={selectionFor} openCandidate={setCandidateId} />
            )}
            {selected.length > 0 && (
              <form className="form-panel sticky bottom-2 z-10 mt-4 shadow-xl"
                onSubmit={(event) => { event.preventDefault(); void updateCandidates(selected, bulkStage) }}>
                <fieldset disabled={updating} className="flex flex-wrap items-end gap-3 text-sm">
                  <legend className="font-semibold">{selected.length} selected</legend>
                  <label>Bulk stage
                    <select value={bulkStage} onChange={(event) => setBulkStage(event.target.value)} required>
                      <option value="">Choose a stage</option>
                      {Object.entries(stages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <ReasonSelect value={bulkReason} onChange={setBulkReason} emptyLabel="Keep existing reasons" />
                  <button className="primary-button" disabled={!bulkStage}>{updating ? 'Updating…' : 'Update selected'}</button>
                  <button className={secondaryButton} type="button"
                    onClick={() => setNotificationIds(new Set(selected.map(({ id }) => id)))}>
                    Notify Selected ({selected.length})
                  </button>
                  <button className={secondaryButton} type="button" onClick={openWrapUp}>Close Today's Drive</button>
                  <button className="px-2 py-2 underline" type="button" onClick={() => setSelectedIds(new Set())}>Clear selection</button>
                </fieldset>
              </form>
            )}
          </section>
          {activeCandidate && (
            <Modal title={'Review ' + activeCandidate.full_name} onClose={() => setCandidateId(null)} wide>
              {candidateCard(activeCandidate)}
            </Modal>
          )}
          {notificationIds && (
            <BulkOutcomeNotification candidates={datedCandidates.filter(({ id }) => notificationIds.has(id))}
              companyId={company.id} jobTitle={jobTitle} reload={reload} onClose={() => setNotificationIds(null)} />
          )}
          {modal === 'upgrade' && (
            <Modal title="Unlock ATS export" onClose={() => setModal('')}>
              <p>Start a free Event Pass, Growth or Multi-Site trial to export ATS CSV files.</p>
              <Link className="underline" to="/#pricing">View pricing</Link>
            </Modal>
          )}
          {modal === 'csv' && (
            <Modal title="Download CSV" onClose={() => setModal('')}>
              <div className="flex flex-wrap gap-2">
                <button className="primary-button" type="button" disabled={!selected.length}
                  onClick={() => { exportCandidates(selected, jobTitle); setModal('') }}>Export Selected ({selected.length})</button>
                <button className={secondaryButton} type="button" disabled={!filtered.length}
                  onClick={() => { exportCandidates(filtered, jobTitle); setModal('') }}>Export All Filtered ({filtered.length})</button>
              </div>
            </Modal>
          )}
          {modal === 'wrap' && (
            <Modal title="Close Today's Drive" onClose={() => { if (!updating) setModal('') }}>
              <p><strong>{dateLabel}</strong> · {waiting.length} of {filtered.length} filtered candidates are still in Checked In or Screening.</p>
              <fieldset disabled={updating || !waiting.length}>
                <ReasonSelect value={bulkReason} onChange={setBulkReason} emptyLabel="Keep existing reasons" />
              </fieldset>
              <div className="flex flex-wrap gap-2">
                <button className="primary-button" type="button" disabled={updating || !waiting.length}
                  onClick={() => updateCandidates(waiting, 'no_show', true)}>Mark as No-Show</button>
                <button className={secondaryButton} type="button" disabled={updating || !waiting.length}
                  onClick={() => updateCandidates(waiting, 'on_hold', true)}>Move to On Hold</button>
              </div>
              {updating && <p role="status">Updating candidates…</p>}
              {wrapError && <p role="alert" className="form-error">{wrapError}</p>}
            </Modal>
          )}
        </>
      )}
    </main>
  )
}

export default function Dashboard() {
  const { user, company } = useAuth()
  return <CandidateQueue key={`${user.id}:${company.id}`} company={company} />
}
