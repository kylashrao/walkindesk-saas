import { formatDate, regions } from '../context/RegionContext'
import { useEffect, useRef, useState } from 'react'
import Modal from './Modal'
import { supabase } from '../lib/supabase'
import { candidateMessageLinks, normalizePhone, outcomeTemplates, renderOutcomeMessage } from '../utils/candidateMessaging'

const channels = { whatsapp: 'WhatsApp', sms: 'SMS' }

export default function BulkOutcomeNotification({ candidates, companyId, jobTitle, reload, onClose }) {
  const [template, setTemplate] = useState('shortlisted')
  const [customMessage, setCustomMessage] = useState('')
  const [channel, setChannel] = useState('whatsapp')
  const [autoAdvance, setAutoAdvance] = useState(false)
  const [records, setRecords] = useState({})
  const [pendingId, setPendingId] = useState(null)
  const [nextId, setNextId] = useState(null)
  const [sendError, setSendError] = useState(null)
  const [copyFeedback, setCopyFeedback] = useState('')
  const [manualCopy, setManualCopy] = useState('')
  const sendButtons = useRef(new Map())
  const pending = useRef(false)

  const templateText = template === 'custom' ? customMessage : outcomeTemplates[template].text
  const eligible = candidates.filter((candidate) => !candidate.is_locked_overage &&
    (channel !== 'sms' || candidate.sms_consent === true))
  const queue = eligible.map((candidate) => ({
    candidate,
    phone: normalizePhone(candidate.phone, regions[candidate.region].dial),
    message: renderOutcomeMessage(templateText, {
      name: candidate.full_name,
      role: jobTitle(candidate.job_opening_id),
      token: candidate.token_code,
    }).trim(),
  }))
  const sentCount = queue.filter(({ candidate }) => records[candidate.id]?.sent).length

  useEffect(() => {
    if (!nextId) return
    sendButtons.current.get(nextId)?.focus()
    setNextId(null)
  }, [nextId])

  async function copyList() {
    const list = queue.map(({ candidate, phone, message }) =>
      [candidate.full_name, phone || candidate.phone || 'No phone', candidate.token_code, message].join('\n')
    ).join('\n\n')
    try {
      await navigator.clipboard.writeText(list)
      setManualCopy('')
      setCopyFeedback('Personalized list copied.')
    } catch {
      setManualCopy(list)
      setCopyFeedback('Select and copy the personalized list below.')
    }
  }

  async function send(row, index) {
    const { candidate, phone, message } = row
    if (pending.current || records[candidate.id]?.sent) return
    let record = records[candidate.id]
    setSendError(null)

    if (!record) {
      if (!phone || !message) return
      const link = candidateMessageLinks(phone, message)[channel]
      if (channel === 'whatsapp') {
        const tab = window.open('about:blank', '_blank')
        if (!tab) {
          setSendError({ id: candidate.id, text: 'WhatsApp could not open. Allow pop-ups or copy the personalized list.' })
          return
        }
        tab.opener = null
        tab.location.replace(link)
      } else {
        window.location.href = link
      }
      record = { template, message, channel, openedAt: new Date().toISOString() }
      setRecords((current) => ({ ...current, [candidate.id]: record }))
    }

    pending.current = true
    setPendingId(candidate.id)
    try {
      const { error } = await supabase.from('candidates')
        .update({ last_notified_at: record.openedAt, last_notification_type: record.template })
        .eq('company_id', companyId).eq('id', candidate.id).select('id').single()
      if (error) throw error
      setRecords((current) => ({ ...current, [candidate.id]: { ...record, sent: true } }))
      void reload()
      if (autoAdvance) {
        const next = queue.slice(index + 1).find((item) =>
          !records[item.candidate.id]?.sent && (records[item.candidate.id] || (item.phone && item.message)))
        if (next) setNextId(next.candidate.id)
      }
    } catch {
      setSendError({ id: candidate.id, text: 'The message composer was opened. Retry Mark Sent to save the record.' })
    } finally {
      pending.current = false
      setPendingId(null)
    }
  }

  return (
    <Modal title="Notify Selected Candidates" wide onClose={() => { if (!pending.current) onClose() }}>
      <p className="text-sm">Open each candidate’s message, then send it from WhatsApp or your SMS app. WalkInDesk marks the row as Sent when it records the handoff to the app.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Template
          <select value={template} onChange={(event) => setTemplate(event.target.value)}>
            {Object.entries(outcomeTemplates).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>Channel
          <select value={channel} onChange={(event) => {
            setChannel(event.target.value)
            setManualCopy('')
            setCopyFeedback('')
          }}>
            {Object.entries(channels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      {eligible.length < candidates.length && <p role="status">
        Skipped {candidates.length - eligible.length} candidates with locked details{channel === 'sms' && ' or no SMS opt-in'}.
      </p>}
      {template === 'custom' && (
        <label>Custom message
          <textarea className="text-field" rows={4} value={customMessage} maxLength={1500}
            placeholder="Hi {name}, thank you for interviewing for {role} ({token})."
            onChange={(event) => setCustomMessage(event.target.value)} />
          <span className="text-sm font-normal">Use {'{name}'}, {'{role}'}, and {'{token}'} to personalize each message.</span>
        </label>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="m-0 size-4 shrink-0 accent-blue-600" checked={autoAdvance}
            onChange={(event) => setAutoAdvance(event.target.checked)} />
          Auto-Advance Next
        </label>
        <button type="button" className="rounded-lg border border-slate-500 px-3 py-2 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          disabled={!templateText.trim() || !queue.length} onClick={copyList}>Copy Personalized List</button>
      </div>
      {copyFeedback && <p className="text-sm" role="status">{copyFeedback}</p>}
      {manualCopy && <textarea aria-label="Personalized list" className="text-field" rows={5} readOnly
        value={manualCopy} onFocus={(event) => event.target.select()} />}
      <p className="text-sm font-semibold" role="status">{sentCount} of {queue.length} marked Sent</p>
      <ol className="grid gap-3" aria-label="Notification queue">
        {queue.map((row, index) => {
          const { candidate, phone, message } = row
          const record = records[candidate.id]
          return (
            <li key={candidate.id} className="grid min-w-0 gap-2 rounded-lg border border-slate-300 p-3 dark:border-slate-700">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="break-words font-semibold">{candidate.full_name}</h3>
                  <span className="rounded border px-2 py-1 text-xs font-semibold">{candidate.sms_consent ? 'SMS opted in' : 'No SMS opt-in'}</span>
                  <p className="break-all text-sm">{phone || candidate.phone || 'No phone'} · {candidate.token_code}</p>
                </div>
                {record?.sent ? (
                  <span className="rounded-md bg-green-800 px-2 py-1 text-sm font-semibold text-white">Sent · {channels[record.channel]}</span>
                ) : (
                  <button type="button" className="primary-button text-sm"
                    ref={(element) => {
                      if (element) sendButtons.current.set(candidate.id, element)
                      else sendButtons.current.delete(candidate.id)
                    }}
                    aria-label={(record ? 'Retry Mark Sent' : 'Send & Mark Sent') + ' for ' + candidate.full_name}
                    disabled={pendingId !== null || (!record && (!phone || !message))}
                    onClick={() => send(row, index)}>
                    {pendingId === candidate.id ? 'Marking Sent…' : record ? 'Retry Mark Sent' : 'Send & Mark Sent'}
                  </button>
                )}
              </div>
              <p className="whitespace-pre-wrap break-words text-sm">{record?.message ?? (message || 'Enter a custom message to preview.')}</p>
              {!phone && !record && <p className="text-sm">A valid phone number is required.</p>}
              {sendError?.id === candidate.id && <p className="form-error" role="alert">{sendError.text}</p>}
              {!record && candidate.last_notified_at && (
                <p className="text-sm">Last marked Sent · {outcomeTemplates[candidate.last_notification_type]?.label} · {' '}
                  <time dateTime={candidate.last_notified_at}>{formatDate(candidate.last_notified_at, candidate.region, candidate.timeZone)}</time>
                </p>
              )}
            </li>
          )
        })}
      </ol>
    </Modal>
  )
}
