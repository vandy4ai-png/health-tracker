// Fake activity data and actions shared by the activity page tests.
import { screen, waitFor, within } from '@testing-library/react'
import { fireEvent } from '@testing-library/react'
import { button, field } from './forms.js'
import { loggedIn, mockApi, reply, requestsTo } from './mockApi.js'
import { renderApp } from './renderApp.jsx'

export { TODAY, YESTERDAY, DATE_MESSAGE, useFixedToday } from './calories.js'
import { TODAY } from './calories.js'

export const NO_TARGET = 'Set a goal weight on your profile to see your daily activity targets.'
export const NO_WORKOUTS = 'No workouts logged for this day.'
export const NO_MONTH = 'No activity logged this month.'

// MET x 80 kg, for a user with a profile.
export const RATES = {
  walking: 280,
  running: 784,
  cycling: 600,
  swimming: 480,
  strength: 400,
  yoga: 200,
  sports: 560,
  other: 320,
}
export const PER_STEP = 0.04 // 0.0005 x 80 kg

/** 30 minutes of walking, estimated at 80 kg. */
export const WALK = {
  id: 1,
  workout_type: 'walking',
  name: 'Walking',
  minutes: 30,
  calories_burnt: 140,
  calories_estimated: true,
}

/** 20 minutes of running with the user's own figure. */
export const RUN = {
  id: 2,
  workout_type: 'running',
  name: 'Running',
  minutes: 20,
  calories_burnt: 300,
  calories_estimated: false,
}

/** A workout saved before calories were added. */
export const OLD_YOGA = {
  id: 3,
  workout_type: 'yoga',
  name: 'Yoga',
  minutes: 60,
  calories_burnt: null,
  calories_estimated: true,
}

export const TARGETS = {
  target_steps: 10000,
  target_workout_minutes: 45,
  target_calories_burnt: 590,
}

const sum = (list, key) => list.reduce((total, item) => total + (item[key] ?? 0), 0)

/**
 * A day response. `profile: false` removes everything that needs a weight.
 * `targets` adds the targets with remaining values worked out here; any
 * `overrides` win, so a test can use numbers that no recalculation would give.
 */
export function dayOf({
  date = TODAY,
  steps = 0,
  workouts = [],
  activities = [],
  extraRates = {},
  profile = true,
  targets = null,
  ...overrides
} = {}) {
  const minutes = sum(workouts, 'minutes')
  const burnt = sum(workouts, 'calories_burnt')
  const stepsBurnt = profile ? Math.round(steps * PER_STEP) : null
  return {
    date,
    steps,
    workouts,
    total_workout_minutes: minutes,
    total_calories_burnt: burnt,
    steps_calories_burnt: stepsBurnt,
    all_calories_burnt: burnt + (stepsBurnt ?? 0),
    calories_per_hour: profile ? { ...RATES, ...extraRates } : null,
    calories_per_step: profile ? PER_STEP : null,
    activities,
    target_steps: targets?.target_steps ?? null,
    target_workout_minutes: targets?.target_workout_minutes ?? null,
    target_calories_burnt: targets?.target_calories_burnt ?? null,
    remaining_steps: targets ? targets.target_steps - steps : null,
    remaining_workout_minutes: targets ? targets.target_workout_minutes - minutes : null,
    remaining_calories_burnt: targets
      ? targets.target_calories_burnt - burnt - (stepsBurnt ?? 0)
      : null,
    ...overrides,
  }
}

/** A month response from day responses (or day-shaped objects), newest first. */
export const monthOf = (...days) => ({ days })

export const dayUrl = (date) => `/api/activity?date=${date}`

/** Routes for one month ("2026-12"). The page asks for the first of the month. */
export const monthRoute = (month, handler) => ({
  [`GET /api/activity/month?date=${month}-01`]: handler,
})

export const monthRequests = () =>
  global.fetch.mock.calls.filter(([url]) => url.startsWith('/api/activity/month'))

export const monthPanel = () => screen.getByRole('complementary')
export const queryMonthPanel = () => screen.queryByRole('complementary')

export const waitForMonth = () =>
  waitFor(() => expect(within(monthPanel()).queryByText('Loading…')).not.toBeInTheDocument())

/** The workouts of the selected day, as text. The month column is left out. */
export function dayEntries() {
  return screen
    .queryAllByRole('listitem')
    .filter((item) => !item.closest('aside') && !item.closest('[aria-label]'))
    .map((item) => item.querySelector('span').textContent)
}

/** Routes for a logged-in user whose selected day starts as given. */
export function activityRoutes({ day = dayOf(), month = monthOf(), routes = {} } = {}) {
  return {
    'GET /api/auth/me': loggedIn,
    [`GET ${dayUrl(TODAY)}`]: () => reply(200, day),
    ...monthRoute('2026-12', () => reply(200, month)),
    ...routes,
  }
}

/** Open /activity and wait for the forms and the month column. */
export async function openActivity(options) {
  mockApi(activityRoutes(options))
  const view = renderApp('/activity')
  await screen.findByRole('button', { name: 'Save steps' })
  await waitForMonth()
  return view
}

export const chooseDate = (value) => fireEvent.change(field('Date'), { target: { value } })

/** Fill the workout form; "" clears a text field. Only values given are touched. */
export async function fillWorkout(user, { type, minutes, calories } = {}) {
  if (type !== undefined) await user.selectOptions(field('Workout'), type)
  for (const [label, value] of [
    ['Minutes', minutes],
    ['Calories burnt (kcal)', calories],
  ]) {
    if (value === undefined) continue
    await user.clear(field(label))
    if (value !== '') await user.type(field(label), value)
  }
}

export const addWorkout = (user) => user.click(button('Add workout'))
export const saveChanges = (user) => user.click(button('Save changes'))
export const saveSteps = (user) => user.click(button('Save steps'))

/** The JSON bodies sent to one endpoint. */
export const bodies = (method, url) =>
  requestsTo(method, url).map((options) => JSON.parse(options.body))
