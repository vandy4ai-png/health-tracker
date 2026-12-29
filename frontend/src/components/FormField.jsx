import { useState } from 'react'
import EyeIcon from './EyeIcon.jsx'

/** A labelled input, or a select when `options` ([value, text] pairs) is given. */
export default function FormField({ label, name, error, type, options, announce, ...inputProps }) {
  const [visible, setVisible] = useState(false)
  const isPassword = type === 'password'

  // Linked, so that a screen reader reads the message with its input.
  const errorId = `${name}-error`
  const shared = {
    id: name,
    name,
    'aria-invalid': Boolean(error),
    'aria-describedby': error ? errorId : undefined,
    required: true,
    ...inputProps,
  }
  const input = options ? (
    <select {...shared}>
      {options.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </select>
  ) : (
    <input type={isPassword && visible ? 'text' : type} {...shared} />
  )

  // "Password (at least 8 characters)" gives a button named "Show password".
  const subject = label.replace(/\s*\(.*\)/, '').toLowerCase()
  const toggleLabel = `${visible ? 'Hide' : 'Show'} ${subject}`

  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      {isPassword ? (
        <div className="password">
          {input}
          <button
            type="button"
            className="toggle"
            aria-label={toggleLabel}
            title={toggleLabel}
            onClick={() => setVisible((current) => !current)}
          >
            <EyeIcon crossed={visible} />
          </button>
        </div>
      ) : (
        input
      )}
      {error && (
        // `announce` is for a message that appears without a form being sent.
        <small id={errorId} className="error" role={announce ? 'alert' : undefined}>
          {error}
        </small>
      )}
    </div>
  )
}
