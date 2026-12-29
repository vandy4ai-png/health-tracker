import { screen, waitFor } from '@testing-library/react'
import {
  CHAPATI,
  TODAY,
  YESTERDAY,
  dayEntries,
  dayOf,
  dayUrl,
  useFixedToday,
  openCalories,
} from '../../test-utils/calories.js'
import { button, field } from '../../test-utils/forms.js'
import { deferred, reply, requestsTo } from '../../test-utils/mockApi.js'

useFixedToday()

describe('choosing "Edit" again', () => {
  it('refills the form with the saved values and focuses "Meal"', async () => {
    const { user } = await openCalories({ meals: [CHAPATI] })
    await user.click(button('Edit Chapati'))
    await user.clear(field('Servings'))
    await user.type(field('Servings'), '5')

    await user.click(button('Edit Chapati'))

    expect(field('Servings')).toHaveValue('2')
    expect(field('Meal')).toHaveFocus()
  })
})

describe('a change that finishes after the day was left and reopened', () => {
  it('loads the day afresh', async () => {
    const pending = deferred()
    let stored = [CHAPATI]
    const routes = {
      [`GET ${dayUrl(TODAY)}`]: () => reply(200, dayOf(stored)),
      [`GET ${dayUrl(YESTERDAY)}`]: () => reply(200, dayOf([], { date: YESTERDAY })),
      'DELETE /api/meals/1': pending.handler,
    }
    const { user } = await openCalories({ meals: stored, routes })

    await user.click(button('Delete Chapati'))
    await user.click(button('Previous day'))
    await screen.findByText('No meals logged for this day.')
    await user.click(button('Next day'))
    await waitFor(() => expect(dayEntries()).toHaveLength(1))

    stored = []
    pending.resolve(reply(200, dayOf(stored)))

    await waitFor(() => expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(3))
    expect(await screen.findByText('No meals logged for this day.')).toBeInTheDocument()
  })
})
