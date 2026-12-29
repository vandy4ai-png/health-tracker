import { Link } from 'react-router-dom'
import FormField from '../components/FormField.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useForm } from '../hooks/useForm.js'
import { isValidEmail, isValidMobile } from '../utils/validation.js'

export default function Login() {
  const { login, loadError } = useAuth()
  const form = useForm({ identifier: '', password: '' }, async (values) => {
    if (!isValidEmail(values.identifier) && !isValidMobile(values.identifier)) {
      form.setErrors({ identifier: 'Enter a valid email or mobile number' })
      return
    }
    await login(values)
  })

  return (
    <section className="card">
      <h1>Log in</h1>
      {loadError && (
        <p className="error" role="alert">
          Could not reach the server: {loadError}
        </p>
      )}
      <form onSubmit={form.handleSubmit}>
        <FormField label="Email or mobile number" autoComplete="username" {...form.field('identifier')} />
        <FormField
          label="Password"
          type="password"
          autoComplete="current-password"
          {...form.field('password')}
        />
        {form.formError && (
          <p className="error" role="alert">
            {form.formError}
          </p>
        )}
        <button type="submit" disabled={form.submitting}>
          {form.submitting ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      <p>
        New here? <Link to="/signup">Create an account</Link>
      </p>
    </section>
  )
}
