// Session behavior on load and the access rules, exercised through the whole app.
import { screen } from '@testing-library/react'
import {
  deferred,
  emptyReply,
  loggedIn,
  loggedOut,
  mockApi,
  networkError,
  reply,
  requestsTo,
} from '../../test-utils/mockApi.js'
import { currentPath, renderApp } from '../../test-utils/renderApp.jsx'

const findHome = () => screen.findByRole('heading', { name: 'Welcome, Demo Person' })

describe('restoring the session on load', () => {
  it('asks /api/auth/me who is logged in', async () => {
    mockApi({ 'GET /api/auth/me': loggedIn })

    renderApp('/')
    await findHome()

    expect(requestsTo('GET', '/api/auth/me')).toHaveLength(1)
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })

  it('keeps the user logged in after a reload', async () => {
    mockApi({ 'GET /api/auth/me': loggedIn })
    const first = renderApp('/')
    await findHome()
    first.unmount()

    renderApp('/')

    expect(await findHome()).toBeInTheDocument()
    expect(screen.getByText('demo@example.com')).toBeInTheDocument()
    expect(screen.getByText('9876543210')).toBeInTheDocument()
    expect(currentPath()).toBe('/')
  })

  it.each(['/', '/login', '/signup'])('shows "Loading…" on %s until the answer arrives', async (path) => {
    const pending = deferred()
    mockApi({ 'GET /api/auth/me': pending.handler })

    renderApp(path)

    expect(screen.getByText('Loading…')).toBeInTheDocument()
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
    expect(currentPath()).toBe(path)

    pending.resolve(loggedOut())
    expect(await screen.findByRole('heading')).toBeInTheDocument()
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
  })
})

describe('access rules', () => {
  it('sends a logged-out visitor from "/" to the login page without an error', async () => {
    mockApi({ 'GET /api/auth/me': loggedOut })

    renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/Could not reach the server/)).not.toBeInTheDocument()
  })

  it.each([
    ['/login', 'Log in'],
    ['/signup', 'Create your account'],
  ])('lets a logged-out visitor open %s', async (path, heading) => {
    mockApi({ 'GET /api/auth/me': loggedOut })

    renderApp(path)

    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
    expect(currentPath()).toBe(path)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it.each(['/login', '/signup'])('sends a logged-in visitor from %s to the home page', async (path) => {
    mockApi({ 'GET /api/auth/me': loggedIn })

    renderApp(path)

    expect(await findHome()).toBeInTheDocument()
    expect(currentPath()).toBe('/')
  })
})

describe('when /api/auth/me fails for a reason other than 401', () => {
  it.each([
    ['a server error without a message (500)', () => emptyReply(500), 'Request failed (500)'],
    [
      'an error with a message (503)',
      () => reply(503, { detail: 'Service unavailable' }),
      'Service unavailable',
    ],
    ['a network failure', networkError, 'Failed to fetch'],
  ])('shows "Could not reach the server" on the login page for %s', async (_case, me, message) => {
    mockApi({ 'GET /api/auth/me': me })

    renderApp('/')

    expect(await screen.findByRole('alert')).toHaveTextContent(`Could not reach the server: ${message}`)
    expect(currentPath()).toBe('/login')
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
  })
})
