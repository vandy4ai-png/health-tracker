// The calorie page: opening, loading, summary, meal list and day picker.
import { act, screen, waitFor } from '@testing-library/react'
import {
  BANANA,
  CHAPATI,
  DATE_MESSAGE,
  FOODS,
  NO_MEALS,
  NO_TARGET,
  SOUP,
  TODAY,
  YESTERDAY,
  calorieRoutes,
  chooseDate,
  dayEntries,
  dayHeadings,
  dayOf,
  dayUrl,
  monthRoutes,
  monthOf,
  openCalories,
  queryMonthPanel,
  useFixedToday,
  waitForMonth,
} from '../../test-utils/calories.js'
import { button, expectMessageUnder, field } from '../../test-utils/forms.js'
import {
  deferred,
  emptyReply,
  mockApi,
  networkError,
  reply,
  requestsTo,
} from '../../test-utils/mockApi.js'
import { notSetUp } from '../../test-utils/profile.js'
import { currentPath, renderApp } from '../../test-utils/renderApp.jsx'

useFixedToday()

const dayRoute = (date, meals = [], options = {}) => ({
  [`GET ${dayUrl(date)}`]: () => reply(200, dayOf(meals, { date, ...options })),
})

function expectNoDayContent() {
  expect(screen.queryByText(/^Total:/)).not.toBeInTheDocument()
  expect(screen.queryByText(NO_MEALS)).not.toBeInTheDocument()
  expect(dayEntries()).toEqual([])
  expect(screen.queryByRole('button', { name: 'Add meal' })).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Food')).not.toBeInTheDocument()
}

describe('opening the calorie page', () => {
  it('shows the heading, with the date field set to today', async () => {
    await openCalories()

    expect(screen.getByRole('heading', { level: 1, name: 'Calorie tracker' })).toBeInTheDocument()
    expect(field('Date')).toHaveValue(TODAY)
    expect(field('Date')).toHaveAttribute('type', 'date')
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(1)
    expect(requestsTo('GET', '/api/meals/foods')).toHaveLength(1)
  })

  it.each([
    ['just after midnight', new Date(2026, 11, 7, 0, 10)],
    ['just before midnight', new Date(2026, 11, 7, 23, 50)],
  ])('uses the local date, not the UTC date, %s', async (_when, now) => {
    jest.setSystemTime(now)

    await openCalories()

    expect(field('Date')).toHaveValue(TODAY)
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(1)
  })

  it.each([
    ['the day', `GET ${dayUrl(TODAY)}`, () => reply(200, dayOf())],
    ['the food list', 'GET /api/meals/foods', () => reply(200, FOODS)],
  ])('shows "Loading…" while %s loads, with the day picker usable', async (_what, key, answer) => {
    const pending = deferred()
    mockApi(calorieRoutes({ routes: { [key]: pending.handler } }))
    renderApp('/calories')
    await screen.findByRole('heading', { name: 'Calorie tracker' })
    await waitForMonth()

    expect(screen.getByText('Loading…')).toBeInTheDocument()
    expectNoDayContent()
    expect(field('Date')).toBeEnabled()
    expect(button('Previous day')).toBeEnabled()

    await act(async () => pending.resolve(answer()))

    expect(await screen.findByRole('button', { name: 'Add meal' })).toBeInTheDocument()
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
  })

  it('shows a zero total and the empty message for a day with no meals', async () => {
    await openCalories()

    expect(screen.getByText('Total: 0 kcal')).toBeInTheDocument()
    expect(screen.getByText(NO_MEALS)).toBeInTheDocument()
    expect(dayHeadings()).toEqual(['Add a meal'])
  })
})

