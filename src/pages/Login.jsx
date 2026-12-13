import { useState } from 'react'
import { RegionSelect, useRegion, validRegion } from '../context/RegionContext'
import { TrialButton } from '../components/PricingSection'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import CompanyLogoPicker from '../components/CompanyLogoPicker'
import { saveCompanyLogo } from '../lib/companyBranding'
import { supabase } from '../lib/supabase'
import { slugPattern, toSlug } from '../lib/toSlug'

const companyColumns = 'id, name, slug, logo_url, logo_path, city, is_active, created_at'

function CredentialsForm() {
  const { signIn, signUp } = useAuth()
  const [registering, setRegistering] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    setNotice('')

    try {
      const action = registering ? signUp : signIn
      const { data, error } = await action(fields.get('email').trim(), fields.get('password'))
      if (error) throw error
      if (registering && !data.session) {
        setNotice('Check your email for a confirmation link, then return here to sign in.')
      }
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h1 className="text-3xl font-bold">{registering ? 'Create an account' : 'Sign in to WalkInDesk'}</h1>
      <form className="mt-6 grid gap-4" onSubmit={submit}>
        <fieldset disabled={busy} className="grid gap-4">
          <label>Email<input name="email" type="email" autoComplete="email" required /></label>
          <label>Password
            <input key={registering} name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'} required />
          </label>
          <button className="primary-button">{busy ? 'Please wait…' : registering ? 'Sign up' : 'Sign in'}</button>
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </form>
      <button
        type="button"
        className="mt-5 underline underline-offset-4"
        disabled={busy}
        onClick={() => {
          setRegistering(!registering)
          setError('')
          setNotice('')
        }}
      >
        {registering ? 'Already have an account? Sign in' : 'New to WalkInDesk? Sign up'}
      </button>
    </>
  )
}

function CreateCompanyForm({ userId, initialRegion }) {
  const [region, setRegion] = useState(initialRegion)
  const { refreshCompany } = useAuth()
  const [name, setName] = useState('')
  const [file, setFile] = useState(null)
  const [workspace, setWorkspace] = useState(null)
  const [customSlug, setCustomSlug] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const slug = customSlug ?? toSlug(name)

  async function createCompany(city) {
    // An unfinished company remains visible to its creator under the onboarding policy.
    let { data: company, error } = await supabase.from('companies')
      .select(companyColumns).eq('slug', slug).maybeSingle()
    if (error) throw error

    if (!company) {
      const result = await supabase.from('companies')
        .insert({ name: name.trim(), city, slug, region })
        .select(companyColumns)
        .single()
      if (result.error?.code === '23505') {
        throw new Error('This URL slug is already in use. If you just created the company, retry with the same slug to finish setup.')
      }
      if (result.error) throw result.error
      company = result.data
    }

    const { error: membershipError } = await supabase.from('company_members')
      .insert({ company_id: company.id, user_id: userId, role: 'owner' })
    if (membershipError && membershipError.code !== '23505') throw membershipError
    return company
  }

  async function submit(event) {
    event.preventDefault()
    const city = new FormData(event.currentTarget).get('city')?.trim()
    if (!workspace && (!name.trim() || !city)) {
      setError('Enter a company name and city.')
      return
    }

    setBusy(true)
    setError('')
    try {
      const company = workspace ?? await createCompany(city)
      setWorkspace(company)
      if (file) await saveCompanyLogo(company, file)
      await refreshCompany()
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h1 className="text-3xl font-bold">Create Your Company</h1>
      <form className="mt-6 grid gap-4" onSubmit={submit}>
        <fieldset disabled={busy} className="grid gap-4">
          {!workspace && (
            <>
              <label>Company name<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
              <RegionSelect value={region} onChange={(event) => setRegion(event.target.value)} />
              <label>City<input name="city" autoComplete="address-level2" required /></label>
              <label>URL slug
                <input value={slug} onChange={(event) => setCustomSlug(event.target.value)}
                  pattern={slugPattern} title="Use lowercase letters, numbers, and single hyphens." required />
              </label>
              <p className="break-all text-sm">Application path <span className="font-mono">/apply/{slug}</span></p>
            </>
          )}
          <CompanyLogoPicker companyName={workspace?.name ?? name} logoUrl={workspace?.logo_url}
            file={file} onChange={setFile} optional />
          <button className="primary-button">{busy ? 'Saving company…' : workspace ? 'Finish setup' : 'Create company'}</button>
          {workspace && <button type="button" className="underline underline-offset-4" onClick={() => refreshCompany()}>
            Continue to dashboard
          </button>}
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
    </>
  )
}

export default function Login() {
  const { user, company, loading, error, refreshCompany } = useAuth()

  const { state } = useLocation()
  const { region } = useRegion()
  const selectedRegion = validRegion(state?.region) ?? region
  const plan = state?.tier?.replaceAll('_', ' ')
  if (user && company && plan) return (
    <main className="form-panel mx-auto my-12 grid max-w-md gap-4">
      <h1 className="text-xl font-bold">Start {plan} for {company.name} ({selectedRegion})</h1>
      <TrialButton tier={state.tier} region={selectedRegion} />
      <a href="/dashboard" className="underline">Continue without changing plans</a>
    </main>
  )
  if (user && company) return <Navigate to="/dashboard" replace />

  return (
    <main className="grid min-h-[70dvh] place-items-center px-4 py-10">
      <section className="form-panel w-full max-w-md">
        {plan && <p className="mb-3 font-semibold capitalize">Selected plan · {plan} ({selectedRegion})</p>}
        {loading ? <p role="status">Loading your account…</p> : user && error ? (
          <>
            <p className="form-error" role="alert">Could not load your company. {error.message}</p>
            <button type="button" className="primary-button mt-4" onClick={() => refreshCompany()}>Retry</button>
          </>
        ) : user ? <CreateCompanyForm initialRegion={selectedRegion} key={user.id} userId={user.id} /> : <CredentialsForm />}
      </section>
    </main>
  )
}
