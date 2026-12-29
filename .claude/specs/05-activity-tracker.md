# Spec: Activity Tracker

## Overview
Gives a logged-in user a page for recording how active they are. For each day the
user enters a step count and logs workouts, each with a type and a duration in
minutes, and the calories it burnt, either entered or estimated. The app totals
the workout minutes and calories burnt, and compares them and the steps with
the daily step and workout targets from the profile. The page opens on today,
earlier days can be viewed and changed, workouts can be edited or deleted, and a
column on the right lists the month's activity. This is roadmap step 5, the last
step; it puts the step and workout targets from step 3 to use, as the calorie
tracker (step 4) does for the calorie target.

## Depends on
- Step 1, basic architecture
- Step 2, signup / login / logout
- Step 3, profile (for the daily targets; activity can be logged without them)
- Step 4, calorie tracker (the page follows its layout and reuses its date rules)

## Routes

### API
- `GET /api/activity?date=YYYY-MM-DD`: one day's steps, workouts and totals
  (logged-in)
  - `200` with a day response, also for a day with nothing logged
  - `422` with a list `detail` for a missing or invalid date, with `loc` ending in
    `date`
- `GET /api/activity/month?date=YYYY-MM-DD`: the activity in the calendar month of
  that date (logged-in)
  - `200` with `{days: [{date, steps, workouts, total_workout_minutes,
    total_calories_burnt}]}`; only
    days with steps or workouts, newest first, and `workouts` as in the day
    response
  - `422` as for the day
- `PUT /api/activity/steps`: set a day's step count, replacing any earlier one
  (logged-in)
  - Body: `date`, `steps`
  - `200` with the day response for that date
  - `422` with a list `detail` for invalid fields, with `loc` ending in the field
    name
- `POST /api/activity/workouts`: add a workout (logged-in)
  - Body: `date`, `workout_type`, `minutes`, optional `calories_burnt`
  - `201` with the day response for that date
  - `422` as for steps
- `PUT /api/activity/workouts/{workout_id}`: change a workout (logged-in)
  - Body: `workout_type`, `minutes`, optional `calories_burnt`; a workout stays
    on its day
  - `200` with the day response for the workout's date
  - `404` with `detail` "Workout not found" if it does not exist or belongs to
    another user
  - `422` as for steps
- `DELETE /api/activity/workouts/{workout_id}`: remove a workout (logged-in)
  - `200` with the day response for the deleted workout's date
  - `404` as for `PUT`

Activity search (added after step 5):
- `GET /api/activity/types/search?q=` (2 to 100 characters): up to 15 activities
  as `{id, name, calories_per_hour}`; `calories_per_hour` is `MET × weight in kg`,
  or `null` without a profile (logged-in)
- `workout_type` may be a basic type below or the `id` of a searchable activity.
- Each workout in a response also has `name`. The day response also has
  `activities`, the `{id, name}` of every searched activity the user has logged on
  any day, by name; `calories_per_hour` has keys for these and the basic types.

All endpoints return `401` without a valid session and only ever read or change the
current user's activity. No request accepts a user id.

Day response:

```json
{
  "date": "2026-12-07",
  "steps": 6000,
  "workouts": [
    {
      "id": 1,
      "workout_type": "walking",
      "minutes": 30,
      "calories_burnt": 140,
      "calories_estimated": true
    }
  ],
  "total_workout_minutes": 30,
  "total_calories_burnt": 140,
  "calories_per_hour": { "walking": 280.0, "running": 784.0 },
  "target_steps": 10000,
  "target_workout_minutes": 45,
  "target_calories_burnt": 590,
  "remaining_calories_burnt": 340,
  "remaining_steps": 4000,
  "remaining_workout_minutes": 15
}
```

`steps` is 0 when none are saved. `workouts` is ordered oldest first, and editing
one does not move it. The two targets and the two remaining values are `null` when
there is no profile or no saved goal. A remaining value is zero or negative once
the target is reached.

### Pages
- `/activity`: activity tracker (logged-in)

