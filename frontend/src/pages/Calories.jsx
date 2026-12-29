import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import DayPicker from '../components/DayPicker.jsx'
import FormField from '../components/FormField.jsx'
import SearchPicker from '../components/SearchPicker.jsx'
import SubmitArea from '../components/SubmitArea.jsx'
import { useForm } from '../hooks/useForm.js'
import { useSessionRequest } from '../hooks/useSessionRequest.js'
import { formatDate, toDateString } from '../utils/dates.js'
import { dateError, mealErrors } from '../utils/validation.js'

const MEAL_TYPES = [
  ['', 'Select…'],
  ['breakfast', 'Breakfast'],
  ['lunch', 'Lunch'],
  ['dinner', 'Dinner'],
  ['snack', 'Snack'],
]
const GROUPS = [
  ['breakfast', 'Breakfast'],
  ['lunch', 'Lunch'],
  ['dinner', 'Dinner'],
  ['snack', 'Snacks'],
]
// A page-only choice: the API gets a name and calories instead of a food_id.
const OTHER = 'other'
const BLANK = { meal_type: '', food_id: '', quantity: '1', name: '', calories: '' }

function formValues(meal, foods) {
  if (!meal) return BLANK
  const { meal_type, food_id, quantity, name, calories } = meal
  if (food_id === null) {
    return { ...BLANK, meal_type, food_id: OTHER, name, calories: String(calories) }
  }
  const listed = foods.some((food) => food.id === food_id)
  return { ...BLANK, meal_type, food_id: listed ? food_id : '', quantity: String(quantity) }
}

