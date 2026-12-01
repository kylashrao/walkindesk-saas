import { ArrowRight, ClipboardCheck, LayoutList, QrCode, ShieldCheck, Smartphone } from 'lucide-react'
import { Link } from 'react-router-dom'

const workflow = [
  {
    icon: QrCode,
    title: 'Print a QR standee',
    description: 'Set up a general walk-in or create a code for a specific job. Place it at reception.',
  },
  {
    icon: Smartphone,
    title: 'Candidates scan and check in',
    description: 'They complete a short form on their phone and receive a digital arrival token.',
  },
  {
    icon: ClipboardCheck,
    title: 'HR sees arrivals live',
    description: 'Review the queue, move candidates through interview stages, and save ratings and notes.',
  },
]

const privacy = [
  { title: 'Candidate consent', description: 'The check-in form asks candidates to agree to how their information is used before they submit.' },
  { title: 'Company-scoped access', description: 'Database policies scope candidate records to the hiring company.' },
  { title: 'Private resume storage', description: 'Authorized team members open resumes using links that expire after 60 seconds.' },
]

const industries = [
  { title: 'Retail & Hospitality', description: 'Staff stores, restaurants, and hotels during seasonal hiring drives.' },
  { title: 'Warehousing & Logistics', description: 'Check in candidates for fulfillment, warehouse, and delivery roles.' },
  { title: 'Healthcare & Clinics', description: 'Organize open interviews for clinical and front-desk roles.' },
  { title: 'Local Agencies & SMBs', description: 'Keep arrivals moving at local job fairs and small business hiring events.' },
]

const footerLinks = [
  { to: '/privacy', label: 'Privacy Policy' },
  { to: '/terms', label: 'Terms of Service' },
  { to: '/login', label: 'HR Login' },
  { to: '/dashboard', label: 'HR Dashboard' },
]

export default function Landing() {
  return (
    <div className="bg-white text-slate-950 dark:bg-slate-950 dark:text-white">
      <header className="border-b border-slate-200 dark:border-slate-800">
        <nav aria-label="Main navigation" className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link to="/" className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight">
            <span className="grid size-9 place-items-center rounded-lg bg-blue-800 text-white">
              <QrCode className="size-5" aria-hidden="true" />
            </span>
            WalkInDesk
          </Link>
          <Link to="/login" className="text-sm font-semibold underline-offset-4 hover:underline">HR Login</Link>
        </nav>
      </header>

      <main>
        <section className="bg-slate-950 text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
            <div>
              <h1 className="max-w-2xl text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                Walk-In Interviews, Open Interviews &amp; Hiring Events
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-300">
                Run walk-in interviews, open interviews, and hiring events with QR check-in and one live queue. Manage arrivals and interviews for stores, restaurants, warehouses, clinics, and local businesses from a shared HR dashboard.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/login" className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-blue-200 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-blue-100 focus-visible:outline-white">
                  HR Login / Get Started <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <Link to="/dashboard" className="inline-flex min-h-12 items-center rounded-lg border border-slate-500 px-4 py-3 text-sm font-semibold hover:bg-slate-800 focus-visible:outline-white">
                  Open HR Dashboard
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-700 bg-slate-900 p-5 sm:p-7">
              <h2 className="text-xl font-bold">How QR check-in works</h2>
              <ol className="mt-2 divide-y divide-slate-700">
                {workflow.map(({ icon: Icon, title, description }) => (
                  <li key={title} className="flex items-start gap-4 py-4 last:pb-0">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-blue-200 text-blue-950">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="font-semibold">{title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-300">{description}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
            <h2 className="text-2xl font-bold tracking-tight">Built for High-Traffic Hiring Teams</h2>
            <ul className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
              {industries.map(({ title, description }) => (
                <li key={title} className="border-l-2 border-blue-700 pl-4 dark:border-blue-300">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">{description}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-6 dark:border-slate-700 dark:bg-slate-900 sm:p-8">
            <LayoutList className="mb-4 size-6 text-blue-800 dark:text-blue-200" aria-hidden="true" />
            <h2 className="text-2xl font-bold tracking-tight">Less admin for small hiring teams</h2>
            <ul className="mt-5 grid list-disc gap-3 pl-5 leading-relaxed marker:text-blue-800 dark:marker:text-blue-200">
              <li>Spend less time collecting paper forms and retyping candidate details.</li>
              <li>See who’s waiting, in interview, or selected from a shared dashboard.</li>
              <li>Filter by opening or stage and export the matching candidates to CSV for follow-up.</li>
            </ul>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-6 dark:border-slate-700 dark:bg-slate-900 sm:p-8">
            <ShieldCheck className="mb-4 size-6 text-blue-800 dark:text-blue-200" aria-hidden="true" />
            <h2 className="text-2xl font-bold tracking-tight">Privacy &amp; compliance</h2>
            <dl className="mt-5 grid gap-3">
              {privacy.map(({ title, description }) => (
                <div key={title}>
                  <dt className="font-semibold">{title}</dt>
                  <dd className="mt-0.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">{description}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </main>
      <footer className="border-t border-slate-200 dark:border-slate-800">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 py-5 sm:px-8">
          <p className="font-semibold">WalkInDesk</p>
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-6 gap-y-1">
              {footerLinks.map(({ to, label }) => (
                <li key={to}>
                  <Link to={to} className="inline-flex min-h-11 items-center rounded-sm text-sm font-medium text-slate-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:text-slate-200 dark:focus-visible:outline-blue-200">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  )
}