## Database changes
Two new tables, both added by migration `0005` (checked against
`backend/app/models/` and migrations `0001` to `0004`; nothing stores steps or
workouts yet).

`daily_steps`:

| Column    | Type    | Constraints                                      |
| --------- | ------- | ------------------------------------------------ |
| `id`      | integer | primary key                                      |
| `user_id` | integer | not null, foreign key `users.id`, cascade delete |
| `done_on` | date    | not null; the user's calendar date               |
| `steps`   | integer | not null                                         |

`user_id` and `done_on` are unique together.

`workouts`:

| Column         | Type       | Constraints                                      |
| -------------- | ---------- | ------------------------------------------------ |
| `id`           | integer    | primary key                                      |
| `user_id`      | integer    | not null, foreign key `users.id`, cascade delete |
| `done_on`      | date       | not null; the user's calendar date               |
| `workout_type` | string(10) | not null                                         |
| `minutes`      | integer    | not null                                         |
| `created_at`   | datetime   | not null, set by the database                    |
| `calories_burnt` | integer  | nullable; added by migration `0006`              |
| `calories_estimated` | boolean | not null, default true; added by migration `0006` |

Add one index on (`user_id`, `done_on`). Totals and remaining values are
calculated on each request and not stored.

Migration `0008` widens `workouts.workout_type` to string(50).

## Behavior

### Activity search
- The list is `backend/app/data/activities.json` (`[id, name, MET, other names]`):
  gym, cardio, yoga, swimming, sport and dance activities, with MET values from
  the Compendium of Physical Activities. Single weight exercises share the value
  of their group. Only the activities matching the most searched words are
  returned, exact and leading name matches first.
- The workout form has "Search activities" with a "Search" button above
  "Workout". Each match reads "<name> (about <n> kcal per hour)", or just the name
  without a profile. Choosing one adds it to "Workout" and selects it; minutes
  and calories then work as for a basic type.
- A logged activity stays in "Workout" on every day. One that was picked but not
  logged is dropped on changing the date.
- No match shows "No activities found. Choose \"Other\" and enter the calories."

### Input rules
| Field          | Rule                                  | Message |
| -------------- | ------------------------------------- | ------- |
| `date`         | `YYYY-MM-DD`, from 2000-01-01 to today | "Choose a date from 1 January 2000 to today" |
| `steps`        | whole number, 0 to 100000             | "Enter steps from 0 to 100000" |
| `workout_type` | a value from the list below           | "Select a workout" |
| `minutes`      | whole number, 1 to 600                | "Enter minutes from 1 to 600" |
| `calories_burnt` | empty, or a whole number, 1 to 5000 | "Enter calories burnt from 1 to 5000, or leave it empty" |

Workout types, as value and label: `walking` "Walking", `running` "Running",
`cycling` "Cycling", `swimming` "Swimming", `strength` "Strength training", `yoga`
"Yoga", `sports` "Sports", `other` "Other".

- The date rules are those of the calorie tracker: "today" is the browser's local
  date, and the server accepts up to one day after the current UTC date.
- Saving 0 steps removes the day's stored step count.
- Steps and workouts are independent: logging a walking workout does not add
  steps.

### Calculations (backend only)
- **Total workout minutes:** the sum of the day's workouts; 0 if there are none.
- **Targets:** `targets.steps` and `targets.workout_minutes` from the profile
  service. Past days are compared with the current targets.
- **Remaining:** `target − steps` and `target − total workout minutes`.
- **Calories to burn:** `target_calories_burnt` is `targets.calories_to_burn` from
  the profile; `remaining_calories_burnt` is that minus `all_calories_burnt`, and
  may be negative. Both are `null` without targets.

### Calories burnt
- An entered value is stored as it is.
- Without one, the estimate is `MET × weight in kg × minutes / 60`, rounded to
  the nearest whole number, halves up, using the profile weight at the time of
  saving. A goal is not needed. Without a profile the value is `null`.
- MET values: walking 3.5, running 9.8, cycling 7.5, swimming 6.0, strength 5.0,
  yoga 2.5, sports 7.0, other 4.0.
