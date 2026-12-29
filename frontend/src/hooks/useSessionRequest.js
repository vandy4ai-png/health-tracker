import { useCallback } from 'react'
import { apiRequest } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

/**
 * apiRequest for pages that need login. A 401 means the session has ended: the
 * user is logged out in the app and the result is null.
 */
export function useSessionRequest() {
  const { expireSession } = useAuth()

  return useCallback(
    async (path, options) => {
      try {
        return await apiRequest(path, options)
      } catch (error) {
        if (error.status !== 401) throw error
        expireSession()
        return null
      }
    },
    [expireSession],
  )
}