describe('the meal list', () => {
  it('groups entries under the meal headings in order, whatever order the API sends', async () => {
    const dinner = { ...SOUP, id: 4, meal_type: 'dinner', name: 'Late soup', calories: 200 }
    await openCalories({ meals: [BANANA, dinner, SOUP, CHAPATI] })

    expect(dayHeadings()).toEqual(['Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Add a meal'])
    expect(dayEntries()).toEqual([
      'Chapati, 2 × 1 medium, 240 kcal',
      'Home-made soup, 180 kcal',
      'Late soup, 200 kcal',
      'Banana, 1 × 1 medium, 105 kcal',
    ])
    expect(screen.queryByText(NO_MEALS)).not.toBeInTheDocument()
  })

  it('shows only the groups that have entries', async () => {
    await openCalories({ meals: [SOUP] })

    expect(dayHeadings()).toEqual(['Lunch', 'Add a meal'])
  })

  it('keeps the API order within a group and shows fractional servings', async () => {
    const egg = {
      ...CHAPATI,
      id: 7,
      food_id: 'boiled-egg',
      name: 'Boiled egg',
      quantity: 0.25,
      serving: '1 large',
      calories: 20,
    }
    await openCalories({ meals: [egg, CHAPATI] })

    expect(dayEntries()).toEqual([
      'Boiled egg, 0.25 × 1 large, 20 kcal',
      'Chapati, 2 × 1 medium, 240 kcal',
    ])
  })

  it('gives each entry "Edit <name>" and "Delete <name>" buttons', async () => {
    await openCalories({ meals: [CHAPATI, SOUP] })

    for (const name of ['Chapati', 'Home-made soup']) {
      expect(button(`Edit ${name}`)).toBeEnabled()
      expect(button(`Delete ${name}`)).toBeEnabled()
    }
  })
})

describe('the summary', () => {
  it('shows the total, the target and the remaining calories', async () => {
    await openCalories({ meals: [CHAPATI, SOUP], target: 1360 })

    expect(screen.getByText('Total: 420 kcal')).toBeInTheDocument()
    expect(screen.getByText('Target: 1360 kcal')).toBeInTheDocument()
    expect(screen.getByText('940 kcal remaining')).toBeInTheDocument()
    expect(screen.queryByText(/over target/)).not.toBeInTheDocument()
    expect(screen.queryByText(NO_TARGET)).not.toBeInTheDocument()
  })

  it.each([
    ['exactly on target', 420, '0 kcal remaining'],
    ['one under', 421, '1 kcal remaining'],
    ['one over', 419, '1 kcal over target'],
    ['well over', 100, '320 kcal over target'],
  ])('describes a day %s', async (_case, target, message) => {
    await openCalories({ meals: [CHAPATI, SOUP], target })

    expect(screen.getByText(message)).toBeInTheDocument()
    expect(screen.queryByText(/-\d+ kcal/)).not.toBeInTheDocument()
  })

  it('shows the totals from the API without recalculating them', async () => {
    const day = dayOf([CHAPATI], {
      total_calories: 999,
      target_calories: 1500,
      remaining_calories: 123,
    })
    await openCalories({ routes: { [`GET ${dayUrl(TODAY)}`]: () => reply(200, day) } })

    expect(screen.getByText('Total: 999 kcal')).toBeInTheDocument()
    expect(screen.getByText('Target: 1500 kcal')).toBeInTheDocument()
    expect(screen.getByText('123 kcal remaining')).toBeInTheDocument()
  })

  it('without a target, shows the profile message as a link and no target figures', async () => {
    await openCalories({ meals: [CHAPATI] })

    expect(screen.getByText('Total: 240 kcal')).toBeInTheDocument()
    expect(screen.queryByText(/^Target:/)).not.toBeInTheDocument()
    expect(screen.queryByText(/remaining|over target/)).not.toBeInTheDocument()
    expect(screen.getByText(NO_TARGET)).toBeInTheDocument()
  })

  it('opens the profile page from the no-target message', async () => {
    const { user } = await openCalories({ routes: { 'GET /api/profile': notSetUp } })
    // The spec asks for a link to /profile, not for particular link text.
    const link = screen.getByText(NO_TARGET).closest('a') ?? screen.getByText(NO_TARGET).querySelector('a')
    expect(link).toHaveAttribute('href', '/profile')

    await user.click(link)

    expect(await screen.findByRole('heading', { name: 'Your profile' })).toBeInTheDocument()
    expect(currentPath()).toBe('/profile')
  })
})

