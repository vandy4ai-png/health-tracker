# Spec: Calorie Tracker

## Overview
Gives a logged-in user a page for recording what they eat. A meal entry is either
a food picked from a short built-in list with a number of servings, or a food the
user names and gives the calories for. The app totals the calories for a day and
compares the total with the daily calorie target from the profile. The page opens
on today, and earlier days can be viewed and changed. Saved entries can be edited
or deleted. A food the user types is added to that user's food list, and a column
on the right lists every entry of the month. This is roadmap step 4; it
puts the calorie target from step 3 to use, and the activity tracker (step 5)
comes after it.

## Depends on
- Step 1, basic architecture
- Step 2, signup / login / logout
- Step 3, profile (for the daily calorie target; meals can be logged without one)

## Routes

### API
- `GET /api/meals/foods`: the built-in foods, then the user's own by name
  (logged-in)
  - `200` with a list of `{id, name, serving, calories}`, where `calories` is per
    serving
- `GET /api/meals/month?date=YYYY-MM-DD`: every entry in the calendar month of
  that date (logged-in)
  - `200` with `{days: [{date, meals, total_calories}], total_calories}`; only
    days with entries, newest first, and `meals` as in the day response
  - `422` as for the day
- `GET /api/meals?date=YYYY-MM-DD`: one day's meals and totals (logged-in)
  - `200` with a day response, also for a day with no meals
  - `422` with a list `detail` for a missing or invalid date, with `loc` ending in
    `date`
- `POST /api/meals`: add a meal entry (logged-in)
  - Body from the list: `date`, `meal_type`, `food_id`, `quantity` (servings)
  - Body for another food: `date`, `meal_type`, `name`, `calories`
  - `201` with the day response for that date
  - `422` with a list `detail` for invalid fields, with `loc` ending in the field
    name
- `PUT /api/meals/{meal_id}`: change a meal entry (logged-in)
  - Body: as for `POST`, without `date`; an entry stays on its day
  - `200` with the day response for the entry's date
  - `404` with `detail` "Meal not found" if it does not exist or belongs to
    another user
  - `422` as for `POST`
- `DELETE /api/meals/{meal_id}`: remove a meal entry (logged-in)
  - `200` with the day response for the deleted entry's date
  - `404` with `detail` "Meal not found" if it does not exist or belongs to
    another user

Food search (added after step 4):
- `GET /api/meals/foods/search?q=` (2 to 100 characters): up to 15 matches from
  the downloaded food list as `{name, serving, calories}`, per serving (logged-in)
  - `503` with a text `detail` when the list cannot be read
- `POST /api/meals/foods` with `{name, serving, calories}`: keep a food in the
  user's list (logged-in)
  - `201` with `{id, name, serving, calories}`; the same name updates the food. A
    built-in name is kept too, as the user's own food with the values sent
  - `422` for a name over 100 characters, a serving over 50 or calories outside
    1 to 5000

All endpoints return `401` without a valid session and only ever read or change the
current user's meals. No request accepts a user id.

Day response:

```json
{
  "date": "2026-12-07",
  "meals": [
    {
      "id": 1,
      "meal_type": "breakfast",
      "food_id": "chapati",
      "name": "Chapati",
      "quantity": 2,
      "serving": "1 medium",
      "calories": 240
    },
    {
      "id": 2,
      "meal_type": "lunch",
      "food_id": null,
      "name": "Home-made soup",
      "quantity": null,
      "serving": null,
      "calories": 180
    }
  ],
  "total_calories": 420,
  "target_calories": 1360,
  "remaining_calories": 940
}
```

`meals` is ordered oldest first, and editing an entry does not move it. `target_calories` and `remaining_calories` are
`null` when there is no profile or no saved goal. `remaining_calories` is
negative when the total is over the target.

### Pages
- `/calories`: calorie tracker (logged-in)

Every `422` in the app, not only for meals, lists `type`, `loc` and `msg` and
does not echo the submitted value (set in `backend/app/main.py`).

## Database changes
New table `meals`, added by migration `0003` (checked against
`backend/app/models/` and migrations `0001` and `0002`; nothing stores meals
yet):

