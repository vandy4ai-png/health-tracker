// "Search activities" on the activity page's workout form.
import { screen, within } from '@testing-library/react'
import {
  TODAY,
  YESTERDAY,
  addWorkout,
  bodies,
  dayEntries,
  dayOf,
  dayUrl,
  fillWorkout,
  openActivity,
  useFixedToday,
} from '../../test-utils/activity.js'
import { button, field } from '../../test-utils/forms.js'
import { deferred, emptyReply, networkError, reply, requestsTo } from '../../test-utils/mockApi.js'

useFixedToday()

const SEARCH = '/api/activity/types/search'
const BENCH = { id: 'gym-bench-press', name: 'Bench press', calories_per_hour: 336 }
const BENCH_LOGGED = {
  id: 9,
  workout_type: 'gym-bench-press',
  name: 'Bench press',
  minutes: 30,
  calories_burnt: 168,
  calories_estimated: true,
}
const FOUND = { 'GET /api/activity/types/search?q=bench': () => reply(200, [BENCH]) }

const search = async (user, words) => {
  await user.clear(field('Search activities'))
  await user.type(field('Search activities'), words)
  await user.click(button('Search'))
}
const optionTexts = () =>
  within(field('Workout'))
    .getAllByRole('option')
    .map((option) => option.textContent)

