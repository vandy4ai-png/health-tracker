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
  GOAL_CLEARED,
  IMPERIAL,
  NOT_MEDICAL_ADVICE,
  NO_GOAL,
  PROFILE,
  VALID_DETAILS,
  WITH_GOAL,
  bodiesSentTo,
  fillDetails,
  openProfile,
  retype,
  saveDetails,
} from '../../test-utils/profile.js'
import { currentPath } from '../../test-utils/renderApp.jsx'

const HEIGHT_CM = 'Enter a height from 100 to 250 cm'
const HEIGHT_IN = 'Enter a height from 39.4 to 98.4 inches'
const WEIGHT_KG = 'Enter a weight from 30 to 300 kg'
const WEIGHT_LB = 'Enter a weight from 66.2 to 661.3 lb'
const AGE = 'Enter an age from 18 to 100'
const GENDER = 'Select a gender'

const saves = (response = PROFILE) => ({ 'PUT /api/profile': () => reply(200, response) })
const sent = () => requestsTo('PUT', '/api/profile')

/** A new profile with the form filled in, ready to save. */
async function openFilled(routes = saves(), overrides = {}) {
  const view = await openProfile(null, routes)
  await fillDetails(view.user, overrides)
  return view
}

describe('changing units', () => {
  it.each([
    ['Height unit', 'Inches (in)', 'Height (cm)', 'Height (in)', '170'],
    ['Weight unit', 'Pounds (lb)', 'Weight (kg)', 'Weight (lb)', '80'],
  ])('changes the label and keeps the typed value when "%s" changes', async (unit, choice, before, after, value) => {
    const { user } = await openProfile(null)
    await user.type(field(before), value)

    await user.selectOptions(field(unit), choice)

    expect(field(after)).toHaveValue(value)
    expect(screen.queryByLabelText(before)).not.toBeInTheDocument()
  })

  it.each([
    ['Height unit', 'in', 'Height (in)', HEIGHT_CM, WEIGHT_KG],
    ['Weight unit', 'lb', 'Weight (lb)', WEIGHT_KG, HEIGHT_CM],
  ])('clears only the matching error when "%s" changes', async (unit, choice, after, cleared, kept) => {
    const { user } = await openProfile(null)
    await fillDetails(user, { height: '5', weight: '5' })
    await saveDetails(user)
    expect(screen.getByText(cleared)).toBeInTheDocument()

    await user.selectOptions(field(unit), choice)

    expect(screen.queryByText(cleared)).not.toBeInTheDocument()
    expect(field(after)).toHaveAttribute('aria-invalid', 'false')
    expect(field(after)).toHaveValue('5')
    expect(screen.getByText(kept)).toBeInTheDocument()
  })

  it('rejects a height left in centimetres after switching to inches', async () => {
    const { user } = await openProfile(PROFILE, saves())

    await user.selectOptions(field('Height unit'), 'in')
    await saveDetails(user)

    expectMessageUnder('Height (in)', HEIGHT_IN)
    expect(sent()).toHaveLength(0)
  })

  it('rejects a height left in inches after switching to centimetres', async () => {
    const { user } = await openProfile(IMPERIAL, saves())

    await user.selectOptions(field('Height unit'), 'cm')
    await saveDetails(user)

    expectMessageUnder('Height (cm)', HEIGHT_CM)
    expect(sent()).toHaveLength(0)
  })

  it('keeps the goal field in the saved unit while the new weight unit is unsaved', async () => {
    const { user } = await openProfile(PROFILE)

    await user.selectOptions(field('Weight unit'), 'lb')

    expect(field('Weight (lb)')).toHaveValue('80')
    expect(field('Goal weight (kg)')).toHaveValue('63.6')
    expect(screen.queryByLabelText('Goal weight (lb)')).not.toBeInTheDocument()
    expect(screen.getByText(/Suggested target weight/)).toHaveTextContent('63.6 kg')
  })
})

