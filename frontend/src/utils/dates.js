// Calendar dates as YYYY-MM-DD text, in the browser's time zone.

export const MIN_DATE = '2000-01-01'

/** Not toISOString(), which gives the UTC date. */
export function toDateString(date) {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function shiftDay(value, days) {
  const [year, month, day] = value.split('-').map(Number)
  return toDateString(new Date(year, month - 1, day + days))
}

/** A YYYY-MM-DD date as text. The time makes it local; without it, it is UTC. */
export function formatDate(value, options) {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', options)
}
