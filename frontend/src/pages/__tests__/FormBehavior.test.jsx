import { screen } from '@testing-library/react'
import {
  SIGNUP_LABELS,
  button,
  expectMessageUnder,
  field,
  fillLogin,
  fillSignup,
} from '../../test-utils/forms.js'
import { USER, fieldError, loggedOut, mockApi, reply, requestsTo } from '../../test-utils/mockApi.js'
import { renderApp } from '../../test-utils/renderApp.jsx'

async function open(path, heading, routes = {}) {
  mockApi({ 'GET /api/auth/me': loggedOut, ...routes })
  const view = renderApp(path)
  await screen.findByRole('heading', { name: heading })
  return view
}

const openLogin = (routes) => open('/login', 'Log in', routes)
const openSignup = (routes) => open('/signup', 'Create your account', routes)
const INVALID = 'Enter a valid email or mobile number'

describe('login email or mobile check', () => {
  it.each([
    'demo',
    'demo@',
    'demo@example',
    'de mo@example.com',
    '12345',
    '987654321',
    '+987654321',
    '1234567890123456',
    '98765abcde',
    '98765+43210',
  ])(
    'rejects "%s" without sending a request',
    async (identifier) => {
      const { user } = await openLogin()
      await fillLogin(user, identifier)

      await user.click(button('Log in'))

      expectMessageUnder('Email or mobile number', INVALID)
      expect(requestsTo('POST', '/api/auth/login')).toHaveLength(0)
    },
  )

  it.each([
    'demo@example.com',
    'Demo@Example.co.in',
    '9876543210',
    '+9876543210',
    '98765-43210',
    '123456789012345',
    '+123456789012345',
    '+91 (987) 654-3210',
  ])(
    'accepts "%s"',
    async (identifier) => {
      const { user } = await openLogin({ 'POST /api/auth/login': () => reply(200, USER) })
      await fillLogin(user, identifier)

      await user.click(button('Log in'))

      expect(await screen.findByRole('heading', { name: /Welcome/ })).toBeInTheDocument()
      expect(requestsTo('POST', '/api/auth/login')).toHaveLength(1)
    },
  )
})

describe('show and hide password', () => {
  it('toggles the login password and keeps what was typed', async () => {
    const { user } = await openLogin()
    await user.type(field('Password'), 'fake-password-123')

    await user.click(button('Show password'))
    expect(field('Password')).toHaveAttribute('type', 'text')

    await user.click(button('Hide password'))
    expect(field('Password')).toHaveAttribute('type', 'password')
    expect(field('Password')).toHaveValue('fake-password-123')
    expect(requestsTo('POST', '/api/auth/login')).toHaveLength(0)
  })

  it('toggles each signup password field on its own', async () => {
    const { user } = await openSignup()

    await user.click(button('Show confirm password'))

    expect(field('Confirm password')).toHaveAttribute('type', 'text')
    expect(field('Password (at least 8 characters)')).toHaveAttribute('type', 'password')
  })

  it('shows and hides both signup passwords independently, keeping what was typed', async () => {
    const { user } = await openSignup()
    await fillSignup(user)
    const password = field('Password (at least 8 characters)')
    const confirm = field('Confirm password')
    expect(password).toHaveAttribute('type', 'password')
    expect(confirm).toHaveAttribute('type', 'password')

    await user.click(button('Show password'))
    expect(password).toHaveAttribute('type', 'text')
    expect(confirm).toHaveAttribute('type', 'password')

    await user.click(button('Show confirm password'))
    await user.click(button('Hide password'))
    expect(password).toHaveAttribute('type', 'password')
    expect(confirm).toHaveAttribute('type', 'text')

    await user.click(button('Hide confirm password'))
    expect(confirm).toHaveAttribute('type', 'password')
    expect(password).toHaveValue('fake-password-123')
    expect(confirm).toHaveValue('fake-password-123')
  })

  // The forms are complete here, so a toggle that submitted would send a request.
  it.each([
    ['login', openLogin, fillLogin, ['password']],
    ['signup', openSignup, fillSignup, ['password', 'confirm password']],
  ])('does not submit a completed %s form when toggling', async (page, openPage, fill, subjects) => {
    const { user } = await openPage({ [`POST /api/auth/${page}`]: () => reply(200, USER) })
    await fill(user)

    for (const subject of subjects) {
      await user.click(button(`Show ${subject}`))
      await user.click(button(`Hide ${subject}`))
    }

    expect(requestsTo('POST', `/api/auth/${page}`)).toHaveLength(0)
    expect(screen.queryByRole('heading', { name: /Welcome/ })).not.toBeInTheDocument()
  })
})

describe('errors clear when the user edits', () => {
  it('clears the invalid identifier message', async () => {
    const { user } = await openLogin()
    await fillLogin(user, 'demo')
    await user.click(button('Log in'))

    await user.type(field('Email or mobile number'), '@')

    expect(screen.queryByText(INVALID)).not.toBeInTheDocument()
    expect(field('Email or mobile number')).toHaveAttribute('aria-invalid', 'false')
  })

  it.each(['Email or mobile number', 'Password'])(
    'clears the message above the button when "%s" changes',
    async (label) => {
      const { user } = await openLogin({
        'POST /api/auth/login': () => reply(401, { detail: 'Incorrect login details' }),
      })
      await fillLogin(user)
      await user.click(button('Log in'))
      await screen.findByText('Incorrect login details')

      await user.type(field(label), 'x')

      expect(screen.queryByText('Incorrect login details')).not.toBeInTheDocument()
    },
  )

  it('clears only the edited field, leaving other field errors', async () => {
    const { user } = await openSignup({
      'POST /api/auth/signup': () =>
        reply(422, { detail: [fieldError('email', 'Bad email'), fieldError('mobile', 'Bad mobile')] }),
    })
    await fillSignup(user)
    await user.click(button('Sign up'))
    await screen.findByText('Bad email')

    await user.type(field('Email'), 'x')

    expect(screen.queryByText('Bad email')).not.toBeInTheDocument()
    expect(screen.getByText('Bad mobile')).toBeInTheDocument()
  })

  it.each(Object.values(SIGNUP_LABELS))(
    'clears the signup message above the button when "%s" changes',
    async (label) => {
      const message = 'An account with this email already exists'
      const { user } = await openSignup({
        'POST /api/auth/signup': () => reply(409, { detail: message }),
      })
      await fillSignup(user)
      await user.click(button('Sign up'))
      await screen.findByText(message)

      await user.type(field(label), '1')

      expect(screen.queryByText(message)).not.toBeInTheDocument()
    },
  )

  it('keeps the password error when only the confirmation is edited', async () => {
    const { user } = await openSignup({
      'POST /api/auth/signup': () => reply(422, { detail: [fieldError('password', 'Bad password')] }),
    })
    await fillSignup(user)
    await user.click(button('Sign up'))
    await screen.findByText('Bad password')

    await user.type(field('Confirm password'), 'x')

    expect(screen.getByText('Bad password')).toBeInTheDocument()
  })

  it.each(['Password (at least 8 characters)', 'Confirm password'])(
    'clears the mismatch message when "%s" changes',
    async (label) => {
      const { user } = await openSignup()
      await fillSignup(user, { confirm: 'something-else' })
      await user.click(button('Sign up'))
      await screen.findByText('Passwords do not match')

      await user.type(field(label), 'x')

      expect(screen.queryByText('Passwords do not match')).not.toBeInTheDocument()
    },
  )
})
