# Spec: Profile

## Overview
Gives a logged-in user a profile page for their height, weight, age and gender.
Height can be entered in centimetres or inches, and weight in kilograms or pounds.
From these the app shows their BMI and suggests a target weight, which they can
accept or change and save as their goal. Once a goal is saved, the page shows a
daily calorie target and daily step and workout targets. This is roadmap step 3;
the calorie tracker (step 4) and activity tracker (step 5) will compare what the
user logs with these targets.

## Depends on
- Step 1, basic architecture
- Step 2, signup / login / logout

## Routes

### API
- `GET /api/profile`: the user's profile with calculated values (logged-in)
  - `200` with a profile response
  - `404` with `detail` "Profile not set up" if nothing has been saved
- `PUT /api/profile`: create or update the profile details (logged-in)
  - Body: `height`, `height_unit`, `weight`, `weight_unit`, `age`, `gender`
  - `200` with a profile response
  - `422` with a list `detail` for invalid fields
- `PUT /api/profile/goal`: save or replace the goal weight (logged-in)
  - Body: `goal_weight`, `weight_unit` (the unit `goal_weight` is in)
  - `200` with a profile response
  - `404` with `detail` "Profile not set up" if there is no profile
  - `422` with a list `detail` for an invalid value, including one below the
    minimum for the user's height, with `loc` ending in `goal_weight`

All three return `401` without a valid session and only ever read or change the
current user's profile. No request accepts a user id.

Profile response:

```json
{
  "height": 170,
  "height_unit": "cm",
  "height_cm": 170,
  "weight": 80,
  "weight_unit": "kg",
  "age": 30,
  "gender": "female",
  "bmi": 27.7,
  "bmi_category": "Overweight",
  "suggested_weight": 63.6,
  "min_goal_weight": 53.5,
  "goal_weight": 63.6,
  "targets": {
    "direction": "lose",
    "calories": 1360,
    "steps": 10000,
    "workout_minutes": 45,
    "calories_to_burn": 590
  }
}
```

`height` is in `height_unit`; `weight`, `suggested_weight`, `min_goal_weight` and
`goal_weight` are in `weight_unit`. All are rounded to one decimal. `height_cm` is
always in centimetres. `goal_weight` and `targets` are `null` until a goal is
saved.

### Pages
- `/profile`: profile page (logged-in)

## Database changes
New table `profiles`, added by migration `0002` (checked against
`backend/app/models/` and migration `0001`; nothing stores these values yet):

| Column           | Type       | Constraints                                        |
| ---------------- | ---------- | -------------------------------------------------- |
| `id`             | integer    | primary key                                        |
| `user_id`        | integer    | not null, unique, foreign key `users.id`, cascade delete |
| `height_cm`      | float      | not null                                           |
| `height_unit`    | string(2)  | not null, `cm` or `in`                             |
| `weight_kg`      | float      | not null                                           |
| `weight_unit`    | string(2)  | not null, `kg` or `lb`                             |
| `age`            | integer    | not null                                           |
| `gender`         | string(10) | not null                                           |
| `goal_weight_kg` | float      | nullable                                           |
| `updated_at`     | datetime   | not null, set by the database, refreshed on update |

BMI, the suggestion and the targets are calculated on each request and not
stored.

## Behavior

### Input rules
| Field            | Rule                                  | Message                                |
| ---------------- | ------------------------------------- | -------------------------------------- |
| `height_unit`    | `cm` or `in`                          | "Select a height unit"                 |
| `height` in `cm` | number, 100 to 250                    | "Enter a height from 100 to 250 cm"    |
| `height` in `in` | number, 39.4 to 98.4                  | "Enter a height from 39.4 to 98.4 inches" |
| `weight_unit`    | `kg` or `lb`                          | "Select a weight unit"                 |
| `weight` in `kg` | number, 30 to 300                     | "Enter a weight from 30 to 300 kg"     |
| `weight` in `lb` | number, 66.2 to 661.3                 | "Enter a weight from 66.2 to 661.3 lb" |
| `age`            | whole number, 18 to 100               | "Enter an age from 18 to 100"          |
| `gender`         | `female`, `male` or `other`           | "Select a gender"                      |
| `goal_weight` in `kg` | number, 30 to 300                | "Enter a goal weight from 30 to 300 kg" |
| `goal_weight` in `lb` | number, 66.2 to 661.3            | "Enter a goal weight from 66.2 to 661.3 lb" |
| `goal_weight`    | at least `min_goal_weight`            | "Goal weight must be at least <min> <unit> for your height" |

Ages under 18 are rejected because the adult BMI ranges do not apply to
children. Both height messages belong to the `height` field, including in a `422`
(`loc` ends in `height`). Likewise, weight messages belong to `weight` or
`goal_weight`.

Height in inches means total inches (for example 67), not feet and inches.

### Calculations (backend only)
- **Height:** inches are converted with `1 in = 2.54 cm`. `height_cm` is stored
  rounded to two decimals, and all other calculations use it.
