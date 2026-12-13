import { regions } from '../context/RegionContext'
import { useState } from 'react'
import Modal from './Modal'
import { candidateMessageLinks, messageTemplates, normalizePhone, renderMessage } from '../utils/candidateMessaging'

function ChannelLinks({ phone, message, consent }) {
  const links = candidateMessageLinks(phone, message)
  return (
    <>
      <a className="rounded-lg bg-green-800 px-3 py-2 text-sm font-semibold text-white hover:bg-green-900"
        href={links.whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp</a>
      {consent && <a className="rounded-lg bg-blue-800 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-900"
        href={links.sms}>SMS</a>}
    </>
  )
}

function Composer({ phone, values, onClose }) {
  const [template, setTemplate] = useState(0)
  const [desk, setDesk] = useState('')
  const [draft, setDraft] = useState(null)
  const deskLabel = desk.trim() || values.desk_number
  const message = draft ?? renderMessage(messageTemplates[template].text, { ...values, desk_number: deskLabel })

  function changeDesk(event) {
    const next = event.target.value
    setDesk(next)
    if (draft !== null && template === 0) {
      setDraft(draft.replace(deskLabel, () => next.trim() || values.desk_number))
    }
  }

  return (
    <Modal title="Message Candidate" onClose={onClose}>
      <p className="text-sm">{values.candidate_name} · {phone}</p>
      <label>Template
        <select value={template} onChange={(event) => { setTemplate(Number(event.target.value)); setDraft(null) }}>
          {messageTemplates.map(({ label }, index) => <option key={label} value={index}>{label}</option>)}
        </select>
      </label>
      <label>Desk or room
        <input value={desk} onChange={changeDesk} placeholder="e.g. Desk 3" maxLength={80} />
      </label>
      <label>Message
        <textarea className="text-field" rows={5} maxLength={1500} value={message}
          onChange={(event) => setDraft(event.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        {message.trim() ? <ChannelLinks consent={values.smsConsent} phone={phone} message={message} /> : <p className="text-sm">Enter a message to continue.</p>}
      </div>
    </Modal>
  )
}

export default function CandidateMessaging({ candidate, companyName, jobTitle, status }) {
  const [composing, setComposing] = useState(false)
  const phone = normalizePhone(candidate.phone, regions[candidate.region].dial)
  if (!candidate.phone?.trim()) return null
  if (!phone) return <p className="text-sm">This phone number can’t be used for messaging.</p>

  const values = {
    smsConsent: candidate.sms_consent === true,
    candidate_name: candidate.full_name,
    company_name: companyName,
    job_title: jobTitle,
    desk_number: 'the reception desk',
    status,
  }
  const template = candidate.stage === 'selected' ? 1 : 0
  return (
    <div className="flex flex-wrap gap-2">
      <ChannelLinks consent={values.smsConsent} phone={phone} message={renderMessage(messageTemplates[template].text, values)} />
      <button type="button" className="rounded-lg border border-slate-500 px-3 py-2 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
        onClick={() => setComposing(true)}>Message Candidate</button>
      {composing && <Composer phone={phone} values={values} onClose={() => setComposing(false)} />}
    </div>
  )
}
