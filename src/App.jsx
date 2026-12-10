import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import Login from './pages/Login'
import Privacy from './pages/Privacy'
import Terms from './pages/Terms'
import PublicSiteLayout from './components/PublicSiteLayout'

const Contact = lazy(() => import('./pages/Contact'))
const Landing = lazy(() => import('./pages/Landing'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Settings = lazy(() => import('./pages/Settings'))
const CheckIn = lazy(() => import('./pages/CheckIn'))
const checkInPage = (
  <Suspense fallback={<main className="p-8" role="status">Loading check-in…</main>}>
    <PublicSiteLayout showThemeToggle={false}><CheckIn /></PublicSiteLayout>
  </Suspense>
)

function RequireHr({ children }) {
  const { user, company, membership, loading } = useAuth()
  if (loading) return <main className="p-8" role="status">Loading your account…</main>
  if (!user || !company) return <Navigate to="/login" replace />
  if (membership?.role !== 'owner' && membership?.role !== 'hr_manager') {
    return <main className="p-8">This page is available to company owners and HR managers.</main>
  }
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={(
        <Suspense fallback={<main className="p-8" role="status">Loading WalkInDesk…</main>}>
          <Landing />
        </Suspense>
      )} />
      <Route path="/apply/:companySlug/:jobSlug?" element={checkInPage} />
      <Route path="/login" element={<PublicSiteLayout><Login /></PublicSiteLayout>} />
      <Route path="/contact" element={(
        <Suspense fallback={<main className="p-8" role="status">Loading contact page…</main>}>
          <Contact />
        </Suspense>
      )} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/dashboard" element={(
        <RequireHr>
          <Suspense fallback={<main className="p-8" role="status">Loading dashboard…</main>}>
            <Dashboard />
          </Suspense>
        </RequireHr>
      )} />
      <Route path="/settings" element={(
        <RequireHr>
          <Suspense fallback={<main className="p-8" role="status">Loading settings…</main>}>
            <Settings />
          </Suspense>
        </RequireHr>
      )} />
      <Route path="*" element={<main className="p-8">Page unavailable.</main>} />
    </Routes>
  )
}