| Column      | Type        | Constraints                                          |
| ----------- | ----------- | ---------------------------------------------------- |
| `id`        | integer     | primary key                                          |
| `user_id`   | integer     | not null, foreign key `users.id`, cascade delete     |
| `eaten_on`  | date        | not null; the user's calendar date                   |
| `meal_type` | string(10)  | not null, `breakfast`, `lunch`, `dinner` or `snack`  |
| `food_id`   | string(50)  | nullable; list id, for a food from the list          |
| `name`      | string(100) | not null                                             |
| `quantity`  | float       | nullable; servings, for a food from the list         |
| `serving`   | string(50)  | nullable; serving description, for a food from the list |
| `calories`  | integer     | not null; total for the entry                        |
| `created_at` | datetime   | not null, set by the database                        |

Add one index on (`user_id`, `eaten_on`).

New table `user_foods`, added by migration `0004`: `id`, `user_id` (not null,
foreign key `users.id`, cascade delete), `name` (string 100), `name_key` (string
100, the casefolded name) and `calories` (integer, per serving). `user_id` and
`name_key` are unique together.

The built-in food list is a constant in the backend, not a table. An entry copies the
name, serving and calories at the time it is saved, so later changes to the list
do not alter past days until an entry is edited. Day totals are calculated on each request.

Migration `0007` adds `user_foods.serving` (string 50, not null, default
"1 serving").

## Behavior

### Food search
- The meal form has a "Search all foods" field with a "Search" button above
  "Food". Enter in the field searches and does not save the meal.
- Under 2 characters shows "Enter at least 2 letters to search" and sends no
  request. The button reads "Searching…" during the request.
- Each match is a button reading "<name> (<serving>, <calories> kcal)". Choosing
  one saves it to the user's list, selects it in "Food" and clears the matches;
  "Servings" and "Add meal" then work as for a listed food.
- No match shows "No foods found. Choose \"Other food\" to enter it yourself."
- A failure shows its message in the search area; the rest of the form still works.
- The list is `backend/app/data/foods.json`, written by
  `backend/scripts/import_foods.py` from the USDA FoodData Central FNDDS
  2021-2023 download. The serving is the first household measure (a cup or other
  whole drink instead of "1 fl oz"; else 100 g). Foods under 1 kcal or over 5000
  per serving are left out. Searching sends nothing outside the app.
- `backend/app/data/indian_foods.json` adds Indian dishes, kept by hand as
  `[name, serving, calories, other names]` with estimated calories. They are
  searched together with the USDA list. A USDA food with the same words in its
  name as an Indian dish is left out.
- Common spellings of Indian words (chapati, chapatti, chappatti; dal, daal; and
  so on) count as the same word.
- A searched word matches the start of a word in a name or its other names. Only the foods matching
  the most words are returned, ordered by: whole-word matches, then the exact name, then names whose
  part before the first comma is the query or its last word, then names starting
  with the query, then Indian dishes, then general entries (NFS), then plain forms (raw, boiled,
  cooked, plain), then shorter names.

### Built-in food list
Values are approximate. `id` is the name in lowercase kebab-case, without the
bracketed part (for example `white-rice`).

| Name                  | Serving             | kcal |
| --------------------- | ------------------- | ---- |
| Chapati               | 1 medium            | 120  |
| White rice (cooked)   | 1 cup               | 205  |
| Brown rice (cooked)   | 1 cup               | 215  |
| Whole wheat bread     | 1 slice             | 80   |
| White bread           | 1 slice             | 75   |
| Oatmeal (cooked)      | 1 cup               | 160  |
| Idli                  | 1 piece             | 60   |
| Plain dosa            | 1 medium            | 170  |
| Poha                  | 1 cup               | 250  |
| Dal (cooked)          | 1 cup               | 200  |
| Chickpeas (cooked)    | 1 cup               | 270  |
| Kidney beans (cooked) | 1 cup               | 225  |
| Mixed vegetable curry | 1 cup               | 180  |
| Paneer                | 100 g               | 295  |
| Plain yogurt          | 1 cup               | 150  |
| Whole milk            | 1 cup (250 ml)      | 150  |
| Boiled egg            | 1 large             | 78   |
| Chicken breast (cooked) | 100 g             | 165  |
| Fish (cooked)         | 100 g               | 150  |
| Apple                 | 1 medium            | 95   |
| Banana                | 1 medium            | 105  |
| Orange                | 1 medium            | 62   |
| Green salad           | 1 bowl              | 35   |
| Boiled potato         | 1 medium            | 130  |
| Almonds               | 10 pieces           | 70   |
| Peanut butter         | 1 tablespoon        | 95   |
| Tea with milk and sugar | 1 cup             | 60   |
| Black coffee          | 1 cup               | 2    |
| Samosa                | 1 piece             | 260  |
| Pizza                 | 1 slice             | 285  |

