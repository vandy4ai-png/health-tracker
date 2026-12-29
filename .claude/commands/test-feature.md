---
description: Write frontend tests for a feature spec with health-test-writer, then run them with health-test-runner
argument-hint: "Spec name or path e.g. 03-profile or .claude/specs/03-profile.md"
allowed-tools: Read, Glob, Agent
---

Test one Health Tracker feature using two subagents, one after the other.

User input: $ARGUMENTS

## Step 1 — Find the spec

Resolve $ARGUMENTS to exactly one file in `.claude/specs/`. It may be a full
path, a file name with or without `.md`, or part of a name such as `profile`.

Stop, without starting any subagent, if:

- $ARGUMENTS is empty, or no file or several files match. List the available
  specs and ask the user which one to use.
- The spec file is empty.

## Step 2 — Write the tests

Start the `health-test-writer` subagent and give it the spec path. Ask its final
report to list the exact paths of every test file it created or changed.

Wait for it to finish. Do not start the runner at the same time.

Stop and relay its explanation if it wrote or changed no test files, for example
because the feature is not implemented or Jest could not be set up. If it says
that existing tests already cover the spec and names them, continue with those.

## Step 3 — Run those tests

Start the `health-test-runner` subagent. Give it the spec path and the test file
paths from Step 2, and ask it to run only those files.

Wait for it to finish.

## Step 4 — Report to the user

Neither subagent's report is shown to the user, so summarise both:

- **Spec:** the file used.
- **Tests written:** the files, and "Definition of done" items left uncovered
  with the reason.
- **Results:** passed, failed and skipped counts, taken from the runner's report.
- **Failures:** test name, category (app bug, test bug, setup problem or flaky),
  likely cause with `file:line`, and suggested fix.
- **Spec differences:** places where the code does not match the spec.

If the writer's and runner's counts differ, say so and use the runner's.

## Rules

- Run each subagent once. Do not repeat the cycle to chase a passing result.
- Do not write, edit or fix tests or application code yourself. After the
  report, offer the next step and wait for the user to decide.