describe('searching for an activity', () => {
  it('sits above "Workout" with a "Search" button', async () => {
    await openActivity()

    expect(field('Search activities')).toBeInTheDocument()
    expect(button('Search')).toBeInTheDocument()
    expect(
      field('Search activities').compareDocumentPosition(field('Workout')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('asks the API and lists each match with its calories per hour', async () => {
    const { user } = await openActivity({ routes: FOUND })

    await search(user, 'bench')

    expect(
      await screen.findByRole('button', { name: 'Bench press (about 336 kcal per hour)' }),
    ).toBeInTheDocument()
    expect(requestsTo('GET', `${SEARCH}?q=bench`)).toHaveLength(1)
  })

  it('encodes the words in the request', async () => {
    const { user } = await openActivity({
      routes: { 'GET /api/activity/types/search?q=bench%20press': () => reply(200, [BENCH]) },
    })

    await search(user, ' bench press ')

    expect(await screen.findByRole('button', { name: /Bench press/ })).toBeInTheDocument()
  })

  it('shows just the name of a match without a profile', async () => {
    const { user } = await openActivity({
      day: dayOf({ profile: false }),
      routes: {
        'GET /api/activity/types/search?q=bench': () =>
          reply(200, [{ ...BENCH, calories_per_hour: null }]),
      },
    })

    await search(user, 'bench')

    expect(await screen.findByRole('button', { name: 'Bench press' })).toBeInTheDocument()
  })

  it('searches on Enter without saving the workout form', async () => {
    const { user } = await openActivity({ routes: FOUND })

    await user.type(field('Search activities'), 'bench{Enter}')

    await screen.findByRole('button', { name: /Bench press/ })
    expect(requestsTo('POST', '/api/activity/workouts')).toHaveLength(0)
    expect(screen.queryByText('Select a workout')).not.toBeInTheDocument()
  })

  it('asks for at least 2 letters and sends no request', async () => {
    const { user } = await openActivity()

    await search(user, 'b')

    expect(await screen.findByText('Enter at least 2 letters to search')).toBeInTheDocument()
    expect(global.fetch.mock.calls.some(([url]) => url.startsWith(SEARCH))).toBe(false)
  })

  it('shows a message when nothing matches', async () => {
    const { user } = await openActivity({
      routes: { 'GET /api/activity/types/search?q=zzz': () => reply(200, []) },
    })

    await search(user, 'zzz')

    expect(
      await screen.findByText('No activities found. Choose "Other" and enter the calories.'),
    ).toBeInTheDocument()
  })

  it.each([
    ['a server error (500)', () => emptyReply(500), 'Request failed (500)'],
    ['a network failure', networkError, 'Failed to fetch'],
  ])('shows the failure after %s', async (_case, handler, message) => {
    const { user } = await openActivity({
      routes: { 'GET /api/activity/types/search?q=bench': handler },
    })

    await search(user, 'bench')

    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('reads "Searching…" and is disabled while the search runs', async () => {
    const pending = deferred()
    const { user } = await openActivity({
      routes: { 'GET /api/activity/types/search?q=bench': pending.handler },
    })

    await search(user, 'bench')

    expect(button('Searching…')).toBeDisabled()
  })
})

describe('choosing a found activity', () => {
  it('adds it to "Workout" and selects it', async () => {
    const { user } = await openActivity({ routes: FOUND })
    await search(user, 'bench')

    await user.click(await screen.findByRole('button', { name: /Bench press/ }))

    expect(optionTexts()).toEqual([
      'Select…',
      'Walking',
      'Running',
      'Cycling',
      'Swimming',
      'Strength training',
      'Yoga',
      'Sports',
      'Other',
      'Bench press',
    ])
    expect(field('Workout')).toHaveValue('gym-bench-press')
    expect(screen.queryByRole('button', { name: /kcal per hour/ })).not.toBeInTheDocument()
  })

  it('calculates the calories from its rate once minutes are entered', async () => {
    const { user } = await openActivity({ routes: FOUND })
    await search(user, 'bench')
    await user.click(await screen.findByRole('button', { name: /Bench press/ }))

    await fillWorkout(user, { minutes: '30' })

    expect(field('Calories burnt (kcal)')).toHaveValue('168')
  })

  it('is sent by its id, and stays in "Workout" and in the list afterwards', async () => {
    const { user } = await openActivity({
      routes: {
        ...FOUND,
        'POST /api/activity/workouts': () =>
          reply(
            201,
            dayOf({
              workouts: [BENCH_LOGGED],
              activities: [{ id: BENCH.id, name: BENCH.name }],
              extraRates: { [BENCH.id]: 336 },
            }),
          ),
      },
    })
    await search(user, 'bench')
    await user.click(await screen.findByRole('button', { name: /Bench press/ }))
    await fillWorkout(user, { minutes: '30' })

    await addWorkout(user)

    await screen.findByText('Workout time: 30 min')
    expect(bodies('POST', '/api/activity/workouts')).toStrictEqual([
      { date: TODAY, workout_type: 'gym-bench-press', minutes: 30 },
    ])
    expect(dayEntries()).toEqual(['Bench press, 30 min, about 168 kcal'])
    expect(screen.getByRole('button', { name: 'Edit Bench press workout' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete Bench press workout' })).toBeInTheDocument()
    expect(optionTexts()).toContain('Bench press')
    expect(field('Workout')).toHaveValue('')
  })

  it('keeps a logged activity in "Workout" on another day', async () => {
    const logged = [{ id: BENCH.id, name: BENCH.name }]
    const { user } = await openActivity({
      day: dayOf({ workouts: [BENCH_LOGGED], activities: logged, extraRates: { [BENCH.id]: 336 } }),
      routes: {
        [`GET ${dayUrl(YESTERDAY)}`]: () =>
          reply(200, dayOf({ date: YESTERDAY, activities: logged, extraRates: { [BENCH.id]: 336 } })),
      },
    })
    expect(optionTexts()).toContain('Bench press')

    await user.click(button('Previous day'))
    await screen.findByText('No workouts logged for this day.')

    expect(optionTexts()).toContain('Bench press')
    await fillWorkout(user, { type: BENCH.id, minutes: '60' })
    expect(field('Calories burnt (kcal)')).toHaveValue('336')
  })

  it('drops an activity that was picked but not logged when the date changes', async () => {
    const { user } = await openActivity({
      routes: {
        ...FOUND,
        [`GET ${dayUrl(YESTERDAY)}`]: () => reply(200, dayOf({ date: YESTERDAY })),
      },
    })
    await search(user, 'bench')
    await user.click(await screen.findByRole('button', { name: /Bench press/ }))
    expect(optionTexts()).toContain('Bench press')

    await user.click(button('Previous day'))
    await screen.findByText('No workouts logged for this day.')

    expect(optionTexts()).not.toContain('Bench press')
    expect(field('Workout')).toHaveValue('')
  })

  it('works without a profile: the field stays empty and can take an own figure', async () => {
    const { user } = await openActivity({
      day: dayOf({ profile: false }),
      routes: {
        'GET /api/activity/types/search?q=bench': () =>
          reply(200, [{ ...BENCH, calories_per_hour: null }]),
      },
    })
    await search(user, 'bench')

    await user.click(await screen.findByRole('button', { name: 'Bench press' }))
    await fillWorkout(user, { minutes: '30' })

    expect(field('Workout')).toHaveValue('gym-bench-press')
    expect(field('Calories burnt (kcal)')).toHaveValue('')
  })
})
