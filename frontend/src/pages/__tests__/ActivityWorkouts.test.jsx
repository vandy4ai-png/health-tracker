// The activity page's workout list and the add and edit form, with the calories
// burnt figure.
import { act, screen, within } from '@testing-library/react'
import {
  NO_WORKOUTS,
  OLD_YOGA,
  RUN,
  TODAY,
  WALK,
  YESTERDAY,
  addWorkout,
  bodies,
  dayEntries,
  dayOf,
  dayUrl,
  fillWorkout,
  monthOf,
  monthPanel,
  monthRequests,
  monthRoute,
  openActivity,
  saveChanges,
  useFixedToday,
  waitForMonth,
} from '../../test-utils/activity.js'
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
  type: 'Select a workout',
  minutes: 'Enter minutes from 1 to 600',
  calories: 'Enter calories burnt from 1 to 5000, or leave it empty',
}
const CALORIES = 'Calories burnt (kcal)'
const POST = '/api/activity/workouts'
const posted = () => bodies('POST', POST)
const put = (id) => bodies('PUT', `${POST}/${id}`)
const optionTexts = (label) =>
  within(field(label))
    .getAllByRole('option')
    .map((option) => option.textContent)

const openWithPost = (handler, options = {}) =>
  openActivity({ ...options, routes: { [`POST ${POST}`]: handler, ...options.routes } })
const created = (workouts, options) => () => reply(201, dayOf({ workouts, ...options }))

describe('the add form', () => {
  it('has the heading, the workout choices and no "Cancel" button', async () => {
    await openActivity()

    expect(screen.getByRole('heading', { name: 'Add a workout' })).toBeInTheDocument()
    expect(optionTexts('Workout')).toEqual([
      'Select…',
      'Walking',
      'Running',
      'Cycling',
      'Swimming',
      'Strength training',
      'Yoga',
      'Sports',
      'Other',
    ])
    expect(field('Workout')).toHaveValue('')
    expect(field('Minutes')).toHaveAttribute('type', 'text')
    expect(field('Minutes')).toHaveAttribute('inputmode', 'numeric')
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
  })
})

describe('adding a workout', () => {
  it('sends date, workout_type and minutes, updates the list and total, and resets the form', async () => {
    const { user } = await openWithPost(created([WALK]))
    await fillWorkout(user, { type: 'walking', minutes: '30' })

    await addWorkout(user)

    expect(await screen.findByText('Workout time: 30 min')).toBeInTheDocument()
    expect(posted()).toStrictEqual([{ date: TODAY, workout_type: 'walking', minutes: 30 }])
    expect(dayEntries()).toEqual(['Walking, 30 min, about 140 kcal'])
    expect(screen.queryByText(NO_WORKOUTS)).not.toBeInTheDocument()
    expect(screen.getByText('Calories burnt from workouts: 140 kcal')).toBeInTheDocument()
    expect(field('Workout')).toHaveValue('')
    expect(field('Minutes')).toHaveValue('')
    expect(field(CALORIES)).toHaveValue('')
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(1)
  })

  it('sends the selected date when adding on an earlier day', async () => {
    const { user } = await openWithPost(created([WALK], { date: YESTERDAY }), {
      routes: { [`GET ${dayUrl(YESTERDAY)}`]: () => reply(200, dayOf({ date: YESTERDAY })) },
    })
    await user.click(button('Previous day'))
    await screen.findByRole('button', { name: 'Add workout' })
    await fillWorkout(user, { type: 'walking', minutes: '30' })

    await addWorkout(user)

    await screen.findByText('Workout time: 30 min')
    expect(posted()[0].date).toBe(YESTERDAY)
  })

  it('keeps an unsaved value in the steps field', async () => {
    const { user } = await openWithPost(created([WALK]))
    await user.type(field('Steps'), '4321')
    await fillWorkout(user, { type: 'walking', minutes: '30' })

    await addWorkout(user)

    await screen.findByText('Workout time: 30 min')
    expect(field('Steps')).toHaveValue('4321')
  })

  it('reads "Saving…" and is disabled during the request, which is sent once', async () => {
    const pending = deferred()
    const { user } = await openWithPost(pending.handler, { day: dayOf({ workouts: [WALK] }) })
    await fillWorkout(user, { type: 'walking', minutes: '30' })

    await addWorkout(user)

    expect(button('Saving…')).toBeDisabled()
    expect(button('Save steps')).toBeDisabled()
    expect(button('Previous day')).toBeDisabled()
    expect(button('Edit Walking workout')).toBeDisabled()
    await user.click(button('Saving…'))
    expect(posted()).toHaveLength(1)

    await act(async () => pending.resolve(reply(201, dayOf({ workouts: [WALK, RUN] }))))

    expect(button('Add workout')).toBeEnabled()
    expect(button('Save steps')).toBeEnabled()
  })

  it('updates the month list after the change', async () => {
    const { user } = await openWithPost(created([WALK]), {
      routes: monthRoute('2026-12', () => reply(200, monthOf())),
    })
    await fillWorkout(user, { type: 'walking', minutes: '30' })
    expect(monthRequests()).toHaveLength(1)

    await addWorkout(user)

    await screen.findByText('Workout time: 30 min')
    await waitForMonth()
    expect(monthRequests()).toHaveLength(2)
  })
})

