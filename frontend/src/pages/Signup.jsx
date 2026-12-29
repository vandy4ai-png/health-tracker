import { Link } from 'react-router-dom'
import FormField from '../components/FormField.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useForm } from '../hooks/useForm.js'

const EMPTY = { full_name: '', email: '', mobile: '', password: '', confirm: '' }

export default function Signup() {
  const { signup } = useAuth()
  const form = useForm(
    EMPTY,
    async ({ confirm, ...values }) => {
      if (confirm !== values.password) {
        form.setErrors({ confirm: 'Passwords do not match' })
        return
      }
      await signup(values)
    },
    { password: ['confirm'] },
  )

  return (
    <section className="card">
      <h1>Create your account</h1>
      <form onSubmit={form.handleSubmit}>
        <FormField label="Full name" autoComplete="name" {...form.field('full_name')} />
        <FormField label="Email" type="email" autoComplete="email" {...form.field('email')} />
        <FormField label="Mobile number" type="tel" autoComplete="tel" {...form.field('mobile')} />
        <FormField
          label="Password (at least 8 characters)"
          type="password"
          autoComplete="new-password"
          minLength={8}
          {...form.field('password')}
        />
        <FormField
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          {...form.field('confirm')}
        />
        {form.formError && (
          <p className="error" role="alert">
            {form.formError}
          </p>
        )}
        <button type="submit" disabled={form.submitting}>
          {form.submitting ? 'Creating account…' : 'Sign up'}
        </button>
      </form>
      <p>
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </section>
  )
}
