import { dateError, goalError, mealErrors, profileErrors } from '../validation.js'

const VALID = {
  height: '170',
  height_unit: 'cm',
  weight: '80',
  weight_unit: 'kg',
  age: '30',
  gender: 'female',
}

const HEIGHT = {
  cm: 'Enter a height from 100 to 250 cm',
  in: 'Enter a height from 39.4 to 98.4 inches',
}
const WEIGHT = {
  kg: 'Enter a weight from 30 to 300 kg',
  lb: 'Enter a weight from 66.2 to 661.3 lb',
}
const GOAL = {
  kg: 'Enter a goal weight from 30 to 300 kg',
  lb: 'Enter a goal weight from 66.2 to 661.3 lb',
}
const INVALID_NUMBERS = ['', '   ', 'abc', '1,5', 'NaN', 'Infinity', '-170']

describe('profileErrors', () => {
  it('finds nothing wrong with valid details', () => {
    expect(profileErrors(VALID)).toEqual({})
  })

  it.each([
    ['cm', '100', '250', '99.99', '250.01'],
    ['in', '39.4', '98.4', '39.39', '98.41'],
  ])('checks the height range in %s', (unit, low, high, under, over) => {
    const check = (height) => profileErrors({ ...VALID, height_unit: unit, height }).height

    expect([check(low), check(high)]).toEqual([undefined, undefined])
    expect([check(under), check(over)]).toEqual([HEIGHT[unit], HEIGHT[unit]])
  })

  it.each([
    ['kg', '30', '300', '29.99', '300.01'],
    ['lb', '66.2', '661.3', '66.19', '661.31'],
  ])('checks the weight range in %s', (unit, low, high, under, over) => {
    const check = (weight) => profileErrors({ ...VALID, weight_unit: unit, weight }).weight

    expect([check(low), check(high)]).toEqual([undefined, undefined])
    expect([check(under), check(over)]).toEqual([WEIGHT[unit], WEIGHT[unit]])
  })

  it.each(INVALID_NUMBERS)('rejects "%s" as a height, weight and age', (value) => {
    expect(profileErrors({ ...VALID, height: value, weight: value, age: value })).toEqual({
      height: HEIGHT.cm,
      weight: WEIGHT.kg,
      age: 'Enter an age from 18 to 100',
    })
  })

  it.each(['18', '100'])('accepts age %s', (age) => {
    expect(profileErrors({ ...VALID, age })).toEqual({})
  })

  it.each(['17', '101', '17.9', '30.5'])('rejects age %s', (age) => {
    expect(profileErrors({ ...VALID, age })).toEqual({ age: 'Enter an age from 18 to 100' })
  })

  it('asks for a gender', () => {
    expect(profileErrors({ ...VALID, gender: '' })).toEqual({ gender: 'Select a gender' })
  })
})

describe('goalError', () => {
  it.each([
    ['kg', '30', '300', '29.9', '300.1'],
    ['lb', '66.2', '661.3', '66.1', '661.4'],
  ])('checks the goal range in %s', (unit, low, high, under, over) => {
    const check = (value) => goalError(value, unit, Number(low))

    expect([check(low), check(high)]).toEqual(['', ''])
    expect([check(under), check(over)]).toEqual([GOAL[unit], GOAL[unit]])
  })

  it.each(INVALID_NUMBERS)('rejects "%s" as a goal', (value) => {
    expect(goalError(value, 'kg', 53.5)).toBe(GOAL.kg)
  })

  it.each([
    ['kg', 53.5, '53.4', '53.5'],
    ['lb', 117.9, '117.8', '117.9'],
  ])('requires at least the minimum for the height in %s', (unit, minimum, below, exact) => {
    expect(goalError(below, unit, minimum)).toBe(
      `Goal weight must be at least ${minimum} ${unit} for your height`,
    )
    expect(goalError(exact, unit, minimum)).toBe('')
  })
})

describe('dateError', () => {
  const TODAY = '2026-12-07'
  const MESSAGE = 'Choose a date from 1 January 2000 to today'

  it.each(['2000-01-01', '2024-02-29', '2026-12-06', TODAY])('accepts %s', (value) => {
    expect(dateError(value, TODAY)).toBe('')
  })

  it.each(['', '1999-12-31', '2026-12-08', '2027-01-01', '07-12-2026', '2026-1-5', 'today'])(
    'rejects "%s"',
    (value) => {
      expect(dateError(value, TODAY)).toBe(MESSAGE)
    },
  )
})

describe('mealErrors', () => {
  const LISTED = { meal_type: 'breakfast', food_id: 'chapati', quantity: '1', name: '', calories: '' }
  const OTHER = { meal_type: 'lunch', food_id: 'other', quantity: '1', name: 'Soup', calories: '180' }
  const SERVINGS = 'Enter servings from 0.25 to 20'
  const NAME = 'Enter a food name of up to 100 characters'
  const CALORIES = 'Enter calories from 1 to 5000'

  it('finds nothing wrong with a valid listed food or another food', () => {
    expect(mealErrors(LISTED)).toEqual({})
    expect(mealErrors(OTHER)).toEqual({})
  })

  it('asks only for a meal and a food when neither is chosen', () => {
    expect(mealErrors({ ...LISTED, meal_type: '', food_id: '', quantity: '' })).toEqual({
      meal_type: 'Select a meal',
      food_id: 'Select a food',
    })
  })

  it.each(['0.25', '0.5', '20'])('accepts %s servings', (quantity) => {
    expect(mealErrors({ ...LISTED, quantity })).toEqual({})
  })

  it.each(['', '  ', '0', '0.249', '20.001', '-1', 'abc', '1,5', 'NaN', 'Infinity'])(
    'rejects "%s" servings',
    (quantity) => {
      expect(mealErrors({ ...LISTED, quantity })).toEqual({ quantity: SERVINGS })
    },
  )

  it.each(['1', '5000'])('accepts %s calories', (calories) => {
    expect(mealErrors({ ...OTHER, calories })).toEqual({})
  })

  it.each(['', '  ', '0', '5001', '-1', '1.5', 'abc', 'NaN', 'Infinity'])(
    'rejects "%s" calories',
    (calories) => {
      expect(mealErrors({ ...OTHER, calories })).toEqual({ calories: CALORIES })
    },
  )

  it.each([
    ['one character', 'a'],
    ['100 characters', 'a'.repeat(100)],
    ['100 characters once extra spaces are collapsed', `  ${'a'.repeat(49)}     ${'b'.repeat(50)}  `],
    ['100 characters outside the basic plane', '\u{1F35C}'.repeat(100)],
  ])('accepts a name of %s', (_case, name) => {
    expect(mealErrors({ ...OTHER, name })).toEqual({})
  })

  it.each([
    ['nothing', ''],
    ['only spaces', '     '],
    ['101 characters', 'a'.repeat(101)],
  ])('rejects a name of %s', (_case, name) => {
    expect(mealErrors({ ...OTHER, name })).toEqual({ name: NAME })
  })

  it('ignores the fields that belong to the other kind of food', () => {
    expect(mealErrors({ ...LISTED, name: '', calories: 'abc' })).toEqual({})
    expect(mealErrors({ ...OTHER, quantity: 'abc' })).toEqual({})
  })
})
