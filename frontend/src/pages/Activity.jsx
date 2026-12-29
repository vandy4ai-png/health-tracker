import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import DayPicker from '../components/DayPicker.jsx'
import FormField from '../components/FormField.jsx'
import SearchPicker from '../components/SearchPicker.jsx'
import SubmitArea from '../components/SubmitArea.jsx'
import { useForm } from '../hooks/useForm.js'
import { useSessionRequest } from '../hooks/useSessionRequest.js'
import { formatDate, toDateString } from '../utils/dates.js'
import { dateError, isWholeNumber, stepsErrors, workoutErrors } from '../utils/validation.js'

// The basic types, as in backend/app/services/activities.py. Searched activities
// come from the API with their names.
const WORKOUT_LABELS = {
  walking: 'Walking',
  running: 'Running',
  cycling: 'Cycling',
  swimming: 'Swimming',
  strength: 'Strength training',
  yoga: 'Yoga',
  sports: 'Sports',
  other: 'Other',
}
// calories_burnt is null while the calculated figure is in use.
const BLANK = { workout_type: '', minutes: '', calories_burnt: null }

const stepsValue = (steps) => (steps ? String(steps) : '')

const workoutLabel = ({ workout_type, name }) => WORKOUT_LABELS[workout_type] ?? name

function describeWorkout(workout) {
  const { minutes, calories_burnt, calories_estimated } = workout
  const text = `${workoutLabel(workout)}, ${minutes} min`
  if (calories_burnt === null) return text
  return `${text}, ${calories_estimated ? 'about ' : ''}${calories_burnt} kcal`
}

// The same sum as the backend, which stores the figure: halves round up.
function calculateCalories(rates, { workout_type, minutes }) {
  if (!rates || !workout_type || !isWholeNumber(minutes, [1, 600])) return ''
  return String(Math.floor((rates[workout_type] * Number(minutes)) / 60 + 0.5))
}

function CaloriesNote({ rates, own }) {
  if (own) return <p className="note">Using your figure. Clear it to calculate automatically.</p>
  if (!rates) {
    return (
      <p className="note">
        <Link to="/profile">Set up your profile to have calories calculated.</Link>
      </p>
    )
  }
  return (
    <p className="note">Calculated from your profile weight. Type a number to use your own.</p>
  )
}

function Summary({ day }) {
  const {
    steps,
    total_workout_minutes,
    total_calories_burnt,
    steps_calories_burnt,
    all_calories_burnt,
    target_steps,
    target_workout_minutes,
    remaining_steps,
    remaining_workout_minutes,
    target_calories_burnt,
    remaining_calories_burnt,
  } = day

  return (
    <section className="card">
      <p>Steps: {steps}</p>
      <p>Workout time: {total_workout_minutes} min</p>
      <p>
        Calories burnt from steps:{' '}
        {steps_calories_burnt === null ? (
          <Link to="/profile">set up your profile to calculate</Link>
        ) : (
          `about ${steps_calories_burnt} kcal`
        )}
      </p>
      <p>Calories burnt from workouts: {total_calories_burnt} kcal</p>
      <p>
        <strong>Total calories burnt: {all_calories_burnt} kcal</strong>
      </p>
      {target_steps === null ? (
        <p>
          <Link to="/profile">
            Set a goal weight on your profile to see your daily activity targets.
          </Link>
        </p>
      ) : (
        <>
          <p>Step target: {target_steps}</p>
          <p>{remaining_steps > 0 ? `${remaining_steps} steps to go` : 'Step target reached'}</p>
          <p>Workout target: {target_workout_minutes} min</p>
          <p>
            {remaining_workout_minutes > 0
              ? `${remaining_workout_minutes} min to go`
              : 'Workout target reached'}
          </p>
          <p>Calories to burn: {target_calories_burnt} kcal</p>
          <p>
            {remaining_calories_burnt > 0
              ? `${remaining_calories_burnt} kcal to go`
              : 'Calorie burn target reached'}
          </p>
        </>
      )}
    </section>
  )
}

