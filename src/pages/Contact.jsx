import { useState } from 'react'
import PublicSiteLayout from '../components/PublicSiteLayout'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

const contacts = {
  support: {
    title: 'Technical Support & Onboarding',
    email: 'support@walkindeskapp.com',
    description: 'Workspace setup, QR check-in help, and account support.',
  },
  sales: {
    title: 'Sales, Demos & Partnerships',
    email: 'hello@walkindeskapp.com',
    description: 'Multi-location teams, enterprise walk-in drives, and general inquiries.',
  },
}

function ContactCard({ title, email, description }) {
  const [feedback, setFeedback] = useState('')

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(email)
      setFeedback('Copied!')
    } catch {
      setFeedback('Select the email address to copy it.')
    }
  }

  return (
    <section className="form-panel grid content-start gap-3">
      <h2 className="text-xl font-bold">{title}</h2>
      <p>{description}</p>
      <a className="break-all font-semibold text-blue-800 underline dark:text-blue-200" href={`mailto:${email}`}>{email}</a>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="primary-button" onClick={copyEmail}>Copy Email</button>
        <span role="status" className="text-sm">{feedback}</span>
      </div>
    </section>
  )
}

const topics = {
  setup: { label: 'Workspace setup & onboarding', route: 'support' },
  check_in: { label: 'QR check-in help', route: 'support' },
  account: { label: 'Account support', route: 'support' },
  sales: { label: 'Sales, demos & partnerships', route: 'sales' },
  general: { label: 'General inquiry', route: 'sales' },
}

function InquiryForm() {
  const { user, loading } = useAuth()
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)

  async function submit(event) {
    event.preventDefault()
    if (busy || loading) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const name = fields.get('name').trim()
    const email = fields.get('email').trim()
    const topic = fields.get('topic')
    const message = fields.get('message').trim()
    if (!name || !email || !Object.hasOwn(topics, topic) || !message) {
      setFeedback({ error: true, text: 'Complete each field to continue.' })
      return
    }

    const { label, route } = topics[topic]
    const recipient = contacts[route].email
    const subject = encodeURIComponent(`WalkInDesk inquiry — ${label}`)
    const body = encodeURIComponent(`Name: ${name}\r\nWork email: ${email}\r\n\r\n${message}`.toWellFormed())
    const mailto = `mailto:${recipient}?subject=${subject}&body=${body}`
    if (!user) {
      setFeedback({ text: 'Send your inquiry from your email app.', mailto })
      window.location.href = mailto
      return
    }

    setBusy(true)
    setFeedback(null)
    try {
      const { error } = await supabase.from('contact_messages').insert({ name, email, topic, message })
      if (error) throw error
      form.reset()
      setFeedback({ text: 'Your inquiry was submitted.' })
    } catch {
      setFeedback({ error: true, text: 'We couldn’t submit your inquiry. Try again or open it in your email app.', mailto })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="form-panel">
      <h2 className="text-xl font-bold">Contact Inquiry</h2>
      <form className="mt-4" onSubmit={submit}>
        <fieldset className="grid gap-4" disabled={busy || loading}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>Name<input name="name" autoComplete="name" maxLength={120} required /></label>
            <label>Work Email<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
          </div>
          <label>Topic
            <select name="topic" defaultValue="" required>
              <option value="" disabled>Choose a topic</option>
              {Object.entries(topics).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Message<textarea name="message" className="text-field" rows={5} maxLength={1000} required /></label>
          <button className="primary-button justify-self-start">
            {busy ? 'Submitting…' : user ? 'Submit inquiry' : 'Open email draft'}
          </button>
        </fieldset>
        {feedback && (
          <div className="mt-3 text-sm">
            <p className={feedback.error ? 'form-error' : undefined} role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>
            {feedback.mailto && <a href={feedback.mailto} className="underline">Open email draft</a>}
          </div>
        )}
      </form>
    </section>
  )
}

export default function Contact() {
  return (
    <PublicSiteLayout>
      <main className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:px-8 sm:py-16">
        <h1 className="text-4xl font-bold tracking-tight">Contact WalkInDesk</h1>
        <div className="grid gap-4 md:grid-cols-2">
          {Object.values(contacts).map((contact) => <ContactCard key={contact.email} {...contact} />)}
        </div>
        <InquiryForm />
      </main>
    </PublicSiteLayout>
  )
}
