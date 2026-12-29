// The activity page's steps form and its calorie preview.
import { act, screen } from '@testing-library/react'
import {
  DATE_MESSAGE,
  TODAY,
  YESTERDAY,
  bodies,
  dayOf,
  dayUrl,
  openActivity,
  saveSteps,
  useFixedToday,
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

const MESSAGE = 'Enter steps from 0 to 100000'
const URL = '/api/activity/steps'
const sent = () => bodies('PUT', URL)
const openWithPut = (handler, options = {}) =>
  openActivity({ ...options, routes: { [`PUT ${URL}`]: handler, ...options.routes } })

describe('saving steps', () => {
  it('sends date and steps as a number, and updates the summary', async () => {
    const { user } = await openWithPut(() => reply(200, dayOf({ steps: 6000 })))
    await user.type(field('Steps'), '6000')

    await saveSteps(user)

    expect(await screen.findByText('Steps: 6000')).toBeInTheDocument()
    expect(sent()).toStrictEqual([{ date: TODAY, steps: 6000 }])
    expect(field('Steps')).toHaveValue('6000')
    expect(screen.getByText('Calories burnt from steps: about 240 kcal')).toBeInTheDocument()
    // Updated from the response, without loading the day again.
    expect(requestsTo('GET', dayUrl(TODAY))).toHaveLength(1)
  })

  it('sends the selected date when saving on an earlier day', async () => {
    const { user } = await openWithPut(() => reply(200, dayOf({ date: YESTERDAY, steps: 800 })), {
      routes: { [`GET ${dayUrl(YESTERDAY)}`]: () => reply(200, dayOf({ date: YESTERDAY })) },
    })
    await user.click(button('Previous day'))
    await screen.findByRole('button', { name: 'Save steps' })
    await user.type(field('Steps'), '800')

    await saveSteps(user)

    expect(await screen.findByText('Steps: 800')).toBeInTheDocument()
    expect(sent()[0].date).toBe(YESTERDAY)
  })

  it('shows the saved count of the day, and empties the field when it is 0', async () => {
    const { user } = await openWithPut(() => reply(200, dayOf({ steps: 0 })), {
      day: dayOf({ steps: 4000 }),
    })
    expect(field('Steps')).toHaveValue('4000')
    await user.clear(field('Steps'))
    await user.type(field('Steps'), '0')

    await saveSteps(user)

    expect(await screen.findByText('Steps: 0')).toBeInTheDocument()
    expect(sent()).toStrictEqual([{ date: TODAY, steps: 0 }])
    expect(field('Steps')).toHaveValue('')
  })

  it.each([
    ['0', 0],
    ['100000', 100000],
  ])('accepts %s steps', async (text, steps) => {
    const { user } = await openWithPut(() => reply(200, dayOf({ steps })))
    await user.type(field('Steps'), text)

    await saveSteps(user)

    await screen.findByText(`Steps: ${steps}`)
    expect(sent()[0].steps).toBe(steps)
  })

  it('has a text field for numbers', async () => {
    await openActivity()

    expect(field('Steps')).toHaveAttribute('type', 'text')
    expect(field('Steps')).toHaveAttribute('inputmode', 'numeric')
  })

  it('reads "Saving…" and is disabled during the request, which is sent once', async () => {
    const pending = deferred()
    const { user } = await openWithPut(pending.handler)
    await user.type(field('Steps'), '10')

    await saveSteps(user)

    expect(button('Saving…')).toBeDisabled()
    await user.click(button('Saving…'))
    expect(sent()).toHaveLength(1)

    await act(async () => pending.resolve(reply(200, dayOf({ steps: 10 }))))

    expect(button('Save steps')).toBeEnabled()
  })
})

describe('checks before saving steps', () => {
  it.each(['', '   ', 'abc', '-1', '100001', '12.5', '1,000'])(
    'rejects "%s" and sends no request',
    async (text) => {
      const { user } = await openActivity()
      if (text) await user.type(field('Steps'), text)

      await saveSteps(user)

      expectMessageUnder('Steps', MESSAGE)
      expect(field('Steps')).toHaveAttribute('aria-invalid', 'true')
      expect(sent()).toHaveLength(0)
    },
  )

  it('clears the error when the field is edited', async () => {
    const { user } = await openActivity()
    await saveSteps(user)
    expect(screen.getByText(MESSAGE)).toBeInTheDocument()

    await user.type(field('Steps'), '5')

    expect(screen.queryByText(MESSAGE)).not.toBeInTheDocument()
  })
})

describe('errors from the server when saving steps', () => {
  it('shows a 422 on steps under the field', async () => {
    const detail = [fieldError('steps', `Value error, ${MESSAGE}`)]
    const { user } = await openWithPut(() => reply(422, { detail }))
    await user.type(field('Steps'), '5')

    await saveSteps(user)

    await screen.findByText(MESSAGE)
    expectMessageUnder('Steps', MESSAGE)
    expect(screen.queryByText(/Value error/)).not.toBeInTheDocument()
  })

  it('shows a 422 on the date above the button', async () => {
    const detail = [fieldError('date', `Value error, ${DATE_MESSAGE}`)]
    const { user } = await openWithPut(() => reply(422, { detail }))
    await user.type(field('Steps'), '5')

    await saveSteps(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(DATE_MESSAGE)
  })

  it.each([
    ['a server error (500)', () => emptyReply(500), 'Request failed (500)'],
    ['a server message', () => reply(500, { detail: 'Database is locked' }), 'Database is locked'],
    ['a network failure', networkError, 'Failed to fetch'],
  ])('shows a message and keeps what was typed after %s', async (_case, handler, message) => {
    const { user } = await openWithPut(handler)
    await user.type(field('Steps'), '777')

    await saveSteps(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(field('Steps')).toHaveValue('777')
    expect(button('Save steps')).toBeEnabled()
    expect(screen.getByText('Steps: 0')).toBeInTheDocument()
  })

  it('clears the message above the button when the field is edited', async () => {
    const { user } = await openWithPut(() => emptyReply(500))
    await user.type(field('Steps'), '7')
    await saveSteps(user)
    await screen.findByRole('alert')

    await user.type(field('Steps'), '1')

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('sends a user whose session ended to the login page', async () => {
    const { user } = await openWithPut(() => reply(401, { detail: 'Not logged in' }))
    await user.type(field('Steps'), '7')

    await saveSteps(user)

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
  })
})

describe('the calories preview under the steps field', () => {
  const preview = (kcal) => `Calories burnt by steps: about ${kcal} kcal`

  it('shows 0 while the field is empty', async () => {
    await openActivity()

    expect(screen.getByText(preview(0))).toBeInTheDocument()
  })

  it('shows the saved count converted with the weight, and follows typing', async () => {
    const { user } = await openActivity({ day: dayOf({ steps: 6000 }) })
    expect(screen.getByText(preview(240))).toBeInTheDocument()

    await user.clear(field('Steps'))
    await user.type(field('Steps'), '10000')

    expect(screen.getByText(preview(400))).toBeInTheDocument()
  })

  it.each(['abc', '-5', '100001', '1.5'])('shows 0 for the invalid input "%s"', async (text) => {
    const { user } = await openActivity({ day: dayOf({ steps: 6000 }) })

    await user.clear(field('Steps'))
    await user.type(field('Steps'), text)

    expect(screen.getByText(preview(0))).toBeInTheDocument()
  })

  it('rounds halves up, as the server does', async () => {
    const { user } = await openActivity({ day: dayOf({ calories_per_step: 0.5 }) })

    await user.type(field('Steps'), '3')

    expect(screen.getByText(preview(2))).toBeInTheDocument()
  })

  it('links to the profile without a profile weight', async () => {
    await openActivity({ day: dayOf({ steps: 100, profile: false }) })

    expect(screen.queryByText(/Calories burnt by steps/)).not.toBeInTheDocument()
    const link = screen.getByRole('link', {
      name: 'Set up your profile to see calories burnt by steps.',
    })
    expect(link).toHaveAttribute('href', '/profile')
  })
})
