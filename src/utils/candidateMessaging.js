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
  if (!international && !(digits.startsWith(countryCode) && digits.length === countryCode.length + 10)) {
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
