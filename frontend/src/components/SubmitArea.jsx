/** The form-level message and the submit button of a form that saves something. */
export default function SubmitArea({ form, label, disabled = false }) {
  return (
    <>
      {form.formError && (
        <p className="error" role="alert">
          {form.formError}
        </p>
      )}
      <button type="submit" disabled={form.submitting || disabled}>
        {form.submitting ? 'Saving…' : label}
      </button>
    </>
  )
}