- Every edit without an entered value estimates again. A later change of profile
  weight does not alter saved workouts. Workouts saved before this was added have
  no value until edited.
- `total_calories_burnt` sums the workouts that have a value, and the calorie page
  is not affected.
- Steps burn `steps × 0.0005 × weight in kg` kcal (350 for 10,000 steps at 70 kg),
  rounded, in `steps_calories_burnt`; `null` without a profile weight. It is not
  stored, so it follows the current weight. `all_calories_burnt` is workouts plus
  steps. The month days carry the same three fields.
- The day response has `calories_per_step` (`0.0005 × weight in kg`, or `null`
  without a profile) for the steps preview. Under the "Steps" input the page shows
  "Calories burnt by steps: about <n> kcal", calculated as you type with the same
  rounding as the backend (0 while the input is not a valid number), or a link to
  the profile without a weight.
- The summary shows "Calories burnt from steps: about <n> kcal" (or a profile
  link), "Calories burnt from workouts: <n> kcal" and "Total calories burnt: <n>
  kcal". Each month day's heading shows its total.
- The day response has `calories_per_hour`, `MET × weight in kg` for every type
  (the example above is shortened), or `null` without a profile.
- The workout forms have "Calories burnt (kcal)". It fills in as soon as a
  workout and valid minutes are chosen, and follows later changes to either. The
  page calculates this preview with the same formula as the server; it is the one
  calculation the page repeats.
- Typing in the field replaces the figure with the user's own, which then stays
  when the workout or minutes change. Leaving the field empty restores the
  calculated figure.
- The page sends `calories_burnt` only for the user's own figure.
- The note under the field reads "Calculated from your profile weight. Type a
  number to use your own.", or with an own figure "Using your figure. Clear it to
  calculate automatically.", or without a profile "Set up your profile to have
  calories calculated." linking to `/profile`.
- The edit form shows a saved own figure; a saved estimate is calculated again.
- A workout with a value reads "<label>, <minutes> min, <n> kcal", with "about "
  before the number if it is an estimate. This applies to the workout and month
  lists. Month day headings end ", <n> kcal".

### Activity page
- Heading "Activity tracker".
- **Day picker:** the same as on the calorie page: "Date", "Previous day" and
  "Next day", with the same limits and invalid-date message. An invalid date sends
  no request and hides everything below the picker, and the month list.
- While a day loads, "Loading…" shows. A response for a date that is no longer
  selected is ignored.
- A load failure other than `401` shows "Could not load your activity: <message>"
  with no summary, list or forms. Choosing another day tries again.
- **Summary:** "Steps: <n>" and "Workout time: <n> min". With targets, also
  "Step target: <n>" followed by "<n> steps to go" or "Step target reached", and
  "Workout target: <n> min" followed by "<n> min to go" or "Workout target
  reached", and "Calories to burn: <n> kcal" followed by "<n> kcal to go" or
  "Calorie burn target reached". Without targets: "Set a goal weight on your profile to see your daily
  activity targets.", linking to `/profile`.
- **Steps form:** field "Steps", filled with the day's saved count, or empty if it
  is 0. Button "Save steps".
- **Workout list:** headed "Workouts". Each reads "<label>, <minutes> min" with
  "Edit" and "Delete" buttons, whose accessible names are "Edit <label>
  workout" and "Delete <label> workout". With none: "No workouts logged for this
  day."
- **Add form:** headed "Add a workout", with "Workout" (a select with "Select…"
  and the types) and "Minutes". Button "Add workout". Both fields reset after a
  successful add.
- **Edit form:** "Edit" turns the add form into one headed "Edit workout", filled
  with the entry's values, with focus on "Workout" and buttons "Save changes" and
  "Cancel". A successful save, or "Cancel" (which sends no request), returns to an
  empty add form. Choosing "Edit" again, on the same or another entry, refills it.
  Deleting the edited entry or changing the date ends the edit.
- **Delete:** no confirmation step; the day updates from the response. A failure
  shows "Could not delete the workout: <message>"; after a `404` the day is also
  reloaded.
