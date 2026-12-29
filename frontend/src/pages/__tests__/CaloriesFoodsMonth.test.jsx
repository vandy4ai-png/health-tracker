// The user's own foods and the month list on the calorie page.
import { act, screen, waitFor, within } from '@testing-library/react'
import {
  BANANA,
  CHAPATI,
  FOODS,
  NO_MONTH_MEALS,
  SOUP,
  TODAY,
  YESTERDAY,
  addMeal,
  bodies,
  calorieRoutes,
  chooseDate,
  dayOf,
  dayUrl,
  fillMeal,
  monthOf,
  monthPanel,
  monthRequests,
  monthRoutes,
  openCalories,
  saveChanges,
  useFixedToday,
  waitForMonth,
} from '../../test-utils/calories.js'
import { button, expectBefore, field } from '../../test-utils/forms.js'
import {
  deferred,
  emptyReply,
  mockApi,
  networkError,
  reply,
  requestsTo,
} from '../../test-utils/mockApi.js'
import { currentPath, renderApp } from '../../test-utils/renderApp.jsx'

useFixedToday()

const CUSTOM_SOUP = {
  id: 'custom-1',
  name: 'Home-made soup',
  serving: '1 serving',
  calories: 180,
}
const CUSTOM_OPTION = 'Home-made soup (1 serving, 180 kcal)'
const queryOption = (name) => within(field('Food')).queryByRole('option', { name })

/** A food list that gains the typed food once `save()` has been called. */
function growingFoods(after = [...FOODS, CUSTOM_SOUP]) {
  let saved = false
  return {
    save: () => {
      saved = true
    },
    handler: () => reply(200, saved ? after : FOODS),
  }
}

const panel = () => within(monthPanel())
const monthHeadings = () =>
  panel()
    .queryAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent)
const monthEntries = () =>
  panel()
    .queryAllByRole('listitem')
    .map((item) => item.textContent)

describe("the user's own foods", () => {
  it('adds a typed food to the "Food" select without reloading the page', async () => {
    const foods = growingFoods()
    const { user } = await openCalories({
      routes: {
        'GET /api/meals/foods': foods.handler,
        'POST /api/meals': () => {
          foods.save()
          return reply(201, dayOf([SOUP]))
        },
      },
    })
    expect(queryOption(CUSTOM_OPTION)).not.toBeInTheDocument()
    await fillMeal(user, { meal: 'lunch', food: 'other', name: 'Home-made soup', calories: '180' })

    await addMeal(user)

    expect(
      await within(field('Food')).findByRole('option', { name: CUSTOM_OPTION }),
    ).toBeInTheDocument()
    expectBefore(queryOption(CUSTOM_OPTION), queryOption('Other food'))
    expect(field('Meal')).toHaveValue('lunch')
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(1)
    expect(requestsTo('GET', '/api/auth/me')).toHaveLength(1)
  })

  it('records a food of the user like a listed food', async () => {
    const entry = { ...SOUP, food_id: 'custom-1', quantity: 2, serving: '1 serving', calories: 360 }
    const { user } = await openCalories({
      foods: [...FOODS, CUSTOM_SOUP],
      routes: { 'POST /api/meals': () => reply(201, dayOf([entry])) },
    })
    await fillMeal(user, { meal: 'dinner', food: 'custom-1' })
    expect(field('Servings')).toHaveValue('1')
    expect(screen.queryByLabelText('Food name')).not.toBeInTheDocument()
    await fillMeal(user, { servings: '2' })

    await addMeal(user)

    await screen.findByText('Total: 360 kcal')
    expect(bodies('POST', '/api/meals')).toStrictEqual([
      { date: TODAY, meal_type: 'dinner', food_id: 'custom-1', quantity: 2 },
    ])
  })

  it('adds a food to the select when an edit turns an entry into another food', async () => {
    const foods = growingFoods()
    const { user } = await openCalories({
      meals: [CHAPATI],
      routes: {
        'GET /api/meals/foods': foods.handler,
        'PUT /api/meals/1': () => {
          foods.save()
          return reply(200, dayOf([{ ...SOUP, id: 1 }]))
        },
      },
    })
    await user.click(button('Edit Chapati'))
    await fillMeal(user, { food: 'other', name: 'Home-made soup', calories: '180' })

    await saveChanges(user)

    expect(
      await within(field('Food')).findByRole('option', { name: CUSTOM_OPTION }),
    ).toBeInTheDocument()
  })

  it('opens the entry just saved as an "other food" entry', async () => {
    const foods = growingFoods()
    const { user } = await openCalories({
      routes: {
        'GET /api/meals/foods': foods.handler,
        'POST /api/meals': () => {
          foods.save()
          return reply(201, dayOf([SOUP]))
        },
      },
    })
    await fillMeal(user, { meal: 'lunch', food: 'other', name: 'Home-made soup', calories: '180' })
    await addMeal(user)
    await within(await screen.findByLabelText('Food')).findByRole('option', { name: CUSTOM_OPTION })

    await user.click(button('Edit Home-made soup'))

    expect(field('Food')).toHaveValue('other')
    expect(field('Food name')).toHaveValue('Home-made soup')
  })

  it('sends the user to the login page if reloading the food list gets a 401', async () => {
    let loads = 0
    const { user } = await openCalories({
      routes: {
        'GET /api/meals/foods': () => {
          loads += 1
          return loads === 1 ? reply(200, FOODS) : reply(401, { detail: 'Not logged in' })
        },
        'POST /api/meals': () => reply(201, dayOf([SOUP])),
      },
    })
    await fillMeal(user, { meal: 'lunch', food: 'other', name: 'Home-made soup', calories: '180' })

    await addMeal(user)

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
  })
})

