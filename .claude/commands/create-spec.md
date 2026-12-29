---
description: Create a spec file for the next health-tracker step
argument-hint: "Step number and feature name e.g. 2 registration"
allowed-tools: Read, Write, Glob, Bash(git status --porcelain), Bash(git remote -v), Bash(git checkout main), Bash(git pull --ff-only origin main), Bash(git fetch --prune origin), Bash(git branch -a), Bash(git checkout -b feature/*), Bash(git push -u origin feature/*), PowerShell(git status --porcelain), PowerShell(git remote -v), PowerShell(git checkout main), PowerShell(git pull --ff-only origin main), PowerShell(git fetch --prune origin), PowerShell(git branch -a), PowerShell(git checkout -b feature/*), PowerShell(git push -u origin feature/*)
---

You are a senior developer spinning up a new feature for the
Health tracker. Always follow the rules in CLAUDE.md.

User input: $ARGUMENTS

## Step 1 — Parse the arguments
From $ARGUMENTS extract:

1. `step_number` — zero-padded to 2 digits: 2 → 02, 11 → 11

2. `feature_title` — human readable title in Title Case
   - Example: "Registration" or "Login and Logout"

3. `feature_slug` — file safe slug
   - Lowercase, kebab-case
   - Only a-z, 0-9 and -
   - Maximum 40 characters
   - Example: registration, login-logout

4. `branch_name` — format: `feature/<feature_slug>`
   - Example: `feature/registration`

If you cannot infer these from $ARGUMENTS, ask the user
to clarify before proceeding.

## Step 2 — Check the step and the repository
Do these checks before changing anything:

1. Read the roadmap in `CLAUDE.md`. If the requested step is already marked
   complete, warn the user and stop.
2. Run `git status --porcelain`. If it fails, tell the user that Git is not
   installed or this is not a repository, and stop. If it lists any files,
   show them, ask the user to commit or stash them, and stop. Never stash,
   commit or discard them yourself.
3. Run `git remote -v`. If there is no `origin`, tell the user to connect the
   GitHub repository, and stop.

In steps 3 to 5, run the git commands one at a time. If one fails, show the
error and stop. Never use force options or `git reset`.

## Step 3 — Switch to main and pull latest
Run:
```
git checkout main
git pull --ff-only origin main
```
If the pull changed `CLAUDE.md`, check again that the requested step is not
marked complete. If it is, warn the user and stop.

## Step 4 — Check branch name is not taken
Run:
```
git fetch --prune origin
git branch -a
```
Check both the local branches and those under `remotes/origin/`.
If `branch_name` is already taken, append a number:
`feature/registration-01`, `feature/registration-02` etc.
Use the resulting name as `branch_name` from here on.

## Step 5 — Create the feature branch locally and on GitHub
Run:
```
git checkout -b <branch_name>
git push -u origin <branch_name>
```
If the push fails, tell the user that the branch exists only locally.

## Step 6 — Research the codebase
Read these files before writing the spec:
- `CLAUDE.md` — roadmap, conventions, schema
- `backend/app/main.py` and `backend/app/routers/` — existing API routes
- `backend/app/db/database.py`, `backend/app/models/` and
  `backend/migrations/versions/` — database setup and existing schema
- `backend/app/schemas/` and `backend/app/services/` — validation and business
  logic
- `frontend/src/App.jsx` and the rest of `frontend/src/` — existing pages and
  components
- All files in `.claude/specs/` — avoid duplicating existing specs

## Step 7 — Write the spec
Generate a spec document with this exact structure:

---
# Spec: <feature_title>

## Overview
One paragraph describing what this feature does and why
it exists at this stage of the app roadmap.

## Depends on
Which previous steps this feature requires to be complete.

## Routes
Every new route needed:
- `METHOD /path` — description — access level (public/logged-in)

If no new routes: state "No new routes".

## Database changes
Any new tables, columns, or constraints needed.
Always verify against `backend/app/models/` and `backend/migrations/versions/`
before writing this.
If none: state "No database changes".

## Files to change
Every file that will be modified.

## Files to create
Every new file that will be created.

## New dependencies
Any new pip packages. If none: state "No new dependencies".

## Rules for implementation
Specific constraints Claude must follow. Always include:
- Parameterised queries only
- Passwords hashed with scrypt, using `backend/app/core/security.py`
- Use CSS variables — never hardcode hex values
- Write tests for frontend code only (Jest, via `/test-feature`); do not add
  Python tests

If the feature has forms, also include these:
- Build forms with `FormField` and `useForm`
- Validate input on the page before sending it (email and mobile checks are in
  `frontend/src/utils/validation.js`), show the message under the field, and
  keep the matching check on the backend
- Every password field has the show/hide eye button (`type="password"` on
  `FormField` provides it)
- Editing a field clears its error and the message above the button

## Definition of done
A specific testable checklist. Each item must be
something that can be verified by running the app.
Split it into `### Frontend` (what the user sees and does; these items get Jest
tests) and `### Backend`.
---

## Step 8 — Save the spec
Save to: `.claude/specs/<step_number>-<feature_slug>.md`

Do not commit the spec; the user reviews it first.

## Step 9 — Report to the user
Print a short summary in this exact format:
```
Branch:    <branch_name>
Spec file: .claude/specs/<step_number>-<feature_slug>.md
Title:     <feature_title>
```

Then tell the user:
"Review the spec at `.claude/specs/<step_number>-<feature_slug>.md`
then enter Plan Mode with Shift+Tab twice to begin implementation."

Do not print the full spec in chat unless explicitly asked.
