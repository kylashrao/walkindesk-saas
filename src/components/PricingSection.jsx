import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

const plans = [
  {
    tier: 'starter', name: 'Starter', US: '$0', IN: '₹0',
    description: 'For a single front desk or store testing walk-in hiring.',
    features: ['1 active QR code', 'Up to 25 check-ins/month', 'Live queue & digital arrival tokens', 'Single location'],
  },
  {
    tier: 'event_pass', name: 'Event Pass', US: '$49', IN: '₹1,499', period: ' one-time',
    description: 'For job fairs, career days, and seasonal hiring drives.',
    features: ['Unlimited check-ins for 7 days', 'Unlimited staff logins', 'ATS-ready CSV export', 'SMS status updates'],
  },
  {
    tier: 'growth', name: 'Growth', US: '$79', IN: '₹2,499', period: '/mo',
    description: 'For busy restaurants, clinics, and single-site operations.',
    features: ['Up to 5 active job QR codes', '500 check-ins/month', 'Custom pre-screening questions', 'Full ATS CSV export'],
  },
  {
    tier: 'multi_site', name: 'Multi-Site', US: '$199', IN: '₹6,999', period: '/mo',
    description: 'For multi-unit franchises, 3PL warehouses, and staffing agencies.',
    features: ['Multiple branch dashboards', 'Unlimited check-ins', 'Custom branding & screening questions', 'Priority support'],
  },
]

export function hasPremium(company) {
  return ['active', 'trialing'].includes(company.plan_status) &&
    (['growth', 'multi_site'].includes(company.plan_tier) ||
      (company.plan_tier === 'event_pass' && Date.parse(company.event_pass_expires_at) > Date.now()))
}

export function TrialButton({ tier, region }) {
  const { company, loading, refreshCompany } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function activate() {
    if (!company) return navigate('/login', { state: { tier, region } })
    setBusy(true)
    const { error } = await supabase.rpc('select_company_plan', {
      p_plan_tier: tier, p_billing_region: region,
    })
    if (error) {
      setError(error.message)
      setBusy(false)
      return
    }
    await refreshCompany()
    navigate('/dashboard', { replace: true })
  }

  return (
    <>
      <button type="button" className="primary-button w-full" disabled={busy || loading} onClick={activate}>
        {busy ? 'Activating…' : 'Try for free →'}
      </button>
      {error && <p role="alert" className="form-error">{error}</p>}
    </>
  )
}

export default function PricingSection() {
  const location = useLocation()
  const [region, setRegion] = useState(() =>
    Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Kolkata' ? 'IN' : 'US')
  useEffect(() => {
    if (location.hash === '#pricing') document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth' })
  }, [location])

  return (
    <section id="pricing" className="bg-[#f8fafc] px-5 py-16 dark:bg-[#060b19]">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-3xl font-bold">Pricing</h2>
          <div className="flex rounded-full border border-slate-400 p-1" role="group" aria-label="Currency">
            {Object.entries({ US: 'USD ($)', IN: 'INR (₹)' }).map(([value, label]) => (
              <button key={value} aria-pressed={region === value} onClick={() => setRegion(value)}
                className="rounded-full px-4 py-2 text-sm font-semibold aria-pressed:bg-blue-800 aria-pressed:text-white">{label}</button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => (
            <article key={plan.tier} className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-[#0d1526]">
              <h3 className="text-xl font-semibold">{plan.name}</h3>
              <p><strong className="text-3xl">{plan[region]}</strong>{plan.period}</p>
              <p className="text-sm text-slate-700 dark:text-slate-300">{plan.description}</p>
              <ul className="grid flex-1 content-start gap-3 text-sm">
                {plan.features.map((feature) => <li key={feature} className="flex gap-2">
                  <Check aria-hidden="true" className="size-5 shrink-0 text-blue-800 dark:text-blue-300" />{feature}
                </li>)}
              </ul>
              <TrialButton tier={plan.tier} region={region} />
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
