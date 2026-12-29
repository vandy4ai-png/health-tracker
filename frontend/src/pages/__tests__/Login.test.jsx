import { screen, waitFor, within } from '@testing-library/react'
import { button, expectBefore, expectMessageUnder, field, fillLogin } from '../../test-utils/forms.js'
import {
  USER,
  deferred,
  emptyReply,
  fieldError,
  loggedOut,
  mockApi,
  networkError,
  reply,
  requestsTo,
} from '../../test-utils/mockApi.js'
import { currentPath, renderApp } from '../../test-utils/renderApp.jsx'

async function openLogin(handler, path = '/login') {
  mockApi({ 'GET /api/auth/me': loggedOut, 'POST /api/auth/login': handler })
  const view = renderApp(path)
  await screen.findByRole('heading', { name: 'Log in' })
  return view
}

const loginRequests = () => requestsTo('POST', '/api/auth/login')
const findHome = () => screen.findByRole('heading', { name: 'Welcome, Demo Person' })

function expectStillOnLoginAndLoggedOut() {
  expect(currentPath()).toBe('/login')
  expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: /Welcome/ })).not.toBeInTheDocument()
}

describe('login form', () => {
  it('shows two required fields and a "Log in" button', async () => {
    await openLogin()

    expect(field('Email or mobile number')).toBeRequired()
    expect(field('Password')).toBeRequired()
    expect(field('Password')).toHaveAttribute('type', 'password')
    expect(button('Log in')).toBeEnabled()
  })

  it.each([
    ['the email or mobile number', '', 'fake-password-123'],
    ['the password', 'demo@example.com', ''],
  ])('sends no request without %s', async (_case, identifier, password) => {
    const { user } = await openLogin()
    await fillLogin(user, identifier, password)

    await user.click(button('Log in'))

    expect(loginRequests()).toHaveLength(0)
    expect(currentPath()).toBe('/login')
  })

  it('links to the signup page with "Create an account"', async () => {
    const { user } = await openLogin()

    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Create an account' }))

    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument()
    expect(currentPath()).toBe('/signup')
  })
})

describe('successful login', () => {
  it.each([
    ['an email', 'demo@example.com'],
    ['a mobile number', '+91 98765 43210'],
  ])('sends identifier and password for %s, then shows the home page', async (_case, identifier) => {
    const { user } = await openLogin(() => reply(200, USER))
    await fillLogin(user, identifier)

    await user.click(button('Log in'))

    expect(await findHome()).toBeInTheDocument()
    expect(screen.getByText('demo@example.com')).toBeInTheDocument()
    expect(screen.getByText('9876543210')).toBeInTheDocument()
    expect(currentPath()).toBe('/')
    expect(loginRequests()).toHaveLength(1)
    const [request] = loginRequests()
    expect(request.headers).toEqual({ 'Content-Type': 'application/json' })
    expect(JSON.parse(request.body)).toStrictEqual({ identifier, password: 'fake-password-123' })
  })

  it('returns a visitor who first asked for "/" to the home page', async () => {
    const { user } = await openLogin(() => reply(200, USER), '/')
    expect(currentPath()).toBe('/login')
    await fillLogin(user)

    await user.click(button('Log in'))

    expect(await findHome()).toBeInTheDocument()
    expect(currentPath()).toBe('/')
  })

  it('stores no token in the browser', async () => {
    const { user } = await openLogin(() => reply(200, USER))
    await fillLogin(user)

    await user.click(button('Log in'))
    await findHome()

    expect(window.localStorage).toHaveLength(0)
    expect(window.sessionStorage).toHaveLength(0)
  })
})

