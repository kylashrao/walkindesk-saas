import { useState } from 'react'

export function prepareQuestions(items) {
  const questions = items.map(({ label, type, choices }) => ({
    label: label.trim(), type,
    ...(type === 'single-select' && { options: [...new Set(choices.split(',').map((s) => s.trim()).filter(Boolean))] }),
  }))
  if (questions.some((q) => !q.label || q.options?.length < 2) ||
    new Set(questions.map((q) => q.label)).size !== questions.length) {
    return { error: 'Use distinct questions and at least two choices for each single-select.' }
  }
  return { questions }
}

export function ScreeningFields({ items, setItems }) {
  function change(index, fields) {
    setItems(items.map((item, i) => i === index ? { ...item, ...fields } : item))
  }

  return (
    <fieldset className="grid gap-4">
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
            setItems(items.filter((_, i) => i !== index))
          }}>Remove question {index + 1}</button>
        </div>
      ))}
      {items.length < 5 && <button type="button" className="underline" onClick={() => {
        setItems([...items, { type: 'boolean', label: '', choices: '' }])
      }}>Add question</button>}
    </fieldset>
  )
}

export default function ScreeningEditor({ job, busy, onSave }) {
  const [items, setItems] = useState(() => job.custom_questions.map((q) => ({
    ...q, choices: q.options?.join(', ') ?? '',
  })))
  const [status, setStatus] = useState('')

  async function submit(event) {
    event.preventDefault()
    const { questions, error } = prepareQuestions(items)
    if (error) return setStatus(error)
    setStatus('Saving…')
    const saved = await onSave(questions)
    setStatus(saved ? `Questions saved for ${job.title}.` : 'Could not save. Check the job openings panel.')
  }

  return (
    <form className="w-full" aria-label={`Pre-screening for ${job.title}`} onSubmit={submit}>
      <fieldset className="grid gap-3 rounded-lg border border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#060b19]" disabled={busy}>
        <ScreeningFields items={items} setItems={(next) => {
          setStatus('')
          setItems(next)
        }} />
        <button type="submit" className="primary-button" aria-label={`Save questions for ${job.title}`}>Save questions</button>
        <p role="status" className="break-words text-sm empty:hidden">{status}</p>
      </fieldset>
    </form>
  )
}
