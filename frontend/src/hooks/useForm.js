import { useState } from 'react'

/**
 * Form state, submission and error messages shared by the app's forms.
 * `linked` names other fields whose error also clears when a field changes,
 * for example { password: ['confirm'] }.
 */
export function useForm(initialValues, onSubmit, linked = {}) {
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // An error is out of date once the user edits the field it refers to.
  function handleChange(name, value) {
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => {
      const next = { ...current }
      for (const key of [name, ...(linked[name] ?? [])]) delete next[key]
      return next
    })
    setFormError('')
  }

  function field(name) {
    return {
      name,
      value: values[name],
      error: errors[name],
      onChange: (event) => handleChange(name, event.target.value),
    }
  }

  // Validation errors from the API go under the matching input. Any that match
  // no input go above the button, so that none is lost.
  function showValidationErrors(detail) {
    const byField = {}
    const unmatched = []
    for (const item of detail) {
      const name = item.loc.at(-1)
      const message = item.msg.replace('Value error, ', '')
      if (Object.hasOwn(initialValues, name)) {
        byField[name] = byField[name] ? `${byField[name]}. ${message}` : message
      } else {
        unmatched.push(message)
      }
    }
    setErrors(byField)
    setFormError(unmatched.join('. '))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setErrors({})
    setFormError('')
    setSubmitting(true)
    try {
      await onSubmit(values)
    } catch (error) {
      if (Array.isArray(error.detail) && error.detail.length > 0) {
        showValidationErrors(error.detail)
      } else {
        setFormError(error.message)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return { values, setValues, field, handleSubmit, formError, setErrors, submitting }
}