describe('login failures', () => {
  it.each([
    [
      'wrong credentials (401)',
      () => reply(401, { detail: 'Incorrect login details' }),
      'Incorrect login details',
    ],
    ['a server error without a message (500)', () => emptyReply(500), 'Request failed (500)'],
    ['an error body without a detail (503)', () => reply(503, {}), 'Request failed (503)'],
    ['a network failure', networkError, 'Failed to fetch'],
  ])('shows a message above the button for %s', async (_case, handler, message) => {
    const { user } = await openLogin(handler)
    await fillLogin(user)

    await user.click(button('Log in'))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(message)
    expectBefore(alert, button('Log in'))
    expect(button('Log in')).toBeEnabled()
    expect(field('Email or mobile number')).toHaveValue('demo@example.com')
    expect(field('Password')).toHaveValue('fake-password-123')
    expectStillOnLoginAndLoggedOut()
  })

  it.each([
    ['identifier', 'Email or mobile number', 'String should have at most 254 characters'],
    ['password', 'Password', 'String should have at most 128 characters'],
  ])('shows the %s message from a 422 response under its field', async (name, label, message) => {
    const { user } = await openLogin(() =>
      reply(422, { detail: [fieldError(name, message, 'string_too_long')] }),
    )
    await fillLogin(user)

    await user.click(button('Log in'))

    expect(await screen.findByText(message)).toBeInTheDocument()
    expectMessageUnder(label, message)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expectStillOnLoginAndLoggedOut()
  })

  it('shows several 422 messages for one field under it, joined with ". "', async () => {
    const { user } = await openLogin(() =>
      reply(422, {
        detail: [
          fieldError('identifier', 'Value error, First identifier problem'),
          fieldError('identifier', 'Value error, Second identifier problem'),
        ],
      }),
    )
    await fillLogin(user)

    await user.click(button('Log in'))

    const joined = 'First identifier problem. Second identifier problem'
    expect(await screen.findByText(joined)).toBeInTheDocument()
    expectMessageUnder('Email or mobile number', joined)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expectStillOnLoginAndLoggedOut()
  })

  it('shows a 422 message that matches no field above the button', async () => {
    const { user } = await openLogin(() =>
      reply(422, { detail: [{ type: 'value_error', loc: ['body'], msg: 'Value error, Login is not valid' }] }),
    )
    await fillLogin(user)

    await user.click(button('Log in'))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Login is not valid')
    expect(alert).not.toHaveTextContent('Value error')
    expectBefore(field('Password'), alert)
    expectBefore(alert, button('Log in'))
    expect(button('Log in')).toBeEnabled()
    expectStillOnLoginAndLoggedOut()
  })

  it('removes the old message when the next attempt succeeds', async () => {
    let attempts = 0
    const { user } = await openLogin(() => {
      attempts += 1
      return attempts === 1 ? reply(401, { detail: 'Incorrect login details' }) : reply(200, USER)
    })
    await fillLogin(user)
    await user.click(button('Log in'))
    await screen.findByText('Incorrect login details')

    await user.click(button('Log in'))

    expect(await findHome()).toBeInTheDocument()
    expect(screen.queryByText('Incorrect login details')).not.toBeInTheDocument()
  })
})

describe('while the login request runs', () => {
  it('disables the button, reads "Logging in…" and sends only one request', async () => {
    const pending = deferred()
    const { user } = await openLogin(pending.handler)
    await fillLogin(user)

    await user.click(button('Log in'))

    const busy = await screen.findByRole('button', { name: 'Logging in…' })
    expect(busy).toBeDisabled()
    await user.click(busy)
    await user.type(field('Password'), '{Enter}')
    expect(loginRequests()).toHaveLength(1)

    pending.resolve(reply(200, USER))
    expect(await findHome()).toBeInTheDocument()
  })

  it('enables the button again after a failure', async () => {
    const pending = deferred()
    const { user } = await openLogin(pending.handler)
    await fillLogin(user)
    await user.click(button('Log in'))
    await screen.findByRole('button', { name: 'Logging in…' })

    pending.resolve(reply(401, { detail: 'Incorrect login details' }))

    await waitFor(() => expect(button('Log in')).toBeEnabled())
  })
})
