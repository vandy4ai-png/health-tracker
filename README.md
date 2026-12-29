# Health Tracker

React (Vite) frontend, FastAPI backend, SQLite database.

## Structure

```
backend/
  app/
    main.py        FastAPI app; registers routers under /api
    core/          settings
    db/            engine, session, ORM base class
    models/        database tables
    schemas/       request/response validation
    routers/       HTTP endpoints, one module per feature
    services/      business logic (auth; later BMI, calorie targets, ...)
  migrations/      Alembic schema migrations
  tests/
frontend/
  src/
    api/           backend calls
    components/    shared UI and route guards
    context/       logged-in user state
    hooks/         shared React hooks
    pages/         one component per screen
    styles/
```

Request flow: React page -> `api/client.js` -> Vite proxy `/api` -> router -> service -> model -> SQLite.

## Setup (PowerShell)

Backend:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
.\.venv\Scripts\python -m alembic upgrade head
.\.venv\Scripts\python -m uvicorn app.main:app --reload
```

Frontend (second terminal):

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

- App: http://localhost:5173
- API docs: http://127.0.0.1:8000/docs

## Authentication

| Endpoint                | Purpose                                         |
| ----------------------- | ----------------------------------------------- |
| `POST /api/auth/signup` | full name, email, mobile, password; logs you in |
| `POST /api/auth/login`  | email or mobile, plus password                  |
| `POST /api/auth/logout` | ends the session                                |
| `GET /api/auth/me`      | current user, or 401                            |

Sessions are stored in the database and sent as an HttpOnly cookie. Passwords are
hashed with scrypt. Before going live: serve over HTTPS with `COOKIE_SECURE=true`
and add rate limiting to login and signup. There is no password reset or
email/mobile verification yet.

## Profile

All need a logged-in user.

| Endpoint                | Purpose                                                |
| ----------------------- | ------------------------------------------------------ |
| `GET /api/profile`      | details, BMI, suggested weight, goal and daily targets |
| `PUT /api/profile`      | height (cm or in), weight (kg or lb), age, gender      |
| `PUT /api/profile/goal` | save the goal weight                                   |

BMI and targets are general estimates for adults, not medical advice.

## Calorie tracker

All need a logged-in user.

| Endpoint                 | Purpose                                           |
| ------------------------ | ------------------------------------------------- |
| `GET /api/meals/foods`   | built-in foods and your own, kcal per serving     |
| `GET /api/meals/foods/search?q=` | search all foods and their calories       |
| `POST /api/meals/foods`  | keep a food from the search in your list             |
| `GET /api/meals/month?date=` | every entry in that date's month              |
| `GET /api/meals?date=`   | one day's meals, total and calories left          |
| `POST /api/meals`        | add a listed food, or a name with its calories    |
| `PUT /api/meals/{id}`    | change an entry (not its date)                    |
| `DELETE /api/meals/{id}` | remove an entry                                   |

Calories in the food list are approximate.

The search covers a hand-kept list of Indian dishes
(`backend/app/data/indian_foods.json`, estimated calories) and a copy of the
everyday foods in
[USDA FoodData Central](https://fdc.nal.usda.gov/) (FNDDS 2021-2023), stored in
`backend/app/data/foods.json`. It needs no internet connection or API key. To
download it again, run this from `backend/` and restart the backend:

```powershell
.\.venv\Scripts\python scripts\import_foods.py
```

## Activity tracker

All need a logged-in user.

| Endpoint                             | Purpose                                 |
| ------------------------------------ | --------------------------------------- |
| `GET /api/activity?date=`            | one day's steps, workouts and targets   |
| `GET /api/activity/month?date=`      | every active day in that date's month   |
| `GET /api/activity/types/search?q=`  | search gym and workout activities       |
| `PUT /api/activity/steps`            | set a day's step count (0 removes it)   |
| `POST /api/activity/workouts`        | add a workout; calories optional        |
| `PUT /api/activity/workouts/{id}`    | change a workout (not its date)         |
| `DELETE /api/activity/workouts/{id}` | remove a workout                        |

Calories burnt are estimated from the profile weight unless you enter them.
The searchable activities are in `backend/app/data/activities.json`, with MET
values from the [Compendium of Physical Activities](https://pacompendium.com).

## Tests

```powershell
cd backend
.\.venv\Scripts\python -m pytest
```

## Database changes

After adding or changing a model:

```powershell
.\.venv\Scripts\python -m alembic revision --autogenerate -m "describe change"
.\.venv\Scripts\python -m alembic upgrade head
```

## Roadmap

- [x] 1. Basic architecture
- [x] 2. Signup / login / logout
- [x] 3. Profile (BMI, goals, daily calorie and step targets)
- [x] 4. Calorie tracker
- [x] 5. Activity tracker (steps and workouts)