- **Weight:** pounds are converted with `1 lb = 0.45359237 kg`. `weight_kg` and
  `goal_weight_kg` are stored rounded to two decimals, and BMI, direction and BMR
  use kilograms.
- **BMI:** `weight_kg / (height_cm / 100)²`, rounded to one decimal.
- **Category**, from the rounded BMI: below 18.5 "Underweight"; 18.5 to 24.9
  "Healthy weight"; 25 to 29.9 "Overweight"; 30 or more "Obese".
- **Minimum goal weight:** the weight at BMI 18.5, converted to the user's weight
  unit and rounded up to one decimal, and never below the lower limit for that unit
  (30 kg or 66.2 lb).
- **Suggested target weight:** for "Healthy weight", the current weight; otherwise
  the weight at BMI 22. It is given in the user's unit, rounded to one decimal, and
  is never below the minimum goal weight.
- **Direction:** "lose" if the goal is more than 0.5 kg below the current weight,
  "gain" if more than 0.5 kg above it, otherwise "maintain".
- **BMR** (Mifflin-St Jeor): `10 × weight + 6.25 × height − 5 × age + s`, where
  `s` is 5 for male, −161 for female and −78 for other.
- **Calories:** maintenance is `BMR × 1.2` (little exercise assumed). "lose"
  subtracts 500, "gain" adds 300. The result is at least 1500 for male and 1200
  otherwise, then rounded to the nearest 10.
- **Steps and workout minutes per day:** lose 10000 and 45; maintain 8000 and 30;
  gain 7000 and 30.
- **Calories to burn per day:** `(steps × 0.0005 + workout minutes × 5.0 / 60) ×
  weight in kg`, rounded to the nearest 10. Steps use the rate in spec 05; the
  workout minutes count as moderate exercise (MET 5.0).

If new details put the saved goal below the weight at BMI 18.5 for the new height
(allowing 0.05 kg for rounding) or below 30 kg, the goal is cleared. Changing only
the weight unit keeps the goal and shows it in the new unit.

### Profile page
- Heading "Your profile". While the profile loads it shows "Loading…".
- A `404` is not an error: the details form is shown empty, with no results.
- Any other load failure shows "Could not load your profile: <message>" and no
  forms, so saved values cannot be overwritten by mistake.
- **Details form:** "Height unit" (a select with "Centimetres (cm)" and "Inches
  (in)"), "Height (cm)" or "Height (in)" to match the unit, "Weight unit" (a select
  with "Kilograms (kg)" and "Pounds (lb)"), "Weight (kg)" or "Weight (lb)", "Age"
  and "Gender" (a select with "Select…", "Female", "Male", "Other"), filled with
  any saved values. Each unit starts as the saved one, or centimetres and
  kilograms. Button
  "Save details", reading "Saving…" and disabled during the request.
- Changing the unit changes the height label and clears the height error. It does
  not convert what is typed. The two accepted ranges do not overlap, so a value
  left in the wrong unit is rejected.
- Changing the weight unit likewise changes the weight label, clears the weight
  error and keeps what is typed. The weight ranges do overlap, so the label is the
  user's guide.
- **Results** (once details are saved): BMI, category and "Suggested target
  weight: <n> <unit>" in the saved weight unit, with a note that these are general estimates and not medical
  advice.
- **Goal form:** field "Goal weight (kg)" or "Goal weight (lb)", following the
  saved weight unit (not an unsaved choice in the details form), filled with the saved goal, or the
  suggestion if there is none, so that saving unchanged accepts the suggestion.
  Button "Set goal", reading "Saving…" and disabled during the request.
- **Daily targets** (once a goal is saved): calories in kcal, steps, workout
  minutes and calories to burn in kcal. Before that: "Set a goal weight to see your daily targets."
- Saving either form updates results and targets without a reload. Saving details
  refills the goal field from the new response. If the goal was cleared, the page
  says "Your goal was cleared because it is too low for your new details."
- Values sent to the API are numbers, apart from `gender`, `height_unit` and
  `weight_unit`. The goal form sends the saved `weight_unit`.
- A `401` from any profile call logs the user out in the app, which sends them to
  `/login`.

### Navigation
- When logged in, the header shows a "Profile" link before "Log out".
- The home page links to the profile page, and its "coming next" text no longer
  mentions the profile.
- Logging out from `/profile` opens `/login`, and the next login goes to `/`, not
  back to `/profile`.

## Files to change
- `backend/app/main.py`: register the profile router
- `backend/app/models/__init__.py`: import `Profile`
- `frontend/src/App.jsx`: add `/profile` under `ProtectedRoute`
- `frontend/src/components/Layout.jsx`: "Profile" link; check the logout return
  path, now that there is a second protected page
- `frontend/src/components/RouteGuards.jsx`: only if that check shows `/profile`
  being remembered after logout
- `frontend/src/components/FormField.jsx`: support a select with options
- `frontend/src/context/AuthContext.jsx`: a way to clear the user after a `401`
- `frontend/src/pages/Home.jsx`: link to the profile and update the text
- `frontend/src/utils/validation.js`: profile checks
- `frontend/src/styles/global.css`: styles for the select and profile page
- `README.md`: endpoints, and the roadmap once the step is done
- `CLAUDE.md`: the roadmap once the step is done

