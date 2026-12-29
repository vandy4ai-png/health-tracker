import { MIN_DATE, shiftDay } from '../utils/dates.js'
import FormField from './FormField.jsx'

/** The "Date" field of a tracker page, with buttons to step a day at a time. */
export default function DayPicker({ date, today, error, disabled, onChange }) {
  return (
    <>
      <FormField
        label="Date"
        name="date"
        type="date"
        min={MIN_DATE}
        max={today}
        value={date}
        error={error}
        announce
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
      <div className="day-buttons">
        <button
          type="button"
          className="secondary"
          disabled={disabled || Boolean(error) || date === MIN_DATE}
          onClick={() => onChange(shiftDay(date, -1))}
        >
          Previous day
        </button>
        <button
          type="button"
          className="secondary"
          disabled={disabled || Boolean(error) || date === today}
          onClick={() => onChange(shiftDay(date, 1))}
        >
          Next day
        </button>
      </div>
    </>
  )
}
