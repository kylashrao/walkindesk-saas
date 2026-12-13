import { ArrowRight, ClipboardCheck, LayoutList, Play, QrCode, ShieldCheck, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { useRegion } from '../context/RegionContext'
import PricingSection from '../components/PricingSection'
import DemoVideoModal from '../components/DemoVideoModal'
import PublicSiteLayout from '../components/PublicSiteLayout'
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

export default function Landing() {
  const { region } = useRegion()
  const [showDemo, setShowDemo] = useState(false)
  return (
    <PublicSiteLayout>
      <main>
        <section className="bg-slate-50 text-slate-950 dark:bg-slate-950 dark:text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
            <div>
              <h1 className="max-w-2xl text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                Walk-In Interviews, Open Interviews &amp; Hiring Events
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-700 dark:text-slate-300">
                Run walk-in interviews, open interviews, and hiring events with QR check-in and one live queue. Manage arrivals and interviews for stores, restaurants, warehouses, clinics, and local businesses from a shared HR dashboard.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/login" state={{ region }} className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-blue-800 px-4 py-3 text-sm font-bold text-white hover:bg-blue-900 dark:bg-blue-200 dark:text-slate-950 dark:hover:bg-blue-100">
                  HR Login / Get Started <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <button type="button" onClick={() => setShowDemo(true)}
                  className="inline-flex min-h-12 items-center gap-2.5 rounded-full border border-slate-300 bg-white dark:border-slate-500 dark:bg-slate-800/80 py-1.5 pl-1.5 pr-4 text-sm font-bold text-slate-950 transition dark:text-white hover:-translate-y-0.5 hover:bg-slate-100 hover:shadow-lg dark:hover:border-slate-300 dark:hover:bg-slate-700">
                  <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-blue-600 to-slate-900 text-white">
                    <Play className="size-4 fill-white" aria-hidden="true" />
                  </span>
                  View Demo
                </button>
                <Link to="/dashboard" className="inline-flex min-h-12 items-center rounded-lg border border-slate-500 px-4 py-3 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800">
                  Open HR Dashboard
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900 sm:p-7">
              <h2 className="text-xl font-bold">How QR check-in works</h2>
              <ol className="mt-2 divide-y divide-slate-700">
                {workflow.map(({ icon: Icon, title, description }) => (
                  <li key={title} className="flex items-start gap-4 py-4 last:pb-0">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-blue-200 text-blue-950">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="font-semibold">{title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">{description}</p>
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
        <PricingSection />
      </main>
      {showDemo && <DemoVideoModal onClose={() => setShowDemo(false)} />}
    </PublicSiteLayout>
  )
}
