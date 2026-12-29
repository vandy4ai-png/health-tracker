// "Return to the page first requested" is checked with a made-up protected route
// and with the app's own /profile page.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '../../context/AuthContext.jsx'
import Login from '../../pages/Login.jsx'
import { activityRoutes } from '../../test-utils/activity.js'
import { calorieRoutes, useFixedToday } from '../../test-utils/calories.js'
import { button, fillLogin } from '../../test-utils/forms.js'
import { USER, loggedOut, mockApi, reply, requestsTo } from '../../test-utils/mockApi.js'
import { notSetUp } from '../../test-utils/profile.js'
import { currentPath, renderApp } from '../../test-utils/renderApp.jsx'
import { GuestRoute, ProtectedRoute } from '../RouteGuards.jsx'

describe('route guards', () => {
  useFixedToday()

  it('shows a logged-out visitor to /profile the login page, then returns there after login', async () => {
    mockApi({
      'GET /api/auth/me': loggedOut,
      'POST /api/auth/login': () => reply(200, USER),
      'GET /api/profile': notSetUp,
    })
    const { user } = renderApp('/profile')
    await screen.findByRole('heading', { name: 'Log in' })
    expect(currentPath()).toBe('/login')
    expect(screen.queryByRole('heading', { name: 'Your profile' })).not.toBeInTheDocument()
    expect(requestsTo('GET', '/api/profile')).toHaveLength(0)

    await fillLogin(user)
    await user.click(button('Log in'))

    expect(await screen.findByRole('heading', { name: 'Your profile' })).toBeInTheDocument()
    expect(currentPath()).toBe('/profile')
  })

  it('shows a logged-out visitor to /activity the login page, then returns there after login', async () => {
    mockApi(
      activityRoutes({
        routes: {
          'GET /api/auth/me': loggedOut,
          'POST /api/auth/login': () => reply(200, USER),
        },
      }),
    )
    const { user } = renderApp('/activity')
    await screen.findByRole('heading', { name: 'Log in' })
    expect(currentPath()).toBe('/login')
    expect(screen.queryByRole('heading', { name: 'Activity tracker' })).not.toBeInTheDocument()
    // Nothing about activity is requested for a visitor who is not logged in.
    expect(global.fetch.mock.calls.filter(([url]) => url.startsWith('/api/activity'))).toEqual([])

    await fillLogin(user)
    await user.click(button('Log in'))

    expect(await screen.findByRole('heading', { name: 'Activity tracker' })).toBeInTheDocument()
    expect(currentPath()).toBe('/activity')
    expect(await screen.findByRole('button', { name: 'Save steps' })).toBeInTheDocument()
  })

  it('shows a logged-out visitor to /calories the login page, then returns there after login', async () => {
    mockApi(
      calorieRoutes({
        routes: {
          'GET /api/auth/me': loggedOut,
          'POST /api/auth/login': () => reply(200, USER),
        },
      }),
    )
    const { user } = renderApp('/calories')
    await screen.findByRole('heading', { name: 'Log in' })
    expect(currentPath()).toBe('/login')
    expect(screen.queryByRole('heading', { name: 'Calorie tracker' })).not.toBeInTheDocument()
    // Nothing about meals is requested for a visitor who is not logged in.
    expect(global.fetch.mock.calls.filter(([url]) => url.startsWith('/api/meals'))).toEqual([])

    await fillLogin(user)
    await user.click(button('Log in'))

    expect(await screen.findByRole('heading', { name: 'Calorie tracker' })).toBeInTheDocument()
    expect(currentPath()).toBe('/calories')
    expect(await screen.findByRole('button', { name: 'Add meal' })).toBeInTheDocument()
  })

  it('returns the visitor to the page first requested after logging in', async () => {
    mockApi({ 'GET /api/auth/me': loggedOut, 'POST /api/auth/login': () => reply(200, USER) })
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/reports']}>
        <AuthProvider>
          <Routes>
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<h1>Home page</h1>} />
              <Route path="/reports" element={<h1>Reports page</h1>} />
            </Route>
            <Route element={<GuestRoute />}>
              <Route path="/login" element={<Login />} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { name: 'Log in' })

    await fillLogin(user)
    await user.click(button('Log in'))

    expect(await screen.findByRole('heading', { name: 'Reports page' })).toBeInTheDocument()
  })
})
