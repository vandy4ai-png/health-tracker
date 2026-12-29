// Editing and deleting saved entries on the calorie page.
import { act, screen, waitFor } from '@testing-library/react'
import {
  BANANA,
  CHAPATI,
  NO_MEALS,
  SOUP,
  TODAY,
  YESTERDAY,
  bodies,
  dayEntries,
  dayOf,
  dayUrl,
  fillMeal,
  openCalories,
  saveChanges,
  useFixedToday,
} from '../../test-utils/calories.js'
import { button, expectBefore, expectMessageUnder, field } from '../../test-utils/forms.js'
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

const MEALS = [CHAPATI, SOUP]
const notFound = () => reply(404, { detail: 'Meal not found' })
const unauthorised = () => reply(401, { detail: 'Not logged in' })
const yesterdayRoute = {
  [`GET ${dayUrl(YESTERDAY)}`]: () => reply(200, dayOf([BANANA], { date: YESTERDAY })),
}

const open = (routes = {}, meals = MEALS) => openCalories({ meals, target: 1360, routes })
const edit = (user, name) => user.click(button(`Edit ${name}`))
const remove = (user, name) => user.click(button(`Delete ${name}`))
const put = (id) => bodies('PUT', `/api/meals/${id}`)
const queryHeading = (name) => screen.queryByRole('heading', { name })

