// Fake meal data and actions shared by the calorie page tests.
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { button, field } from './forms.js'
import { loggedIn, mockApi, reply, requestsTo } from './mockApi.js'
import { renderApp } from './renderApp.jsx'

export const TODAY = '2026-12-07'
export const YESTERDAY = '2026-12-06'
export const DATE_MESSAGE = 'Choose a date from 1 January 2000 to today'
export const NO_TARGET = 'Set a goal weight on your profile to see your daily calorie target.'
export const NO_MEALS = 'No meals logged for this day.'
export const NO_MONTH_MEALS = 'No meals logged this month.'

/**
 * Fix "today" for the page. Only Date is faked, so timers, promises and
 * userEvent behave as usual. Call at the top of a describe block or file.
 */
export function useFixedToday(now = new Date(2026, 11, 7, 12, 0)) {
  beforeEach(() => {
    jest.useFakeTimers({
      now,
      doNotFake: [
        'hrtime',
        'nextTick',
        'performance',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
      ],
    })
  })
  afterEach(() => jest.useRealTimers())
}

export const FOODS = [
  { id: 'chapati', name: 'Chapati', serving: '1 medium', calories: 120 },
  { id: 'boiled-egg', name: 'Boiled egg', serving: '1 large', calories: 78 },
  { id: 'banana', name: 'Banana', serving: '1 medium', calories: 105 },
]

export const CHAPATI = {
  id: 1,
  meal_type: 'breakfast',
  food_id: 'chapati',
  name: 'Chapati',
  quantity: 2,
  serving: '1 medium',
  calories: 240,
}

export const SOUP = {
  id: 2,
  meal_type: 'lunch',
  food_id: null,
  name: 'Home-made soup',
  quantity: null,
  serving: null,
  calories: 180,
}

export const BANANA = {
  id: 3,
  meal_type: 'snack',
  food_id: 'banana',
  name: 'Banana',
  quantity: 1,
  serving: '1 medium',
  calories: 105,
}

const sum = (meals) => meals.reduce((total, meal) => total + meal.calories, 0)

/** A day response. `overrides` replaces any of the calculated values. */
export function dayOf(meals = [], { date = TODAY, target = null, ...overrides } = {}) {
  const total = sum(meals)
  return {
    date,
    meals,
    total_calories: total,
    target_calories: target,
    remaining_calories: target === null ? null : target - total,
    ...overrides,
  }
}

/** A month response from [date, meals] pairs, newest first. */
export function monthOf(...days) {
  return {
    days: days.map(([date, meals]) => ({ date, meals, total_calories: sum(meals) })),
    total_calories: days.reduce((total, [, meals]) => total + sum(meals), 0),
  }
}

export const dayUrl = (date) => `/api/meals?date=${date}`

/** Routes for one month ("2026-12"). The API accepts any date within it. */
export function monthRoutes(month, handler) {
  return Object.fromEntries(
    Array.from({ length: 31 }, (_, index) => [
      `GET /api/meals/month?date=${month}-${String(index + 1).padStart(2, '0')}`,
      handler,
    ]),
  )
}

export const monthRequests = () =>
  global.fetch.mock.calls.filter(([url]) => url.startsWith('/api/meals/month'))

/** The month column to the right of the page. */
export const monthPanel = () => screen.getByRole('complementary', { name: /^Entries for / })
export const queryMonthPanel = () => screen.queryByRole('complementary')

/** The entries of the selected day, as text. The month column is left out. */
export function dayEntries() {
  return screen
    .queryAllByRole('listitem')
    .filter((item) => !item.closest('aside'))
    .map((item) => item.querySelector('span').textContent)
}

/** The page's level 2 headings outside the month column. */
export function dayHeadings() {
  return screen
    .queryAllByRole('heading', { level: 2 })
    .filter((heading) => !heading.closest('aside'))
    .map((heading) => heading.textContent)
}

export const waitForMonth = () =>
  waitFor(() => expect(within(monthPanel()).queryByText('Loading…')).not.toBeInTheDocument())

/** Routes for a logged-in user whose selected day starts as given. */
export function calorieRoutes({ meals = [], target = null, foods = FOODS, routes = {} } = {}) {
  return {
    'GET /api/auth/me': loggedIn,
    'GET /api/meals/foods': () => reply(200, foods),
    [`GET ${dayUrl(TODAY)}`]: () => reply(200, dayOf(meals, { target })),
    ...monthRoutes('2026-12', () =>
      reply(200, meals.length ? monthOf([TODAY, meals]) : monthOf()),
    ),
    ...routes,
  }
}

/** Open /calories and wait for the form and the month column. */
export async function openCalories(options) {
  mockApi(calorieRoutes(options))
  const view = renderApp('/calories')
  await screen.findByRole('button', { name: 'Add meal' })
  await waitForMonth()
  return view
}

export const chooseDate = (value) => fireEvent.change(field('Date'), { target: { value } })

/**
 * Fill the meal form. Only the values given are touched; an empty string clears
 * a text field.
 */
export async function fillMeal(user, { meal, food, servings, name, calories } = {}) {
  if (meal !== undefined) await user.selectOptions(field('Meal'), meal)
  if (food !== undefined) await user.selectOptions(field('Food'), food)
  for (const [label, value] of [
    ['Servings', servings],
    ['Food name', name],
    ['Calories (kcal)', calories],
  ]) {
    if (value === undefined) continue
    await user.clear(field(label))
    if (value !== '') await user.type(field(label), value)
  }
}

export const addMeal = (user) => user.click(button('Add meal'))
export const saveChanges = (user) => user.click(button('Save changes'))

/** The JSON bodies sent to one endpoint. */
export const bodies = (method, url) =>
  requestsTo(method, url).map((options) => JSON.parse(options.body))
