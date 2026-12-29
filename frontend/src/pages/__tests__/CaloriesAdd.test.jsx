// The calorie page's "Add a meal" form.
import { act, screen, within } from '@testing-library/react'
import {
  CHAPATI,
  DATE_MESSAGE,
  NO_MEALS,
  SOUP,
  TODAY,
  YESTERDAY,
  addMeal,
  bodies,
  dayEntries,
  dayOf,
  dayUrl,
  fillMeal,
  openCalories,
  useFixedToday,
} from '../../test-utils/calories.js'
import { button, expectMessageUnder, field } from '../../test-utils/forms.js'
import {
  deferred,
  emptyReply,
  fieldError,
  networkError,
  reply,
  requestsTo,
} from '../../test-utils/mockApi.js'
import { currentPath } from '../../test-utils/renderApp.jsx'

useFixedToday()

const MESSAGES = {
  meal: 'Select a meal',
  food: 'Select a food',
  servings: 'Enter servings from 0.25 to 20',
  name: 'Enter a food name of up to 100 characters',
  calories: 'Enter calories from 1 to 5000',
}

/** Open the page with a POST that answers with the given handler. */
const openWithPost = (handler, options = {}) =>
  openCalories({ ...options, routes: { 'POST /api/meals': handler, ...options.routes } })

const created = (meals, options) => () => reply(201, dayOf(meals, options))
const posted = () => bodies('POST', '/api/meals')
const optionTexts = (label) =>
  within(field(label))
    .getAllByRole('option')
    .map((option) => option.textContent)

const LISTED = { meal: 'breakfast', food: 'chapati', servings: '2' }
const OTHER = { meal: 'lunch', food: 'other', name: 'Home-made soup', calories: '180' }

describe('the add form', () => {
  it('has the heading "Add a meal" and the meal choices', async () => {
    await openCalories()

    expect(screen.getByRole('heading', { name: 'Add a meal' })).toBeInTheDocument()
    expect(optionTexts('Meal')).toEqual(['Select…', 'Breakfast', 'Lunch', 'Dinner', 'Snack'])
    expect(field('Meal')).toHaveValue('')
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
    expect(document.querySelectorAll('form')).toHaveLength(1)
  })

  it('lists the foods from the API, in its order, then "Other food"', async () => {
    const custom = { id: 'custom-4', name: 'Aunt’s stew', serving: '1 serving', calories: 320 }
    const foods = [
      { id: 'chapati', name: 'Chapati', serving: '1 medium', calories: 120 },
      { id: 'whole-milk', name: 'Whole milk', serving: '1 cup (250 ml)', calories: 150 },
      custom,
    ]
    await openCalories({ foods })

    expect(optionTexts('Food')).toEqual([
      'Select…',
      'Chapati (1 medium, 120 kcal)',
      'Whole milk (1 cup (250 ml), 150 kcal)',
      'Aunt’s stew (1 serving, 320 kcal)',
      'Other food',
    ])
    expect(field('Food')).toHaveValue('')
  })

  it('shows neither group of fields before a food is chosen', async () => {
    await openCalories()

    expect(screen.queryByLabelText('Servings')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Food name')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Calories (kcal)')).not.toBeInTheDocument()
  })

  it('shows "Servings", starting at 1, for a listed food', async () => {
    const { user } = await openCalories()

    await fillMeal(user, { food: 'chapati' })

    expect(field('Servings')).toHaveValue('1')
    expect(field('Servings')).toHaveAttribute('type', 'text')
    expect(field('Servings')).toHaveAttribute('inputmode', 'decimal')
    expect(screen.queryByLabelText('Food name')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Calories (kcal)')).not.toBeInTheDocument()
  })

  it('shows "Food name" and "Calories (kcal)" for another food', async () => {
    const { user } = await openCalories()

    await fillMeal(user, { food: 'other' })

    expect(field('Food name')).toHaveValue('')
    expect(field('Calories (kcal)')).toHaveValue('')
    expect(field('Calories (kcal)')).toHaveAttribute('type', 'text')
    expect(field('Calories (kcal)')).toHaveAttribute('inputmode', 'numeric')
    expect(screen.queryByLabelText('Servings')).not.toBeInTheDocument()
  })
})

