export const messageTemplates = [
  {
    label: 'Your Turn / Desk Call',
    text: "Hi {{candidate_name}}, you're up next for your {{job_title}} interview at {{company_name}}! Please proceed to {{desk_number}}.",
  },
  {
    label: 'Shortlisted / Next Round',
    text: 'Hi {{candidate_name}}, congratulations! You have been shortlisted for the next round for {{job_title}} at {{company_name}}. Our team will brief you shortly.',
  },
  {
    label: 'Interview Completed',
    text: "Hi {{candidate_name}}, thank you for attending the walk-in interview for {{job_title}} at {{company_name}}. We'll update you soon on next steps.",
  },
]

export function normalizePhone(value, countryCode = '91') {
  const input = String(value ?? '').trim()
  if (!/^\+?[\d\s().-]+$/.test(input)) return ''
  let digits = input.replace(/\D/g, '')
  const international = input.startsWith('+') || digits.startsWith('00')
  digits = digits.replace(/^0+/, '')
  const localLength = countryCode === '61' ? 9 : 10
  if (!international && !(digits.startsWith(countryCode) && digits.length === countryCode.length + localLength)) {
    digits = countryCode + digits
  }
  return /^[1-9]\d{7,14}$/.test(digits) ? '+' + digits : ''
}

export function renderMessage(template, values) {
  return template.replace(/{{\s*(\w+)\s*}}/g, (placeholder, key) =>
    Object.hasOwn(values, key) ? values[key] : placeholder)
}

export function candidateMessageLinks(phone, message) {
  const text = encodeURIComponent(message.toWellFormed())
  return {
    whatsapp: `https://wa.me/${phone.slice(1)}?text=${text}`,
    sms: `sms:${phone}?body=${text}`,
  }
}

export const outcomeTemplates = {
  shortlisted: {
    label: 'Selected / Shortlisted',
    text: 'Hi {name}, congratulations! Following your walk-in interview ({token}) for {role}, you have been shortlisted. Our HR team will reach out shortly with next steps.',
  },
  on_hold: {
    label: 'On Hold / Talent Pool',
    text: 'Hi {name}, thank you for attending our walk-in interview ({token}) for {role}. We are keeping your profile in our priority talent pool and will contact you as soon as a matching slot opens.',
  },
  not_selected: {
    label: 'Not Selected (Polite Closure)',
    text: 'Hi {name}, thank you for taking the time to interview with us ({token}) for {role}. While we are moving forward with other candidates for this batch, we appreciate your interest and wish you the best.',
  },
  custom: { label: 'Custom Message' },
}

export function renderOutcomeMessage(template, values) {
  return template.replace(/{(name|role|token)}/g, (_, key) => values[key] ?? '')
}
