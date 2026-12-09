export const percentage = (count, total) => total ? 100 * count / total : 0

function recordDuration(metric, from, to) {
  if (!from || !to) return
  const difference = Date.parse(to) - Date.parse(from)
  if (Number.isFinite(difference) && difference >= 0) {
    metric.minutes += difference / 60_000
    metric.samples += 1
  }
}

const average = ({ samples, minutes }) => samples ? minutes / samples : null

export function summarizeDrive(candidates, timeZone) {
  const hourFormat = new Intl.DateTimeFormat('en-GB', {
    timeZone: timeZone || 'UTC', hour: '2-digit', hourCycle: 'h23',
  })
  const hours = Array(24).fill(0)
  const ratings = [
    { label: '5★', count: 0 }, { label: '4★', count: 0 }, { label: '3★', count: 0 },
    { label: '1–2★', count: 0 }, { label: 'Unrated', count: 0 },
  ]
  const roles = new Map()
  const wait = { samples: 0, minutes: 0 }
  const interview = { samples: 0, minutes: 0 }
  let screened = 0
  let interviewed = 0
  let selected = 0
  let noShows = 0

  for (const candidate of candidates) {
    const isSelected = candidate.stage === 'selected'
    const wasInterviewed = isSelected || candidate.stage === 'interview' || Boolean(candidate.in_interview_at)
    const wasScreened = wasInterviewed || candidate.stage === 'screening' || Boolean(candidate.screening_at)
    screened += Number(wasScreened)
    interviewed += Number(wasInterviewed)
    selected += Number(isSelected)
    noShows += Number(candidate.stage === 'no_show')

    const roleId = candidate.job_opening_id
    if (!roles.has(roleId)) {
      roles.set(roleId, { id: roleId, total: 0, interviewed: 0, selected: 0, rated: 0, ratingSum: 0 })
    }
    const role = roles.get(roleId)
    role.total += 1
    role.interviewed += Number(wasInterviewed)
    role.selected += Number(isSelected)

    const rating = Number(candidate.rating)
    if (rating >= 1 && rating <= 5) {
      role.rated += 1
      role.ratingSum += rating
      const bucket = rating === 5 ? 0 : rating >= 4 ? 1 : rating >= 3 ? 2 : 3
      ratings[bucket].count += 1
    } else {
      ratings[4].count += 1
    }

    const arrival = Date.parse(candidate.created_at)
    if (Number.isFinite(arrival)) hours[Number(hourFormat.format(arrival))] += 1
    const firstContact = [candidate.screening_at, candidate.in_interview_at]
      .filter((value) => value && Date.parse(value) >= arrival)
      .sort((a, b) => Date.parse(a) - Date.parse(b))[0]
    recordDuration(wait, candidate.created_at, firstContact)
    recordDuration(interview, candidate.in_interview_at, candidate.completed_at)
  }

  return {
    funnel: [candidates.length, screened, interviewed, selected],
    waitMinutes: average(wait),
    interviewMinutes: average(interview),
    noShows,
    roles: [...roles.values()].sort((a, b) => b.total - a.total),
    ratings,
    hours,
  }
}
