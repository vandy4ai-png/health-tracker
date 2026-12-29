import { MIN_DATE, shiftDay, toDateString } from '../dates.js'

describe('toDateString', () => {
  // Local times at both ends of the day: one of them has another UTC date in
  // any time zone away from UTC.
  it.each([
    [new Date(2026, 0, 5, 0, 10), '2026-01-05'],
    [new Date(2026, 0, 5, 23, 50), '2026-01-05'],
    [new Date(2026, 11, 31, 23, 50), '2026-12-31'],
  ])('gives the local date of %s', (date, expected) => {
    expect(toDateString(date)).toBe(expected)
  })
})

describe('shiftDay', () => {
  it.each([
    ['2026-12-07', -1, '2026-12-06'],
    ['2026-12-01', -1, '2026-11-30'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2024-02-28', 1, '2024-02-29'],
    ['2026-02-28', 1, '2026-03-01'],
    ['2000-01-02', -1, MIN_DATE],
  ])('moves %s by %i to %s', (from, days, to) => {
    expect(shiftDay(from, days)).toBe(to)
  })

  it('moves one calendar day at a time through a whole year, over clock changes', () => {
    let date = '2026-01-01'
    const seen = new Set([date])
    for (let index = 0; index < 364; index += 1) {
      date = shiftDay(date, 1)
      seen.add(date)
    }

    expect(seen.size).toBe(365)
    expect(date).toBe('2026-12-31')
  })
})
