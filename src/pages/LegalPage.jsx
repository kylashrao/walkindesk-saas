import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import PublicSiteLayout from '../components/PublicSiteLayout'

export default function LegalPage({ title, intro, children }) {
  return (
    <PublicSiteLayout>
      <main className="bg-slate-950 px-5 py-10 text-white sm:px-8 sm:py-16">
        <article className="mx-auto max-w-3xl">
          <header className="border-b border-slate-700 pb-8">
            <Link to="/" className="inline-flex min-h-11 items-center gap-2 rounded-sm font-semibold text-blue-200 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-200">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to Home
            </Link>
            <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
            <p className="mt-4 text-lg leading-relaxed text-slate-300">{intro}</p>
          </header>
          <div className="mt-8 grid gap-8">{children}</div>
        </article>
      </main>
    </PublicSiteLayout>
  )
}

export function LegalSection({ title, children }) {
  return (
    <section>
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <div className="mt-2 space-y-3 leading-relaxed text-slate-300">{children}</div>
    </section>
  )
}
