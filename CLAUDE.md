# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Health Tracker: React 19 + Vite frontend (plain JavaScript), FastAPI backend, SQLite via SQLAlchemy 2.0 and Alembic.

The app is built in steps, and the owner says how far to go. Do not start a later step unasked.

1. Basic architecture (done)
2. Signup / login / logout (done)
3. Profile: height, weight, age, gender; BMI; suggested target weight the user can accept or change as a goal; daily calorie and step/workout targets (done)
4. Calorie tracker: add meals, calculate calorie intake (done)
5. Activity tracker: steps and workouts (done)

Keep this list and the roadmap in `README.md` in sync.

## Commands

The environment is Windows. In PowerShell use `npm.cmd`, and call the backend's virtualenv Python directly: the system Python does not have the dependencies.

Backend (run from `backend/`):

```powershell
python -m venv .venv                                             # first time only
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
.\.venv\Scripts\python -m alembic upgrade head
.\.venv\Scripts\python -m uvicorn app.main:app --reload          # port 8000, API docs at /docs
.\.venv\Scripts\python -m pytest                                 # all tests
.\.venv\Scripts\python -m pytest tests/test_auth.py              # one file
.\.venv\Scripts\python -m pytest tests/test_auth.py::test_logout_invalidates_the_session_on_the_server
.\.venv\Scripts\python -m pytest -k duplicates                   # by name
```

After changing a model:

```powershell
.\.venv\Scripts\python -m alembic revision --autogenerate -m "describe change" --rev-id 0002   # next number in migrations/versions
.\.venv\Scripts\python -m alembic upgrade head
.\.venv\Scripts\python -m alembic check                          # fails if models and migrations differ
```

Frontend (run from `frontend/`):

```powershell
npm.cmd install
npm.cmd run dev       # port 5173; needs the backend running
npm.cmd run build
npm.cmd test -- --ci                                  # all Jest tests
npm.cmd test -- --ci Login                            # files whose path matches
npm.cmd test -- --ci Login -t "wrong credentials"     # tests whose name matches
```

No linter or formatter is configured. Never pass Jest `--watch`: it does not exit.

## Feature workflow

1. `/create-spec <step> <name>` writes `.claude/specs/<NN>-<slug>.md`.
2. Implement the feature from the spec, and keep the spec current when behavior changes.
3. `/test-feature <spec>` runs the `health-test-writer` agent (writes Jest tests from the spec) and then the `health-test-runner` agent (runs and analyses them, without editing).

Automated tests requested for new features are frontend only; do not add Python tests for them. The existing tests in `backend/tests/` still apply to backend changes.

## Architecture

### Request flow

React page -> `src/api/client.js` -> Vite proxy for `/api` -> router -> service -> model -> SQLite.

The proxy makes frontend and API same-origin in development, so there is no CORS setup and the session cookie just works. Every router is registered in `app/main.py` under the `/api` prefix.

### Backend (`backend/app`)

- `routers/` handle HTTP only. `services/` hold business logic, know nothing about HTTP, and raise their own exceptions (such as `DuplicateAccountError`) that routers turn into `HTTPException`.
- `schemas/` do validation and input normalisation (lowercased email, stripped mobile punctuation). Code that looks records up by those values must normalise the same way.
- A new model must be imported in `models/__init__.py`, or Alembic autogenerate will not see it.
- SQLite specifics are handled in `db/database.py` and `migrations/env.py`: foreign keys are enabled per connection, constraints follow a naming convention, and migrations run in batch mode.
- Datetimes are stored as UTC without a timezone.
- Settings come from `core/config.py`, overridable in `backend/.env`. The default database is `backend/health_tracker.db`, resolved independently of the working directory.

### Authentication

Server-side sessions, not JWT. Signup and login create a `user_sessions` row and set an HttpOnly, SameSite=Lax cookie; only the SHA-256 hash of the token is stored. Logout deletes the row. Passwords are hashed with standard-library scrypt (`core/security.py`).

Protect an endpoint with `Depends(get_current_user)` from `routers/dependencies.py`, and scope its data to that user.

Not implemented: password reset, email/mobile verification, rate limiting. Production needs HTTPS and `COOKIE_SECURE=true`.

### Frontend (`frontend/src`)

- `context/AuthContext.jsx` owns the logged-in user and restores it from `/api/auth/me` on load.
- In `App.jsx`, put pages that need login under `ProtectedRoute` and login-only-when-logged-out pages under `GuestRoute`. Both guards also handle the redirects after login and logout.
- `api/client.js` throws errors carrying `status` and `detail`. `hooks/useForm.js` shows FastAPI 422 errors under inputs by matching the last element of `loc` to the field name, so form field names must equal API field names.
- A 401 from a call made after page load is not handled globally; it does not clear the logged-in user.
- Build forms with `FormField` and `useForm`. Editing a field clears its error and the form-level message; pass `useForm`'s third argument when an error depends on another field, as in `{ password: ['confirm'] }`. `type="password"` on `FormField` adds the show/hide eye button.
- Validate input before sending it (`utils/validation.js`). `isValidMobile` mirrors the rule in `backend/app/schemas/auth.py`; change them together.

### Tests

Frontend tests run on Jest with Babel (`*.config.cjs` and `jest.*.cjs` in `frontend/`), not Vitest, and live in `__tests__` folders beside the source. Shared helpers are in `src/test-utils/`: `renderApp` renders the whole app at a path, and `mockApi` replaces `fetch` so the real `api/client.js` runs and unlisted requests fail.

API tests in `tests/test_auth.py` swap `get_db` for an in-memory database through the `db_factory` fixture, building tables from the models instead of running migrations. Without that override, as in `tests/test_health.py`, requests reach the real development database.

## Editor

The root `pyrightconfig.json` points Pylance/Pyright at `backend/.venv`, so `app.*` and installed packages resolve when the repository root is the open folder.
