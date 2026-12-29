import { screen, waitFor, within } from '@testing-library/react'
import {
  SIGNUP_LABELS,
  SIGNUP_VALUES,
  button,
  expectBefore,
  expectMessageUnder,
  field,
  fillSignup,
} from '../../test-utils/forms.js'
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

async function openSignup(handler) {
  mockApi({ 'GET /api/auth/me': loggedOut, 'POST /api/auth/signup': handler })
  const view = renderApp('/signup')
  await screen.findByRole('heading', { name: 'Create your account' })
  return view
}

const signupRequests = () => requestsTo('POST', '/api/auth/signup')
const findHome = () => screen.findByRole('heading', { name: 'Welcome, Demo Person' })

function expectStillOnSignupAndLoggedOut() {
  expect(currentPath()).toBe('/signup')
  expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: /Welcome/ })).not.toBeInTheDocument()
}

function expectTypedValuesKept() {
  for (const [name, label] of Object.entries(SIGNUP_LABELS)) {
    expect(field(label)).toHaveValue(SIGNUP_VALUES[name])
  }
}

describe('signup form', () => {
  it('shows all five required fields and a "Sign up" button', async () => {
    await openSignup()

    for (const label of Object.values(SIGNUP_LABELS)) {
      expect(field(label)).toBeRequired()
    }
    expect(field(SIGNUP_LABELS.password)).toHaveAttribute('type', 'password')
    expect(field(SIGNUP_LABELS.confirm)).toHaveAttribute('type', 'password')
    expect(button('Sign up')).toBeEnabled()
  })

  it.each(Object.keys(SIGNUP_LABELS))('sends no request when %s is left empty', async (name) => {
    const { user } = await openSignup()
    await fillSignup(user, { [name]: '' })

    await user.click(button('Sign up'))

    expect(signupRequests()).toHaveLength(0)
    expect(currentPath()).toBe('/signup')
  })

  it('links to the login page', async () => {
    const { user } = await openSignup()

    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Log in' }))

    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
  })
})

describe('successful signup', () => {
  it('sends only full_name, email, mobile and password as JSON', async () => {
    const { user } = await openSignup(() => reply(201, USER))
    await fillSignup(user)

    await user.click(button('Sign up'))
    await findHome()

    expect(signupRequests()).toHaveLength(1)
    const [request] = signupRequests()
    expect(request.headers).toEqual({ 'Content-Type': 'application/json' })
    expect(JSON.parse(request.body)).toStrictEqual({
      full_name: 'Demo Person',
      email: 'demo@example.com',
      mobile: '9876543210',
      password: 'fake-password-123',
    })
  })

  it('opens the home page with the name, email and mobile returned by the API', async () => {
    const { user } = await openSignup(() => reply(201, USER))
    await fillSignup(user, {
      full_name: '  Demo   Person ',
      email: 'DEMO@example.com',
      mobile: '98765 43210',
    })

    await user.click(button('Sign up'))

    expect(await findHome()).toBeInTheDocument()
    expect(screen.getByText('demo@example.com')).toBeInTheDocument()
    expect(screen.getByText('9876543210')).toBeInTheDocument()
    expect(currentPath()).toBe('/')
    expect(button('Log out')).toBeInTheDocument()
  })

  it('stores no token in the browser', async () => {
    const { user } = await openSignup(() => reply(201, USER))
    await fillSignup(user)

    await user.click(button('Sign up'))
    await findHome()

    expect(window.localStorage).toHaveLength(0)
    expect(window.sessionStorage).toHaveLength(0)
  })
})

describe('mismatched passwords', () => {
  it('shows "Passwords do not match" under the confirmation and sends no request', async () => {
    const { user } = await openSignup()
    await fillSignup(user, { confirm: 'different-password' })

    await user.click(button('Sign up'))

    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument()
    expectMessageUnder(SIGNUP_LABELS.confirm, 'Passwords do not match')
    expect(signupRequests()).toHaveLength(0)
    expect(button('Sign up')).toBeEnabled()
    expect(field(SIGNUP_LABELS.full_name)).toHaveValue('Demo Person')
    expectStillOnSignupAndLoggedOut()
  })

  it('clears the message and signs up once the passwords are corrected', async () => {
    const { user } = await openSignup(() => reply(201, USER))
    await fillSignup(user, { confirm: 'different-password' })
    await user.click(button('Sign up'))
    await screen.findByText('Passwords do not match')

    await user.clear(field(SIGNUP_LABELS.confirm))
    await user.type(field(SIGNUP_LABELS.confirm), SIGNUP_VALUES.password)
    await user.click(button('Sign up'))

    expect(await findHome()).toBeInTheDocument()
    expect(screen.queryByText('Passwords do not match')).not.toBeInTheDocument()
    expect(signupRequests()).toHaveLength(1)
  })
})