describe('the day picker', () => {
  it('disables "Next day" on today but not "Previous day"', async () => {
    await openCalories()

    expect(button('Next day')).toBeDisabled()
    expect(button('Previous day')).toBeEnabled()
  })

  it('moves back and forward a day and loads that day', async () => {
    const { user } = await openCalories({
      meals: [CHAPATI],
      routes: dayRoute(YESTERDAY, [SOUP]),
    })

    await user.click(button('Previous day'))

    expect(await screen.findByText('Total: 180 kcal')).toBeInTheDocument()
    expect(field('Date')).toHaveValue(YESTERDAY)
    expect(dayEntries()).toEqual(['Home-made soup, 180 kcal'])
    expect(button('Next day')).toBeEnabled()

    await user.click(button('Next day'))

    expect(await screen.findByText('Total: 240 kcal')).toBeInTheDocument()
    expect(field('Date')).toHaveValue(TODAY)
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(2)
    expect(button('Next day')).toBeDisabled()
  })

  it('loads the day chosen in the date field', async () => {
    await openCalories({
      routes: {
        ...dayRoute('2026-11-15', [BANANA]),
        ...monthRoutes('2026-11', () => reply(200, monthOf(['2026-11-15', [BANANA]]))),
      },
    })

    chooseDate('2026-11-15')

    expect(await screen.findByText('Total: 105 kcal')).toBeInTheDocument()
    expect(requestsTo('GET', dayUrl('2026-11-15'))).toHaveLength(1)
  })

  it.each([
    ['2026-12-01', '2026-11-30'],
    ['2026-01-01', '2025-12-31'],
    ['2024-03-01', '2024-02-29'],
  ])('goes from %s back to %s', async (from, to) => {
    const emptyMonth = () => reply(200, monthOf())
    const { user } = await openCalories({
      routes: {
        ...dayRoute(from),
        ...dayRoute(to, [BANANA]),
        ...monthRoutes(from.slice(0, 7), emptyMonth),
        ...monthRoutes(to.slice(0, 7), emptyMonth),
      },
    })
    chooseDate(from)
    await screen.findByText('Total: 0 kcal')

    await user.click(button('Previous day'))

    expect(field('Date')).toHaveValue(to)
    expect(await screen.findByText('Total: 105 kcal')).toBeInTheDocument()
  })

  it('disables "Previous day" on 1 January 2000, which can still be viewed', async () => {
    await openCalories({
      routes: {
        ...dayRoute('2000-01-01', [BANANA]),
        ...monthRoutes('2000-01', () => reply(200, monthOf())),
      },
    })

    chooseDate('2000-01-01')

    expect(await screen.findByText('Total: 105 kcal')).toBeInTheDocument()
    expect(button('Previous day')).toBeDisabled()
    expect(button('Next day')).toBeEnabled()
    expect(screen.queryByText(DATE_MESSAGE)).not.toBeInTheDocument()
  })

  it.each([
    ['an empty date', ''],
    ['tomorrow', '2026-12-08'],
    ['a date far in the future', '2030-01-01'],
    ['the day before 1 January 2000', '1999-12-31'],
  ])(
    'for %s shows the date message, sends no request and hides the day',
    async (_case, value) => {
      await openCalories({ meals: [CHAPATI], target: 1360 })
      const sent = global.fetch.mock.calls.length

      chooseDate(value)

      expectMessageUnder('Date', DATE_MESSAGE)
      expectNoDayContent()
      expect(screen.queryByText(/^Target:/)).not.toBeInTheDocument()
      expect(queryMonthPanel()).not.toBeInTheDocument()
      expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
      expect(global.fetch).toHaveBeenCalledTimes(sent)
    },
  )

  it('shows the day again once a valid date is chosen', async () => {
    await openCalories({ meals: [CHAPATI] })
    chooseDate('')
    expect(screen.getByText(DATE_MESSAGE)).toBeInTheDocument()

    chooseDate(TODAY)

    expect(await screen.findByText('Total: 240 kcal')).toBeInTheDocument()
    expect(screen.queryByText(DATE_MESSAGE)).not.toBeInTheDocument()
  })

  it('ignores a slow response for a date that is no longer selected', async () => {
    const slow = deferred()
    mockApi(
      calorieRoutes({
        routes: { [`GET ${dayUrl(TODAY)}`]: slow.handler, ...dayRoute(YESTERDAY, [SOUP]) },
      }),
    )
    const { user } = renderApp('/calories')
    await user.click(await screen.findByRole('button', { name: 'Previous day' }))
    await screen.findByText('Total: 180 kcal')

    await act(async () => slow.resolve(reply(200, dayOf([CHAPATI]))))

    expect(screen.getByText('Total: 180 kcal')).toBeInTheDocument()
    expect(dayEntries()).toEqual(['Home-made soup, 180 kcal'])
    expect(field('Date')).toHaveValue(YESTERDAY)
  })

  it('ignores a late failure for a date that is no longer selected', async () => {
    const slow = deferred()
    mockApi(
      calorieRoutes({
        routes: { [`GET ${dayUrl(TODAY)}`]: slow.handler, ...dayRoute(YESTERDAY, [SOUP]) },
      }),
    )
    const { user } = renderApp('/calories')
    await user.click(await screen.findByRole('button', { name: 'Previous day' }))
    await screen.findByText('Total: 180 kcal')

    await act(async () => slow.resolve(emptyReply(500)))

    expect(screen.queryByText(/Could not load your meals/)).not.toBeInTheDocument()
    expect(screen.getByText('Total: 180 kcal')).toBeInTheDocument()
  })
})

