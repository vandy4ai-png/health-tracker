import { screen, waitFor } from '@testing-library/react'
import {
  CHAPATI,
  DATE_MESSAGE,
  SOUP,
  addMeal,
  chooseDate,
  dayOf,
  fillMeal,
  openCalories,
  saveChanges,
  useFixedToday,
} from '../../test-utils/calories.js'
import { button, field } from '../../test-utils/forms.js'
import { deferred, reply } from '../../test-utils/mockApi.js'

useFixedToday()

const failed = () => reply(500, { detail: 'Database is locked' })

describe('while a meal is being saved', () => {
  it('cannot be interrupted by "Edit", and keeps what was typed if it fails', async () => {
    const pending = deferred()
    const { user } = await openCalories({
      meals: [CHAPATI],
      routes: { 'POST /api/meals': pending.handler },
    })
    await fillMeal(user, { meal: 'lunch', food: 'other', name: 'Toast', calories: '90' })
    await addMeal(user)

    expect(button('Edit Chapati')).toBeDisabled()
    expect(button('Delete Chapati')).toBeEnabled()
    pending.resolve(failed())

    expect(await screen.findByRole('alert')).toHaveTextContent('Database is locked')
    expect(field('Food name')).toHaveValue('Toast')
    expect(button('Edit Chapati')).toBeEnabled()
  })

  it('disables "Cancel" and the edited entry\'s "Delete" during an edit', async () => {
    const pending = deferred()
    const { user } = await openCalories({
      meals: [CHAPATI, SOUP],
      routes: { 'PUT /api/meals/1': pending.handler },
    })
    await user.click(button('Edit Chapati'))
    await saveChanges(user)

    expect(button('Cancel')).toBeDisabled()
    expect(button('Delete Chapati')).toBeDisabled()
    expect(button('Delete Home-made soup')).toBeEnabled()
    expect(button('Edit Home-made soup')).toBeDisabled()
    pending.resolve(reply(200, dayOf([CHAPATI, SOUP])))

    await waitFor(() => expect(button('Edit Home-made soup')).toBeEnabled())
    expect(button('Add meal')).toBeEnabled()
  })

  it('blocks "Edit" for an entry being deleted, and saving it', async () => {
    const pending = deferred()
    const { user } = await openCalories({
      meals: [CHAPATI],
      routes: { 'DELETE /api/meals/1': pending.handler },
    })
    await user.click(button('Edit Chapati'))
    await user.click(button('Delete Chapati'))

    expect(button('Edit Chapati')).toBeDisabled()
    expect(button('Save changes')).toBeDisabled()
    pending.resolve(reply(200, dayOf([])))

    expect(await screen.findByRole('button', { name: 'Add meal' })).toBeEnabled()
  })
})

describe('the date controls during a save', () => {
  it.each([
    ['succeeds', () => reply(201, dayOf([CHAPATI]))],
    ['fails', failed],
  ])('are disabled until it %s', async (_outcome, answer) => {
    const pending = deferred()
    const { user } = await openCalories({ routes: { 'POST /api/meals': pending.handler } })
    await fillMeal(user, { meal: 'lunch', food: 'chapati' })

    await addMeal(user)

    expect(field('Date')).toBeDisabled()
    expect(button('Previous day')).toBeDisabled()
    expect(button('Next day')).toBeDisabled()
    pending.resolve(answer())

    await waitFor(() => expect(field('Date')).toBeEnabled())
    expect(button('Previous day')).toBeEnabled()
    // Still off because the selected day is today.
    expect(button('Next day')).toBeDisabled()
  })
})

describe('field messages', () => {
  it('are read with their input', async () => {
    const { user } = await openCalories()

    await addMeal(user)

    expect(field('Meal')).toHaveAccessibleDescription('Select a meal')
    await fillMeal(user, { meal: 'lunch' })
    expect(field('Meal')).not.toHaveAttribute('aria-describedby')
  })

  it('announce an invalid date', async () => {
    await openCalories()

    chooseDate('')

    expect(screen.getByRole('alert')).toHaveTextContent(DATE_MESSAGE)
    expect(field('Date')).toHaveAccessibleDescription(DATE_MESSAGE)
  })
})
