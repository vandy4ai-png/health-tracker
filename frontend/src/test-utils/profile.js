// Fake profile responses and actions shared by the profile page tests.
import { screen } from '@testing-library/react'
import { button, field } from './forms.js'
import { loggedIn, mockApi, reply, requestsTo } from './mockApi.js'
import { renderApp } from './renderApp.jsx'

export const NOT_MEDICAL_ADVICE = /general estimates and not medical advice/i
export const NO_GOAL = 'Set a goal weight to see your daily targets.'
export const GOAL_CLEARED = 'Your goal was cleared because it is too low for your new details.'

/** Saved details without a goal: 170 cm, 80 kg, 30 years, female. */
export const PROFILE = {
  height: 170,
  height_unit: 'cm',
  height_cm: 170,
  weight: 80,
  weight_unit: 'kg',
  age: 30,
  gender: 'female',
  bmi: 27.7,
  bmi_category: 'Overweight',
  suggested_weight: 63.6,
  min_goal_weight: 53.5,
  goal_weight: null,
  targets: null,
}

export const TARGETS = { direction: 'lose', calories: 1360, steps: 10000, workout_minutes: 45 }

/** The same details once a goal is saved. The goal differs from the suggestion. */
export const WITH_GOAL = { ...PROFILE, goal_weight: 70, targets: TARGETS }

/** 67 inches and 176.4 pounds. */
export const IMPERIAL = {
  ...PROFILE,
  height: 67,
  height_unit: 'in',
  height_cm: 170.18,
  weight: 176.4,
  weight_unit: 'lb',
  bmi: 27.6,
  suggested_weight: 140.5,
  min_goal_weight: 118.2,
}

export const notSetUp = () => reply(404, { detail: 'Profile not set up' })

/**
 * Open /profile as a logged-in user and wait for the forms. `saved` is the
 * stored profile, or null when nothing has been saved.
 */
export async function openProfile(saved = null, routes = {}) {
  mockApi({
    'GET /api/auth/me': loggedIn,
    'GET /api/profile': saved ? () => reply(200, saved) : notSetUp,
    ...routes,
  })
  const view = renderApp('/profile')
  await screen.findByRole('button', { name: 'Save details' })
  return view
}

export async function retype(user, label, value) {
  await user.clear(field(label))
  if (value !== '') await user.type(field(label), value)
}

export const VALID_DETAILS = {
  height_unit: 'cm',
  height: '170',
  weight_unit: 'kg',
  weight: '80',
  age: '30',
  gender: 'female',
}

/** Fill the details form. Pass an empty string to leave a field blank. */
export async function fillDetails(user, overrides = {}) {
  const values = { ...VALID_DETAILS, ...overrides }
  await user.selectOptions(field('Height unit'), values.height_unit)
  await user.selectOptions(field('Weight unit'), values.weight_unit)
  await retype(user, `Height (${values.height_unit})`, values.height)
  await retype(user, `Weight (${values.weight_unit})`, values.weight)
  await retype(user, 'Age', values.age)
  await user.selectOptions(field('Gender'), values.gender)
}

export const saveDetails = (user) => user.click(button('Save details'))
export const setGoal = (user) => user.click(button('Set goal'))

/** The JSON bodies sent with PUT to one address. */
export const bodiesSentTo = (url) => requestsTo('PUT', url).map((options) => JSON.parse(options.body))