/** `change` runs a request while every other action on the page is held. */
function StepsForm({ date, steps, perStep, busy, change, onSaved }) {
  const request = useSessionRequest()
  const form = useForm({ steps: stepsValue(steps) }, async (values) => {
    const errors = stepsErrors(values)
    if (Object.keys(errors).length > 0) {
      form.setErrors(errors)
      return
    }
    const day = await change(() =>
      request('/activity/steps', { method: 'PUT', body: { date, steps: Number(values.steps) } }),
    )
    if (!day) return
    form.setValues({ steps: stepsValue(day.steps) })
    onSaved(day)
  })

  return (
    <form onSubmit={form.handleSubmit} noValidate>
      <FormField label="Steps" type="text" inputMode="numeric" {...form.field('steps')} />
      <p className="note">
        {perStep == null ? (
          <Link to="/profile">Set up your profile to see calories burnt by steps.</Link>
        ) : (
          `Calories burnt by steps: about ${
            isWholeNumber(form.values.steps, [0, 100000])
              ? Math.floor(Number(form.values.steps) * perStep + 0.5)
              : 0
          } kcal`
        )}
      </p>
      <SubmitArea form={form} label="Save steps" disabled={busy} />
    </form>
  )
}

/** Adds a workout to `date`, or edits `workout` when one is given. */
function WorkoutForm({
  date,
  workout,
  rates,
  activities,
  busy,
  change,
  onPicked,
  onSaved,
  onMissing,
  onCancel,
}) {
  const request = useSessionRequest()
  // A saved estimate is not carried over, so that it is calculated again.
  const initial = workout
    ? {
        workout_type: workout.workout_type,
        minutes: String(workout.minutes),
        calories_burnt:
          workout.calories_estimated || workout.calories_burnt === null
            ? null
            : String(workout.calories_burnt),
      }
    : BLANK
  const form = useForm(initial, async (values) => {
    const errors = workoutErrors(values)
    if (Object.keys(errors).length > 0) {
      form.setErrors(errors)
      return
    }
    const body = { workout_type: values.workout_type, minutes: Number(values.minutes) }
    // Only the user's own figure is sent; the server calculates otherwise.
    if (values.calories_burnt?.trim()) body.calories_burnt = Number(values.calories_burnt)
    const day = await change(async () => {
      try {
        return workout
          ? await request(`/activity/workouts/${workout.id}`, { method: 'PUT', body })
          : await request('/activity/workouts', { method: 'POST', body: { date, ...body } })
      } catch (error) {
        if (!workout || error.status !== 404) throw error
        await onMissing(error.message)
        return null
      }
    })
    if (!day) return
    if (!workout) form.setValues(BLANK)
    onSaved(day, workout?.id)
  })

  const own = form.values.calories_burnt
  const options = [
    ['', 'Select…'],
    ...Object.entries(WORKOUT_LABELS),
    ...activities.map(({ id, name }) => [id, name]),
  ]

  // Adds the found activity to the list and selects it, ready for the minutes.
  function pickFound(found) {
    onPicked(found)
    form.field('workout_type').onChange({ target: { value: found.id } })
  }

  // A field left empty goes back to the calculated figure. Not done while
  // typing, so that the number can be cleared and replaced.
  function restoreCalculated() {
    if (own !== null && own.trim() === '') {
      form.setValues((current) => ({ ...current, calories_burnt: null }))
    }
  }

  return (
    <form onSubmit={form.handleSubmit} noValidate>
      <h2>{workout ? 'Edit workout' : 'Add a workout'}</h2>
      <SearchPicker
        label="Search activities"
        name="activity_search"
        url="/activity/types/search"
        listLabel="Activities found"
        emptyText='No activities found. Choose "Other" and enter the calories.'
        describe={({ name, calories_per_hour }) =>
          calories_per_hour === null
            ? name
            : `${name} (about ${Math.round(calories_per_hour)} kcal per hour)`
        }
        disabled={form.submitting}
        onPick={pickFound}
      />
      {/* The form is remounted for each entry, so this moves focus to it. */}
      <FormField
        label="Workout"
        options={options}
        autoFocus={Boolean(workout)}
        {...form.field('workout_type')}
      />
      <FormField label="Minutes" type="text" inputMode="numeric" {...form.field('minutes')} />
      <FormField
        label="Calories burnt (kcal)"
        type="text"
        inputMode="numeric"
        required={false}
        {...form.field('calories_burnt')}
        value={own ?? calculateCalories(rates, form.values)}
        onBlur={restoreCalculated}
      />
      <CaloriesNote rates={rates} own={own !== null} />
      <SubmitArea form={form} label={workout ? 'Save changes' : 'Add workout'} disabled={busy} />
      {workout && (
        <button type="button" className="secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  )
}

function WorkoutList({ workouts, busy, onEdit, onDelete }) {
  if (workouts.length === 0) return <p>No workouts logged for this day.</p>

  return (
    <ul className="entries">
      {workouts.map((workout) => (
        <li key={workout.id}>
          <span>{describeWorkout(workout)}</span>
          <button
            type="button"
            className="secondary"
            aria-label={`Edit ${workoutLabel(workout)} workout`}
            disabled={busy}
            onClick={() => onEdit(workout)}
          >
            Edit
          </button>
          <button
            type="button"
            className="secondary"
            aria-label={`Delete ${workoutLabel(workout)} workout`}
            disabled={busy}
            onClick={() => onDelete(workout.id)}
          >
            Delete
          </button>
        </li>
      ))}
    </ul>
  )
}

/**
 * The month's activity, keyed by month where used. A new `version` fetches again
 * and keeps the old list on screen meanwhile.
 */
function MonthList({ month, version }) {
  const request = useSessionRequest()
  const [entries, setEntries] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    request(`/activity/month?date=${month}-01`)
      .then((loaded) => {
        if (ignore) return
        setEntries(loaded)
        setError('')
      })
      .catch((failure) => {
        if (!ignore) setError(failure.message)
      })
    return () => {
      ignore = true
    }
  }, [month, version, request])

  let content = <p>Loading…</p>
  if (error) {
    content = (
      <p className="error" role="alert">
        Could not load this month&apos;s activity: {error}
      </p>
    )
  } else if (entries && entries.days.length === 0) {
    content = <p>No activity logged this month.</p>
  } else if (entries) {
    content = entries.days.map((day) => (
      <div key={day.date}>
        <h3>
          {formatDate(day.date, { day: 'numeric', month: 'short' })}: {day.steps} steps,{' '}
          {day.total_workout_minutes} min, {day.all_calories_burnt} kcal
        </h3>
        {day.workouts.length > 0 && (
          <ul>
            {day.workouts.map((workout) => (
              <li key={workout.id}>{describeWorkout(workout)}</li>
            ))}
          </ul>
        )}
      </div>
    ))
  }

  return (
    <aside className="card month" aria-labelledby="month-heading">
      <h2 id="month-heading">
        Activity in {formatDate(`${month}-01`, { month: 'long', year: 'numeric' })}
      </h2>
      {content}
    </aside>
  )
}

/**
 * One day's activity. It is mounted afresh for each date (see `key` below), so
 * nothing carries over and late responses for another date are dropped.
 */
function DayView({ date, busy, onBusyChange, onChanged }) {
  const request = useSessionRequest()
  const [day, setDay] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [editing, setEditing] = useState(null)
  // Raised by each "Edit", so that choosing it again refills the form.
  const [editCount, setEditCount] = useState(0)
  // Activities chosen from the search. Logged ones also come with the day.
  const [picked, setPicked] = useState([])

  useEffect(() => {
    let ignore = false
    request(`/activity?date=${date}`)
      .then((loaded) => {
        if (!ignore) setDay(loaded)
      })
      .catch((error) => {
        if (!ignore) setLoadError(error.message)
      })
    return () => {
      ignore = true
    }
  }, [date, request])

  // One change at a time: each response replaces the whole day, so an older one
  // must not arrive after a newer one.
  async function change(action) {
    onBusyChange(true)
    setActionError('')
    try {
      return await action()
    } finally {
      onBusyChange(false)
    }
  }

  function show(changed) {
    setDay(changed)
    onChanged()
  }

  function handlePicked(activity) {
    setPicked((current) => [...current.filter(({ id }) => id !== activity.id), activity])
  }

  function startEdit(workout) {
    setEditing(workout)
    setEditCount((current) => current + 1)
  }

  function handleWorkoutSaved(saved, editedId) {
    show(saved)
    if (editedId) setEditing(null)
  }

  async function reload() {
    try {
      const loaded = await request(`/activity?date=${date}`)
      if (loaded) show(loaded)
    } catch (error) {
      setLoadError(error.message)
    }
  }

  async function handleMissing(message) {
    setEditing(null)
    setActionError(`Could not update the workout: ${message}`)
    await reload()
  }

  function handleDelete(workoutId) {
    return change(async () => {
      try {
        const saved = await request(`/activity/workouts/${workoutId}`, { method: 'DELETE' })
        if (!saved) return
        show(saved)
        if (editing?.id === workoutId) setEditing(null)
      } catch (error) {
        setActionError(`Could not delete the workout: ${error.message}`)
        if (error.status === 404) {
          if (editing?.id === workoutId) setEditing(null)
          await reload()
        }
      }
    })
  }

  if (loadError) {
    return (
      <p className="error" role="alert">
        Could not load your activity: {loadError}
      </p>
    )
  }

  // A null result means the session ended, and the login page is on its way.
  if (!day) return <p>Loading…</p>

  const logged = day.activities ?? []
  const unlogged = picked.filter(({ id }) => !logged.some((activity) => activity.id === id))
  // Without a profile weight there are no figures to calculate from.
  const rates = day.calories_per_hour && {
    ...Object.fromEntries(picked.map((activity) => [activity.id, activity.calories_per_hour])),
    ...day.calories_per_hour,
  }

  return (
    <>
      <Summary day={day} />

      <section className="card">
        <StepsForm
          date={date}
          steps={day.steps}
          perStep={day.calories_per_step}
          busy={busy}
          change={change}
          onSaved={show}
        />
      </section>

      <section className="card">
        <h2>Workouts</h2>
        {actionError && (
          <p className="error" role="alert">
            {actionError}
          </p>
        )}
        <WorkoutList
          workouts={day.workouts}
          busy={busy}
          onEdit={startEdit}
          onDelete={handleDelete}
        />
      </section>

      <section className="card">
        <WorkoutForm
          key={editing ? `edit-${editCount}` : 'add'}
          date={date}
          workout={editing}
          rates={rates}
          activities={[...logged, ...unlogged]}
          onPicked={handlePicked}
          busy={busy}
          change={change}
          onSaved={handleWorkoutSaved}
          onMissing={handleMissing}
          onCancel={() => setEditing(null)}
        />
      </section>
    </>
  )
}

export default function Activity() {
  const today = toDateString(new Date())
  const [date, setDate] = useState(today)
  const error = dateError(date, today)
  // Raised after each change, to refresh the month list.
  const [version, setVersion] = useState(0)
  const month = date.slice(0, 7)
  // True while a save or delete runs. The date is held too, so that a failure
  // cannot be missed by changing day.
  const [busy, setBusy] = useState(false)

  return (
    <div className="tracker">
      <div>
        <section className="card">
          <h1>Activity tracker</h1>
          <DayPicker date={date} today={today} error={error} disabled={busy} onChange={setDate} />
        </section>

        {!error && (
          <DayView
            key={date}
            date={date}
            busy={busy}
            onBusyChange={setBusy}
            onChanged={() => setVersion((current) => current + 1)}
          />
        )}
      </div>

      {!error && <MonthList key={month} month={month} version={version} />}
    </div>
  )
}
