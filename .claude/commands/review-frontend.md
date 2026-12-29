---
description: Review the frontend code with the health-code-reviewer subagent
argument-hint: "Optional: spec name, file or folder e.g. 02-signup or src/pages (empty = all of frontend/src)"
allowed-tools: Read, Glob, Agent
---

Review Health Tracker frontend code using the `health-code-reviewer` subagent.

User input: $ARGUMENTS

## Step 1 — Resolve the target

- Empty: the target is all of `frontend/src/`.
- A file or folder that exists, given from the repository root or from
  `frontend/`: the target is that path.
- Otherwise treat it as a spec: a full path, a file name with or without `.md`,
  or part of a name in `.claude/specs/`.

Stop, without starting the subagent, if nothing matches, several things match, or
the matched spec is empty. List the candidates or available specs and ask the
user which one to use.

## Step 2 — Review

Start the `health-code-reviewer` subagent once, give it the resolved target path,
and wait for it to finish.

## Step 3 — Report to the user

The subagent's report is not shown to the user, so relay it:

- **Scope:** what was reviewed.
- **Findings:** all Critical and Should fix items with `file:line`, the problem
  and the suggested fix. Minor items may be one line each.
- **Spec differences:** if a spec was reviewed.
- **Verdict:** the reviewer's conclusion.

Keep findings the reviewer labelled uncertain labelled that way. If there are no
findings, say so.

## Rules

- Do not write, edit or fix any code. After the report, offer to fix the findings
  and wait for the user to decide.