describe('checks before adding a workout', () => {
  it('asks for a workout and minutes when nothing is filled in', async () => {
    const { user } = await openActivity()

    await addWorkout(user)

    expectMessageUnder('Workout', MESSAGES.type)
    expectMessageUnder('Minutes', MESSAGES.minutes)
    expect(posted()).toHaveLength(0)
  })

  it('asks only for minutes when the workout is chosen', async () => {
    const { user } = await openActivity()
    await fillWorkout(user, { type: 'running' })

    await addWorkout(user)

    expectMessageUnder('Minutes', MESSAGES.minutes)
    expect(screen.queryByText(MESSAGES.type)).not.toBeInTheDocument()
    expect(posted()).toHaveLength(0)
  })

  it.each(['', '0', '601', '-3', '2.5', 'abc'])('rejects "%s" minutes', async (minutes) => {
    const { user } = await openActivity()
    await fillWorkout(user, { type: 'running', minutes })

    await addWorkout(user)

    expectMessageUnder('Minutes', MESSAGES.minutes)
    expect(field('Minutes')).toHaveAttribute('aria-invalid', 'true')
    expect(posted()).toHaveLength(0)
  })

  it.each([
    ['1', 1],
    ['600', 600],
  ])('sends %s minutes as a number', async (minutes, expected) => {
    const { user } = await openWithPost(created([WALK]))
    await fillWorkout(user, { type: 'walking', minutes })

    await addWorkout(user)

    await screen.findByText('Workout time: 30 min')
    expect(posted()[0].minutes).toBe(expected)
  })

  it.each(['0', '5001', '-5', '12.5', 'abc'])('rejects "%s" calories burnt', async (calories) => {
    const { user } = await openActivity()
    await fillWorkout(user, { type: 'running', minutes: '30', calories })

    await addWorkout(user)

    expectMessageUnder(CALORIES, MESSAGES.calories)
    expect(posted()).toHaveLength(0)
  })

  it('clears the error of the field being edited and leaves the others', async () => {
    const { user } = await openActivity()
    await addWorkout(user)

    await fillWorkout(user, { type: 'yoga' })

    expect(screen.queryByText(MESSAGES.type)).not.toBeInTheDocument()
    expect(screen.getByText(MESSAGES.minutes)).toBeInTheDocument()

    await user.type(field('Minutes'), '5')

    expect(screen.queryByText(MESSAGES.minutes)).not.toBeInTheDocument()
  })
})