- A `404` on saving an edit ends the edit, reloads the day and shows "Could not
  update the workout: Workout not found" above the list.
- Saving shows "Saving…" on the button that was used. Other save failures show a
  message above that form's button and keep what was typed.
- **One change at a time:** while a save or delete is running, the date field, the
  day buttons and every save, edit, delete and cancel button are disabled. Each
  response replaces the whole day, so this stops an older one overwriting a newer
  one.
- Saving a workout keeps anything typed but not yet saved in the steps field.
- Every change updates the summary and the month list without a reload.
- **Month list:** to the right of the page (below it on narrow screens), headed
  "Activity in <month> <year>" for the selected date's month. Days newest first,
  each headed "<day> <short month>: <n> steps, <n> min", with its workouts as
  "<label>, <minutes> min". An empty month shows "No activity logged this month."
  A load failure shows "Could not load this month's activity: <message>".
- A `401` from any call on this page logs the user out in the app, which sends
  them to `/login`.

### Navigation
- When logged in, the header shows an "Activity" link between "Calories" and
  "Profile".
- The home page has a "Log your activity" link to `/activity`, and the "coming
  next" text is removed.
- Logging out from `/activity` opens `/login`, and the next login goes to `/`.

## Files to change
- `backend/app/main.py`: register the activity router
- `backend/app/models/__init__.py`: import the new models
- `backend/app/schemas/validators.py`: take over the date check from
  `schemas/meal.py`, so both trackers share it
- `backend/app/schemas/meal.py`: use the shared date check
- `frontend/src/App.jsx`: add `/activity` under `ProtectedRoute`
- `frontend/src/components/Layout.jsx`: "Activity" link
- `frontend/src/pages/Home.jsx`: link to the tracker and remove the "coming next"
  text
- `frontend/src/pages/__tests__/Home.test.jsx`: two tests expect the "coming next"
  text
- `frontend/src/pages/Calories.jsx`: use the shared day picker and date formatting,
  with no change in behavior
- `frontend/src/utils/dates.js`: take over `formatDate` from `Calories.jsx`
- `frontend/src/utils/validation.js`: steps and workout checks
- `frontend/src/styles/global.css`: share the two-column and list styles with the
  activity page
- `README.md`: endpoints, and the roadmap once the step is done
- `CLAUDE.md`: the roadmap once the step is done

## Files to create
- `backend/app/models/activity.py`: `DailySteps` and `Workout`
- `backend/migrations/versions/0005_<slug>.py` (generated by Alembic with
  `--rev-id 0005`)
- `backend/app/schemas/activity.py`
- `backend/app/services/activity.py`: storage and calculations
- `backend/app/routers/activity.py`
- `frontend/src/components/DayPicker.jsx`
- `frontend/src/pages/Activity.jsx`

## New dependencies
No new dependencies.

## Rules for implementation
- Parameterised queries only (SQLAlchemy with bound parameters)
- Passwords hashed with scrypt, using `backend/app/core/security.py`
- Use CSS variables — never hardcode hex values. Define any new colour in `:root`
- Write tests for frontend code only (Jest, via `/test-feature`); do not add
  Python tests
- Build forms with `FormField` and `useForm`
- Validate input on the page before sending it (add the checks to
  `frontend/src/utils/validation.js`), show the message under the field, and keep
  the matching check on the backend
- Every password field has the show/hide eye button (`type="password"` on
  `FormField` provides it); this feature adds none
- Editing a field clears its error and the message above the button
- Form field names equal the API field names. `date` belongs to the day picker,
  so a `422` for it shows above the form's button
- Use `type="text"` with `inputMode="numeric"` for number fields, so that the
  app's own messages appear; send them as numbers
- Protect every activity endpoint with `Depends(get_current_user)`, and filter all
  queries by the current user, including edit and delete
- Calculations live in the service; the router only handles HTTP, and the service
  raises its own exceptions
- The frontend displays totals and remaining values and does not recalculate them
- All frontend requests go through `useSessionRequest` and `api/client.js`