describe('a failed load', () => {
  const failures = [
    ['a server error (500)', () => emptyReply(500), 'Request failed (500)'],
    ['a server message', () => reply(500, { detail: 'Database is locked' }), 'Database is locked'],
    ['a network failure', networkError, 'Failed to fetch'],
    ['an unreadable response', () => emptyReply(200), 'Unexpected response from the server'],
  ]

  describe.each([
    ['the day', `GET ${dayUrl(TODAY)}`],
    ['the food list', 'GET /api/meals/foods'],
  ])('of %s', (_what, key) => {
    it.each(failures)(
      'shows the message and no summary, list or form after %s',
      async (_case, handler, message) => {
        mockApi(calorieRoutes({ meals: [CHAPATI], routes: { [key]: handler } }))

        renderApp('/calories')

        expect(await screen.findByText(`Could not load your meals: ${message}`)).toBeInTheDocument()
        expectNoDayContent()
        expect(currentPath()).toBe('/calories')
        expect(field('Date')).toBeEnabled()
      },
    )
  })

  it('is tried again when another day is chosen', async () => {
    mockApi(
      calorieRoutes({
        routes: {
          [`GET ${dayUrl(TODAY)}`]: () => emptyReply(500),
          ...dayRoute(YESTERDAY, [SOUP]),
        },
      }),
    )
    const { user } = renderApp('/calories')
    await screen.findByText(/Could not load your meals/)

    await user.click(button('Previous day'))

    expect(await screen.findByText('Total: 180 kcal')).toBeInTheDocument()
    expect(screen.queryByText(/Could not load your meals/)).not.toBeInTheDocument()
    expect(button('Add meal')).toBeInTheDocument()
  })

  it.each([
    ['the day', `GET ${dayUrl(TODAY)}`],
    ['the food list', 'GET /api/meals/foods'],
    ['the month', `GET /api/meals/month?date=2026-12-01`],
  ])('with a 401 from %s sends the user to the login page', async (what, key) => {
    const unauthorised = () => reply(401, { detail: 'Not logged in' })
    const routes =
      what === 'the month' ? monthRoutes('2026-12', unauthorised) : { [key]: unauthorised }
    mockApi(calorieRoutes({ routes }))

    renderApp('/calories')

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    await waitFor(() => expect(currentPath()).toBe('/login'))
    expect(screen.queryByText(/Could not load/)).not.toBeInTheDocument()
  })
})
