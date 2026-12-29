import { screen, within } from '@testing-library/react'
import { activityRoutes } from '../../test-utils/activity.js'
import { calorieRoutes, useFixedToday } from '../../test-utils/calories.js'
import { button, expectBefore, fillLogin } from '../../test-utils/forms.js'
import {
  USER,
  deferred,
  emptyReply,
  loggedIn,
  loggedOut,
  mockApi,
  networkError,
  reply,
  requestsTo,
} from '../../test-utils/mockApi.js'
import { notSetUp } from '../../test-utils/profile.js'
import { currentPath, renderApp } from '../../test-utils/renderApp.jsx'

// The calorie page asks for "today", which calorieRoutes() answers.
useFixedToday()

const header = () => within(screen.getByRole('banner'))
const findHome = () => screen.findByRole('heading', { name: 'Welcome, Demo Person' })
const findLogin = () => screen.findByRole('heading', { name: 'Log in' })

async function openHome(logout) {
  mockApi({ 'GET /api/auth/me': loggedIn, 'POST /api/auth/logout': logout })
  const view = renderApp('/')
  await findHome()
  return view
}

describe('header', () => {
  it('shows "Log in" and "Sign up" links when logged out', async () => {
    mockApi({ 'GET /api/auth/me': loggedOut })

    renderApp('/login')
    await findLogin()

    expect(header().getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
    expect(header().getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup')
    expect(header().queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
  })

  it('shows a "Log out" button and no login links when logged in', async () => {
    await openHome()

    expect(header().getByRole('button', { name: 'Log out' })).toBeInTheDocument()
    expect(header().queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument()
    expect(header().queryByRole('link', { name: 'Sign up' })).not.toBeInTheDocument()
  })

  it('shows a "Profile" link before "Log out" when logged in', async () => {
    await openHome()

    const profile = header().getByRole('link', { name: 'Profile' })
    expect(profile).toHaveAttribute('href', '/profile')
    expectBefore(profile, header().getByRole('button', { name: 'Log out' }))
  })

  it('shows no "Profile" link when logged out', async () => {
    mockApi({ 'GET /api/auth/me': loggedOut })

    renderApp('/login')
    await findLogin()

    expect(header().queryByRole('link', { name: 'Profile' })).not.toBeInTheDocument()
  })

  it('shows no "Profile" link while the login state is loading', async () => {
    const pending = deferred()
    mockApi({ 'GET /api/auth/me': pending.handler })

    renderApp('/login')
    expect(header().queryByRole('link', { name: 'Profile' })).not.toBeInTheDocument()

    pending.resolve(loggedIn())

    expect(await header().findByRole('link', { name: 'Profile' })).toBeInTheDocument()
  })

  it('opens the profile page with the "Profile" link', async () => {
    mockApi({ 'GET /api/auth/me': loggedIn, 'GET /api/profile': notSetUp })
    const { user } = renderApp('/')
    await findHome()

    await user.click(header().getByRole('link', { name: 'Profile' }))

    expect(await screen.findByRole('heading', { name: 'Your profile' })).toBeInTheDocument()
    expect(currentPath()).toBe('/profile')
  })

  it.each([
    ['/', 'logged out', loggedOut, 'link', 'Log in'],
    ['/login', 'logged out', loggedOut, 'link', 'Sign up'],
    ['/', 'logged in', loggedIn, 'button', 'Log out'],
    ['/no-such-page', 'logged in', loggedIn, 'button', 'Log out'],
  ])(
    'shows no login, signup or logout controls on %s while loading, until the visitor is known to be %s',
    async (path, _state, answer, role, name) => {
      const pending = deferred()
      mockApi({ 'GET /api/auth/me': pending.handler })

      renderApp(path)

      expect(header().queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument()
      expect(header().queryByRole('link', { name: 'Sign up' })).not.toBeInTheDocument()
      expect(header().queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
      expect(requestsTo('GET', '/api/auth/me')).toHaveLength(1)

      pending.resolve(answer())

      expect(await header().findByRole(role, { name })).toBeInTheDocument()
    },
  )

  it('shows a "Calories" link before "Profile" when logged in', async () => {
    await openHome()

    const calories = header().getByRole('link', { name: 'Calories' })
    expect(calories).toHaveAttribute('href', '/calories')
    expectBefore(calories, header().getByRole('link', { name: 'Profile' }))
  })

  it('shows no "Calories" link when logged out', async () => {
    mockApi({ 'GET /api/auth/me': loggedOut })

    renderApp('/login')
    await findLogin()

    expect(header().queryByRole('link', { name: 'Calories' })).not.toBeInTheDocument()
  })

  it('shows no "Calories" link while the login state is loading', async () => {
    const pending = deferred()
    mockApi({ 'GET /api/auth/me': pending.handler })

    renderApp('/login')
    expect(header().queryByRole('link', { name: 'Calories' })).not.toBeInTheDocument()

    pending.resolve(loggedIn())

    expect(await header().findByRole('link', { name: 'Calories' })).toBeInTheDocument()
  })

  it('opens the calorie tracker with the "Calories" link', async () => {
    mockApi(calorieRoutes())
    const { user } = renderApp('/')
    await findHome()

    await user.click(header().getByRole('link', { name: 'Calories' }))

    expect(await screen.findByRole('heading', { name: 'Calorie tracker' })).toBeInTheDocument()
    expect(currentPath()).toBe('/calories')
    await screen.findByRole('button', { name: 'Add meal' })
  })

  it('shows an "Activity" link between "Calories" and "Profile" when logged in', async () => {
    await openHome()

    const activity = header().getByRole('link', { name: 'Activity' })
    expect(activity).toHaveAttribute('href', '/activity')
    expectBefore(header().getByRole('link', { name: 'Calories' }), activity)
    expectBefore(activity, header().getByRole('link', { name: 'Profile' }))
  })

  it('shows no "Activity" link when logged out', async () => {
    mockApi({ 'GET /api/auth/me': loggedOut })

    renderApp('/login')
    await findLogin()

    expect(header().queryByRole('link', { name: 'Activity' })).not.toBeInTheDocument()
  })

  it('shows no "Activity" link while the login state is loading', async () => {
    const pending = deferred()
    mockApi({ 'GET /api/auth/me': pending.handler })

    renderApp('/login')
    expect(header().queryByRole('link', { name: 'Activity' })).not.toBeInTheDocument()

    pending.resolve(loggedIn())

    expect(await header().findByRole('link', { name: 'Activity' })).toBeInTheDocument()
  })

  it('opens the activity tracker with the "Activity" link', async () => {
    mockApi(activityRoutes())
    const { user } = renderApp('/')
    await findHome()

    await user.click(header().getByRole('link', { name: 'Activity' }))

    expect(await screen.findByRole('heading', { name: 'Activity tracker' })).toBeInTheDocument()
    expect(currentPath()).toBe('/activity')
    await screen.findByRole('button', { name: 'Save steps' })
  })

  it('moves between the signup and login pages with its links', async () => {
    mockApi({ 'GET /api/auth/me': loggedOut })
    const { user } = renderApp('/login')
    await findLogin()

    await user.click(header().getByRole('link', { name: 'Sign up' }))
    expect(currentPath()).toBe('/signup')

    await user.click(header().getByRole('link', { name: 'Log in' }))
    expect(currentPath()).toBe('/login')
  })
})

describe('logging out', () => {
  it('calls the API and shows the login page', async () => {
    const { user } = await openHome(() => emptyReply(204))

    await user.click(button('Log out'))

    expect(await findLogin()).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
    expect(requestsTo('POST', '/api/auth/logout')).toHaveLength(1)
    expect(requestsTo('POST', '/api/auth/logout')[0].body).toBeUndefined()
    expect(header().getByRole('link', { name: 'Sign up' })).toBeInTheDocument()
    expect(screen.queryByText(USER.email)).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('allows logging in again afterwards and returns to the home page', async () => {
    mockApi({
      'GET /api/auth/me': loggedIn,
      'POST /api/auth/logout': () => emptyReply(204),
      'POST /api/auth/login': () => reply(200, USER),
    })
    const { user } = renderApp('/')
    await findHome()
    await user.click(button('Log out'))
    await findLogin()

    await fillLogin(user)
    await user.click(button('Log in'))

    expect(await findHome()).toBeInTheDocument()
    expect(currentPath()).toBe('/')
  })

  it('opens the home page, not the profile, on the next login after logging out from /profile', async () => {
    mockApi({
      'GET /api/auth/me': loggedIn,
      'GET /api/profile': notSetUp,
      'POST /api/auth/logout': () => emptyReply(204),
      'POST /api/auth/login': () => reply(200, USER),
    })
    const { user } = renderApp('/profile')
    await screen.findByRole('heading', { name: 'Your profile' })

    await user.click(button('Log out'))
    await findLogin()
    expect(currentPath()).toBe('/login')
    await fillLogin(user)
    await user.click(button('Log in'))

    expect(await findHome()).toBeInTheDocument()
    expect(currentPath()).toBe('/')
  })

  it('opens the home page on the next login after logging out from /calories', async () => {
    mockApi(
      calorieRoutes({
        routes: {
          'POST /api/auth/logout': () => emptyReply(204),
          'POST /api/auth/login': () => reply(200, USER),
        },
      }),
    )
    const { user } = renderApp('/calories')
    await screen.findByRole('button', { name: 'Add meal' })

    await user.click(button('Log out'))
    await findLogin()
    expect(currentPath()).toBe('/login')
    await fillLogin(user)
    await user.click(button('Log in'))

    expect(await findHome()).toBeInTheDocument()
    expect(currentPath()).toBe('/')
  })

  it('opens the home page on the next login after logging out from /activity', async () => {
    mockApi(
      activityRoutes({
        routes: {
          'POST /api/auth/logout': () => emptyReply(204),
          'POST /api/auth/login': () => reply(200, USER),
        },
      }),
    )
    const { user } = renderApp('/activity')
    await screen.findByRole('button', { name: 'Save steps' })

    await user.click(button('Log out'))
    await findLogin()
    expect(currentPath()).toBe('/login')
    await fillLogin(user)
    await user.click(button('Log in'))

    expect(await findHome()).toBeInTheDocument()
    expect(currentPath()).toBe('/')
  })

  it.each([
    ['a server error without a message (500)',() => emptyReply(500), 'Request failed (500)'],
    [
      'an error with a message (500)',
      () => reply(500, { detail: 'Database is locked' }),
      'Database is locked',
    ],
    ['a network failure', networkError, 'Failed to fetch'],
  ])('shows "Logout failed" and stays logged in after %s', async (_case, logout, message) => {
    const { user } = await openHome(logout)

    await user.click(button('Log out'))

    expect(await screen.findByRole('alert')).toHaveTextContent(`Logout failed: ${message}`)
    expect(currentPath()).toBe('/')
    expect(screen.getByRole('heading', { name: 'Welcome, Demo Person' })).toBeInTheDocument()
    expect(button('Log out')).toBeInTheDocument()
  })

  it('clears the failure message when the page changes', async () => {
    mockApi({ 'GET /api/auth/me': loggedIn, 'POST /api/auth/logout': () => emptyReply(500) })
    const { user } = renderApp('/no-such-page')
    await user.click(await screen.findByRole('button', { name: 'Log out' }))
    await screen.findByText(/Logout failed/)

    await user.click(screen.getByRole('link', { name: 'Go home' }))

    expect(await findHome()).toBeInTheDocument()
    expect(screen.queryByText(/Logout failed/)).not.toBeInTheDocument()
  })

  it('clears the failure message when a second attempt succeeds', async () => {
    let attempts = 0
    const { user } = await openHome(() => {
      attempts += 1
      return attempts === 1 ? emptyReply(500) : emptyReply(204)
    })
    await user.click(button('Log out'))
    await screen.findByText(/Logout failed/)

    await user.click(button('Log out'))

    expect(await findLogin()).toBeInTheDocument()
    expect(screen.queryByText(/Logout failed/)).not.toBeInTheDocument()
  })
})
