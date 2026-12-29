import { screen } from '@testing-library/react'
import { button, fillLogin, fillSignup } from '../../test-utils/forms.js'
import { emptyReply, loggedOut, mockApi } from '../../test-utils/mockApi.js'
import { currentPath, renderApp } from '../../test-utils/renderApp.jsx'

const UNEXPECTED = 'Unexpected response from the server'

describe('server notice', () => {
  it('stays while the user types', async () => {
    mockApi({ 'GET /api/auth/me': () => emptyReply(500) })
    const { user } = renderApp('/login')
    await screen.findByRole('alert')

    await fillLogin(user)

    expect(screen.getByRole('alert')).toHaveTextContent('Could not reach the server')
  })
})

describe('unreadable success responses', () => {
  it.each([
    ['/login', 'Log in', 'POST /api/auth/login', 200, fillLogin, 'Log in'],
    ['/signup', 'Create your account', 'POST /api/auth/signup', 201, fillSignup, 'Sign up'],
  ])('shows a message on %s and does not log in', async (path, heading, route, status, fill, submit) => {
    mockApi({ 'GET /api/auth/me': loggedOut, [route]: () => emptyReply(status) })
    const { user } = renderApp(path)
    await screen.findByRole('heading', { name: heading })
    await fill(user)

    await user.click(button(submit))

    expect(await screen.findByRole('alert')).toHaveTextContent(UNEXPECTED)
    expect(currentPath()).toBe(path)
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
  })

  it('reports an unreadable login status on the login page', async () => {
    mockApi({ 'GET /api/auth/me': () => emptyReply(200) })

    renderApp('/login')

    expect(await screen.findByRole('alert')).toHaveTextContent(`Could not reach the server: ${UNEXPECTED}`)
  })
})