describe('the month list', () => {
  const routesFor = (month) => monthRoutes('2026-12', () => reply(200, month))

  it('is headed with the month and year of the selected date', async () => {
    await openCalories()

    expect(screen.getByRole('heading', { name: 'Entries for December 2026' })).toBeInTheDocument()
    expect(monthRequests().length).toBeGreaterThan(0)
    expect(monthRequests()[0][0]).toMatch(/^\/api\/meals\/month\?date=2026-12-\d{2}$/)
  })

  it('shows each day with its total, newest first, and entries as in the meal list', async () => {
    await openCalories({
      meals: [CHAPATI, SOUP],
      routes: routesFor(monthOf([TODAY, [CHAPATI, SOUP]], ['2026-12-02', [BANANA]])),
    })

    const headings = monthHeadings()
    expect(headings).toHaveLength(2)
    expect(headings[0]).toMatch(/^7 Dec(ember)?: 420 kcal$/)
    expect(headings[1]).toMatch(/^2 Dec(ember)?: 105 kcal$/)
    expect(monthEntries()).toEqual([
      'Chapati, 2 × 1 medium, 240 kcal',
      'Home-made soup, 180 kcal',
      'Banana, 1 × 1 medium, 105 kcal',
    ])
    expect(panel().queryByRole('button')).not.toBeInTheDocument()
    expect(panel().queryByText(NO_MONTH_MEALS)).not.toBeInTheDocument()
  })

  it('shows no total for the whole month', async () => {
    await openCalories({
      routes: routesFor(monthOf([TODAY, [CHAPATI]], ['2026-12-02', [BANANA]])),
    })

    expect(screen.queryByText(/month total/i)).not.toBeInTheDocument()
    expect(panel().queryByText(/345/)).not.toBeInTheDocument()
  })

  it('says when no meals are logged this month', async () => {
    await openCalories()

    expect(panel().getByText(NO_MONTH_MEALS)).toBeInTheDocument()
    expect(monthHeadings()).toEqual([])
  })

  it.each([
    ['a server error (500)', () => emptyReply(500), 'Request failed (500)'],
    ['a server message', () => reply(500, { detail: 'Database is locked' }), 'Database is locked'],
    ['a network failure', networkError, 'Failed to fetch'],
  ])('shows a message after %s, with the day still usable', async (_case, handler, message) => {
    await openCalories({ meals: [CHAPATI], routes: monthRoutes('2026-12', handler) })

    expect(
      await panel().findByText(`Could not load this month's entries: ${message}`),
    ).toBeInTheDocument()
    expect(panel().queryByText(NO_MONTH_MEALS)).not.toBeInTheDocument()
    expect(screen.getByText('Total: 240 kcal')).toBeInTheDocument()
    expect(button('Add meal')).toBeEnabled()
  })

  it('follows the month of the selected date', async () => {
    const { user } = await openCalories({
      routes: {
        ...routesFor(monthOf([TODAY, [CHAPATI]])),
        ...monthRoutes('2026-11', () => reply(200, monthOf(['2026-11-30', [BANANA]]))),
        [`GET ${dayUrl('2026-12-01')}`]: () => reply(200, dayOf([], { date: '2026-12-01' })),
        [`GET ${dayUrl('2026-11-30')}`]: () => reply(200, dayOf([BANANA], { date: '2026-11-30' })),
      },
    })

    chooseDate('2026-12-01')
    await screen.findByText('Total: 0 kcal')
    await user.click(button('Previous day'))

    expect(
      await screen.findByRole('heading', { name: 'Entries for November 2026' }),
    ).toBeInTheDocument()
    await waitForMonth()
    expect(monthHeadings()).toHaveLength(1)
    expect(monthHeadings()[0]).toMatch(/^30 Nov(ember)?: 105 kcal$/)
    expect(monthEntries()).toEqual(['Banana, 1 × 1 medium, 105 kcal'])
  })

  it('ignores a slow response for a month that is no longer selected', async () => {
    const slow = deferred()
    mockApi(
      calorieRoutes({
        routes: {
          ...monthRoutes('2026-12', slow.handler),
          ...monthRoutes('2026-11', () => reply(200, monthOf())),
          [`GET ${dayUrl('2026-11-15')}`]: () => reply(200, dayOf([], { date: '2026-11-15' })),
        },
      }),
    )
    renderApp('/calories')
    await screen.findByRole('button', { name: 'Add meal' })
    chooseDate('2026-11-15')
    await screen.findByText(NO_MONTH_MEALS)

    await act(async () => slow.resolve(reply(200, monthOf([TODAY, [CHAPATI]]))))

    expect(screen.getByRole('heading', { name: 'Entries for November 2026' })).toBeInTheDocument()
    expect(panel().getByText(NO_MONTH_MEALS)).toBeInTheDocument()
    expect(monthEntries()).toEqual([])
  })

  it('is hidden while the date is invalid and returns with a valid one', async () => {
    await openCalories({ routes: routesFor(monthOf([TODAY, [CHAPATI]])) })

    chooseDate('')

    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect(screen.queryByText(/Entries for/)).not.toBeInTheDocument()

    chooseDate(TODAY)
    await waitForMonth()

    expect(monthEntries()).toEqual(['Chapati, 2 × 1 medium, 240 kcal'])
  })

  /** A month whose contents the test changes as the fake server would. */
  function liveMonth(initial) {
    let meals = initial
    return {
      set: (next) => {
        meals = next
      },
      routes: monthRoutes('2026-12', () =>
        reply(200, meals.length ? monthOf([TODAY, meals]) : monthOf()),
      ),
    }
  }

  /** A route that changes the month, then answers with the new day. */
  const changes = (month, meals, status = 200) => () => {
    month.set(meals)
    return reply(status, dayOf(meals))
  }

  it('updates after an add', async () => {
    const month = liveMonth([])
    const { user } = await openCalories({
      routes: { ...month.routes, 'POST /api/meals': changes(month, [CHAPATI], 201) },
    })
    await fillMeal(user, { meal: 'breakfast', food: 'chapati', servings: '2' })

    await addMeal(user)

    await waitFor(() => expect(monthEntries()).toEqual(['Chapati, 2 × 1 medium, 240 kcal']))
    expect(monthHeadings()[0]).toMatch(/: 240 kcal$/)
    expect(panel().queryByText(NO_MONTH_MEALS)).not.toBeInTheDocument()
  })

  it('updates after an edit', async () => {
    const month = liveMonth([CHAPATI])
    const edited = { ...CHAPATI, quantity: 3, calories: 360 }
    const { user } = await openCalories({
      meals: [CHAPATI],
      routes: { ...month.routes, 'PUT /api/meals/1': changes(month, [edited]) },
    })
    await user.click(button('Edit Chapati'))
    await fillMeal(user, { servings: '3' })

    await saveChanges(user)

    await waitFor(() => expect(monthEntries()).toEqual(['Chapati, 3 × 1 medium, 360 kcal']))
    expect(monthHeadings()[0]).toMatch(/: 360 kcal$/)
  })

  it('updates after a delete', async () => {
    const month = liveMonth([CHAPATI])
    const { user } = await openCalories({
      meals: [CHAPATI],
      routes: { ...month.routes, 'DELETE /api/meals/1': changes(month, []) },
    })

    await user.click(button('Delete Chapati'))

    expect(await panel().findByText(NO_MONTH_MEALS)).toBeInTheDocument()
    expect(monthEntries()).toEqual([])
  })

  it('updates after a delete that finishes once another day is shown', async () => {
    const month = liveMonth([CHAPATI])
    const pending = deferred()
    const { user } = await openCalories({
      meals: [CHAPATI],
      routes: {
        ...month.routes,
        'DELETE /api/meals/1': pending.handler,
        [`GET ${dayUrl(YESTERDAY)}`]: () => reply(200, dayOf([], { date: YESTERDAY })),
      },
    })
    await user.click(button('Delete Chapati'))
    await user.click(button('Previous day'))
    await screen.findByRole('button', { name: 'Add meal' })
    expect(monthEntries()).toEqual(['Chapati, 2 × 1 medium, 240 kcal'])

    month.set([])
    await act(async () => pending.resolve(reply(200, dayOf([]))))

    await waitFor(() => expect(monthEntries()).toEqual([]))
  })

  it('keeps showing its entries when another day of the month is chosen', async () => {
    const { user } = await openCalories({
      routes: {
        ...routesFor(monthOf([TODAY, [CHAPATI]])),
        [`GET ${dayUrl(YESTERDAY)}`]: () => reply(200, dayOf([], { date: YESTERDAY })),
      },
    })

    await user.click(button('Previous day'))
    await screen.findByText('Total: 0 kcal')

    expect(screen.getByRole('heading', { name: 'Entries for December 2026' })).toBeInTheDocument()
    expect(monthEntries()).toEqual(['Chapati, 2 × 1 medium, 240 kcal'])
  })
})
