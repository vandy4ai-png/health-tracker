import { screen } from '@testing-library/react'

export const SIGNUP_LABELS = {
  full_name: 'Full name',
  email: 'Email',
  mobile: 'Mobile number',
  password: 'Password (at least 8 characters)',
  confirm: 'Confirm password',
}

export const SIGNUP_VALUES = {
  full_name: 'Demo Person',
  email: 'demo@example.com',
  mobile: '9876543210',
  password: 'fake-password-123',
  confirm: 'fake-password-123',
}

export const field = (label) => screen.getByLabelText(label)

/** Fill the signup form. Pass an empty string to leave a field blank. */
export async function fillSignup(user, overrides = {}) {
  const values = { ...SIGNUP_VALUES, ...overrides }
  for (const [name, label] of Object.entries(SIGNUP_LABELS)) {
    if (values[name]) await user.type(field(label), values[name])
  }
}

export async function fillLogin(user, identifier = 'demo@example.com', password = 'fake-password-123') {
  if (identifier) await user.type(field('Email or mobile number'), identifier)
  if (password) await user.type(field('Password'), password)
}

/** A button by name. The header also has "Log in" and "Sign up", but as links. */
export const button = (name) => screen.getByRole('button', { name })

/** Assert that the first element comes before the second on the page. */
export function expectBefore(first, second) {
  expect(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
}

/** Assert that a message sits below one input, inside that input's field. */
export function expectMessageUnder(label, message) {
  const input = field(label)
  const text = screen.getByText(message)
  expect(input.closest('.field')).toContainElement(text)
  expectBefore(input, text)
}
