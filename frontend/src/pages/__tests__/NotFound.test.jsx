import { screen } from '@testing-library/react'
import { loggedIn, loggedOut, mockApi } from '../../test-utils/mockApi.js'
import { currentPath, renderApp } from '../../test-utils/renderApp.jsx'

describe('unknown paths', () => {
  it.each([
    ['logged-out', loggedOut, 'Log in', '/login'],
    ['logged-in', loggedIn, 'Welcome, Demo Person', '/'],
  ])(
    'shows "Page not found" to a %s visitor, with a working "Go home" link',
    async (_case, me, heading, destination) => {
      mockApi({ 'GET /api/auth/me': me })
      const { user } = renderApp('/no/such/page')
      expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()

      await user.click(screen.getByRole('link', { name: 'Go home' }))

      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
      expect(currentPath()).toBe(destination)
    },
  )
})