## Files to create
- `backend/app/models/profile.py`
- `backend/app/schemas/profile.py`
- `backend/app/services/profile.py`: storage and all calculations
- `backend/app/routers/profile.py`
- `backend/migrations/versions/0002_<slug>.py` (generated by Alembic with
  `--rev-id 0002`)
- `frontend/src/pages/Profile.jsx`

## New dependencies
No new dependencies.

## Rules for implementation
- Parameterised queries only (SQLAlchemy with bound parameters)
- Passwords hashed with scrypt, using `backend/app/core/security.py`
- Use CSS variables — never hardcode hex values. Define any colour the new styles
  need in `:root`, including existing border and error colours if reused
- Write tests for frontend code only (Jest, via `/test-feature`); do not add
  Python tests
- Build forms with `FormField` and `useForm`
- Validate input on the page before sending it (add the checks to
  `frontend/src/utils/validation.js`), show the message under the field, and keep
  the matching check on the backend
- Every password field has the show/hide eye button (`type="password"` on
  `FormField` provides it); this feature adds none
- Editing a field clears its error and the message above the button
- Form field names equal the API field names
- Use `type="text"` with `inputMode` for number fields, so that the app's own
  messages appear
- `useForm` reads its initial values once: mount the forms after the profile has
  loaded, and remount the goal form when its starting value changes
- Protect every profile endpoint with `Depends(get_current_user)`
- Calculations live in the service; the router only handles HTTP, and the service
  raises its own exceptions
- The frontend displays calculated values and does not recalculate them
- All frontend requests go through `api/client.js`

## Out of scope
Meal logging, step and workout logging, weight history, activity level selection,
entering height as feet and inches, weight in stones, date of birth, editing name, email, mobile or password, and
targets for anyone under 18.

## Definition of done

### Frontend
- [ ] A logged-out visitor to `/profile` sees the login page and returns to
      `/profile` after logging in.
- [ ] The header shows a "Profile" link only when logged in, and the home page
      links to the profile.
- [ ] "Loading…" shows while the profile loads.
- [ ] A user with no profile sees an empty details form, no results and no error.
- [ ] A saved profile fills the details form and shows BMI, category, suggested
      weight and the not-medical-advice note.
- [ ] A failed load other than `404` or `401` shows "Could not load your profile"
      and no forms.
- [ ] The units start as centimetres and kilograms for a new profile and as the
      saved ones otherwise, with matching labels and values.
- [ ] Changing a unit changes its label, clears that field's error and keeps the
      typed value.
- [ ] Height and weight are checked against the ranges for their selected units.
- [ ] Valid details in inches and pounds are sent with those values and
      `height_unit` `in` and `weight_unit` `lb`.
- [ ] With pounds saved, the suggestion, goal label and goal value are in lb.
- [ ] Each invalid or empty details field shows its message and sends no request.
- [ ] Valid details are sent with `PUT /api/profile`, numbers as numbers, and the
      results appear without a reload.
- [ ] The goal field starts with the suggestion when there is no goal, and with
      the saved goal otherwise.
- [ ] Saving the goal sends `goal_weight` and `weight_unit` and shows the daily targets.
- [ ] Without a goal the page shows "Set a goal weight to see your daily
      targets."
- [ ] A goal below the minimum or outside the range for its unit shows its message under the
      field and sends no request.
- [ ] A `422` response shows the message under the matching field.
- [ ] A server error or network failure while saving shows a message and keeps
      what was typed.
- [ ] Both buttons read "Saving…" and are disabled during their requests.
- [ ] Editing a field clears its error and the message above that form's button.
- [ ] Saving new details refills the goal field, and a cleared goal shows the
      explanation and removes the targets.
- [ ] A `401` from loading or saving sends the user to the login page.
- [ ] After logging out from `/profile`, the next login opens the home page.

### Backend
- [ ] `alembic upgrade head` creates `profiles`, and `alembic check` passes.
- [ ] All three endpoints return `401` without a session.
- [ ] `GET /api/profile` returns `404` before details are saved.
- [ ] Saving details twice updates one row.
- [ ] Height 67 with unit `in` stores `height_cm` 170.18 and returns `height` 67
      and `height_unit` `in`.
- [ ] A height or weight outside the range for its unit returns `422` on that
      field.
- [ ] Height 170 cm, weight 176.4 lb, age 30, female stores `weight_kg` 80.01 and
      returns BMI 27.7, suggestion 140.2 and minimum 117.9, in pounds.
- [ ] Changing only the weight unit keeps the goal, converted to the new unit.
- [ ] Height 170 cm, weight 80 kg, age 30, female gives BMI 27.7, "Overweight",
      suggestion 63.6 and minimum 53.5; saving goal 63.6 gives 1360 calories,
      10000 steps and 45 workout minutes.
- [ ] Invalid fields and a goal below the minimum return `422`.
- [ ] One user cannot see or change another user's profile.
- [ ] Existing tests still pass.