## Out of scope
Adding calories burnt back to the calorie tracker's remaining calories, calories
burnt by steps, custom
workout names typed by the user, distance, sets and repetitions, intensity, moving a
workout to another date, step import from phones or wearables, history charts,
weekly summaries, streaks and target history.

## Definition of done

### Frontend
- [ ] A logged-out visitor to `/activity` sees the login page and returns to
      `/activity` after logging in.
- [ ] The header shows an "Activity" link only when logged in; the home page links
      to the tracker and has no "coming next" text.
- [ ] The page opens on today's local date and requests that date.
- [ ] "Loading…" shows while the day loads.
- [ ] An empty day shows "Steps: 0", "Workout time: 0 min", an empty "Steps" field
      and "No workouts logged for this day."
- [ ] With targets, the page shows each target and either the amount to go or that
      it is reached; without them, it shows the profile message and link.
- [ ] "Previous day", "Next day" and the date field load the chosen day, and
      "Next day" is disabled on today.
- [ ] An empty or future date shows the date message and sends no request.
- [ ] A slow response for a previously selected date does not replace the current
      day.
- [ ] A failed load other than `401` shows "Could not load your activity" and no
      forms.
- [ ] Saving steps sends `date` and `steps` as a number and updates the summary.
- [ ] Adding a workout sends `date`, `workout_type` and `minutes`, updates the list
      and total, and resets the form.
- [ ] Adding on an earlier day sends that date.
- [ ] Each invalid or empty field shows its message and sends no request.
- [ ] A `422` response shows the message under the matching field.
- [ ] A server error or network failure while saving shows a message and keeps
      what was typed.
- [ ] While a change is running, its button reads "Saving…" (for a save) and the
      date controls and other action buttons are disabled.
- [ ] Editing a field clears its error and the message above that form's button.
- [ ] "Edit <label> workout" fills the form; "Save changes" sends `PUT` without
      `date` and returns to an empty add form.
- [ ] "Cancel" returns to the add form without sending a request.
- [ ] A `404` on saving an edit reloads the day and shows "Could not update the
      workout".
- [ ] "Delete <label> workout" removes the entry and updates the total.
- [ ] A failed delete shows "Could not delete the workout", and a `404` reloads
      the day.
- [ ] Saving a workout keeps an unsaved value in the "Steps" field.
- [ ] The month list shows the selected date's month with day totals and updates
      after each change.
- [ ] An empty month and a failed month load show their messages.
- [ ] A `401` from any call sends the user to the login page.
- [ ] After logging out from `/activity`, the next login opens the home page.
- [ ] The calorie page behaves as before, and its tests pass.
- [ ] The summary, workout list and month list show calories burnt, with "about"
      for estimates and nothing for a workout without a value.
- [ ] Choosing a workout and minutes fills the calorie field before saving, and
      changing either updates it.
- [ ] An own value stays when the workout or minutes change, and is sent as a
      number; a calculated or empty value is not sent.
- [ ] Clearing the field and leaving it restores the calculated figure.
- [ ] Without a profile the field is empty and the note links to the profile.
- [ ] An invalid calorie value shows its message and sends no request.
- [ ] Editing shows a saved own value, and recalculates a saved estimate.

### Backend
- [ ] `alembic upgrade head` creates `daily_steps` and `workouts`, and
      `alembic check` passes.
- [ ] All six endpoints return `401` without a session.
- [ ] Saving steps twice for a day keeps one row with the latest value; saving 0
      removes it.
- [ ] A day's total is the sum of its workouts and excludes other days.
- [ ] With the step 3 example profile and goal, 6000 steps and 30 minutes give
      4000 and 15 remaining; without a profile or goal the target and remaining
      values are `null`.
- [ ] Invalid fields and dates out of range return `422` on that field.
- [ ] The month endpoint returns only that month's days, newest first, including
      days with only steps or only workouts.
- [ ] One user cannot see, edit or delete another user's activity.
- [ ] At 80 kg, 30 minutes of walking is estimated as 140 kcal; an entered value
      is kept; without a profile the value is `null`.
- [ ] Existing tests still pass.