describe('422 validation errors', () => {
  it.each([
    ['full_name', 'Value error, Enter your full name', 'Enter your full name'],
    [
      'email',
      'value is not a valid email address: The part after the @-sign is not valid.',
      'value is not a valid email address: The part after the @-sign is not valid.',
    ],
    [
      'mobile',
      'Value error, Enter a mobile number with 10 to 15 digits',
      'Enter a mobile number with 10 to 15 digits',
    ],
    ['password', 'String should have at least 8 characters', 'String should have at least 8 characters'],
  ])('shows the %s message under its field', async (name, apiMessage, shown) => {
    const { user } = await openSignup(() => reply(422, { detail: [fieldError(name, apiMessage)] }))
    await fillSignup(user)

    await user.click(button('Sign up'))

    expect(await screen.findByText(shown)).toBeInTheDocument()
    expectMessageUnder(SIGNUP_LABELS[name], shown)
    expect(screen.queryByText(/Value error/)).not.toBeInTheDocument()
    expectTypedValuesKept()
    expectStillOnSignupAndLoggedOut()
  })

  it('shows several messages at once, each under its own field', async () => {
    const { user } = await openSignup(() =>
      reply(422, {
        detail: [
          fieldError('full_name', 'Value error, Enter your full name'),
          fieldError('mobile', 'Value error, Enter a mobile number with 10 to 15 digits'),
        ],
      }),
    )
    await fillSignup(user)

    await user.click(button('Sign up'))

    await screen.findByText('Enter your full name')
    expectMessageUnder(SIGNUP_LABELS.full_name, 'Enter your full name')
    expectMessageUnder(SIGNUP_LABELS.mobile, 'Enter a mobile number with 10 to 15 digits')
  })

  it('shows several messages for one field under it, joined with ". "', async () => {
    const { user } = await openSignup(() =>
      reply(422, {
        detail: [
          fieldError('password', 'Value error, First password problem'),
          fieldError('mobile', 'Value error, Enter a mobile number with 10 to 15 digits'),
          fieldError('password', 'Value error, Second password problem'),
          fieldError('password', 'Third password problem'),
        ],
      }),
    )
    await fillSignup(user)

    await user.click(button('Sign up'))

    const joined = 'First password problem. Second password problem. Third password problem'
    expect(await screen.findByText(joined)).toBeInTheDocument()
    expectMessageUnder(SIGNUP_LABELS.password, joined)
    expectMessageUnder(SIGNUP_LABELS.mobile, 'Enter a mobile number with 10 to 15 digits')
    expect(screen.queryByText(/Value error/)).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expectStillOnSignupAndLoggedOut()
  })

  it.each([
    ['an unknown field', ['body', 'referral_code']],
    ['the body as a whole', ['body']],
  ])('shows a message for %s above the button', async (_case, loc) => {
    const { user } = await openSignup(() =>
      reply(422, { detail: [{ type: 'value_error', loc, msg: 'Value error, Signup is not valid' }] }),
    )
    await fillSignup(user)

    await user.click(button('Sign up'))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Signup is not valid')
    expect(alert).not.toHaveTextContent('Value error')
    expectBefore(field(SIGNUP_LABELS.confirm), alert)
    expectBefore(alert, button('Sign up'))
    expect(button('Sign up')).toBeEnabled()
    expectTypedValuesKept()
    expectStillOnSignupAndLoggedOut()
  })

  it('shows every unmatched message above the button and matched ones under their field', async () => {
    const { user } = await openSignup(() =>
      reply(422, {
        detail: [
          fieldError('referral_code', 'Referral code is not valid'),
          fieldError('email', 'Email is not valid'),
          fieldError('captcha', 'Captcha is missing'),
        ],
      }),
    )
    await fillSignup(user)

    await user.click(button('Sign up'))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Referral code is not valid')
    expect(alert).toHaveTextContent('Captcha is missing')
    expect(alert).not.toHaveTextContent('Email is not valid')
    expectBefore(alert, button('Sign up'))
    expectMessageUnder(SIGNUP_LABELS.email, 'Email is not valid')
  })

  it('removes old field messages when the next attempt succeeds', async () => {
    let attempts = 0
    const { user } = await openSignup(() => {
      attempts += 1
      return attempts === 1
        ? reply(422, { detail: [fieldError('full_name', 'Value error, Enter your full name')] })
        : reply(201, USER)
    })
    await fillSignup(user)
    await user.click(button('Sign up'))
    await screen.findByText('Enter your full name')

    await user.click(button('Sign up'))

    expect(await findHome()).toBeInTheDocument()
    expect(screen.queryByText('Enter your full name')).not.toBeInTheDocument()
  })
})

describe('other signup failures', () => {
  it.each([
    [
      'a duplicate email (409)',
      () => reply(409, { detail: 'An account with this email already exists' }),
      'An account with this email already exists',
    ],
    [
      'a duplicate mobile number (409)',
      () => reply(409, { detail: 'An account with this mobile number already exists' }),
      'An account with this mobile number already exists',
    ],
    ['a server error without a message (500)', () => emptyReply(500), 'Request failed (500)'],
    ['a network failure', networkError, 'Failed to fetch'],
  ])('shows a message above the button for %s', async (_case, handler, message) => {
    const { user } = await openSignup(handler)
    await fillSignup(user)

    await user.click(button('Sign up'))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(message)
    expectBefore(alert, button('Sign up'))
    expect(button('Sign up')).toBeEnabled()
    expectTypedValuesKept()
    expectStillOnSignupAndLoggedOut()
  })
})

describe('while the signup request runs', () => {
  it('disables the button, reads "Creating account…" and sends only one request', async () => {
    const pending = deferred()
    const { user } = await openSignup(pending.handler)
    await fillSignup(user)

    await user.click(button('Sign up'))

    const busy = await screen.findByRole('button', { name: 'Creating account…' })
    expect(busy).toBeDisabled()
    await user.click(busy)
    await user.type(field(SIGNUP_LABELS.confirm), '{Enter}')
    expect(signupRequests()).toHaveLength(1)

    pending.resolve(reply(201, USER))
    expect(await findHome()).toBeInTheDocument()
  })

  it('enables the button again after a failure', async () => {
    const pending = deferred()
    const { user } = await openSignup(pending.handler)
    await fillSignup(user)
    await user.click(button('Sign up'))
    await screen.findByRole('button', { name: 'Creating account…' })

    pending.resolve(emptyReply(500))

    await waitFor(() => expect(button('Sign up')).toBeEnabled())
  })
})