### The user's own foods
- Saving an "other food" entry adds its name and calories to the user's list,
  with the serving "1 serving" and the id `custom-<n>`. It is then chosen and
  recorded like a listed food. The entry just saved stays an "other food" entry.
- A name already in the user's list (ignoring case) updates that food. Past
  entries do not change. A name of a built-in food is not added.
- An edit adds or updates a food only if it changes the name or calories, or
  turns a listed entry into another food.
- Another user's food cannot be seen or used: its id gives `422` on `food_id`.

### Input rules
| Field       | Rule                                          | Message |
| ----------- | --------------------------------------------- | ------- |
| `date`      | `YYYY-MM-DD`, from 2000-01-01 to today        | "Choose a date from 1 January 2000 to today" |
| `meal_type` | `breakfast`, `lunch`, `dinner` or `snack`     | "Select a meal" |
| `food_id`   | an id in the user's food list (the page also requires a choice) | "Select a food" |
| `quantity`  | number, 0.25 to 20; with `food_id`            | "Enter servings from 0.25 to 20" |
| `name`      | 1 to 100 characters after collapsing extra spaces; without `food_id` | "Enter a food name of up to 100 characters" |
| `calories`  | whole number, 1 to 5000; without `food_id`    | "Enter calories from 1 to 5000" |

- "Today" on the page is the browser's local date. Do not derive it with
  `toISOString`, which gives the UTC date.
- The server does not know the user's time zone, so it accepts dates up to one
  day after the current UTC date.
- A request with `food_id` takes the name, serving and calories from the list and
  ignores any `name` or `calories` sent with it.
- A request without `food_id` (missing or `null`) is for another food and needs
  `name` and `calories`.
- An edit follows the same rules and replaces the whole entry: changing a listed
  food to another food clears `food_id`, `quantity` and `serving`. A listed food
  is recalculated from the current list.

### Calculations (backend only)
- **Entry calories** for a listed food: `quantity × calories per serving`,
  rounded to the nearest whole number, halves up.
- **Total:** the sum of the day's entry calories; 0 for an empty day.
- **Target:** `targets.calories` from the profile service. Past days are compared
  with the current target; target history is not stored.
- **Remaining:** `target − total`.

### Calorie page
- Heading "Calorie tracker".
- **Day picker:** a "Date" date field, set to today when the page opens, with
  "Previous day" and "Next day" buttons. "Next day" is disabled on today and
  "Previous day" on 2000-01-01. A date that is empty or out of range shows the
  date message, sends no request, and hides the summary, meal list and form.
- While a day (or the food list) loads, "Loading…" shows. The day picker stays
  usable.
- A load failure other than `401` shows "Could not load your meals: <message>"
  with no summary, list or form. Choosing another day tries again.
- A response for a date that is no longer selected is ignored. If it is from a
  save or delete and that date has been selected again, the day is loaded afresh.
- **Summary:** "Total: <n> kcal". With a target, also "Target: <n> kcal" and
  either "<n> kcal remaining" (including 0) or "<n> kcal over target". Without a
  target: "Set a goal weight on your profile to see your daily calorie target.",
  linking to `/profile`.
- **Meal list:** entries grouped under "Breakfast", "Lunch", "Dinner" and
  "Snacks", in that order, showing only groups with entries. A listed food reads
  "<name>, <quantity> × <serving>, <calories> kcal"; another food reads
  "<name>, <calories> kcal". An empty day shows "No meals logged for this day."
- **Delete:** each entry has a "Delete" button whose accessible name is
  "Delete <name>". It is disabled during the request, and the day updates from the
  response, without a confirmation step. A failure shows "Could not delete the
  meal: <message>"; after a `404` the day is also reloaded. The message clears
  when the date changes.
- **Edit:** each entry has an "Edit" button whose accessible name is
  "Edit <name>". It turns the add form into the edit form for that entry (see
  below), so there is only ever one meal form on the page.
- **Add form:** "Meal" (a select with "Select…", "Breakfast", "Lunch", "Dinner",
  "Snack") and "Food" (a select with "Select…", each listed food as
  "<name> (<serving>, <calories> kcal)", and "Other food"). A listed food shows
  "Servings", starting at 1. "Other food" shows "Food name" and "Calories (kcal)"
  instead. Neither group shows before a food is chosen. Button "Add meal",
  reading "Saving…" and disabled during the request.
- The form adds to the selected date. After a successful save the day updates
  without a reload; the meal choice stays, and the food, servings, name and
  calories reset.
