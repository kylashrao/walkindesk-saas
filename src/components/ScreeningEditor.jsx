import { useState } from 'react'

export default function ScreeningEditor({ job, busy, onSave }) {
  const [items, setItems] = useState(() => job.custom_questions.map((q) => ({
    ...q, choices: q.options?.join(', ') ?? '',
  })))
  const [status, setStatus] = useState('')

  function change(index, fields) {
    setStatus('')
    setItems(items.map((item, i) => i === index ? { ...item, ...fields } : item))
  }

  async function submit(event) {
    event.preventDefault()
    const questions = items.map(({ label, type, choices }) => ({
      label: label.trim(), type,
      ...(type === 'single-select' && { options: [...new Set(choices.split(',').map((s) => s.trim()).filter(Boolean))] }),
    }))
    if (questions.some((q) => !q.label || q.options?.length < 2) ||
      new Set(questions.map((q) => q.label)).size !== questions.length) {
      setStatus('Use distinct questions and at least two choices for each single-select.')
      return
    }
    setStatus(await onSave(questions) ? 'Questions saved.' : 'Could not save. Check the job openings panel.')
  }

  return (
    <form className="form-panel mb-5 print:hidden" onSubmit={submit}>
      <fieldset className="grid gap-4" disabled={busy}>
        <legend className="mb-3 font-semibold">Pre-screening questions ({items.length}/5)</legend>
        {items.map(({ type, label, choices }, index) => (
          <div key={index} className="grid gap-2 border-t border-slate-400 pt-3">
            <label>Question {index + 1}
              <input required value={label} maxLength={150} onChange={(e) => change(index, { label: e.target.value })} />
            </label>
            <label>Answer type
              <select value={type} onChange={(e) => change(index, { type: e.target.value })}>
                <option value="boolean">Yes / No</option>
                <option value="single-select">Single select</option>
                <option value="short-text">Short text</option>
              </select>
            </label>
            {type === 'single-select' && <label>Choices (comma-separated)
              <input required value={choices} onChange={(e) => change(index, { choices: e.target.value })} />
            </label>}
            <button type="button" className="justify-self-start underline" onClick={() => {
              setStatus('')
              setItems(items.filter((_, i) => i !== index))
            }}>Remove question {index + 1}</button>
          </div>
        ))}
        {items.length < 5 && <button type="button" className="underline" onClick={() => {
          setStatus('')
          setItems([...items, { type: 'boolean', label: '', choices: '' }])
        }}>Add question</button>}
        <button className="primary-button">Save questions</button>
        <p role="status" className="empty:hidden">{status}</p>
      </fieldset>
    </form>
  )
}
