// The activity page: loading a day, the summary, the day picker and the month list.
import { act, screen, within } from '@testing-library/react'
import {
  DATE_MESSAGE,
  NO_MONTH,
  NO_TARGET,
  NO_WORKOUTS,
  OLD_YOGA,
  TARGETS,
  TODAY,
  WALK,
  RUN,
  YESTERDAY,
  activityRoutes,
  chooseDate,
  dayEntries,
  dayOf,
  dayUrl,
  monthOf,
  monthPanel,
  monthRequests,
  monthRoute,
  openActivity,
  queryMonthPanel,
  useFixedToday,
  waitForMonth,
} from '../../test-utils/activity.js'
import { button, field } from '../../test-utils/forms.js'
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

describe('opening the page', () => {
  it('has the heading "Activity tracker" and opens on today, requesting that date', async () => {
    await openActivity()

    expect(screen.getByRole('heading', { name: 'Activity tracker' })).toBeInTheDocument()
    expect(field('Date')).toHaveValue(TODAY)
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(1)
  })

  it('shows "Loading…" while the day loads', async () => {
    const pending = deferred()
    mockApi(activityRoutes({ routes: { [`GET ${dayUrl(TODAY)}`]: pending.handler } }))
    renderApp('/activity')

    const loading = await screen.findAllByText('Loading…')
    expect(loading.length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Save steps' })).not.toBeInTheDocument()

    await act(async () => pending.resolve(reply(200, dayOf())))

    expect(await screen.findByRole('button', { name: 'Save steps' })).toBeInTheDocument()
  })

  it('shows an empty day', async () => {
    await openActivity()

    expect(screen.getByText('Steps: 0')).toBeInTheDocument()
    expect(screen.getByText('Workout time: 0 min')).toBeInTheDocument()
    expect(field('Steps')).toHaveValue('')
    expect(screen.getByText(NO_WORKOUTS)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Workouts' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Add a workout' })).toBeInTheDocument()
  })

  it('shows the steps, workouts and workout time of a saved day', async () => {
    await openActivity({ day: dayOf({ steps: 6000, workouts: [WALK, RUN] }) })

    expect(screen.getByText('Steps: 6000')).toBeInTheDocument()
    expect(screen.getByText('Workout time: 50 min')).toBeInTheDocument()
    expect(field('Steps')).toHaveValue('6000')
    expect(dayEntries()).toEqual(['Walking, 30 min, about 140 kcal', 'Running, 20 min, 300 kcal'])
    expect(screen.queryByText(NO_WORKOUTS)).not.toBeInTheDocument()
  })

  it('names the workouts for editing and deleting', async () => {
    await openActivity({ day: dayOf({ workouts: [WALK] }) })

    expect(screen.getByRole('button', { name: 'Edit Walking workout' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete Walking workout' })).toBeInTheDocument()
  })

  it('shows a workout without a calorie value with no calories', async () => {
    await openActivity({ day: dayOf({ workouts: [OLD_YOGA] }) })

    expect(dayEntries()).toEqual(['Yoga, 60 min'])
  })
})

describe('the summary', () => {
  it('shows each target and the amount to go', async () => {
    await openActivity({ day: dayOf({ steps: 6000, workouts: [WALK], targets: TARGETS }) })

    expect(screen.getByText('Step target: 10000')).toBeInTheDocument()
    expect(screen.getByText('4000 steps to go')).toBeInTheDocument()
    expect(screen.getByText('Workout target: 45 min')).toBeInTheDocument()
    expect(screen.getByText('15 min to go')).toBeInTheDocument()
    expect(screen.getByText('Calories to burn: 590 kcal')).toBeInTheDocument()
    expect(screen.getByText('210 kcal to go')).toBeInTheDocument()
    expect(screen.queryByText(NO_TARGET)).not.toBeInTheDocument()
  })

  it('says each target is reached when nothing is left, or more than was needed', async () => {
    await openActivity({
      day: dayOf({
        steps: 12000,
        workouts: [WALK],
        targets: TARGETS,
        remaining_steps: 0,
        remaining_workout_minutes: -5,
        remaining_calories_burnt: -20,
      }),
    })

    expect(screen.getByText('Step target reached')).toBeInTheDocument()
    expect(screen.getByText('Workout target reached')).toBeInTheDocument()
    expect(screen.getByText('Calorie burn target reached')).toBeInTheDocument()
    expect(screen.queryByText(/to go/)).not.toBeInTheDocument()
  })

  it('shows the calories burnt from steps, from workouts and in total', async () => {
    await openActivity({ day: dayOf({ steps: 6000, workouts: [WALK] }) })

    expect(screen.getByText('Calories burnt from steps: about 240 kcal')).toBeInTheDocument()
    expect(screen.getByText('Calories burnt from workouts: 140 kcal')).toBeInTheDocument()
    expect(screen.getByText('Total calories burnt: 380 kcal')).toBeInTheDocument()
  })

  it('shows the totals from the response without recalculating them', async () => {
    await openActivity({
      day: dayOf({
        steps: 6000,
        workouts: [WALK],
        total_workout_minutes: 99,
        total_calories_burnt: 111,
        steps_calories_burnt: 222,
        all_calories_burnt: 333,
        targets: TARGETS,
        remaining_steps: 7,
        remaining_workout_minutes: 8,
        remaining_calories_burnt: 9,
      }),
    })

    expect(screen.getByText('Workout time: 99 min')).toBeInTheDocument()
    expect(screen.getByText('Calories burnt from steps: about 222 kcal')).toBeInTheDocument()
    expect(screen.getByText('Calories burnt from workouts: 111 kcal')).toBeInTheDocument()
    expect(screen.getByText('Total calories burnt: 333 kcal')).toBeInTheDocument()
    expect(screen.getByText('7 steps to go')).toBeInTheDocument()
    expect(screen.getByText('8 min to go')).toBeInTheDocument()
    expect(screen.getByText('9 kcal to go')).toBeInTheDocument()
  })

  it('links to the profile instead of showing targets when there are none', async () => {
    await openActivity()

    const link = screen.getByRole('link', { name: NO_TARGET })
    expect(link).toHaveAttribute('href', '/profile')
    expect(screen.queryByText(/Step target/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Calories to burn/)).not.toBeInTheDocument()
  })

  it('links to the profile instead of the calories from steps without a profile', async () => {
    await openActivity({ day: dayOf({ steps: 6000, profile: false }) })

    expect(screen.getByText(/^Calories burnt from steps:/)).toHaveTextContent(
      'set up your profile to calculate',
    )
    expect(
      within(screen.getByText(/^Calories burnt from steps:/)).getByRole('link'),
    ).toHaveAttribute('href', '/profile')
  })
})

describe('the day picker', () => {
  it('loads the previous day and enables "Next day" afterwards', async () => {
    const { user } = await openActivity({
      routes: { [`GET ${dayUrl(YESTERDAY)}`]: () => reply(200, dayOf({ date: YESTERDAY, steps: 321 })) },
    })
    expect(button('Next day')).toBeDisabled()

    await user.click(button('Previous day'))

    expect(await screen.findByText('Steps: 321')).toBeInTheDocument()
    expect(field('Date')).toHaveValue(YESTERDAY)
    expect(button('Next day')).toBeEnabled()
  })

  it('loads the next day', async () => {
    const { user } = await openActivity({
      routes: { [`GET ${dayUrl(YESTERDAY)}`]: () => reply(200, dayOf({ date: YESTERDAY, steps: 321 })) },
    })
    await user.click(button('Previous day'))
    await screen.findByText('Steps: 321')

    await user.click(button('Next day'))

    await screen.findByText('Steps: 0')
    expect(field('Date')).toHaveValue(TODAY)
    expect(button('Next day')).toBeDisabled()
  })

  it('loads the day typed into the date field', async () => {
    await openActivity({
      routes: { [`GET ${dayUrl('2026-11-20')}`]: () => reply(200, dayOf({ date: '2026-11-20', steps: 77 })) },
    })

    chooseDate('2026-11-20')

    expect(await screen.findByText('Steps: 77')).toBeInTheDocument()
  })

  it.each([
    ['empty', ''],
    ['in the future', '2026-12-08'],
    ['before 2000', '1999-12-31'],
  ])('shows the date message and sends no request for a date that is %s', async (_case, value) => {
    await openActivity()
    const before = global.fetch.mock.calls.length

    chooseDate(value)

    expect(await screen.findByText(DATE_MESSAGE)).toBeInTheDocument()
    expect(global.fetch.mock.calls).toHaveLength(before)
    expect(screen.queryByText(/^Steps: /)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save steps' })).not.toBeInTheDocument()
    expect(queryMonthPanel()).not.toBeInTheDocument()
  })

  it('does not let a slow response for an earlier date replace the current day', async () => {
    const pending = deferred()
    const { user } = await openActivity({
      routes: { [`GET ${dayUrl(YESTERDAY)}`]: pending.handler },
    })
    await user.click(button('Previous day'))
    await user.click(button('Next day'))
    await screen.findByText('Steps: 0')

    await act(async () => pending.resolve(reply(200, dayOf({ date: YESTERDAY, steps: 4321 }))))

    expect(screen.getByText('Steps: 0')).toBeInTheDocument()
    expect(screen.queryByText('Steps: 4321')).not.toBeInTheDocument()
    expect(field('Date')).toHaveValue(TODAY)
  })
})

describe('a failed load', () => {
  it.each([
    ['a server error', () => emptyReply(500), 'Request failed (500)'],
    ['a server message', () => reply(500, { detail: 'Database is locked' }), 'Database is locked'],
    ['a network failure', networkError, 'Failed to fetch'],
  ])('shows a message and no forms after %s', async (_case, handler, message) => {
    mockApi(activityRoutes({ routes: { [`GET ${dayUrl(TODAY)}`]: handler } }))
    renderApp('/activity')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `Could not load your activity: ${message}`,
    )
    expect(screen.queryByRole('button', { name: 'Save steps' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add workout' })).not.toBeInTheDocument()
    expect(screen.queryByText(/^Steps: /)).not.toBeInTheDocument()
    expect(screen.queryByText(NO_WORKOUTS)).not.toBeInTheDocument()
  })

  it('tries again when another day is chosen', async () => {
    mockApi(
      activityRoutes({
        routes: {
          [`GET ${dayUrl(TODAY)}`]: () => emptyReply(500),
          [`GET ${dayUrl(YESTERDAY)}`]: () => reply(200, dayOf({ date: YESTERDAY, steps: 55 })),
        },
      }),
    )
    const { user } = renderApp('/activity')
    await screen.findByText(/Could not load your activity/)

    await user.click(button('Previous day'))

    expect(await screen.findByText('Steps: 55')).toBeInTheDocument()
    expect(screen.queryByText(/Could not load your activity/)).not.toBeInTheDocument()
  })
})

describe('the month list', () => {
  const MONTH = monthOf(
    dayOf({ date: '2026-12-07', steps: 6000, workouts: [WALK] }),
    dayOf({ date: '2026-12-02', steps: 1000 }),
    dayOf({ date: '2026-12-01', workouts: [RUN] }),
  )

  it('is headed with the month and year of the selected date', async () => {
    await openActivity()

    expect(
      within(monthPanel()).getByRole('heading', { name: 'Activity in December 2026' }),
    ).toBeInTheDocument()
    expect(requestsTo('GET', '/api/activity/month?date=2026-12-01')).toHaveLength(1)
  })

  it('lists the days in the order given, with totals and workouts', async () => {
    await openActivity({ month: MONTH })

    const panel = within(monthPanel())
    const headings = panel.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(headings).toEqual([
      '7 Dec: 6000 steps, 30 min, 380 kcal',
      '2 Dec: 1000 steps, 0 min, 40 kcal',
      '1 Dec: 0 steps, 20 min, 300 kcal',
    ])
    expect(panel.getByText('Walking, 30 min, about 140 kcal')).toBeInTheDocument()
    expect(panel.getByText('Running, 20 min, 300 kcal')).toBeInTheDocument()
  })

  it('shows "No activity logged this month." for an empty month', async () => {
    await openActivity()

    expect(within(monthPanel()).getByText(NO_MONTH)).toBeInTheDocument()
  })

  it('shows a message when the month cannot be loaded', async () => {
    mockApi(activityRoutes({ routes: monthRoute('2026-12', () => emptyReply(500)) }))
    renderApp('/activity')

    expect(
      await within(await screen.findByRole('complementary')).findByRole('alert'),
    ).toHaveTextContent("Could not load this month's activity: Request failed (500)")
    // The day itself still works.
    expect(await screen.findByRole('button', { name: 'Save steps' })).toBeInTheDocument()
  })

  it('follows the selected date to another month', async () => {
    await openActivity({
      routes: {
        [`GET ${dayUrl('2026-11-30')}`]: () => reply(200, dayOf({ date: '2026-11-30' })),
        ...monthRoute('2026-11', () => reply(200, monthOf())),
      },
    })

    chooseDate('2026-11-30')

    expect(
      await screen.findByRole('heading', { name: 'Activity in November 2026' }),
    ).toBeInTheDocument()
    await waitForMonth()
    expect(requestsTo('GET', '/api/activity/month?date=2026-11-01')).toHaveLength(1)
  })

  it('is asked for again after a change, without reloading the day', async () => {
    const { user } = await openActivity({
      routes: { 'PUT /api/activity/steps': () => reply(200, dayOf({ steps: 500 })) },
    })
    expect(monthRequests()).toHaveLength(1)

    await user.type(field('Steps'), '500')
    await user.click(button('Save steps'))

    await screen.findByText('Steps: 500')
    await waitForMonth()
    expect(monthRequests()).toHaveLength(2)
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(1)
  })
})

describe('a session that ended', () => {
  it('sends the user to the login page when the day returns 401', async () => {
    mockApi(
      activityRoutes({
        routes: { [`GET ${dayUrl(TODAY)}`]: () => reply(401, { detail: 'Not logged in' }) },
      }),
    )
    renderApp('/activity')

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
    expect(screen.queryByText(/Could not load your activity/)).not.toBeInTheDocument()
  })

  it('sends the user to the login page when the month returns 401', async () => {
    mockApi(
      activityRoutes({
        routes: monthRoute('2026-12', () => reply(401, { detail: 'Not logged in' })),
      }),
    )
    renderApp('/activity')

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
  })
})

describe('one change at a time', () => {
  it('holds the date controls and the other buttons while a step count is saved', async () => {
    const pending = deferred()
    const { user } = await openActivity({
      day: dayOf({ workouts: [WALK] }),
      routes: { 'PUT /api/activity/steps': pending.handler },
    })
    await user.type(field('Steps'), '100')

    await user.click(button('Save steps'))

    expect(button('Saving…')).toBeDisabled()
    expect(field('Date')).toBeDisabled()
    expect(button('Previous day')).toBeDisabled()
    expect(button('Next day')).toBeDisabled()
    expect(button('Add workout')).toBeDisabled()
    expect(button('Edit Walking workout')).toBeDisabled()
    expect(button('Delete Walking workout')).toBeDisabled()

    await act(async () => pending.resolve(reply(200, dayOf({ steps: 100, workouts: [WALK] }))))

    expect(button('Save steps')).toBeEnabled()
    expect(field('Date')).toBeEnabled()
    expect(button('Previous day')).toBeEnabled()
    expect(button('Add workout')).toBeEnabled()
  })
})
