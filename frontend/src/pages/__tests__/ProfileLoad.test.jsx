import { screen, within } from '@testing-library/react'
import { button, field } from '../../test-utils/forms.js'
import {
  deferred,
  emptyReply,
  loggedIn,
  mockApi,
  networkError,
  reply,
  requestsTo,
} from '../../test-utils/mockApi.js'
import {
  IMPERIAL,
  NOT_MEDICAL_ADVICE,
  NO_GOAL,
  PROFILE,
  WITH_GOAL,
  notSetUp,
  openProfile,
} from '../../test-utils/profile.js'
import { currentPath, renderApp } from '../../test-utils/renderApp.jsx'

function expectNoResults() {
  expect(screen.queryByText(/BMI/)).not.toBeInTheDocument()
  expect(screen.queryByText(/Suggested target weight/)).not.toBeInTheDocument()
  expect(screen.queryByText(NOT_MEDICAL_ADVICE)).not.toBeInTheDocument()
  expect(screen.queryByLabelText(/Goal weight/)).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Set goal' })).not.toBeInTheDocument()
  expect(screen.queryByText(/kcal/)).not.toBeInTheDocument()
}

const optionTexts = (label) =>
  within(field(label))
    .getAllByRole('option')
    .map((option) => option.textContent)

describe('loading the profile', () => {
  it('shows "Loading…" and no forms until the profile arrives', async () => {
    const pending = deferred()
    mockApi({ 'GET /api/auth/me': loggedIn, 'GET /api/profile': pending.handler })
    renderApp('/profile')
    // The header button shows that the login check has finished.
    await screen.findByRole('button', { name: 'Log out' })

    expect(screen.getByText('Loading…')).toBeInTheDocument()
    expect(requestsTo('GET', '/api/profile')).toHaveLength(1)
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save details' })).not.toBeInTheDocument()

    pending.resolve(reply(200, PROFILE))

    expect(await screen.findByRole('button', { name: 'Save details' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Your profile' })).toBeInTheDocument()
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
  })

  it('shows an empty details form, no results and no error when there is no profile', async () => {
    await openProfile(null)

    expect(screen.getByRole('heading', { name: 'Your profile' })).toBeInTheDocument()
    expect(field('Height (cm)')).toHaveValue('')
    expect(field('Weight (kg)')).toHaveValue('')
    expect(field('Age')).toHaveValue('')
    expect(field('Gender')).toHaveValue('')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/Profile not set up/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Could not load/)).not.toBeInTheDocument()
    expect(screen.queryByText(NO_GOAL)).not.toBeInTheDocument()
    expectNoResults()
  })

  it('starts a new profile in centimetres and kilograms, with the listed choices', async () => {
    await openProfile(null)

    expect(field('Height unit')).toHaveValue('cm')
    expect(field('Weight unit')).toHaveValue('kg')
    expect(optionTexts('Height unit')).toEqual(['Centimetres (cm)', 'Inches (in)'])
    expect(optionTexts('Weight unit')).toEqual(['Kilograms (kg)', 'Pounds (lb)'])
    expect(optionTexts('Gender')).toEqual(['Select…', 'Female', 'Male', 'Other'])
  })

  it.each([
    ['height', 'Height (cm)', 'decimal'],
    ['weight', 'Weight (kg)', 'decimal'],
    ['age', 'Age', 'numeric'],
  ])('uses a text input with a number keyboard for %s', async (_name, label, mode) => {
    await openProfile(null)

    expect(field(label)).toHaveAttribute('type', 'text')
    expect(field(label)).toHaveAttribute('inputmode', mode)
  })

  it('fills the details form with a saved profile', async () => {
    await openProfile(PROFILE)

    expect(field('Height unit')).toHaveValue('cm')
    expect(field('Height (cm)')).toHaveValue('170')
    expect(field('Weight unit')).toHaveValue('kg')
    expect(field('Weight (kg)')).toHaveValue('80')
    expect(field('Age')).toHaveValue('30')
    expect(field('Gender')).toHaveValue('female')
  })

  it('shows BMI, category, suggested weight and the not-medical-advice note', async () => {
    await openProfile(PROFILE)

    expect(screen.getByText('BMI')).toBeInTheDocument()
    expect(screen.getByText(/27\.7/)).toHaveTextContent('Overweight')
    expect(screen.getByText(/Suggested target weight/)).toHaveTextContent(
      'Suggested target weight: 63.6 kg',
    )
    expect(screen.getByText(NOT_MEDICAL_ADVICE)).toBeInTheDocument()
  })

  // Deliberately inconsistent numbers: only a page that recalculates would differ.
  it('shows the calculated values from the response without recalculating them', async () => {
    await openProfile({
      ...WITH_GOAL,
      bmi: 12.3,
      bmi_category: 'Underweight',
      suggested_weight: 99.9,
      targets: { direction: 'gain', calories: 4321, steps: 1234, workout_minutes: 7 },
    })

    expect(screen.getByText(/12\.3/)).toHaveTextContent('Underweight')
    expect(screen.getByText(/Suggested target weight/)).toHaveTextContent('99.9 kg')
    expect(screen.getByText(/4321\s*kcal/)).toBeInTheDocument()
    expect(screen.getByText(/1234\s*steps/)).toBeInTheDocument()
    expect(screen.getByText(/\b7\s*minutes/)).toBeInTheDocument()
  })

  it('shows the saved units with matching labels and values', async () => {
    await openProfile(IMPERIAL)

    expect(field('Height unit')).toHaveValue('in')
    expect(field('Height (in)')).toHaveValue('67')
    expect(field('Weight unit')).toHaveValue('lb')
    expect(field('Weight (lb)')).toHaveValue('176.4')
    expect(screen.queryByLabelText('Height (cm)')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Weight (kg)')).not.toBeInTheDocument()
  })

  it('shows the suggestion, goal label and goal value in pounds when pounds are saved', async () => {
    await openProfile(IMPERIAL)

    expect(screen.getByText(/Suggested target weight/)).toHaveTextContent(
      'Suggested target weight: 140.5 lb',
    )
    expect(field('Goal weight (lb)')).toHaveValue('140.5')
    expect(screen.queryByLabelText('Goal weight (kg)')).not.toBeInTheDocument()
  })

  it('starts the goal field with the suggestion when there is no goal', async () => {
    await openProfile(PROFILE)

    expect(field('Goal weight (kg)')).toHaveValue('63.6')
    expect(button('Set goal')).toBeEnabled()
  })

  it('starts the goal field with the saved goal', async () => {
    await openProfile(WITH_GOAL)

    expect(field('Goal weight (kg)')).toHaveValue('70')
  })

  it('asks for a goal instead of showing targets when there is none', async () => {
    await openProfile(PROFILE)

    expect(screen.getByText(NO_GOAL)).toBeInTheDocument()
    expect(screen.queryByText(/kcal/)).not.toBeInTheDocument()
  })

  it('shows "Calories to burn" from the response, next to the other targets', async () => {
    await openProfile({
      ...WITH_GOAL,
      targets: { ...WITH_GOAL.targets, calories_to_burn: 590 },
    })

    expect(screen.getByText('Calories to burn')).toBeInTheDocument()
    expect(screen.getByText('590 kcal')).toBeInTheDocument()
  })

  it('shows the daily targets of a saved goal', async () => {
    await openProfile(WITH_GOAL)

    expect(screen.getByText(/1360\s*kcal/)).toBeInTheDocument()
    expect(screen.getByText(/10000\s*steps/)).toBeInTheDocument()
    expect(screen.getByText(/45\s*minutes/)).toBeInTheDocument()
    expect(screen.queryByText(NO_GOAL)).not.toBeInTheDocument()
  })

  it.each([
    ['a server error without a message (500)', () => emptyReply(500), 'Request failed (500)'],
    [
      'a server error with a message (500)',
      () => reply(500, { detail: 'Database is locked' }),
      'Database is locked',
    ],
    ['a network failure', networkError, 'Failed to fetch'],
    ['an unreadable success response', () => emptyReply(200), 'Unexpected response from the server'],
  ])('shows "Could not load your profile" and no forms after %s', async (_case, answer, message) => {
    mockApi({ 'GET /api/auth/me': loggedIn, 'GET /api/profile': answer })

    renderApp('/profile')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `Could not load your profile: ${message}`,
    )
    expect(screen.getByRole('heading', { name: 'Your profile' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save details' })).not.toBeInTheDocument()
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
    expect(currentPath()).toBe('/profile')
    expectNoResults()
  })

  it('sends the user to the login page when loading returns 401', async () => {
    mockApi({
      'GET /api/auth/me': loggedIn,
      'GET /api/profile': () => reply(401, { detail: 'Not logged in' }),
    })

    renderApp('/profile')

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Profile' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Could not load/)).not.toBeInTheDocument()
  })

  it('does not request the profile of a logged-out visitor', async () => {
    mockApi({
      'GET /api/auth/me': () => reply(401, { detail: 'Not logged in' }),
      'GET /api/profile': notSetUp,
    })

    renderApp('/profile')
    await screen.findByRole('heading', { name: 'Log in' })

    expect(requestsTo('GET', '/api/profile')).toHaveLength(0)
  })
})
