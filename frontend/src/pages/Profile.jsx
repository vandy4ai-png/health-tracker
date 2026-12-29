import { useEffect, useState } from 'react'
import { apiRequest } from '../api/client.js'
import FormField from '../components/FormField.jsx'
import SubmitArea from '../components/SubmitArea.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useForm } from '../hooks/useForm.js'
import { useSessionRequest } from '../hooks/useSessionRequest.js'
import { goalError, profileErrors } from '../utils/validation.js'

const HEIGHT_UNITS = [
  ['cm', 'Centimetres (cm)'],
  ['in', 'Inches (in)'],
]
const WEIGHT_UNITS = [
  ['kg', 'Kilograms (kg)'],
  ['lb', 'Pounds (lb)'],
]
const GENDERS = [
  ['', 'Select…'],
  ['female', 'Female'],
  ['male', 'Male'],
  ['other', 'Other'],
]

/** Sends a change to the profile. Returns null if the session has ended. */
function useSaveProfile() {
  const request = useSessionRequest()

  return (path, body) => request(path, { method: 'PUT', body })
}

function DetailsForm({ profile, onSaved }) {
  const save = useSaveProfile()
  const initial = {
    height_unit: profile?.height_unit ?? 'cm',
    height: String(profile?.height ?? ''),
    weight_unit: profile?.weight_unit ?? 'kg',
    weight: String(profile?.weight ?? ''),
    age: String(profile?.age ?? ''),
    gender: profile?.gender ?? '',
  }
  const form = useForm(
    initial,
    async (values) => {
      const errors = profileErrors(values)
      if (Object.keys(errors).length > 0) {
        form.setErrors(errors)
        return
      }
      const saved = await save('/profile', {
        ...values,
        height: Number(values.height),
        weight: Number(values.weight),
        age: Number(values.age),
      })
      if (saved) onSaved(saved)
    },
    { height_unit: ['height'], weight_unit: ['weight'] },
  )

  return (
    <form onSubmit={form.handleSubmit} noValidate>
      <FormField label="Height unit" options={HEIGHT_UNITS} {...form.field('height_unit')} />
      <FormField
        label={`Height (${form.values.height_unit})`}
        type="text"
        inputMode="decimal"
        {...form.field('height')}
      />
      <FormField label="Weight unit" options={WEIGHT_UNITS} {...form.field('weight_unit')} />
      <FormField
        label={`Weight (${form.values.weight_unit})`}
        type="text"
        inputMode="decimal"
        {...form.field('weight')}
      />
      <FormField label="Age" type="text" inputMode="numeric" {...form.field('age')} />
      <FormField label="Gender" options={GENDERS} {...form.field('gender')} />
      <SubmitArea form={form} label="Save details" />
    </form>
  )
}

function GoalForm({ profile, onSaved }) {
  const save = useSaveProfile()
  const unit = profile.weight_unit
  const form = useForm(
    { goal_weight: String(profile.goal_weight ?? profile.suggested_weight) },
    async ({ goal_weight }) => {
      const error = goalError(goal_weight, unit, profile.min_goal_weight)
      if (error) {
        form.setErrors({ goal_weight: error })
        return
      }
      const saved = await save('/profile/goal', {
        goal_weight: Number(goal_weight),
        weight_unit: unit,
      })
      if (saved) onSaved(saved)
    },
  )

  return (
    <form onSubmit={form.handleSubmit} noValidate>
      <FormField
        label={`Goal weight (${unit})`}
        type="text"
        inputMode="decimal"
        {...form.field('goal_weight')}
      />
      <SubmitArea form={form} label="Set goal" />
    </form>
  )
}

function Targets({ targets }) {
  if (!targets) return <p>Set a goal weight to see your daily targets.</p>

  return (
    <dl>
      <dt>Calories</dt>
      <dd>{targets.calories} kcal</dd>
      <dt>Steps</dt>
      <dd>{targets.steps} steps</dd>
      <dt>Workout</dt>
      <dd>{targets.workout_minutes} minutes</dd>
      <dt>Calories to burn</dt>
      <dd>{targets.calories_to_burn} kcal</dd>
    </dl>
  )
}

export default function Profile() {
  const { expireSession } = useAuth()
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [profile, setProfile] = useState(null)
  const [goalCleared, setGoalCleared] = useState(false)
  // Changing it remounts the goal form, which refills its field.
  const [detailsVersion, setDetailsVersion] = useState(0)

  useEffect(() => {
    let ignore = false
    apiRequest('/profile')
      .then((loaded) => {
        if (!ignore) setProfile(loaded)
      })
      .catch((error) => {
        if (ignore) return
        if (error.status === 401) expireSession()
        // 404 means nothing has been saved yet.
        else if (error.status !== 404) setLoadError(error.message)
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [expireSession])

  function handleDetailsSaved(saved) {
    setGoalCleared(profile?.goal_weight != null && saved.goal_weight === null)
    setProfile(saved)
    setDetailsVersion((current) => current + 1)
  }

  function handleGoalSaved(saved) {
    setGoalCleared(false)
    setProfile(saved)
  }

  if (loading) return <p>Loading…</p>

  if (loadError) {
    return (
      <section className="card">
        <h1>Your profile</h1>
        <p className="error" role="alert">
          Could not load your profile: {loadError}
        </p>
      </section>
    )
  }

  return (
    <>
      <section className="card">
        <h1>Your profile</h1>
        <DetailsForm profile={profile} onSaved={handleDetailsSaved} />
      </section>

      {profile && (
        <>
          <section className="card">
            <h2>Results</h2>
            <dl>
              <dt>BMI</dt>
              <dd>
                {profile.bmi} ({profile.bmi_category})
              </dd>
            </dl>
            <p>
              Suggested target weight: {profile.suggested_weight} {profile.weight_unit}
            </p>
            <p className="note">These are general estimates and not medical advice.</p>
            {goalCleared && (
              <p role="status">Your goal was cleared because it is too low for your new details.</p>
            )}
            <GoalForm key={detailsVersion} profile={profile} onSaved={handleGoalSaved} />
          </section>

          <section className="card">
            <h2>Daily targets</h2>
            <Targets targets={profile.targets} />
          </section>
        </>
      )}
    </>
  )
}