describe('errors from the server when adding a workout', () => {
  it.each([
    ['workout_type', 'Workout', MESSAGES.type],
    ['minutes', 'Minutes', MESSAGES.minutes],
    ['calories_burnt', CALORIES, MESSAGES.calories],
  ])('shows a 422 on %s under "%s"', async (name, label, message) => {
    const detail = [fieldError(name, `Value error, ${message}`)]
    const { user } = await openWithPost(() => reply(422, { detail }))
    await fillWorkout(user, { type: 'walking', minutes: '30' })

    await addWorkout(user)

    await screen.findByText(message)
    expectMessageUnder(label, message)
    expect(screen.queryByText(/Value error/)).not.toBeInTheDocument()
    expect(button('Add workout')).toBeEnabled()
  })

  it.each([
    ['a server error (500)', () => emptyReply(500), 'Request failed (500)'],
    ['a server message', () => reply(500, { detail: 'Database is locked' }), 'Database is locked'],
    ['a network failure', networkError, 'Failed to fetch'],
  ])('shows a message and keeps what was typed after %s', async (_case, handler, message) => {
    const { user } = await openWithPost(handler, { day: dayOf({ workouts: [RUN] }) })
    await fillWorkout(user, { type: 'cycling', minutes: '45', calories: '250' })

    await addWorkout(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(field('Workout')).toHaveValue('cycling')
    expect(field('Minutes')).toHaveValue('45')
    expect(field(CALORIES)).toHaveValue('250')
    expect(button('Add workout')).toBeEnabled()
    expect(dayEntries()).toEqual(['Running, 20 min, 300 kcal'])
  })

  it('clears the message above the button when a field is edited', async () => {
    const { user } = await openWithPost(() => emptyReply(500))
    await fillWorkout(user, { type: 'walking', minutes: '30' })
    await addWorkout(user)
    await screen.findByRole('alert')

    await user.type(field('Minutes'), '0')

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('sends a user whose session ended to the login page', async () => {
    const { user } = await openWithPost(() => reply(401, { detail: 'Not logged in' }))
    await fillWorkout(user, { type: 'walking', minutes: '30' })

    await addWorkout(user)

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
  })
})

describe('the calories burnt figure', () => {
  const CALCULATED = 'Calculated from your profile weight. Type a number to use your own.'
  const OWN = 'Using your figure. Clear it to calculate automatically.'

  it('starts empty, with the calculated note', async () => {
    await openActivity()

    expect(field(CALORIES)).toHaveValue('')
    expect(screen.getByText(CALCULATED)).toBeInTheDocument()
  })

  it('fills in once a workout and valid minutes are chosen, and follows later changes', async () => {
    const { user } = await openActivity()

    await fillWorkout(user, { type: 'walking' })
    expect(field(CALORIES)).toHaveValue('')

    await fillWorkout(user, { minutes: '30' })
    expect(field(CALORIES)).toHaveValue('140')

    await fillWorkout(user, { minutes: '60' })
    expect(field(CALORIES)).toHaveValue('280')

    await fillWorkout(user, { type: 'running' })
    expect(field(CALORIES)).toHaveValue('784')

    await fillWorkout(user, { minutes: '0' })
    expect(field(CALORIES)).toHaveValue('')
  })

  it('rounds halves up, as the server does', async () => {
    // 30 kcal an hour for 15 minutes is 7.5.
    const { user } = await openActivity({
      day: dayOf({ calories_per_hour: { walking: 30, running: 784 } }),
    })

    await fillWorkout(user, { type: 'walking', minutes: '15' })

    expect(field(CALORIES)).toHaveValue('8') // 7.5
  })

  it('sends no calories_burnt for a calculated figure', async () => {
    const { user } = await openWithPost(created([WALK]))
    await fillWorkout(user, { type: 'walking', minutes: '30' })
    expect(field(CALORIES)).toHaveValue('140')

    await addWorkout(user)

    await screen.findByText('Workout time: 30 min')
    expect(Object.keys(posted()[0])).not.toContain('calories_burnt')
  })

  it('keeps an own figure when the workout or minutes change, and sends it as a number', async () => {
    const { user } = await openWithPost(created([RUN]))
    await fillWorkout(user, { type: 'walking', minutes: '30', calories: '200' })

    expect(screen.getByText(OWN)).toBeInTheDocument()
    await fillWorkout(user, { type: 'running', minutes: '45' })
    expect(field(CALORIES)).toHaveValue('200')
    await addWorkout(user)

    await screen.findByText('Workout time: 20 min')
    expect(posted()).toStrictEqual([
      { date: TODAY, workout_type: 'running', minutes: 45, calories_burnt: 200 },
    ])
  })

  it('restores the calculated figure when the field is cleared and left', async () => {
    const { user } = await openActivity()
    await fillWorkout(user, { type: 'walking', minutes: '30', calories: '200' })

    await user.clear(field(CALORIES))
    // Still empty while it is being edited.
    expect(field(CALORIES)).toHaveValue('')
    await user.tab()

    expect(field(CALORIES)).toHaveValue('140')
    expect(screen.getByText(CALCULATED)).toBeInTheDocument()
  })

  it('without a profile leaves the field empty and links the note to the profile', async () => {
    const { user } = await openActivity({ day: dayOf({ profile: false }) })

    await fillWorkout(user, { type: 'walking', minutes: '30' })

    expect(field(CALORIES)).toHaveValue('')
    const link = screen.getByRole('link', { name: 'Set up your profile to have calories calculated.' })
    expect(link).toHaveAttribute('href', '/profile')
  })

  it('still lets the user type their own figure without a profile', async () => {
    const { user } = await openWithPost(created([RUN]), { day: dayOf({ profile: false }) })

    await fillWorkout(user, { type: 'running', minutes: '20', calories: '300' })
    await addWorkout(user)

    await screen.findByText('Workout time: 20 min')
    expect(posted()[0].calories_burnt).toBe(300)
  })
})

describe('the workout list', () => {
  it('reads label, minutes and calories, with "about" only for an estimate', async () => {
    await openActivity({ day: dayOf({ workouts: [WALK, RUN, OLD_YOGA] }) })

    expect(dayEntries()).toEqual([
      'Walking, 30 min, about 140 kcal',
      'Running, 20 min, 300 kcal',
      'Yoga, 60 min',
    ])
  })

  it('shows the total calories burnt of the workouts', async () => {
    await openActivity({ day: dayOf({ workouts: [WALK, RUN, OLD_YOGA] }) })

    expect(screen.getByText('Calories burnt from workouts: 440 kcal')).toBeInTheDocument()
  })
})

describe('editing a workout', () => {
  const openWithPut = (handler, options = {}) =>
    openActivity({
      day: dayOf({ workouts: [WALK, RUN] }),
      ...options,
      routes: { 'PUT /api/activity/workouts/1': handler, ...options.routes },
    })

  it('fills the form, heads it "Edit workout" and focuses "Workout"', async () => {
    const { user } = await openWithPut(() => reply(200, dayOf()))

    await user.click(button('Edit Running workout'))

    expect(screen.getByRole('heading', { name: 'Edit workout' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Add a workout' })).not.toBeInTheDocument()
    expect(field('Workout')).toHaveValue('running')
    expect(field('Minutes')).toHaveValue('20')
    expect(field('Workout')).toHaveFocus()
    expect(button('Save changes')).toBeInTheDocument()
    expect(button('Cancel')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add workout' })).not.toBeInTheDocument()
  })

  it('refills the form when another entry, or the same one, is chosen', async () => {
    const { user } = await openWithPut(() => reply(200, dayOf()))
    await user.click(button('Edit Running workout'))
    await user.clear(field('Minutes'))
    await user.type(field('Minutes'), '99')

    await user.click(button('Edit Walking workout'))
    expect(field('Workout')).toHaveValue('walking')
    expect(field('Minutes')).toHaveValue('30')

    await user.clear(field('Minutes'))
    await user.type(field('Minutes'), '5')
    await user.click(button('Edit Walking workout'))
    expect(field('Minutes')).toHaveValue('30')
  })

  it('sends PUT without a date and returns to an empty add form', async () => {
    const changed = { ...WALK, minutes: 60, calories_burnt: 280 }
    const { user } = await openWithPut(() => reply(200, dayOf({ workouts: [changed, RUN] })))
    await user.click(button('Edit Walking workout'))
    await fillWorkout(user, { minutes: '60' })

    await saveChanges(user)

    expect(await screen.findByText('Workout time: 80 min')).toBeInTheDocument()
    expect(put(1)).toStrictEqual([{ workout_type: 'walking', minutes: 60 }])
    expect(dayEntries()).toEqual(['Walking, 60 min, about 280 kcal', 'Running, 20 min, 300 kcal'])
    expect(screen.getByRole('heading', { name: 'Add a workout' })).toBeInTheDocument()
    expect(field('Workout')).toHaveValue('')
    expect(field('Minutes')).toHaveValue('')
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(1)
  })

  it('shows the Saving… state on the Save changes button', async () => {
    const pending = deferred()
    const { user } = await openWithPut(pending.handler)
    await user.click(button('Edit Walking workout'))

    await saveChanges(user)

    expect(button('Saving…')).toBeDisabled()
    expect(button('Cancel')).toBeDisabled()
    expect(button('Delete Running workout')).toBeDisabled()
    await act(async () => pending.resolve(reply(200, dayOf({ workouts: [WALK, RUN] }))))
    expect(button('Add workout')).toBeEnabled()
  })

  it('shows a saved own figure, and calculates a saved estimate again', async () => {
    const stale = { ...WALK, calories_burnt: 999 }
    const { user } = await openActivity({ day: dayOf({ workouts: [stale, RUN] }) })

    await user.click(button('Edit Running workout'))
    expect(field(CALORIES)).toHaveValue('300')
    expect(screen.getByText('Using your figure. Clear it to calculate automatically.')).toBeInTheDocument()

    await user.click(button('Edit Walking workout'))
    expect(field(CALORIES)).toHaveValue('140')
    expect(
      screen.getByText('Calculated from your profile weight. Type a number to use your own.'),
    ).toBeInTheDocument()
  })

  it('sends a saved own figure again, and no figure for an estimate', async () => {
    const { user } = await openActivity({
      day: dayOf({ workouts: [WALK, RUN] }),
      routes: {
        'PUT /api/activity/workouts/2': () => reply(200, dayOf({ workouts: [WALK, RUN] })),
        'PUT /api/activity/workouts/1': () => reply(200, dayOf({ workouts: [WALK, RUN] })),
      },
    })
    await user.click(button('Edit Running workout'))
    await saveChanges(user)
    await screen.findByRole('button', { name: 'Add workout' })
    await user.click(button('Edit Walking workout'))
    await saveChanges(user)
    await screen.findByRole('button', { name: 'Add workout' })

    expect(put(2)).toStrictEqual([{ workout_type: 'running', minutes: 20, calories_burnt: 300 }])
    expect(put(1)).toStrictEqual([{ workout_type: 'walking', minutes: 30 }])
  })

  it('checks the edited values before sending', async () => {
    const { user } = await openWithPut(() => reply(200, dayOf()))
    await user.click(button('Edit Walking workout'))
    await fillWorkout(user, { minutes: '0' })

    await saveChanges(user)

    expectMessageUnder('Minutes', MESSAGES.minutes)
    expect(put(1)).toHaveLength(0)
  })

  it('returns to the add form on "Cancel" without sending a request', async () => {
    const { user } = await openWithPut(() => reply(200, dayOf()))
    await user.click(button('Edit Walking workout'))
    await fillWorkout(user, { minutes: '55' })

    await user.click(button('Cancel'))

    expect(screen.getByRole('heading', { name: 'Add a workout' })).toBeInTheDocument()
    expect(field('Minutes')).toHaveValue('')
    expect(requestsTo('PUT', `${POST}/1`)).toHaveLength(0)
    expect(dayEntries()).toContain('Walking, 30 min, about 140 kcal')
  })

  it('ends the edit, reloads the day and explains after a 404', async () => {
    let loads = 0
    const { user } = await openActivity({
      day: dayOf({ workouts: [WALK, RUN] }),
      routes: {
        [`GET ${dayUrl(TODAY)}`]: () => {
          loads += 1
          return reply(200, dayOf({ workouts: loads === 1 ? [WALK, RUN] : [RUN] }))
        },
        'PUT /api/activity/workouts/1': () => reply(404, { detail: 'Workout not found' }),
      },
    })
    await user.click(button('Edit Walking workout'))

    await saveChanges(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not update the workout: Workout not found',
    )
    await screen.findByRole('heading', { name: 'Add a workout' })
    expect(dayEntries()).toEqual(['Running, 20 min, 300 kcal'])
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(2)
  })

  it('shows another failure above the button and keeps what was typed', async () => {
    const { user } = await openWithPut(() => emptyReply(500))
    await user.click(button('Edit Walking workout'))
    await fillWorkout(user, { minutes: '45' })

    await saveChanges(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Request failed (500)')
    expect(screen.getByRole('heading', { name: 'Edit workout' })).toBeInTheDocument()
    expect(field('Minutes')).toHaveValue('45')
  })

  it('ends the edit when the date changes', async () => {
    const { user } = await openWithPut(() => reply(200, dayOf()), {
      routes: { [`GET ${dayUrl(YESTERDAY)}`]: () => reply(200, dayOf({ date: YESTERDAY })) },
    })
    await user.click(button('Edit Walking workout'))

    await user.click(button('Previous day'))

    expect(await screen.findByRole('heading', { name: 'Add a workout' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Edit workout' })).not.toBeInTheDocument()
  })
})

describe('deleting a workout', () => {
  it('removes the entry without asking, and updates the total', async () => {
    const { user } = await openActivity({
      day: dayOf({ workouts: [WALK, RUN] }),
      routes: { 'DELETE /api/activity/workouts/1': () => reply(200, dayOf({ workouts: [RUN] })) },
    })

    await user.click(button('Delete Walking workout'))

    expect(await screen.findByText('Workout time: 20 min')).toBeInTheDocument()
    expect(dayEntries()).toEqual(['Running, 20 min, 300 kcal'])
    expect(requestsTo('DELETE', `${POST}/1`)).toHaveLength(1)
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(1)
  })

  it('shows the no-workouts message after deleting the last one', async () => {
    const { user } = await openActivity({
      day: dayOf({ workouts: [WALK] }),
      routes: { 'DELETE /api/activity/workouts/1': () => reply(200, dayOf()) },
    })

    await user.click(button('Delete Walking workout'))

    expect(await screen.findByText(NO_WORKOUTS)).toBeInTheDocument()
  })

  it('updates the month list after the change', async () => {
    const { user } = await openActivity({
      day: dayOf({ workouts: [WALK] }),
      routes: { 'DELETE /api/activity/workouts/1': () => reply(200, dayOf()) },
    })

    await user.click(button('Delete Walking workout'))

    await screen.findByText(NO_WORKOUTS)
    await waitForMonth()
    expect(monthRequests()).toHaveLength(2)
  })

  it.each([
    ['a server error (500)', () => emptyReply(500), 'Request failed (500)'],
    ['a network failure', networkError, 'Failed to fetch'],
  ])('shows a message and keeps the entry after %s', async (_case, handler, message) => {
    const { user } = await openActivity({
      day: dayOf({ workouts: [WALK] }),
      routes: { 'DELETE /api/activity/workouts/1': handler },
    })

    await user.click(button('Delete Walking workout'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `Could not delete the workout: ${message}`,
    )
    expect(dayEntries()).toEqual(['Walking, 30 min, about 140 kcal'])
    expect(button('Delete Walking workout')).toBeEnabled()
  })

  it('reloads the day after a 404', async () => {
    let loads = 0
    const { user } = await openActivity({
      routes: {
        [`GET ${dayUrl(TODAY)}`]: () => {
          loads += 1
          return reply(200, dayOf({ workouts: loads === 1 ? [WALK] : [] }))
        },
        'DELETE /api/activity/workouts/1': () => reply(404, { detail: 'Workout not found' }),
      },
    })

    await user.click(button('Delete Walking workout'))

    expect(await screen.findByText(NO_WORKOUTS)).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Could not delete the workout: Workout not found',
    )
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(2)
  })

  it('ends the edit of the entry that is deleted', async () => {
    const { user } = await openActivity({
      day: dayOf({ workouts: [WALK, RUN] }),
      routes: { 'DELETE /api/activity/workouts/1': () => reply(200, dayOf({ workouts: [RUN] })) },
    })
    await user.click(button('Edit Walking workout'))

    await user.click(button('Delete Walking workout'))

    expect(await screen.findByRole('heading', { name: 'Add a workout' })).toBeInTheDocument()
  })

  it('keeps the edit of another entry', async () => {
    const { user } = await openActivity({
      day: dayOf({ workouts: [WALK, RUN] }),
      routes: { 'DELETE /api/activity/workouts/1': () => reply(200, dayOf({ workouts: [RUN] })) },
    })
    await user.click(button('Edit Running workout'))

    await user.click(button('Delete Walking workout'))

    await screen.findByText('Workout time: 20 min')
    expect(screen.getByRole('heading', { name: 'Edit workout' })).toBeInTheDocument()
  })

  it('holds the other actions while the delete runs', async () => {
    const pending = deferred()
    const { user } = await openActivity({
      day: dayOf({ workouts: [WALK] }),
      routes: { 'DELETE /api/activity/workouts/1': pending.handler },
    })

    await user.click(button('Delete Walking workout'))

    expect(button('Delete Walking workout')).toBeDisabled()
    expect(button('Save steps')).toBeDisabled()
    expect(button('Add workout')).toBeDisabled()
    expect(field('Date')).toBeDisabled()
    await act(async () => pending.resolve(reply(200, dayOf())))
    expect(await screen.findByText(NO_WORKOUTS)).toBeInTheDocument()
    expect(field('Date')).toBeEnabled()
  })

  it('sends a user whose session ended to the login page', async () => {
    const { user } = await openActivity({
      day: dayOf({ workouts: [WALK] }),
      routes: { 'DELETE /api/activity/workouts/1': () => reply(401, { detail: 'Not logged in' }) },
    })

    await user.click(button('Delete Walking workout'))

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
  })
})

describe('the month list after a change', () => {
  it('shows the saved workout in the month column', async () => {
    const day = dayOf({ workouts: [WALK], steps: 0 })
    const { user } = await openWithPost(created([WALK]), {
      routes: {
        ...monthRoute('2026-12', () => reply(200, monthOf(day))),
      },
    })
    await fillWorkout(user, { type: 'walking', minutes: '30' })

    await addWorkout(user)

    await screen.findByText('Workout time: 30 min')
    expect(
      await within(monthPanel()).findByText('Walking, 30 min, about 140 kcal'),
    ).toBeInTheDocument()
    expect(within(monthPanel()).getByRole('heading', { level: 3 })).toHaveTextContent(
      '7 Dec: 0 steps, 30 min, 140 kcal',
    )
  })
})