- Changing "Food" clears the errors on food, servings, name and calories.
- "Other food" is a page-only option: the request then has `name` and `calories`
  and no `food_id` or `quantity`. For a listed food it has `food_id` and
  `quantity` and no `name` or `calories`. `quantity` and `calories` are sent as
  numbers.
- **Edit form:** the same fields and checks as the add form, under the heading
  "Edit meal" (the add form's heading is "Add a meal"), filled with the entry's
  meal, food, and servings or name and calories. Focus moves to "Meal". Buttons
  "Save changes" (reading "Saving…" and disabled during the request) and
  "Cancel".
- A successful edit updates the day without a reload and returns to an empty add
  form. "Cancel" does the same without sending a request.
- Choosing "Edit" on another entry refills the form with that entry. Changing the
  date, or deleting the entry being edited, ends the edit. Choosing "Edit" again
  on the same entry refills the form with its saved values.
- While an add or edit is being saved, the "Date" field, "Previous day" and
  "Next day" are disabled, so a failure cannot be missed by changing day.
- While an add or edit is being saved, every "Edit" button, "Cancel" and the
  "Delete" button of the entry being edited are disabled, so the form cannot be
  replaced before the result arrives. "Edit" is also disabled for an entry being
  deleted, and "Save changes" while the entry being edited is being deleted.
- A field's message is linked to its input (`aria-describedby`), and the date
  message is announced (`role="alert"`).
- If a listed entry's `food_id` is no longer in the food list, "Food" starts at
  "Select…".
- A `404` on saving an edit ends the edit, reloads the day and shows "Could not
  update the meal: Meal not found" above the list. Other failures stay on the edit
  form with a message and keep what was typed.
- After saving an "other food", the "Food" select includes it without a reload.
- **Month list:** to the right of the page (below it on narrow screens), headed
  "Entries for <month> <year>" for the month of the selected date. It shows
  each day with entries, newest first, headed
  "<day> <short month>: <n> kcal" (for example
  "7 Dec: 420 kcal"), with entries in the meal list's format. An empty
  month shows "No meals logged this month." It updates after every add, edit and
  delete, is hidden while the date is invalid, and a load failure shows "Could
  not load this month's entries: <message>".
- A `401` from any call on this page logs the user out in the app, which sends
  them to `/login`.

### Navigation
- When logged in, the header shows a "Calories" link before "Profile".
- The home page links to the calorie tracker, and its "coming next" text mentions
  only activity tracking.
- Logging out from `/calories` opens `/login`, and the next login goes to `/`.

## Files to change
- `backend/app/main.py`: register the meals router
- `backend/app/models/__init__.py`: import `Meal`
- `frontend/src/App.jsx`: add `/calories` under `ProtectedRoute`
- `frontend/src/components/Layout.jsx`: "Calories" link
- `frontend/src/pages/Home.jsx`: link to the tracker and update the text
- `frontend/src/utils/validation.js`: meal and date checks
- `frontend/src/components/FormField.jsx`: link each message to its input
- `frontend/src/hooks/useForm.js`: expose `setValues`, to reset after an add
- `frontend/src/pages/Profile.jsx`: use the shared `SubmitArea` and
  `useSessionRequest`
- `backend/app/schemas/profile.py`: use the shared validators
- `frontend/src/styles/global.css`: styles for the calorie page
- `README.md`: endpoints, and the roadmap once the step is done
- `CLAUDE.md`: the roadmap once the step is done

## Files to create
- `backend/app/models/meal.py`
- `backend/app/models/food.py`
- `backend/migrations/versions/0004_create_user_foods.py`
- `backend/app/schemas/meal.py`
- `backend/app/services/foods.py`: the built-in food list
- `backend/app/services/meals.py`: storage and calculations
- `backend/app/routers/meals.py`
- `backend/migrations/versions/0003_<slug>.py` (generated by Alembic with
  `--rev-id 0003`)
- `frontend/src/pages/Calories.jsx`
- `frontend/src/components/SubmitArea.jsx`
- `frontend/src/hooks/useSessionRequest.js`
- `frontend/src/utils/dates.js`
- `backend/app/schemas/validators.py`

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
- Form field names equal the API field names, and every field the API can reject
  is in `useForm`'s initial values. The exception is `date`, which belongs to the
  day picker and not the form: the page checks it before any request, and a `422`
  for it would show above the form's button
- Use `type="text"` with `inputMode` for number fields, so that the app's own
  messages appear
- Protect every meal endpoint with `Depends(get_current_user)`, and filter meal
  queries by the current user, including edit and delete
- Calculations live in the service; the router only handles HTTP, and the service
  raises its own exceptions
- The frontend displays totals and remaining calories and does not recalculate
  them
- All frontend requests go through `api/client.js`

## Out of scope
Moving an entry to another date (delete and add again), searching the food list, removing
or renaming a food in it, macronutrients, weights in grams for listed
foods, favourite or repeated meals, history charts and weekly summaries, target
history, and activity logging.

## Definition of done

### Frontend
- [ ] A logged-out visitor to `/calories` sees the login page and returns to
      `/calories` after logging in.
- [ ] The header shows a "Calories" link only when logged in, and the home page
      links to the tracker.
- [ ] The page opens on today's local date and requests that date.
- [ ] "Loading…" shows while the day loads.
- [ ] An empty day shows "Total: 0 kcal" and "No meals logged for this day."
- [ ] Meals appear under their meal headings in order, in the described format.
- [ ] With a target, the page shows the target and the remaining or over-target
      calories; without one, it shows the profile message and link.
- [ ] "Previous day", "Next day" and the date field load the chosen day, and
      "Next day" is disabled on today.
- [ ] An empty or future date shows the date message and sends no request.
- [ ] A slow response for a previously selected date does not replace the current
      day.
- [ ] A failed load other than `401` shows "Could not load your meals" and no
      form.
- [ ] The food select lists the foods from the API and "Other food".
- [ ] A listed food shows "Servings" starting at 1; "Other food" shows "Food
      name" and "Calories (kcal)".
- [ ] Adding a listed food sends `date`, `meal_type`, `food_id` and `quantity`
      only, and updates the list and total without a reload.
- [ ] Adding another food sends `date`, `meal_type`, `name` and `calories` only.
- [ ] Adding on an earlier day sends that date.
- [ ] After a save, the meal choice stays and the other fields reset.
- [ ] Each invalid or empty field shows its message and sends no request.
- [ ] A `422` response shows the message under the matching field.
- [ ] A server error or network failure while saving shows a message and keeps
      what was typed.
- [ ] The add button reads "Saving…" and is disabled during the request.
- [ ] Editing a field clears its error and the message above the button.
- [ ] "Edit <name>" fills the form with the entry's values, for both a listed and
      another food.
- [ ] "Save changes" sends `PUT /api/meals/{id}` without `date`, updates the list
      and total, and returns to an empty add form.
- [ ] Changing an entry between a listed food and "Other food" sends only the
      fields for the new kind.
- [ ] "Cancel" returns to the add form without sending a request.
- [ ] Invalid edits show their messages and send no request.
- [ ] Changing the date or deleting the edited entry ends the edit.
- [ ] A `404` on saving an edit reloads the day and shows "Could not update the
      meal".
- [ ] "Delete <name>" sends the delete request and removes the entry, updating
      the total.
- [ ] A failed delete shows "Could not delete the meal", and a `404` reloads the
      day.
- [ ] A `401` from loading, adding, editing or deleting sends the user to the login page.
- [ ] After logging out from `/calories`, the next login opens the home page.

- [ ] A saved "other food" appears in the "Food" select without a reload.
- [ ] The month list shows the selected date's month, grouped by day with day
      totals, and updates after add, edit and delete.
- [ ] An empty month and a failed month load show their messages.

### Backend
- [ ] An "other food" joins only that user's list; the same name updates it, and
      a built-in name is not added.
- [ ] The month endpoint returns only that month's entries, newest day first.
- [ ] `alembic upgrade head` creates `meals` and `user_foods`, and `alembic check` passes.
- [ ] All six endpoints return `401` without a session.
- [ ] A new user's food list returns the 30 foods above with unique ids.
- [ ] Adding 2 servings of `chapati` stores 240 kcal; 0.25 servings of
      `boiled-egg` stores 20 kcal.
- [ ] Editing a `chapati` entry from 2 to 3 servings stores 360 kcal; changing it
      to another food clears `food_id`, `quantity` and `serving`.
- [ ] A day's total is the sum of its entries and excludes other days.
- [ ] With the step 3 example profile and goal (target 1360), a total of 420
      gives 940 remaining; without a profile or goal both values are `null`.
- [ ] Invalid fields, an unknown `food_id` and dates out of range return `422` on
      that field.
- [ ] One user cannot see, edit or delete another user's meals; editing or
      deleting one returns `404`.
- [ ] Existing tests still pass.
