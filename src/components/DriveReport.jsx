import { useMemo } from 'react'
import CompanyLogo from './CompanyLogo'
import { percentage, summarizeDrive } from '../utils/driveAnalytics'

const funnelLabels = ['Checked-In', 'Screening', 'In Interview', 'Selected']
const percent = (count, total) => total ? percentage(count, total).toFixed(1) + '%' : 'N/A'
const duration = (minutes) => minutes === null ? 'N/A' : minutes.toFixed(1) + ' min'
const hourLabel = (hour) => (hour % 12 || 12) + (hour < 12 ? ' AM' : ' PM')
const printRoleLimit = 8

function HorizontalBar({ count, total }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden="true">
      <div className="drive-report-bar h-full rounded-full bg-blue-700 dark:bg-blue-400"
        style={{ width: percentage(count, total) + '%' }} />
    </div>
  )
}

function ArrivalChart({ hours }) {
  const peak = Math.max(...hours)
  const peakHours = hours.flatMap((count, hour) => count === peak && peak > 0 ? [hourLabel(hour)] : [])
  const peakText = peakHours.length === 24 ? 'All hours tied' : peakHours.join(', ')
  return (
    <section className="form-panel">
      <h3 className="text-lg font-bold">Peak Arrival Hours</h3>
      <p className="mt-1 text-sm">{peak ? 'Peak · ' + peakText + ' · ' + peak + ' per hour' : 'No arrivals recorded for this period.'}</p>
      <figure className="mt-3">
        <svg viewBox="0 0 480 110" className="w-full" role="img"
          aria-label={hours.map((count, hour) => hourLabel(hour) + ': ' + count).join(', ')}>
          <path d="M0 86 H480" className="stroke-slate-400" />
          {hours.map((count, hour) => {
            const height = peak ? count / peak * 78 : 0
            return (
              <g key={hour}>
                <rect x={hour * 20 + 2} y={86 - height} width="15" height={height} rx="2"
                  className={count === peak && peak > 0 ? 'fill-teal-700 dark:fill-teal-300' : 'fill-blue-700 dark:fill-blue-400'}>
                  <title>{hourLabel(hour)} · {count} arrivals</title>
                </rect>
                {hour % 4 === 0 && (
                  <text x={hour * 20 + 10} y="104" textAnchor={hour === 0 ? 'start' : 'middle'}
                    className="fill-current text-[13px]">{hourLabel(hour)}</text>
                )}
              </g>
            )
          })}
        </svg>
      </figure>
    </section>
  )
}

export default function DriveReport({ candidates, company, dateLabel, jobLabel, timeZone, jobTitle, onSilverMedalists }) {
  const report = useMemo(() => summarizeDrive(candidates, timeZone), [candidates, timeZone])
  const { funnel, waitMinutes, interviewMinutes, noShows, roles, ratings, hours } = report
  const total = funnel[0]
  const metrics = [
    ['Avg. Lobby Wait Time', duration(waitMinutes)],
    ['Avg. Interview Duration', duration(interviewMinutes)],
    ['No-Show / Drop-Off Rate', percent(noShows, total)],
  ]

  return (
    <article className="drive-report grid gap-4" aria-labelledby="drive-report-title">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <CompanyLogo logoUrl={company.logo_url} companyName={company.name} />
          <div>
            <h2 id="drive-report-title" className="text-2xl font-bold">Analytics &amp; Drive Report</h2>
            <p className="mt-1 text-sm">{company.name} · {dateLabel} · {jobLabel}{timeZone && ' · ' + timeZone}</p>
          </div>
        </div>
        <button type="button" className="primary-button print:hidden" onClick={() => window.print()}>Print Drive Report</button>
      </header>

      <div className="drive-report-grid grid gap-4 lg:grid-cols-2">
        <section className="form-panel">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-lg font-bold">Walk-In Conversion Funnel</h3>
            <p className="text-sm font-semibold">Selection rate · {percent(funnel[3], total)}</p>
          </div>
          <ul className="mt-3 grid gap-2">
            {funnel.map((count, index) => (
              <li key={funnelLabels[index]} className="grid gap-1 text-sm">
                <div className="flex flex-wrap justify-between gap-x-3">
                  <span>{funnelLabels[index]} <strong>{count}</strong></span>
                  {index > 0 && <span>Drop-off · {percent(funnel[index - 1] - count, funnel[index - 1])}</span>}
                </div>
                <HorizontalBar count={count} total={total} />
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs">Later stages count toward earlier funnel steps. Selected reflects current stage.</p>
        </section>

        <section className="form-panel">
          <h3 className="text-lg font-bold">Wait-Time &amp; Speed</h3>
          <dl className="mt-3 grid gap-3">
            {metrics.map(([label, value]) => (
              <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-slate-200 pb-2 last:border-b-0 dark:border-slate-700">
                <dt className="text-sm">{label}</dt>
                <dd className="font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <div className="drive-report-grid grid gap-4 lg:grid-cols-2">
        <section className="form-panel">
          <h3 className="text-lg font-bold">Candidate Quality</h3>
          <ul className="mt-3 grid gap-2">
            {ratings.map(({ label, count }) => (
              <li key={label} className="grid grid-cols-[4rem_1fr_2.5rem] items-center gap-2 text-sm">
                <span>{label}</span>
                <HorizontalBar count={count} total={total} />
                <strong className="text-right tabular-nums">{count}</strong>
              </li>
            ))}
          </ul>
          <button type="button" className="mt-3 text-sm font-semibold underline underline-offset-4 print:hidden"
            onClick={onSilverMedalists}>View 4★+ Silver Medalists</button>
        </section>
        <ArrivalChart hours={hours} />
      </div>

      <section className="form-panel">
        <h3 className="text-lg font-bold">Performance by Job Opening</h3>
        {roles.length ? (
          <div className="drive-report-table mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label="Job opening performance">
            <table className="w-full min-w-[35rem] text-left text-sm">
              <thead>
                <tr>
                  {['Job Opening', 'Total Walk-Ins', 'Interviewed', 'Selected', 'Avg Rating', 'Conversion %'].map((label) => (
                    <th key={label} scope="col" className="px-2 py-1.5">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {roles.map((role, index) => (
                  <tr key={role.id ?? 'general'} className={index >= printRoleLimit ? 'print:hidden' : undefined}>
                    <th scope="row" className="px-2 py-1.5 font-medium">{jobTitle(role.id)}</th>
                    <td className="px-2 py-1.5">{role.total}</td>
                    <td className="px-2 py-1.5">{role.interviewed}</td>
                    <td className="px-2 py-1.5">{role.selected}</td>
                    <td className="px-2 py-1.5">{role.rated ? (role.ratingSum / role.rated).toFixed(1) : 'N/A'}</td>
                    <td className="px-2 py-1.5">{percent(role.selected, role.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="mt-2 text-sm">No walk-ins match the date and job opening filters.</p>}
        {roles.length > printRoleLimit && (
          <p className="mt-1 hidden text-xs print:block">Showing {printRoleLimit} of {roles.length} job openings by walk-in volume.</p>
        )}
      </section>
    </article>
  )
}
