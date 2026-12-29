import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function Layout() {
  const { user, loading, logout } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const { pathname } = useLocation()

  // A message belongs to the page it appeared on.
  useEffect(() => setError(''), [pathname])

  async function handleLogout() {
    setError('')
    try {
      await logout()
      navigate('/login', { replace: true, state: null })
    } catch (failure) {
      setError(`Logout failed: ${failure.message}`)
    }
  }

  return (
    <>
      <header className="header">
        <Link to="/" className="brand">
          Health Tracker
        </Link>
        <nav>
          {/* Nothing until the login state is known, to avoid showing the wrong links. */}
          {loading ? null : user ? (
            <>
              <Link to="/calories">Calories</Link>
              <Link to="/activity">Activity</Link>
              <Link to="/profile">Profile</Link>
              <button type="button" className="link" onClick={handleLogout}>
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login">Log in</Link>
              <Link to="/signup">Sign up</Link>
            </>
          )}
        </nav>
      </header>
      <main className="container">
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <Outlet />
      </main>
    </>
  )
}