describe('details validation', () => {
  it('shows every message under its field when the form is empty', async () => {
    const { user } = await openProfile(null, saves())

    await saveDetails(user)

    expectMessageUnder('Height (cm)', HEIGHT_CM)
    expectMessageUnder('Weight (kg)', WEIGHT_KG)
    expectMessageUnder('Age', AGE)
    expectMessageUnder('Gender', GENDER)
    expect(sent()).toHaveLength(0)
  })

  it.each([
    ['height', '', {}, 'Height (cm)', HEIGHT_CM],
    ['height', 'abc', {}, 'Height (cm)', HEIGHT_CM],
    ['height', '99.9', {}, 'Height (cm)', HEIGHT_CM],
    ['height', '250.1', {}, 'Height (cm)', HEIGHT_CM],
    ['height', '39.3', { height_unit: 'in' }, 'Height (in)', HEIGHT_IN],
    ['height', '98.5', { height_unit: 'in' }, 'Height (in)', HEIGHT_IN],
    ['weight', '', {}, 'Weight (kg)', WEIGHT_KG],
    ['weight', '80kg', {}, 'Weight (kg)', WEIGHT_KG],
    ['weight', '29.9', {}, 'Weight (kg)', WEIGHT_KG],
    ['weight', '300.1', {}, 'Weight (kg)', WEIGHT_KG],
    ['weight', '66.1', { weight_unit: 'lb' }, 'Weight (lb)', WEIGHT_LB],
    ['weight', '661.4', { weight_unit: 'lb' }, 'Weight (lb)', WEIGHT_LB],
    ['age', '', {}, 'Age', AGE],
    ['age', 'thirty', {}, 'Age', AGE],
    ['age', '17', {}, 'Age', AGE],
    ['age', '101', {}, 'Age', AGE],
    ['age', '30.5', {}, 'Age', AGE],
    ['gender', '', {}, 'Gender', GENDER],
  ])('rejects %s "%s" with %j and sends no request', async (name, value, units, label, message) => {
    const { user } = await openFilled(saves(), { ...units, [name]: value })

    await saveDetails(user)

    expectMessageUnder(label, message)
    expect(field(label)).toHaveAttribute('aria-invalid', 'true')
    expect(sent()).toHaveLength(0)
  })

  it.each([
    ['the lowest metric values', { height: '100', weight: '30', age: '18' }],
    ['the highest metric values', { height: '250', weight: '300', age: '100' }],
    ['the lowest imperial values', { height_unit: 'in', height: '39.4', weight_unit: 'lb', weight: '66.2' }],
    ['the highest imperial values', { height_unit: 'in', height: '98.4', weight_unit: 'lb', weight: '661.3' }],
    // Each unit has its own range: 400 is a weight only in pounds, 70 a height only in inches.
    ['centimetres with pounds', { height: '180', weight_unit: 'lb', weight: '400' }],
    ['inches with kilograms', { height_unit: 'in', height: '70', weight: '40' }],
  ])('accepts %s', async (_case, overrides) => {
    const { user } = await openFilled(saves(), overrides)
    const values = { ...VALID_DETAILS, ...overrides }

    await saveDetails(user)

    await screen.findByText(NOT_MEDICAL_ADVICE)
    expect(bodiesSentTo('/api/profile')).toEqual([
      {
        ...values,
        height: Number(values.height),
        weight: Number(values.weight),
        age: Number(values.age),
      },
    ])
  })

  it.each([
    ['Height (cm)', HEIGHT_CM],
    ['Weight (kg)', WEIGHT_KG],
    ['Age', AGE],
  ])('clears the "%s" error when that field is edited, keeping the others', async (label, message) => {
    const { user } = await openProfile(null)
    await saveDetails(user)

    await user.type(field(label), '1')

    expect(screen.queryByText(message)).not.toBeInTheDocument()
    expect(field(label)).toHaveAttribute('aria-invalid', 'false')
    expect(screen.getByText(GENDER)).toBeInTheDocument()
  })

  it('clears the gender error when a gender is chosen', async () => {
    const { user } = await openProfile(null)
    await saveDetails(user)

    await user.selectOptions(field('Gender'), 'other')

    expect(screen.queryByText(GENDER)).not.toBeInTheDocument()
    expect(screen.getByText(AGE)).toBeInTheDocument()
  })
})

