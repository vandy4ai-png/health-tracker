import { screen, within } from '@testing-library/react'
import { calorieRoutes, useFixedToday } from '../../test-utils/calories.js'
import { loggedIn, mockApi } from '../../test-utils/mockApi.js'
import { notSetUp } from '../../test-utils/profile.js'
import { currentPath, renderApp } from '../../test-utils/renderApp.jsx'

useFixedToday()

async function openHome() {
  mockApi({ 'GET /api/auth/me': loggedIn, 'GET /api/profile': notSetUp })
  const view = renderApp('/')
  await screen.findByRole('heading', { name: 'Welcome, Demo Person' })
  return view
}

describe('home page', () => {
  it('links to the profile page', async () => {
    const { user } = await openHome()
    const link = within(screen.getByRole('main')).getByRole('link', { name: /profile/i })

    await user.click(link)

    expect(await screen.findByRole('heading', { name: 'Your profile' })).toBeInTheDocument()
    expect(currentPath()).toBe('/profile')
  })

  it('links to the calorie tracker', async () => {
    mockApi(calorieRoutes())
    const { user } = renderApp('/')
    await screen.findByRole('heading', { name: 'Welcome, Demo Person' })
    const link = within(screen.getByRole('main')).getByRole('link', { name: /meal|calorie/i })
    expect(link).toHaveAttribute('href', '/calories')

    await user.click(link)

    expect(await screen.findByRole('heading', { name: 'Calorie tracker' })).toBeInTheDocument()
    expect(currentPath()).toBe('/calories')
    await screen.findByRole('button', { name: 'Add meal' })
  })

  it('links to the activity tracker', async () => {
    await openHome()

    const link = within(screen.getByRole('main')).getByRole('link', { name: 'Log your activity' })
    expect(link).toHaveAttribute('href', '/activity')
  })

  it('no longer lists anything as coming next', async () => {
    await openHome()

    expect(screen.queryByText(/coming next/i)).not.toBeInTheDocument()
  })
})