function expectEmptyAddForm() {
  expect(queryHeading('Add a meal')).toBeInTheDocument()
  expect(queryHeading('Edit meal')).not.toBeInTheDocument()
  expect(field('Meal')).toHaveValue('')
  expect(field('Food')).toHaveValue('')
  expect(screen.queryByLabelText('Servings')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Food name')).not.toBeInTheDocument()
  expect(button('Add meal')).toBeEnabled()
  expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
}

/** A day whose first load differs from every later one. */
function changingDay(first, later) {
  let loads = 0
  return () => {
    loads += 1
    return reply(200, dayOf(loads === 1 ? first : later, { target: 1360 }))
  }
}

describe('the edit form', () => {
  it('replaces the add form and is filled with a listed entry', async () => {
    const { user } = await open()

    await edit(user, 'Chapati')

    expect(queryHeading('Edit meal')).toBeInTheDocument()
    expect(queryHeading('Add a meal')).not.toBeInTheDocument()
    expect(document.querySelectorAll('form')).toHaveLength(1)
    expect(field('Meal')).toHaveValue('breakfast')
    expect(field('Meal')).toHaveFocus()
    expect(field('Food')).toHaveValue('chapati')
    expect(field('Servings')).toHaveValue('2')
    expect(button('Save changes')).toBeEnabled()
    expect(button('Cancel')).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Add meal' })).not.toBeInTheDocument()
  })

  it('is filled with the values of another food', async () => {
    const { user } = await open()

    await edit(user, 'Home-made soup')

    expect(field('Meal')).toHaveValue('lunch')
    expect(field('Meal')).toHaveFocus()
    expect(field('Food')).toHaveValue('other')
    expect(field('Food name')).toHaveValue('Home-made soup')
    expect(field('Calories (kcal)')).toHaveValue('180')
    expect(screen.queryByLabelText('Servings')).not.toBeInTheDocument()
  })

  it('is refilled when "Edit" is chosen on another entry', async () => {
    const { user } = await open()
    await edit(user, 'Chapati')

    await edit(user, 'Home-made soup')

    expect(field('Meal')).toHaveValue('lunch')
    expect(field('Meal')).toHaveFocus()
    expect(field('Food name')).toHaveValue('Home-made soup')

    await edit(user, 'Chapati')

    expect(field('Food')).toHaveValue('chapati')
    expect(field('Servings')).toHaveValue('2')
  })

  it('starts "Food" at "Select…" for a food that is no longer listed', async () => {
    const gone = { ...CHAPATI, food_id: 'discontinued', name: 'Old food' }
    const { user } = await open({}, [gone])

    await edit(user, 'Old food')

    expect(field('Meal')).toHaveValue('breakfast')
    expect(field('Food')).toHaveValue('')

    await saveChanges(user)

    expectMessageUnder('Food', 'Select a food')
    expect(put(1)).toHaveLength(0)
  })

  it('returns to the add form on "Cancel" without sending a request', async () => {
    const { user } = await open()
    await edit(user, 'Chapati')
    await fillMeal(user, { servings: '5' })
    const sent = global.fetch.mock.calls.length

    await user.click(button('Cancel'))

    expectEmptyAddForm()
    expect(global.fetch).toHaveBeenCalledTimes(sent)
    expect(dayEntries()[0]).toBe('Chapati, 2 × 1 medium, 240 kcal')
  })
})

describe('saving an edit', () => {
  const threeChapatis = { ...CHAPATI, quantity: 3, calories: 360 }

  it('sends the changes without a date and shows the updated day', async () => {
    const { user } = await open({
      'PUT /api/meals/1': () => reply(200, dayOf([threeChapatis, SOUP], { target: 1360 })),
    })
    await edit(user, 'Chapati')
    await fillMeal(user, { servings: '3' })

    await saveChanges(user)

    expect(await screen.findByText('Total: 540 kcal')).toBeInTheDocument()
    expect(put(1)).toStrictEqual([{ meal_type: 'breakfast', food_id: 'chapati', quantity: 3 }])
    expect(dayEntries()).toEqual([
      'Chapati, 3 × 1 medium, 360 kcal',
      'Home-made soup, 180 kcal',
    ])
    expect(screen.getByText('820 kcal remaining')).toBeInTheDocument()
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(1)
    expect(requestsTo('POST', '/api/meals')).toHaveLength(0)
    expectEmptyAddForm()
  })

  it('sends only name and calories when a listed entry becomes another food', async () => {
    const changed = { ...SOUP, id: 1, name: 'Paratha', meal_type: 'breakfast', calories: 300 }
    const { user } = await open({ 'PUT /api/meals/1': () => reply(200, dayOf([changed])) }, [
      CHAPATI,
    ])
    await edit(user, 'Chapati')
    await fillMeal(user, { food: 'other', name: 'Paratha', calories: '300' })

    await saveChanges(user)

    await screen.findByText('Total: 300 kcal')
    expect(put(1)).toStrictEqual([{ meal_type: 'breakfast', name: 'Paratha', calories: 300 }])
  })

  it('sends only food_id and quantity when another food becomes a listed one', async () => {
    const changed = { ...BANANA, id: 2 }
    const { user } = await open({ 'PUT /api/meals/2': () => reply(200, dayOf([changed])) }, [SOUP])
    await edit(user, 'Home-made soup')
    await fillMeal(user, { meal: 'snack', food: 'banana' })
    expect(field('Servings')).toHaveValue('1')

    await saveChanges(user)

    await screen.findByText('Total: 105 kcal')
    expect(put(2)).toStrictEqual([{ meal_type: 'snack', food_id: 'banana', quantity: 1 }])
  })

  it('reads "Saving…" and is disabled during the request', async () => {
    const pending = deferred()
    const { user } = await open({ 'PUT /api/meals/1': pending.handler })
    await edit(user, 'Chapati')

    await saveChanges(user)

    expect(button('Saving…')).toBeDisabled()
    await user.click(button('Saving…'))
    expect(put(1)).toHaveLength(1)

    await act(async () => pending.resolve(reply(200, dayOf(MEALS))))

    expectEmptyAddForm()
  })

  it.each([
    ['no meal', { meal: '' }, 'Meal', 'Select a meal'],
    ['no food', { food: '' }, 'Food', 'Select a food'],
    ['too few servings', { servings: '0.1' }, 'Servings', 'Enter servings from 0.25 to 20'],
    ['too many servings', { servings: '21' }, 'Servings', 'Enter servings from 0.25 to 20'],
    [
      'an empty name',
      { food: 'other', calories: '10' },
      'Food name',
      'Enter a food name of up to 100 characters',
    ],
    [
      'calories out of range',
      { food: 'other', name: 'Soup', calories: '5001' },
      'Calories (kcal)',
      'Enter calories from 1 to 5000',
    ],
  ])('shows the message for %s and sends no request', async (_case, values, label, message) => {
    const { user } = await open()
    await edit(user, 'Chapati')
    await fillMeal(user, values)

    await saveChanges(user)

    expectMessageUnder(label, message)
    expect(put(1)).toHaveLength(0)
    expect(queryHeading('Edit meal')).toBeInTheDocument()
  })

  it('shows a 422 under the matching field and stays on the edit form', async () => {
    const detail = [fieldError('quantity', 'Value error, Enter servings from 0.25 to 20')]
    const { user } = await open({ 'PUT /api/meals/1': () => reply(422, { detail }) })
    await edit(user, 'Chapati')

    await saveChanges(user)

    await screen.findByText('Enter servings from 0.25 to 20')
    expectMessageUnder('Servings', 'Enter servings from 0.25 to 20')
    expect(queryHeading('Edit meal')).toBeInTheDocument()
  })

  it.each([
    ['a server error (500)', () => emptyReply(500), 'Request failed (500)'],
    ['a network failure', networkError, 'Failed to fetch'],
  ])(
    'stays on the edit form and keeps what was typed after %s',
    async (_case, handler, message) => {
      const { user } = await open({ 'PUT /api/meals/1': handler })
      await edit(user, 'Chapati')
      await fillMeal(user, { servings: '4' })

      await saveChanges(user)

      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(queryHeading('Edit meal')).toBeInTheDocument()
      expect(field('Servings')).toHaveValue('4')
      expect(button('Save changes')).toBeEnabled()
      expect(dayEntries()).toHaveLength(2)

      await user.type(field('Servings'), '.5')

      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    },
  )

  it('on a 404 ends the edit, reloads the day and says the meal was not found', async () => {
    const { user } = await open({
      [`GET ${dayUrl(TODAY)}`]: changingDay(MEALS, [SOUP]),
      'PUT /api/meals/1': notFound,
    })
    await edit(user, 'Chapati')

    await saveChanges(user)

    expect(await screen.findByText('Total: 180 kcal')).toBeInTheDocument()
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Could not update the meal: Meal not found')
    expectBefore(alert, screen.getByRole('heading', { name: 'Lunch' }))
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(2)
    expect(dayEntries()).toEqual(['Home-made soup, 180 kcal'])
    expectEmptyAddForm()
  })

  it('sends a user whose session ended to the login page', async () => {
    const { user } = await open({ 'PUT /api/meals/1': unauthorised })
    await edit(user, 'Chapati')

    await saveChanges(user)

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
  })
})

describe('what ends an edit', () => {
  it('ends when the date changes, and does not come back with the old date', async () => {
    const { user } = await open(yesterdayRoute)
    await edit(user, 'Chapati')

    await user.click(button('Previous day'))
    await screen.findByText('Total: 105 kcal')

    expectEmptyAddForm()

    await user.click(button('Next day'))
    await screen.findByText('Total: 420 kcal')

    expectEmptyAddForm()
  })

  it('ends when the entry being edited is deleted', async () => {
    const { user } = await open({ 'DELETE /api/meals/1': () => reply(200, dayOf([SOUP])) })
    await edit(user, 'Chapati')

    await remove(user, 'Chapati')

    await screen.findByText('Total: 180 kcal')
    expectEmptyAddForm()
  })

  it('carries on when a different entry is deleted', async () => {
    const { user } = await open({ 'DELETE /api/meals/2': () => reply(200, dayOf([CHAPATI])) })
    await edit(user, 'Chapati')
    await fillMeal(user, { servings: '5' })

    await remove(user, 'Home-made soup')

    await screen.findByText('Total: 240 kcal')
    expect(queryHeading('Edit meal')).toBeInTheDocument()
    expect(field('Servings')).toHaveValue('5')
  })
})

describe('deleting an entry', () => {
  it('sends the request at once and removes the entry, updating the total', async () => {
    const confirm = jest.spyOn(window, 'confirm')
    const { user } = await open({
      'DELETE /api/meals/1': () => reply(200, dayOf([SOUP], { target: 1360 })),
    })

    await remove(user, 'Chapati')

    expect(await screen.findByText('Total: 180 kcal')).toBeInTheDocument()
    expect(requestsTo('DELETE', '/api/meals/1')).toHaveLength(1)
    expect(requestsTo('DELETE', '/api/meals/1')[0].body).toBeUndefined()
    expect(dayEntries()).toEqual(['Home-made soup, 180 kcal'])
    expect(screen.getByText('1180 kcal remaining')).toBeInTheDocument()
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(1)
    expect(confirm).not.toHaveBeenCalled()
    confirm.mockRestore()
  })

  it('shows the empty day after the last entry is deleted', async () => {
    const { user } = await open({ 'DELETE /api/meals/1': () => reply(200, dayOf()) }, [CHAPATI])

    await remove(user, 'Chapati')

    expect(await screen.findByText(NO_MEALS)).toBeInTheDocument()
    expect(screen.getByText('Total: 0 kcal')).toBeInTheDocument()
  })

  it('disables the button during the request', async () => {
    const pending = deferred()
    const { user } = await open({ 'DELETE /api/meals/1': pending.handler })

    await remove(user, 'Chapati')

    expect(button('Delete Chapati')).toBeDisabled()
    expect(button('Delete Home-made soup')).toBeEnabled()
    await remove(user, 'Chapati')
    expect(requestsTo('DELETE', '/api/meals/1')).toHaveLength(1)

    await act(async () => pending.resolve(reply(200, dayOf([SOUP]))))

    expect(screen.queryByRole('button', { name: 'Delete Chapati' })).not.toBeInTheDocument()
  })

  it.each([
    ['a server error (500)', () => emptyReply(500), 'Request failed (500)'],
    ['a network failure', networkError, 'Failed to fetch'],
  ])('shows a message and keeps the entry after %s', async (_case, handler, message) => {
    const { user } = await open({ 'DELETE /api/meals/1': handler })

    await remove(user, 'Chapati')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `Could not delete the meal: ${message}`,
    )
    expect(dayEntries()).toHaveLength(2)
    expect(button('Delete Chapati')).toBeEnabled()
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(1)
  })

  it('reloads the day after a 404', async () => {
    const { user } = await open({
      [`GET ${dayUrl(TODAY)}`]: changingDay(MEALS, [SOUP]),
      'DELETE /api/meals/1': notFound,
    })

    await remove(user, 'Chapati')

    expect(await screen.findByText('Total: 180 kcal')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Could not delete the meal: Meal not found',
    )
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(2)
    expect(dayEntries()).toEqual(['Home-made soup, 180 kcal'])
  })

  it('clears the failure message when the date changes', async () => {
    const { user } = await open({
      ...yesterdayRoute,
      'DELETE /api/meals/1': () => emptyReply(500),
    })
    await remove(user, 'Chapati')
    await screen.findByText(/Could not delete the meal/)

    await user.click(button('Previous day'))
    await screen.findByText('Total: 105 kcal')
    expect(screen.queryByText(/Could not delete the meal/)).not.toBeInTheDocument()

    await user.click(button('Next day'))
    await screen.findByText('Total: 420 kcal')
    expect(screen.queryByText(/Could not delete the meal/)).not.toBeInTheDocument()
  })

  it('does not disturb what is typed in the add form', async () => {
    const { user } = await open({ 'DELETE /api/meals/1': () => reply(200, dayOf([SOUP])) })
    await fillMeal(user, { meal: 'dinner', food: 'banana', servings: '3' })

    await remove(user, 'Chapati')

    await screen.findByText('Total: 180 kcal')
    expect(field('Meal')).toHaveValue('dinner')
    expect(field('Servings')).toHaveValue('3')
    expect(button('Add meal')).toBeEnabled()
  })

  it('sends a user whose session ended to the login page', async () => {
    const { user } = await open({ 'DELETE /api/meals/1': unauthorised })

    await remove(user, 'Chapati')

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    await waitFor(() => expect(currentPath()).toBe('/login'))
    expect(screen.queryByText(/Could not delete the meal/)).not.toBeInTheDocument()
  })
})
