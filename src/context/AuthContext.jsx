import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)
const membershipColumns = 'id, company_id, user_id, role, created_at'
const companyColumns = 'id, name, slug, logo_url, logo_path, city, is_active, created_at, plan_tier, plan_status, event_pass_expires_at, billing_region, region'

function requireAuth() {
  if (!supabase) {
    throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to use Supabase Auth.')
  }
  return supabase.auth
}

async function signIn(email, password) {
  return requireAuth().signInWithPassword({ email, password })
}

async function signUp(email, password) {
  return requireAuth().signUp({ email, password })
}

async function signOut() {
  return requireAuth().signOut()
}

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState({ session: null, loading: Boolean(supabase), error: null, revision: 0 })
  const [tenant, setTenant] = useState(null)
  const request = useRef(null)
  const sessionUserId = useRef(null)
  const sessionRevision = useRef(0)
  const user = auth.session?.user ?? null
  const userId = user?.id ?? null

  useEffect(() => {
    if (!supabase) return

    let active = true
    let receivedEvent = false

    function updateSession(session, error = null) {
      const nextUserId = session?.user?.id ?? null
      if (sessionUserId.current !== nextUserId) {
        request.current?.abort()
        sessionUserId.current = nextUserId
        sessionRevision.current += 1
        setTenant(null)
      }
      setAuth({ session, loading: false, error, revision: sessionRevision.current })
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      receivedEvent = true
      updateSession(session)
    })

    async function restoreSession() {
      try {
        const { data, error } = await supabase.auth.getSession()
        if (active && !receivedEvent) updateSession(data?.session ?? null, error)
      } catch (error) {
        if (active && !receivedEvent) updateSession(null, error)
      }
    }

    void restoreSession()
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const refreshCompany = useCallback(async () => {
    if (!userId || sessionRevision.current !== auth.revision) return

    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller

    setTenant((current) => ({
      userId,
      company: current?.userId === userId ? current.company : null,
      membership: current?.userId === userId ? current.membership : null,
      loading: true,
      error: null,
    }))

    try {
      const { data, error } = await supabase
        .from('company_members')
        .select(`${membershipColumns}, company:companies(${companyColumns})`)
        .eq('user_id', userId)
        .order('created_at')
        .order('id')
        .limit(1)
        .maybeSingle()
        .abortSignal(signal)

      if (error) throw error
      const { company = null, ...membership } = data ?? {}
      if (!signal.aborted) {
        setTenant({ userId, company, membership: data ? membership : null, loading: false, error: null })
      }
    } catch (error) {
      if (!signal.aborted) {
        setTenant({ userId, company: null, membership: null, loading: false, error })
      }
    }
  }, [auth.revision, userId])

  useEffect(() => {
    // Run database queries outside the Supabase auth event callback.
    void refreshCompany()
    return () => request.current?.abort()
  }, [refreshCompany])

  function updateCompany(companyId, changes) {
    if (sessionRevision.current !== auth.revision) return
    setTenant((current) => {
      if (current?.userId !== userId || current.company?.id !== companyId) return current
      return { ...current, company: { ...current.company, ...changes } }
    })
  }

  const currentTenant = tenant?.userId === userId ? tenant : null

  return (
    <AuthContext.Provider value={{
      signIn,
      signUp,
      signOut,
      refreshCompany,
      updateCompanyBranding: updateCompany,
      updateCompany,
      user,
      session: auth.session,
      company: currentTenant?.company ?? null,
      membership: currentTenant?.membership ?? null,
      loading: auth.loading || Boolean(userId && (!currentTenant || currentTenant.loading)),
      error: auth.error ?? currentTenant?.error ?? null,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider.')
  return context
}