/** Adds a meal to `date`, or edits `meal` when one is given. */
function MealForm({
  date,
  foods,
  meal,
  blocked,
  onSavingChange,
  onSaved,
  onMissing,
  onCancel,
  onFoodAdded,
}) {
  const request = useSessionRequest()
  // True while a food picked from the search is being added to the list.
  const [picking, setPicking] = useState(false)
  const form = useForm(
    formValues(meal, foods),
    async (values) => {
      const errors = mealErrors(values)
      if (Object.keys(errors).length > 0) {
        form.setErrors(errors)
        return
      }
      const food =
        values.food_id === OTHER
          ? { name: values.name, calories: Number(values.calories) }
          : { food_id: values.food_id, quantity: Number(values.quantity) }
      const body = { meal_type: values.meal_type, ...food }
      onSavingChange(true)

      let day
      try {
        day = meal
          ? await request(`/meals/${meal.id}`, { method: 'PUT', body })
          : await request('/meals', { method: 'POST', body: { date, ...body } })
      } catch (error) {
        if (!meal || error.status !== 404) throw error
        onMissing(meal.id, error.message)
        return
      } finally {
        onSavingChange(false)
      }
      if (!day) return
      // Ready for the next food of the same meal.
      if (!meal) form.setValues((current) => ({ ...BLANK, meal_type: current.meal_type }))
      onSaved(day, meal?.id, values.food_id === OTHER)
    },
    { food_id: ['quantity', 'name', 'calories'] },
  )

  const foodOptions = [
    ['', 'Select…'],
    ...foods.map(({ id, name, serving, calories }) => [
      id,
      `${name} (${serving}, ${calories} kcal)`,
    ]),
    [OTHER, 'Other food'],
  ]
  const { food_id } = form.values

  // Keeps the picked food and selects it, ready for the number of servings.
  async function pickFound(found) {
    setPicking(true)
    try {
      const food = await request('/meals/foods', { method: 'POST', body: found })
      if (!food) return
      onFoodAdded(food)
      form.field('food_id').onChange({ target: { value: food.id } })
    } finally {
      setPicking(false)
    }
  }

  return (
    <form onSubmit={form.handleSubmit} noValidate>
      <h2>{meal ? 'Edit meal' : 'Add a meal'}</h2>
      {/* The form is remounted for each entry, so this moves focus to it. */}
      <FormField
        label="Meal"
        options={MEAL_TYPES}
        autoFocus={Boolean(meal)}
        {...form.field('meal_type')}
      />
      <SearchPicker
        label="Search all foods"
        name="food_search"
        url="/meals/foods/search"
        listLabel="Foods found"
        emptyText='No foods found. Choose "Other food" to enter it yourself.'
        describe={({ name, serving, calories }) => `${name} (${serving}, ${calories} kcal)`}
        disabled={form.submitting || picking}
        onPick={pickFound}
      />
      <FormField label="Food" options={foodOptions} {...form.field('food_id')} />
      {food_id === OTHER && (
        <>
          <FormField label="Food name" type="text" {...form.field('name')} />
          <FormField
            label="Calories (kcal)"
            type="text"
            inputMode="numeric"
            {...form.field('calories')}
          />
        </>
      )}
      {food_id && food_id !== OTHER && (
        <FormField label="Servings" type="text" inputMode="decimal" {...form.field('quantity')} />
      )}
      <SubmitArea
        form={form}
        label={meal ? 'Save changes' : 'Add meal'}
        disabled={blocked || picking}
      />
      {meal && (
        <button type="button" className="secondary" disabled={form.submitting} onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  )
}

function Summary({ day }) {
  const { total_calories, target_calories, remaining_calories } = day

  return (
    <section className="card">
      <p>Total: {total_calories} kcal</p>
      {target_calories === null ? (
        <p>
          <Link to="/profile">
            Set a goal weight on your profile to see your daily calorie target.
          </Link>
        </p>
      ) : (
        <>
          <p>Target: {target_calories} kcal</p>
          <p>
            {remaining_calories < 0
              ? `${-remaining_calories} kcal over target`
              : `${remaining_calories} kcal remaining`}
          </p>
        </>
      )}
    </section>
  )
}

function describeMeal({ name, quantity, serving, calories }) {
  const amount = quantity === null ? '' : `${quantity} × ${serving}, `
  return `${name}, ${amount}${calories} kcal`
}

function MealList({ meals, deleting, saving, editingId, onEdit, onDelete }) {
  if (meals.length === 0) return <p>No meals logged for this day.</p>

  return GROUPS.map(([type, title]) => {
    const group = meals.filter((meal) => meal.meal_type === type)
    if (group.length === 0) return null

    return (
      <div key={type}>
        <h2>{title}</h2>
        <ul className="entries">
          {group.map((meal) => (
            <li key={meal.id}>
              <span>{describeMeal(meal)}</span>
              <button
                type="button"
                className="secondary"
                aria-label={`Edit ${meal.name}`}
                disabled={saving || deleting.includes(meal.id)}
                onClick={() => onEdit(meal)}
              >
                Edit
              </button>
              <button
                type="button"
                className="secondary"
                aria-label={`Delete ${meal.name}`}
                disabled={deleting.includes(meal.id) || (saving && meal.id === editingId)}
                onClick={() => onDelete(meal.id)}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      </div>
    )
  })
}

/**
 * Every entry of one month, keyed by month where used. A new `version` fetches
 * again and keeps the old list on screen meanwhile.
 */
function MonthList({ month, version }) {
  const request = useSessionRequest()
  const [entries, setEntries] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    request(`/meals/month?date=${month}-01`)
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
        Could not load this month&apos;s entries: {error}
      </p>
    )
  } else if (entries && entries.days.length === 0) {
    content = <p>No meals logged this month.</p>
  } else if (entries) {
    content = entries.days.map((day) => (
      <div key={day.date}>
        <h3>
          {formatDate(day.date, { day: 'numeric', month: 'short' })}: {day.total_calories} kcal
        </h3>
        <ul>
          {day.meals.map((meal) => (
            <li key={meal.id}>{describeMeal(meal)}</li>
          ))}
        </ul>
      </div>
    ))
  }

  return (
    <aside className="card month" aria-labelledby="month-heading">
      <h2 id="month-heading">
        Entries for {formatDate(`${month}-01`, { month: 'long', year: 'numeric' })}
      </h2>
      {content}
    </aside>
  )
}

/**
 * One day's meals. It is mounted afresh for each date (see `key` below), so
 * nothing carries over and late responses for another date are dropped.
 */
function DayView({ date, onChanged, onLateSave, onSavingChange }) {
  const request = useSessionRequest()
  const [foods, setFoods] = useState(null)
  const [day, setDay] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [editing, setEditing] = useState(null)
  // Raised by each "Edit", so that choosing it again refills the form.
  const [editCount, setEditCount] = useState(0)
  const mounted = useRef(true)
  const [deleting, setDeleting] = useState([])
  // While a save runs, nothing may replace the form: its result, or its error
  // and what was typed, would be lost.
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let ignore = false
    Promise.all([request('/meals/foods'), request(`/meals?date=${date}`)])
      .then(([loadedFoods, loadedDay]) => {
        if (ignore) return
        setFoods(loadedFoods)
        setDay(loadedDay)
      })
      .catch((error) => {
        if (!ignore) setLoadError(error.message)
      })
    return () => {
      ignore = true
    }
  }, [date, request])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  function startEdit(meal) {
    setEditing(meal)
    setEditCount((current) => current + 1)
  }

  // A save can finish after the user has left this day. If they have come back,
  // the day shown may have loaded before the change was stored.
  function noteChange() {
    onChanged()
    if (!mounted.current) onLateSave(date)
  }

  // A slow response must not end the editing of a different entry.
  function endEdit(mealId) {
    setEditing((current) => (current?.id === mealId ? null : current))
  }

  async function reload() {
    try {
      const loaded = await request(`/meals?date=${date}`)
      if (loaded) {
        setDay(loaded)
        onChanged()
      }
    } catch (error) {
      setLoadError(error.message)
    }
  }

  // A typed food is now in the user's list.
  async function reloadFoods() {
    try {
      const loaded = await request('/meals/foods')
      if (loaded) setFoods(loaded)
    } catch {
      // The meal was saved. The list catches up the next time a day loads.
    }
  }

  // A food picked from the search joins the list at once, so that it can be selected.
  function handleFoodAdded(food) {
    setFoods((current) => [...current.filter((item) => item.id !== food.id), food])
  }

  function handleSavingChange(busy) {
    setSaving(busy)
    onSavingChange(busy)
    if (busy) setActionError('')
  }

  function handleSaved(saved, editedId, typedFood) {
    setDay(saved)
    noteChange()
    if (editedId) endEdit(editedId)
    if (typedFood) reloadFoods()
  }

  function handleMissing(mealId, message) {
    endEdit(mealId)
    setActionError(`Could not update the meal: ${message}`)
    reload()
  }

  async function handleDelete(mealId) {
    setActionError('')
    setDeleting((current) => [...current, mealId])
    try {
      const saved = await request(`/meals/${mealId}`, { method: 'DELETE' })
      if (saved) {
        setDay(saved)
        noteChange()
        endEdit(mealId)
      }
    } catch (error) {
      setActionError(`Could not delete the meal: ${error.message}`)
      if (error.status === 404) {
        endEdit(mealId)
        await reload()
      }
    } finally {
      setDeleting((current) => current.filter((id) => id !== mealId))
    }
  }

  if (loadError) {
    return (
      <p className="error" role="alert">
        Could not load your meals: {loadError}
      </p>
    )
  }

  // A null result means the session ended, and the login page is on its way.
  if (!foods || !day) return <p>Loading…</p>

  return (
    <>
      <Summary day={day} />

      <section className="card">
        {actionError && (
          <p className="error" role="alert">
            {actionError}
          </p>
        )}
        <MealList
          meals={day.meals}
          deleting={deleting}
          saving={saving}
          editingId={editing?.id}
          onEdit={startEdit}
          onDelete={handleDelete}
        />
      </section>

      <section className="card">
        <MealForm
          key={editing ? `edit-${editCount}` : 'add'}
          date={date}
          foods={foods}
          meal={editing}
          blocked={deleting.includes(editing?.id)}
          onSavingChange={handleSavingChange}
          onSaved={handleSaved}
          onMissing={handleMissing}
          onCancel={() => setEditing(null)}
          onFoodAdded={handleFoodAdded}
        />
      </section>
    </>
  )
}

export default function Calories() {
  const today = toDateString(new Date())
  const [date, setDate] = useState(today)
  const error = dateError(date, today)
  // Raised after each change to the meals, to refresh the month list.
  const [version, setVersion] = useState(0)
  const month = date.slice(0, 7)
  // Leaving the day during a save would hide a failure, so the date is held.
  const [saving, setSaving] = useState(false)
  // By date. A raised count loads that day afresh.
  const [lateSaves, setLateSaves] = useState({})

  function handleLateSave(day) {
    setLateSaves((current) => ({ ...current, [day]: (current[day] ?? 0) + 1 }))
  }

  return (
    <div className="tracker">
      <div>
        <section className="card">
          <h1>Calorie tracker</h1>
          <DayPicker
            date={date}
            today={today}
            error={error}
            disabled={saving}
            onChange={setDate}
          />
        </section>

        {!error && (
          <DayView
            key={`${date}:${lateSaves[date] ?? 0}`}
            date={date}
            onChanged={() => setVersion((current) => current + 1)}
            onLateSave={handleLateSave}
            onSavingChange={setSaving}
          />
        )}
      </div>

      {!error && <MonthList key={month} month={month} version={version} />}
    </div>
  )
}
