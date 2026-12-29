import { screen } from '@testing-library/react'
import { button, expectMessageUnder, field } from '../../test-utils/forms.js'
import {
  deferred,
  emptyReply,
  fieldError,
  networkError,
  reply,
  requestsTo,
} from '../../test-utils/mockApi.js'
import {
  IMPERIAL,
  NO_GOAL,
  PROFILE,
  TARGETS,
  WITH_GOAL,
  bodiesSentTo,
  openProfile,
  retype,
  setGoal,
} from '../../test-utils/profile.js'
import { currentPath } from '../../test-utils/renderApp.jsx'

const RANGE_KG = 'Enter a goal weight from 30 to 300 kg'
const RANGE_LB = 'Enter a goal weight from 66.2 to 661.3 lb'
const BELOW_KG = 'Goal weight must be at least 53.5 kg for your height'
const BELOW_LB = 'Goal weight must be at least 118.2 lb for your height'

const saved = (profile, goal_weight) => () => reply(200, { ...profile, goal_weight, targets: TARGETS })
const accepts = (profile, goal) => ({ 'PUT /api/profile/goal': saved(profile, goal) })
const sent = () => requestsTo('PUT', '/api/profile/goal')

describe('saving a goal', () => {
  it('accepts the suggestion when saved unchanged and shows the daily targets', async () => {
    const { user } = await openProfile(PROFILE, accepts(PROFILE, 63.6))

    await setGoal(user)

    expect(await screen.findByText(/1360\s*kcal/)).toBeInTheDocument()
    expect(screen.getByText(/10000\s*steps/)).toBeInTheDocument()
    expect(screen.getByText(/45\s*minutes/)).toBeInTheDocument()
    expect(screen.queryByText(NO_GOAL)).not.toBeInTheDocument()
    expect(field('Goal weight (kg)')).toHaveValue('63.6')
    expect(sent()).toHaveLength(1)
    expect(sent()[0].headers).toEqual({ 'Content-Type': 'application/json' })
    expect(bodiesSentTo('/api/profile/goal')).toStrictEqual([{ goal_weight: 63.6, weight_unit: 'kg' }])
    expect(requestsTo('GET', '/api/profile')).toHaveLength(1)
    expect(requestsTo('PUT', '/api/profile')).toHaveLength(0)
    expect(currentPath()).toBe('/profile')
  })

  it('sends a changed goal as a number and replaces the targets', async () => {
    const { user } = await openProfile(WITH_GOAL, {
      'PUT /api/profile/goal': () =>
        reply(200, {
          ...WITH_GOAL,
          goal_weight: 85.5,
          targets: { direction: 'gain', calories: 2160, steps: 7000, workout_minutes: 30 },
        }),
    })

    await retype(user, 'Goal weight (kg)', '85.5')
    await setGoal(user)

    expect(await screen.findByText(/2160\s*kcal/)).toBeInTheDocument()
    expect(screen.getByText(/7000\s*steps/)).toBeInTheDocument()
    expect(screen.getByText(/30\s*minutes/)).toBeInTheDocument()
    expect(screen.queryByText(/1360\s*kcal/)).not.toBeInTheDocument()
    expect(field('Goal weight (kg)')).toHaveValue('85.5')
    expect(bodiesSentTo('/api/profile/goal')).toStrictEqual([{ goal_weight: 85.5, weight_unit: 'kg' }])
  })

  it('sends the goal in pounds when pounds are saved', async () => {
    const { user } = await openProfile(IMPERIAL, accepts(IMPERIAL, 150))

    await retype(user, 'Goal weight (lb)', '150')
    await setGoal(user)

    await screen.findByText(/1360\s*kcal/)
    expect(bodiesSentTo('/api/profile/goal')).toStrictEqual([{ goal_weight: 150, weight_unit: 'lb' }])
  })

  it('sends the saved weight unit, not an unsaved choice in the details form', async () => {
    const { user } = await openProfile(PROFILE, accepts(PROFILE, 63.6))

    await user.selectOptions(field('Weight unit'), 'lb')
    await setGoal(user)

    await screen.findByText(/1360\s*kcal/)
    expect(bodiesSentTo('/api/profile/goal')).toStrictEqual([{ goal_weight: 63.6, weight_unit: 'kg' }])
  })

  it.each([
    ['empty', '', PROFILE, 'Goal weight (kg)', RANGE_KG],
    ['not a number', 'abc', PROFILE, 'Goal weight (kg)', RANGE_KG],
    ['under the kg range', '29.9', PROFILE, 'Goal weight (kg)', RANGE_KG],
    ['over the kg range', '300.1', PROFILE, 'Goal weight (kg)', RANGE_KG],
    ['just below the kg minimum', '53.4', PROFILE, 'Goal weight (kg)', BELOW_KG],
    ['at the kg range limit but below the minimum', '30', PROFILE, 'Goal weight (kg)', BELOW_KG],
    ['under the lb range', '66.1', IMPERIAL, 'Goal weight (lb)', RANGE_LB],
    ['over the lb range', '661.4', IMPERIAL, 'Goal weight (lb)', RANGE_LB],
    ['just below the lb minimum', '118.1', IMPERIAL, 'Goal weight (lb)', BELOW_LB],
  ])('rejects a goal that is %s ("%s") and sends no request', async (_case, value, profile, label, message) => {
    const { user } = await openProfile(profile, accepts(profile, 100))

    await retype(user, label, value)
    await setGoal(user)

    expectMessageUnder(label, message)
    expect(field(label)).toHaveAttribute('aria-invalid', 'true')
    expect(field(label)).toHaveValue(value)
    expect(sent()).toHaveLength(0)
  })

  it.each([
    ['the kg minimum', '53.5', PROFILE, 'Goal weight (kg)'],
    ['the highest kg value', '300', PROFILE, 'Goal weight (kg)'],
    ['the lb minimum', '118.2', IMPERIAL, 'Goal weight (lb)'],
    ['the highest lb value', '661.3', IMPERIAL, 'Goal weight (lb)'],
  ])('accepts %s (%s)', async (_case, value, profile, label) => {
    const { user } = await openProfile(profile, accepts(profile, Number(value)))

    await retype(user, label, value)
    await setGoal(user)

    await screen.findByText(/1360\s*kcal/)
    expect(bodiesSentTo('/api/profile/goal')).toStrictEqual([
      { goal_weight: Number(value), weight_unit: profile.weight_unit },
    ])
  })

  it('reads "Saving…" and is disabled during the request', async () => {
    const pending = deferred()
    const { user } = await openProfile(PROFILE, { 'PUT /api/profile/goal': pending.handler })

    await setGoal(user)

    expect(button('Saving…')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Set goal' })).not.toBeInTheDocument()
    await user.click(button('Saving…'))
    expect(sent()).toHaveLength(1)

    pending.resolve(reply(200, WITH_GOAL))

    expect(await screen.findByRole('button', { name: 'Set goal' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Saving…' })).not.toBeInTheDocument()
  })

  // The goal router sends its message without pydantic's "Value error, " prefix.
  it.each([
    ['from the minimum check', BELOW_KG, BELOW_KG],
    ['from field validation', `Value error, ${RANGE_KG}`, RANGE_KG],
  ])('shows a 422 message %s under the goal field', async (_case, msg, shown) => {
    const { user } = await openProfile(PROFILE, {
      'PUT /api/profile/goal': () => reply(422, { detail: [fieldError('goal_weight', msg)] }),
    })

    await setGoal(user)

    await screen.findByText(shown)
    expectMessageUnder('Goal weight (kg)', shown)
    expect(field('Goal weight (kg)')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText(NO_GOAL)).toBeInTheDocument()
  })

  it.each([
    ['a server error without a message (500)', () => emptyReply(500), 'Request failed (500)'],
    [
      'a missing profile (404)',
      () => reply(404, { detail: 'Profile not set up' }),
      'Profile not set up',
    ],
    ['a network failure', networkError, 'Failed to fetch'],
  ])('shows a message and keeps what was typed after %s', async (_case, answer, message) => {
    const { user } = await openProfile(WITH_GOAL, { 'PUT /api/profile/goal': answer })
    await retype(user, 'Goal weight (kg)', '65.5')

    await setGoal(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(field('Goal weight (kg)')).toHaveValue('65.5')
    expect(button('Set goal')).toBeEnabled()
    expect(screen.getByText(/1360\s*kcal/)).toBeInTheDocument()
    expect(currentPath()).toBe('/profile')
  })

  it('clears the goal error when the goal is edited', async () => {
    const { user } = await openProfile(PROFILE)
    await retype(user, 'Goal weight (kg)', '40')
    await setGoal(user)
    expect(screen.getByText(BELOW_KG)).toBeInTheDocument()

    await user.type(field('Goal weight (kg)'), '1')

    expect(screen.queryByText(BELOW_KG)).not.toBeInTheDocument()
    expect(field('Goal weight (kg)')).toHaveAttribute('aria-invalid', 'false')
  })

  it('clears the message above "Set goal" only when the goal form is edited', async () => {
    const { user } = await openProfile(PROFILE, { 'PUT /api/profile/goal': () => emptyReply(500) })
    await setGoal(user)
    await screen.findByText('Request failed (500)')

    await user.type(field('Age'), '1')
    expect(screen.getByText('Request failed (500)')).toBeInTheDocument()

    await user.type(field('Goal weight (kg)'), '1')
    expect(screen.queryByText('Request failed (500)')).not.toBeInTheDocument()
  })

  it('sends the user to the login page when saving the goal returns 401', async () => {
    const { user } = await openProfile(PROFILE, {
      'PUT /api/profile/goal': () => reply(401, { detail: 'Not logged in' }),
    })

    await setGoal(user)

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
  })
})
