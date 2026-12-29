import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { apiRequest } from '../api/client.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  // True from "Log out" until the logged-out page appears.
  const [loggedOut, setLoggedOut] = useState(false)

  // Restore the login after a page refresh.
  useEffect(() => {
    apiRequest('/auth/me')
      .then(setUser)
      .catch((error) => {
        if (error.status !== 401) setLoadError(error.message)
      })
      .finally(() => setLoading(false))
  }, [])

  async function signup(values) {
    setUser(await apiRequest('/auth/signup', { method: 'POST', body: values }))
    setLoadError('')
  }

  async function login(values) {
    setUser(await apiRequest('/auth/login', { method: 'POST', body: values }))
    setLoadError('')
  }

  async function logout() {
    await apiRequest('/auth/logout', { method: 'POST' })
    setLoggedOut(true)
    setUser(null)
  }

  const finishLogout = useCallback(() => setLoggedOut(false), [])
  // For a 401 from a later call: the session has ended on the server.
  const expireSession = useCallback(() => setUser(null), [])

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        loadError,
        loggedOut,
        signup,
        login,
        logout,
        finishLogout,
        expireSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