describe('saving details', () => {
  it('sends numbers with PUT /api/profile and shows the results without a reload', async () => {
    const { user } = await openFilled()

    await saveDetails(user)

    expect(await screen.findByText(/Suggested target weight/)).toHaveTextContent('63.6 kg')
    expect(screen.getByText(/27\.7/)).toHaveTextContent('Overweight')
    expect(screen.getByText(NOT_MEDICAL_ADVICE)).toBeInTheDocument()
    expect(field('Goal weight (kg)')).toHaveValue('63.6')
    expect(screen.getByText(NO_GOAL)).toBeInTheDocument()
    expect(screen.queryByText(GOAL_CLEARED)).not.toBeInTheDocument()
    expect(sent()).toHaveLength(1)
    expect(sent()[0].headers).toEqual({ 'Content-Type': 'application/json' })
    expect(bodiesSentTo('/api/profile')).toStrictEqual([
      {
        height_unit: 'cm',
        height: 170,
        weight_unit: 'kg',
        weight: 80,
        age: 30,
        gender: 'female',
      },
    ])
    expect(requestsTo('GET', '/api/profile')).toHaveLength(1)
    expect(currentPath()).toBe('/profile')
  })

  it('sends inches and pounds as typed, with their units', async () => {
    const { user } = await openFilled(saves(IMPERIAL), {
      height_unit: 'in',
      height: '67',
      weight_unit: 'lb',
      weight: '176.4',
    })

    await saveDetails(user)

    expect(await screen.findByLabelText('Goal weight (lb)')).toHaveValue('140.5')
    expect(screen.getByText(/Suggested target weight/)).toHaveTextContent('140.5 lb')
    expect(bodiesSentTo('/api/profile')).toStrictEqual([
      {
        height_unit: 'in',
        height: 67,
        weight_unit: 'lb',
        weight: 176.4,
        age: 30,
        gender: 'female',
      },
    ])
  })

  it('updates the results and targets of an existing profile', async () => {
    const updated = {
      ...WITH_GOAL,
      weight: 90,
      bmi: 31.1,
      bmi_category: 'Obese',
      targets: { direction: 'lose', calories: 1480, steps: 10000, workout_minutes: 45 },
    }
    const { user } = await openProfile(WITH_GOAL, saves(updated))

    await retype(user, 'Weight (kg)', '90')
    await saveDetails(user)

    expect(await screen.findByText(/31\.1/)).toHaveTextContent('Obese')
    expect(screen.getByText(/1480\s*kcal/)).toBeInTheDocument()
    expect(screen.queryByText(/1360\s*kcal/)).not.toBeInTheDocument()
    expect(screen.queryByText(GOAL_CLEARED)).not.toBeInTheDocument()
  })

  it('refills the goal field from the new response, replacing an unsaved goal', async () => {
    const { user } = await openProfile(WITH_GOAL, saves(WITH_GOAL))
    await retype(user, 'Goal weight (kg)', '65')

    await saveDetails(user)

    await screen.findByDisplayValue('70')
    expect(field('Goal weight (kg)')).toHaveValue('70')
  })

  it('refills the goal field with the new suggestion when there is no goal', async () => {
    const { user } = await openProfile(PROFILE, saves({ ...PROFILE, suggested_weight: 71.3 }))

    await retype(user, 'Height (cm)', '180')
    await saveDetails(user)

    await screen.findByDisplayValue('71.3')
    expect(field('Goal weight (kg)')).toHaveValue('71.3')
  })

  it('shows a kept goal in the new weight unit after only the unit changes', async () => {
    const inPounds = {
      ...WITH_GOAL,
      weight: 176.4,
      weight_unit: 'lb',
      suggested_weight: 140.2,
      min_goal_weight: 117.9,
      goal_weight: 154.3,
    }
    const { user } = await openProfile(WITH_GOAL, saves(inPounds))

    await user.selectOptions(field('Weight unit'), 'lb')
    await retype(user, 'Weight (lb)', '176.4')
    await saveDetails(user)

    expect(await screen.findByLabelText('Goal weight (lb)')).toHaveValue('154.3')
    expect(screen.getByText(/Suggested target weight/)).toHaveTextContent('140.2 lb')
    expect(screen.queryByText(GOAL_CLEARED)).not.toBeInTheDocument()
  })

  const CLEARED = {
    ...PROFILE,
    height: 190,
    height_cm: 190,
    bmi: 22.2,
    bmi_category: 'Healthy weight',
    suggested_weight: 80,
    min_goal_weight: 66.8,
  }

  it('explains a cleared goal, removes the targets and refills the goal field', async () => {
    const { user } = await openProfile({ ...WITH_GOAL, goal_weight: 63.6 }, saves(CLEARED))

    await retype(user, 'Height (cm)', '190')
    await saveDetails(user)

    expect(await screen.findByText(GOAL_CLEARED)).toBeInTheDocument()
    expect(screen.getByText(NO_GOAL)).toBeInTheDocument()
    expect(screen.queryByText(/kcal/)).not.toBeInTheDocument()
    expect(field('Goal weight (kg)')).toHaveValue('80')
  })

  it('removes the cleared-goal explanation once a new goal is saved', async () => {
    const { user } = await openProfile(WITH_GOAL, {
      ...saves(CLEARED),
      'PUT /api/profile/goal': () =>
        reply(200, { ...CLEARED, goal_weight: 80, targets: WITH_GOAL.targets }),
    })
    await retype(user, 'Height (cm)', '190')
    await saveDetails(user)
    await screen.findByText(GOAL_CLEARED)

    await user.click(button('Set goal'))

    expect(await screen.findByText(/1360\s*kcal/)).toBeInTheDocument()
    expect(screen.queryByText(GOAL_CLEARED)).not.toBeInTheDocument()
  })

  it('does not mention a cleared goal when there was no goal', async () => {
    const { user } = await openProfile(PROFILE, saves(CLEARED))

    await retype(user, 'Height (cm)', '190')
    await saveDetails(user)

    await screen.findByText(/Healthy weight/)
    expect(screen.queryByText(GOAL_CLEARED)).not.toBeInTheDocument()
  })

  it('reads "Saving…" and is disabled during the request', async () => {
    const pending = deferred()
    const { user } = await openFilled({ 'PUT /api/profile': pending.handler })

    await saveDetails(user)

    expect(button('Saving…')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Save details' })).not.toBeInTheDocument()
    await user.click(button('Saving…'))
    expect(sent()).toHaveLength(1)

    pending.resolve(reply(200, PROFILE))

    expect(await screen.findByRole('button', { name: 'Save details' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Saving…' })).not.toBeInTheDocument()
  })

  it.each([
    ['height', 'Height (cm)', HEIGHT_CM],
    ['weight', 'Weight (kg)', WEIGHT_KG],
    ['age', 'Age', AGE],
    ['gender', 'Gender', GENDER],
    ['height_unit', 'Height unit', 'Select a height unit'],
    ['weight_unit', 'Weight unit', 'Select a weight unit'],
  ])('shows a 422 message for %s under its field', async (name, label, message) => {
    const { user } = await openFilled({
      'PUT /api/profile': () =>
        reply(422, { detail: [fieldError(name, `Value error, ${message}`)] }),
    })

    await saveDetails(user)

    await screen.findByText(message)
    expectMessageUnder(label, message)
    expect(field(label)).toHaveAttribute('aria-invalid', 'true')
    expect(button('Save details')).toBeEnabled()
    expect(screen.queryByText(NOT_MEDICAL_ADVICE)).not.toBeInTheDocument()
  })

  it.each([
    ['a server error without a message (500)', () => emptyReply(500), 'Request failed (500)'],
    [
      'a server error with a message (500)',
      () => reply(500, { detail: 'Database is locked' }),
      'Database is locked',
    ],
    ['a network failure', networkError, 'Failed to fetch'],
  ])('shows a message and keeps what was typed after %s', async (_case, answer, message) => {
    const { user } = await openFilled({ 'PUT /api/profile': answer })

    await saveDetails(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(field('Height (cm)')).toHaveValue('170')
    expect(field('Weight (kg)')).toHaveValue('80')
    expect(field('Age')).toHaveValue('30')
    expect(field('Gender')).toHaveValue('female')
    expect(button('Save details')).toBeEnabled()
    expect(currentPath()).toBe('/profile')
  })

  it('keeps the saved results, goal and targets when saving fails', async () => {
    const { user } = await openProfile(WITH_GOAL, { 'PUT /api/profile': networkError })
    await retype(user, 'Weight (kg)', '95')

    await saveDetails(user)

    await screen.findByRole('alert')
    expect(field('Weight (kg)')).toHaveValue('95')
    expect(screen.getByText(/27\.7/)).toBeInTheDocument()
    expect(field('Goal weight (kg)')).toHaveValue('70')
    expect(screen.getByText(/1360\s*kcal/)).toBeInTheDocument()
  })

  it.each([
    ['Height (cm)', (user) => user.type(field('Height (cm)'), '1')],
    ['Weight (kg)', (user) => user.type(field('Weight (kg)'), '1')],
    ['Age', (user) => user.type(field('Age'), '1')],
    ['Gender', (user) => user.selectOptions(field('Gender'), 'male')],
    ['Height unit', (user) => user.selectOptions(field('Height unit'), 'in')],
    ['Weight unit', (user) => user.selectOptions(field('Weight unit'), 'lb')],
  ])('clears the message above the button when "%s" changes', async (_label, edit) => {
    const { user } = await openFilled({ 'PUT /api/profile': () => emptyReply(500) })
    await saveDetails(user)
    await screen.findByText('Request failed (500)')

    await edit(user)

    expect(screen.queryByText('Request failed (500)')).not.toBeInTheDocument()
  })

  it('clears a 422 message when its field is edited', async () => {
    const { user } = await openFilled({
      'PUT /api/profile': () => reply(422, { detail: [fieldError('age', `Value error, ${AGE}`)] }),
    })
    await saveDetails(user)
    await screen.findByText(AGE)

    await user.type(field('Age'), '1')

    expect(screen.queryByText(AGE)).not.toBeInTheDocument()
  })

  it('sends the user to the login page when saving returns 401', async () => {
    const { user } = await openFilled({
      'PUT /api/profile': () => reply(401, { detail: 'Not logged in' }),
    })

    await saveDetails(user)

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
  })
})
