import { MIN_DATE } from './dates.js'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MOBILE = /^\+?[0-9]{10,15}$/

export function isValidEmail(value) {
  return EMAIL.test(value.trim())
}

/** Same rule as the backend: spaces, hyphens and brackets are ignored. */
export function isValidMobile(value) {
  return MOBILE.test(value.replace(/[\s\-()]/g, ''))
}

// The profile ranges mirror backend/app/schemas/profile.py; change them together.
const HEIGHT_RANGES = { cm: [100, 250, 'cm'], in: [39.4, 98.4, 'inches'] }
const WEIGHT_RANGES = { kg: [30, 300, 'kg'], lb: [66.2, 661.3, 'lb'] }

function isInRange(value, [low, high]) {
  const number = Number(value)
  return String(value).trim() !== '' && number >= low && number <= high
}

function rangeError(value, range, subject) {
  const [low, high, unit] = range
  return isInRange(value, range) ? '' : `Enter ${subject} from ${low} to ${high} ${unit}`
}

/** Messages by field name; empty when the profile details are valid. */
export function profileErrors({ height, height_unit, weight, weight_unit, age, gender }) {
  const errors = {
    height: rangeError(height, HEIGHT_RANGES[height_unit], 'a height'),
    weight: rangeError(weight, WEIGHT_RANGES[weight_unit], 'a weight'),
    age:
      isInRange(age, [18, 100]) && Number.isInteger(Number(age))
        ? ''
        : 'Enter an age from 18 to 100',
    gender: gender ? '' : 'Select a gender',
  }
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message))
}

export function goalError(value, unit, minimum) {
  const error = rangeError(value, WEIGHT_RANGES[unit], 'a goal weight')
  if (error) return error
  return Number(value) < minimum
    ? `Goal weight must be at least ${minimum} ${unit} for your height`
    : ''
}

/** Dates are YYYY-MM-DD text, so they compare in calendar order. */
export function dateError(value, today) {
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= MIN_DATE && value <= today
  return valid ? '' : 'Choose a date from 1 January 2000 to today'
}

// The meal rules mirror backend/app/schemas/meal.py; change them together.
/** Messages by field name; empty when the meal is valid. */
export function mealErrors({ meal_type, food_id, quantity, name, calories }) {
  const errors = {
    meal_type: meal_type ? '' : 'Select a meal',
    food_id: food_id ? '' : 'Select a food',
  }
  if (food_id === 'other') {
    // Counted in characters, as the backend does, not UTF-16 units.
    const length = [...name.trim().replace(/\s+/g, ' ')].length
    errors.name = length >= 1 && length <= 100 ? '' : 'Enter a food name of up to 100 characters'
    errors.calories =
      isInRange(calories, [1, 5000]) && Number.isInteger(Number(calories))
        ? ''
        : 'Enter calories from 1 to 5000'
  } else if (food_id) {
    errors.quantity = isInRange(quantity, [0.25, 20]) ? '' : 'Enter servings from 0.25 to 20'
  }
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message))
}

// The activity rules mirror backend/app/schemas/activity.py; change them together.
export function isWholeNumber(value, range) {
  return isInRange(value, range) && Number.isInteger(Number(value))
}

export function stepsErrors({ steps }) {
  return isWholeNumber(steps, [0, 100000]) ? {} : { steps: 'Enter steps from 0 to 100000' }
}

export function workoutErrors({ workout_type, minutes, calories_burnt }) {
  const errors = {}
  if (!workout_type) errors.workout_type = 'Select a workout'
  if (!isWholeNumber(minutes, [1, 600])) errors.minutes = 'Enter minutes from 1 to 600'
  // null means the figure is calculated, so there is nothing to check.
  if (calories_burnt !== null && calories_burnt.trim() !== '' && !isWholeNumber(calories_burnt, [1, 5000])) {
    errors.calories_burnt = 'Enter calories burnt from 1 to 5000, or leave it empty'
  }
  return errors
}