describe('adding a meal', () => {
  it('sends only date, meal_type, food_id and quantity for a listed food', async () => {
    const { user } = await openWithPost(created([CHAPATI], { target: 1360 }), { target: 1360 })
    await fillMeal(user, LISTED)

    await addMeal(user)

    expect(await screen.findByText('Total: 240 kcal')).toBeInTheDocument()
    expect(posted()).toStrictEqual([
      { date: TODAY, meal_type: 'breakfast', food_id: 'chapati', quantity: 2 },
    ])
    expect(requestsTo('POST', '/api/meals')[0].headers).toEqual({
      'Content-Type': 'application/json',
    })
    expect(dayEntries()).toEqual(['Chapati, 2 × 1 medium, 240 kcal'])
    expect(screen.getByText('1120 kcal remaining')).toBeInTheDocument()
    expect(screen.queryByText(NO_MEALS)).not.toBeInTheDocument()
    // Updated from the response, without loading the day again.
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(1)
  })

  it('sends only date, meal_type, name and calories for another food', async () => {
    const { user } = await openWithPost(created([SOUP]))
    await fillMeal(user, OTHER)

    await addMeal(user)

    expect(await screen.findByText('Total: 180 kcal')).toBeInTheDocument()
    expect(posted()).toStrictEqual([
      { date: TODAY, meal_type: 'lunch', name: 'Home-made soup', calories: 180 },
    ])
    expect(dayEntries()).toEqual(['Home-made soup, 180 kcal'])
  })

  it('sends nothing left over from a listed food chosen before "Other food"', async () => {
    const { user } = await openWithPost(created([SOUP]))
    await fillMeal(user, LISTED)
    await fillMeal(user, OTHER)

    await addMeal(user)

    await screen.findByText('Total: 180 kcal')
    expect(Object.keys(posted()[0]).sort()).toEqual(['calories', 'date', 'meal_type', 'name'])
  })

  it('sends the selected date when adding on an earlier day', async () => {
    const { user } = await openWithPost(created([CHAPATI], { date: YESTERDAY }), {
      routes: {
        [`GET ${dayUrl(YESTERDAY)}`]: () => reply(200, dayOf([], { date: YESTERDAY })),
      },
    })
    await user.click(button('Previous day'))
    await screen.findByRole('button', { name: 'Add meal' })
    await fillMeal(user, LISTED)

    await addMeal(user)

    expect(await screen.findByText('Total: 240 kcal')).toBeInTheDocument()
    expect(posted()[0].date).toBe(YESTERDAY)
    expect(field('Date')).toHaveValue(YESTERDAY)
  })

  it.each([
    ['a listed food', LISTED, 'breakfast'],
    ['another food', OTHER, 'lunch'],
  ])('keeps the meal and resets the other fields after saving %s', async (_case, values, meal) => {
    const { user } = await openWithPost(created([CHAPATI]))
    await fillMeal(user, values)

    await addMeal(user)

    await screen.findByText('Total: 240 kcal')
    expect(field('Meal')).toHaveValue(meal)
    expect(field('Food')).toHaveValue('')
    expect(screen.queryByLabelText('Servings')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Food name')).not.toBeInTheDocument()

    await fillMeal(user, { food: 'banana' })
    expect(field('Servings')).toHaveValue('1')
    await fillMeal(user, { food: 'other' })
    expect(field('Food name')).toHaveValue('')
    expect(field('Calories (kcal)')).toHaveValue('')
  })

  it('reads "Saving…" and is disabled during the request, which is sent once', async () => {
    const pending = deferred()
    const { user } = await openWithPost(pending.handler)
    await fillMeal(user, LISTED)

    await addMeal(user)

    expect(button('Saving…')).toBeDisabled()
    await user.click(button('Saving…'))
    expect(posted()).toHaveLength(1)

    await act(async () => pending.resolve(reply(201, dayOf([CHAPATI]))))

    expect(button('Add meal')).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Saving…' })).not.toBeInTheDocument()
  })

  it('does not put a late response over a different day chosen meanwhile', async () => {
    const pending = deferred()
    const { user } = await openCalories({
      meals: [CHAPATI],
      routes: {
        'DELETE /api/meals/1': pending.handler,
        [`GET ${dayUrl(YESTERDAY)}`]: () => reply(200, dayOf([SOUP], { date: YESTERDAY })),
      },
    })
    await user.click(button('Delete Chapati'))
    await user.click(button('Previous day'))
    await screen.findByText('Total: 180 kcal')

    await act(async () => pending.resolve(reply(200, dayOf([]))))

    expect(screen.getByText('Total: 180 kcal')).toBeInTheDocument()
    expect(dayEntries()).toEqual(['Home-made soup, 180 kcal'])
  })
})

describe('checks before adding', () => {
  async function expectRejected(user, label, message) {
    await addMeal(user)

    expectMessageUnder(label, message)
    expect(field(label)).toHaveAttribute('aria-invalid', 'true')
    expect(posted()).toHaveLength(0)
  }

  it('asks for a meal and a food when nothing is filled in', async () => {
    const { user } = await openCalories()

    await addMeal(user)

    expectMessageUnder('Meal', MESSAGES.meal)
    expectMessageUnder('Food', MESSAGES.food)
    expect(posted()).toHaveLength(0)
  })

  it('asks for a meal when only the food is chosen', async () => {
    const { user } = await openCalories()
    await fillMeal(user, { food: 'chapati' })

    await expectRejected(user, 'Meal', MESSAGES.meal)
  })

  it('asks for a food when only the meal is chosen', async () => {
    const { user } = await openCalories()
    await fillMeal(user, { meal: 'dinner' })

    await expectRejected(user, 'Food', MESSAGES.food)
  })

  it.each(['', '0', '0.24', '20.01', '21', '-1', 'abc', '1,5'])(
    'rejects "%s" servings',
    async (servings) => {
      const { user } = await openCalories()
      await fillMeal(user, { ...LISTED, servings })

      await expectRejected(user, 'Servings', MESSAGES.servings)
    },
  )

  it.each([
    ['0.25', 0.25],
    ['20', 20],
    ['1.5', 1.5],
  ])('sends %s servings as a number', async (servings, quantity) => {
    const { user } = await openWithPost(created([CHAPATI]))
    await fillMeal(user, { ...LISTED, servings })

    await addMeal(user)

    await screen.findByText('Total: 240 kcal')
    expect(posted()[0].quantity).toBe(quantity)
  })

  it.each([
    ['an empty name', ''],
    ['a name of only spaces', '   '],
    ['a name of 101 characters', 'a'.repeat(101)],
  ])('rejects %s', async (_case, name) => {
    const { user } = await openCalories()
    await fillMeal(user, { ...OTHER, name })

    await expectRejected(user, 'Food name', MESSAGES.name)
  })

  it.each(['', '0', '5001', '-5', '180.5', 'abc'])('rejects "%s" calories', async (calories) => {
    const { user } = await openCalories()
    await fillMeal(user, { ...OTHER, calories })

    await expectRejected(user, 'Calories (kcal)', MESSAGES.calories)
  })

  it.each([
    ['1', 1],
    ['5000', 5000],
  ])('sends %s calories as a number', async (calories, expected) => {
    const { user } = await openWithPost(created([SOUP]))
    await fillMeal(user, { ...OTHER, calories })

    await addMeal(user)

    await screen.findByText('Total: 180 kcal')
    expect(posted()[0].calories).toBe(expected)
  })
})

describe('errors from the server when adding', () => {
  it.each([
    ['meal_type', 'Meal', MESSAGES.meal, LISTED],
    ['food_id', 'Food', MESSAGES.food, LISTED],
    ['quantity', 'Servings', MESSAGES.servings, LISTED],
    ['name', 'Food name', MESSAGES.name, OTHER],
    ['calories', 'Calories (kcal)', MESSAGES.calories, OTHER],
  ])('shows a 422 on %s under "%s"', async (name, label, message, values) => {
    const detail = [fieldError(name, `Value error, ${message}`)]
    const { user } = await openWithPost(() => reply(422, { detail }))
    await fillMeal(user, values)

    await addMeal(user)

    await screen.findByText(message)
    expectMessageUnder(label, message)
    expect(screen.queryByText(/Value error/)).not.toBeInTheDocument()
    expect(button('Add meal')).toBeEnabled()
  })

  it('does not lose a 422 on the date, which is not a field of the form', async () => {
    const detail = [fieldError('date', `Value error, ${DATE_MESSAGE}`)]
    const { user } = await openWithPost(() => reply(422, { detail }))
    await fillMeal(user, LISTED)

    await addMeal(user)

    expect(await screen.findByText(DATE_MESSAGE)).toBeInTheDocument()
  })

  const failures = [
    ['a server error (500)', () => emptyReply(500), 'Request failed (500)'],
    ['a server message', () => reply(500, { detail: 'Database is locked' }), 'Database is locked'],
    ['a network failure', networkError, 'Failed to fetch'],
  ]

  it.each(failures)(
    'shows a message and keeps what was typed after %s',
    async (_case, handler, message) => {
      const { user } = await openWithPost(handler, { meals: [CHAPATI] })
      await fillMeal(user, OTHER)

      await addMeal(user)

      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(field('Meal')).toHaveValue('lunch')
      expect(field('Food')).toHaveValue('other')
      expect(field('Food name')).toHaveValue('Home-made soup')
      expect(field('Calories (kcal)')).toHaveValue('180')
      expect(button('Add meal')).toBeEnabled()
      expect(dayEntries()).toEqual(['Chapati, 2 × 1 medium, 240 kcal'])
    },
  )

  it('keeps the typed servings of a listed food after a failure', async () => {
    const { user } = await openWithPost(networkError)
    await fillMeal(user, { ...LISTED, servings: '3.5' })

    await addMeal(user)

    await screen.findByRole('alert')
    expect(field('Food')).toHaveValue('chapati')
    expect(field('Servings')).toHaveValue('3.5')
  })

  it('sends a user whose session ended to the login page', async () => {
    const { user } = await openWithPost(() => reply(401, { detail: 'Not logged in' }))
    await fillMeal(user, LISTED)

    await addMeal(user)

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
  })
})

describe('clearing messages', () => {
  it('clears the error of the field being edited and leaves the others', async () => {
    const { user } = await openCalories()
    await addMeal(user)

    await fillMeal(user, { meal: 'dinner' })

    expect(screen.queryByText(MESSAGES.meal)).not.toBeInTheDocument()
    expect(screen.getByText(MESSAGES.food)).toBeInTheDocument()

    await fillMeal(user, { food: 'chapati' })

    expect(screen.queryByText(MESSAGES.food)).not.toBeInTheDocument()
  })

  it('clears the servings error when the servings change', async () => {
    const { user } = await openCalories()
    await fillMeal(user, { ...LISTED, servings: '0' })
    await addMeal(user)

    await user.type(field('Servings'), '1')

    expect(screen.queryByText(MESSAGES.servings)).not.toBeInTheDocument()
  })

  it('clears the servings error when the food changes', async () => {
    const { user } = await openCalories()
    await fillMeal(user, { ...LISTED, servings: '0' })
    await addMeal(user)
    expect(screen.getByText(MESSAGES.servings)).toBeInTheDocument()

    await fillMeal(user, { food: 'banana' })

    expect(screen.queryByText(MESSAGES.servings)).not.toBeInTheDocument()
  })

  it('clears the name and calories errors when the food changes', async () => {
    const { user } = await openCalories()
    await fillMeal(user, { meal: 'lunch', food: 'other' })
    await addMeal(user)
    expect(screen.getByText(MESSAGES.name)).toBeInTheDocument()
    expect(screen.getByText(MESSAGES.calories)).toBeInTheDocument()

    await fillMeal(user, { food: 'chapati' })
    await fillMeal(user, { food: 'other' })

    expect(screen.queryByText(MESSAGES.name)).not.toBeInTheDocument()
    expect(screen.queryByText(MESSAGES.calories)).not.toBeInTheDocument()
  })

  it('clears the message above the button when a field is edited', async () => {
    const { user } = await openWithPost(() => emptyReply(500))
    await fillMeal(user, LISTED)
    await addMeal(user)
    await screen.findByRole('alert')

    await user.type(field('Servings'), '0')

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
