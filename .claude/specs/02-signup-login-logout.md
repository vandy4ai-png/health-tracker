# Spec: Signup, Login and Logout

## Overview
Lets a person create a Health Tracker account with their full name, email,
mobile number and a password, log in with their email or mobile number, and log
out. Everything built in later steps belongs to a logged-in user. This spec was
written after the feature was implemented and records its intended behavior.

## Depends on
Step 1, basic architecture.

## Routes

### API
- `POST /api/auth/signup`: create an account and log in (public)
  - Body: `full_name`, `email`, `mobile`, `password`
  - `201` with `{id, full_name, email, mobile}` and a session cookie
  - `409` with a string `detail` if the email or mobile number is already used
  - `422` with a list `detail` for invalid fields
- `POST /api/auth/login`: log in (public)
  - Body: `identifier` (email or mobile number), `password`
  - `200` with `{id, full_name, email, mobile}` and a session cookie
  - `401` with `detail` "Incorrect login details", the same for an unknown
    account and a wrong password
- `POST /api/auth/logout`: end the session (public; succeeds without a session)
  - `204` with no body
- `GET /api/auth/me`: current user (logged-in)
  - `200` with `{id, full_name, email, mobile}`, otherwise `401`

### Pages
- `/`: home (logged-in)
- `/signup`: signup form (logged-out only)
- `/login`: login form (logged-out only)
- Any other path: "Page not found" with a "Go home" link (public)

## Database changes
Already applied by migration `0001`:
- `users`: `id`, `full_name`, `email` (unique), `mobile` (unique),
  `password_hash`, `created_at`
- `user_sessions`: `id`, `user_id` (foreign key, cascade delete), `token_hash`
  (unique), `expires_at`

## Behavior

### Signup page
- Heading "Create your account". All fields are required: "Full name", "Email",
  "Mobile number", "Password (at least 8 characters)", "Confirm password".
- If the two passwords differ, "Passwords do not match" appears and no request
  is sent.
- The confirmation value is never sent to the API.
- While the request runs, the button reads "Creating account…" and is disabled.
- A `422` shows each message under its field, without the "Value error, "
  prefix. Several messages for one field are all shown, joined with ". ".
  Messages that match no field are shown above the button.
- Other failures show a message above the button, keep the user on the page and
  keep what they typed.
- Links to the login page.

