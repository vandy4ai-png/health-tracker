import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

/** Pages for logged-in users only. */
export function ProtectedRoute() {
  const { user, loading, loggedOut } = useAuth()
  const location = useLocation()

  if (loading) return <p>Loading…</p>
  if (!user) {
    // After "Log out", the next login should not return to this page.
    const state = loggedOut ? null : { from: location.pathname }
    return <Navigate to="/login" replace state={state} />
  }
  return <Outlet />
}

/** Pages such as login and signup, hidden once logged in. */
export function GuestRoute() {
  const { user, loading, finishLogout } = useAuth()
  const location = useLocation()

  useEffect(() => finishLogout(), [finishLogout])

  if (loading) return <p>Loading…</p>
  if (user) return <Navigate to={location.state?.from ?? '/'} replace />
  return <Outlet />
}