### All forms
- Each password field has an eye button that shows and hides what was typed
  ("Show password" / "Hide password", "Show confirm password" / "Hide confirm
  password"). Fields start hidden, toggle independently, and toggling does not
  submit the form.
- Editing a field clears its error and any message above the button. Errors on
  other fields stay. Editing the signup password also clears the error on
  "Confirm password". The "Could not reach the server" notice is not tied to a
  field and stays while the user types.
- A success response that cannot be read shows "Unexpected response from the
  server" and does not log the user in.

### Login page
- Heading "Log in". Required fields: "Email or mobile number", "Password".
- The first field must be a valid email (`name@domain.tld`) or mobile number
  (ignoring spaces, hyphens and brackets: an optional `+` and 10 to 15 digits).
  Otherwise "Enter a valid email or mobile number" appears under it and no
  request is sent.
- While the request runs, the button reads "Logging in…" and is disabled.
- A `422` is shown in the same way as on the signup page. Other failures show
  the API's message above the button; a failure without a message shows
  "Request failed (<status>)".
- Links to the signup page with "Create an account".

### Session and navigation
- On load the app calls `GET /api/auth/me` and shows "Loading…" on guarded pages
  until it answers.
- A `401` means logged out and shows no error. Any other failure shows "Could
  not reach the server: <message>" on the login page.
- A logged-out visitor to `/` is sent to `/login`, and after logging in returns
  to the page first requested.
- A logged-in visitor to `/login` or `/signup` is sent to `/`.
- Successful signup or login opens the home page, which shows "Welcome, <full
  name>", the email and the mobile number.
- The header shows "Log in" and "Sign up" links when logged out, and a "Log out"
  button when logged in. Until `GET /api/auth/me` answers, it shows neither.
- "Log out" ends the session and opens `/login`. If the request fails, "Logout
  failed: <message>" appears and the user stays logged in. That message clears
  when the page changes.

### Server rules
- Full name: extra spaces are collapsed; 2 to 100 characters ("Enter your full
  name" if shorter than 2).
- Email: valid format; stored in lowercase.
- Mobile: spaces, hyphens and brackets are removed; then an optional `+` and 10
  to 15 digits ("Enter a mobile number with 10 to 15 digits").
- Password: 8 to 128 characters.
- Login accepts the email in any case, and the mobile number with or without
  spacing. A country code is part of the number: `9876543210` and
  `+919876543210` are different.
- Sessions last 7 days by default. Logging out makes the cookie unusable even if
  copied.

## Files to change
None. The feature is implemented.

## Files created
- Backend: `backend/app/core/security.py`, `backend/app/models/user.py`,
  `backend/app/schemas/auth.py`, `backend/app/services/auth.py`,
  `backend/app/routers/auth.py`, `backend/app/routers/dependencies.py`,
  `backend/migrations/versions/0001_create_users_and_sessions.py`,
  `backend/tests/test_auth.py`
- Frontend, in `frontend/src/`: `context/AuthContext.jsx`,
  `components/RouteGuards.jsx`, `components/FormField.jsx`,
  `components/Layout.jsx`, `components/EyeIcon.jsx`, `utils/validation.js`,
  `hooks/useForm.js`, `pages/Signup.jsx`,
  `pages/Login.jsx`, `pages/Home.jsx`, `pages/NotFound.jsx`, `App.jsx`,
  `api/client.js`

## New dependencies
`pydantic[email]` (pip). No new npm packages for the feature itself.

## Rules for implementation
- Passwords are hashed with scrypt from the standard library and never stored or
  returned in plain text.
- The session token is held only in an HttpOnly, SameSite=Lax cookie; the
  database stores its hash. The frontend stores no token.
- Database access goes through SQLAlchemy with bound parameters.
- All frontend requests go through `api/client.js`.

## Out of scope
Password reset, email or mobile verification, OTP login, limits on repeated
login attempts, and profile editing.

## Definition of done

### Frontend
- [ ] The signup form shows all five fields and a "Sign up" button.
- [ ] A valid signup sends `full_name`, `email`, `mobile` and `password` only,
      then shows the home page with the user's name, email and mobile.
- [ ] Mismatched passwords show "Passwords do not match" and send no request.
- [ ] A `422` response shows the message under the matching field.
- [ ] A duplicate email or mobile (`409`) shows the API's message.
- [ ] The signup button is disabled and reads "Creating account…" during the
      request.
- [ ] A valid login sends `identifier` and `password`, then shows the home page.
- [ ] Wrong credentials show "Incorrect login details" and stay on `/login`.
- [ ] The login button is disabled and reads "Logging in…" during the request.
- [ ] A server error or network failure on either form shows a message and does
      not log the user in.
- [ ] Reloading while logged in keeps the user logged in.
- [ ] A logged-out visitor to `/` sees the login page.
- [ ] A logged-in visitor to `/login` or `/signup` sees the home page.
- [ ] A failed `/api/auth/me` call other than `401` shows "Could not reach the
      server" on the login page.
- [ ] The header shows the correct links or button for each login state.
- [ ] "Log out" calls the API and shows the login page.
- [ ] A failed logout shows "Logout failed" and keeps the user logged in.
- [ ] The login and signup pages link to each other.
- [ ] Several `422` messages for one field are all shown under it.
- [ ] A `422` message that matches no field is shown above the button.
- [ ] The header shows no login, signup or logout controls while the login state
      is loading.
- [ ] An invalid email or mobile number on login shows "Enter a valid email or
      mobile number" and sends no request.
- [ ] Every password field has an eye button that shows and hides the password.
- [ ] Editing a field clears its error and the message above the button.
- [ ] The "Could not reach the server" notice stays while the user types.
- [ ] A "Logout failed" message clears when the page changes.
- [ ] An unreadable success response shows "Unexpected response from the
      server" and does not log the user in.

### Backend
- [ ] Signup stores a hashed password and a hashed session token.
- [ ] Duplicate email or mobile returns `409`; invalid fields return `422`.
- [ ] Login works with email or mobile; bad credentials return `401`.
- [ ] After logout the old cookie returns `401`.
