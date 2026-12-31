---
title: "Contributing"
---

# Contributing to AGRO

This guide gives the branch, commit, changelog, and pull-request rules for an
AGRO contribution. The license terms and the Developer Certificate of Origin
are in the root [`CONTRIBUTING.md`](../CONTRIBUTING.md). The full git workflow is
in `.agro/skills/git/SKILL.md`.

## Setup

Prepare a contribution inside a sandbox, not in a checkout on the host. To
create the sandbox, follow [Installation](./installation.md#get-the-cli-agro) and
the [Quickstart](./quickstart.md). After `agro node shell <name>`, start Herdr first:

```bash
agro tool install herdr
herdr
```

In a Herdr pane, authenticate GitHub and confirm the account:

```bash
gh auth login
gh auth setup-git
gh auth status
```

Clone the repository in a Herdr pane:

```bash
git clone https://github.com/mifunedev/agro.git
cd agro
```

When the sandbox already holds your own workspace, keep that workspace. The
[contribution prompt](./quickstart.md#optional-prompt--prepare-an-agro-contribution)
tells an agent how to add an `upstream` remote or how to use a separate clone.

## Local validation

Run the build and the full test suite from the repository root:

```bash
pnpm run build
pnpm test
```

`docs/` is the documentation source. Check the Markdown links and the index
at `docs/README.md`.

## Property Tests

Property tests use the `*.property.test.ts` naming convention and live in
`.agro/scripts/__tests__/` beside the example tests for the same module. They
assert an invariant over generated inputs, with [fast-check](https://fast-check.dev)
as the generator library. Run the full suite, including property tests, with
`pnpm test` from the repo root.

## Routing replay

The routing replay starts 17 fresh agents, one for each case from R1 to R17. Each
agent reads the instruction files and makes one routing decision. The agent does
not execute the decision. The replay measures whether the instructions lead to the
correct route. Each `R<n>.json` evidence file records the turns, tokens, and USD cost
of the decision. Use these values to keep the correct decision cheap.

`pnpm test` and CI grade the recorded decisions against `cases.json`. Both skip only
the comparison of the record with the current instruction files. An edit to an
instruction file does not require a replay. An edit to `cases.json` requires a replay.

Run a new replay only in these cases:

- A change is meant to alter a route, an owner, or the instructions that select them.
- A change edits `.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json`.
- You compare the cost of two instruction versions.

The driver needs Node 24 (`.nvmrc`), the `claude` CLI, and `timeout`.

The driver starts `claude -p`. An API key or a cloud provider credential overrides a
subscription login. Before the `run` step, find the credential in use with
`claude auth status`:

- If the provider bills the credential, the replay is
  [live spend](../.agro/skills/delegate/SKILL.md#task-lifecycle). Get operator approval
  before the `run` step.
- If the subscription login is in use, the replay needs no USD approval. The reported
  USD value is an estimate.

Do these steps from the repository root:

1. Grade the recorded decisions. The command starts no agent:

   ```bash
   pnpm run eval:routing
   ```

   Exit code 0 means that the record matches the current files. The error
   `stale source` means that the files changed after the record. If you do not need
   a new record, stop here.
2. Commit the instruction files and `cases.json`.
3. Copy the driver `.agro/tasks/node-home-bind-mount/evidence/replay/replay.mts` to
   `.agro/tasks/<slug>/evidence/replay/`.
4. In the copy, change the `evidence` path and the `agentHandle` prefix to match the
   new task.
5. Set `REPLAY_SCRATCH` to an empty scratch directory:

   ```bash
   export REPLAY_SCRATCH=<scratch-directory>
   ```

6. Record the source hashes:

   ```bash
   node .agro/tasks/<slug>/evidence/replay/replay.mts freeze
   ```

7. Run the cases. The driver runs four agents at a time and starts no new case after a
   failure:

   ```bash
   node .agro/tasks/<slug>/evidence/replay/replay.mts run 1 17
   ```

   To rerun case `R<n>` after a failure:

   1. Move `R<n>.json` to `failed/` in the evidence directory.
   2. Delete `R<n>.stderr.txt` from the scratch directory.
   3. Run the driver with `run <n> <n>`.

   Run each case without an evidence file in the same `run <n> <n>` form. If an instruction
   file or `cases.json` changes, start again from step 2 with a new evidence directory
   and a new scratch directory.

8. Build the record. The driver grades the decisions, then rewrites `decisions.json`:

   ```bash
   node .agro/tasks/<slug>/evidence/replay/replay.mts build
   ```

9. Run `pnpm run eval:routing` again. The command exits with code 0.
10. Stage the record and the evidence, then commit. Git ignores the evidence directory,
    so `-f` is necessary:

    ```bash
    git add .agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json
    git add -f .agro/tasks/<slug>/evidence/replay
    git commit
    ```

## Branch names

Name a branch `<prefix>/<issue#>-<short-desc>`. The prefix is `feat`, `bug`, or
`task`. The description is kebab-case, with five words or fewer. Branch from
`development`:

```bash
git checkout -b feat/42-slack-thread-replies development
```

## Commit messages

Write `<type>: <description>`. The type is `feat`, `fix`, or `task`:

```
feat: add Slack thread replies for multi-channel mode
```

## CHANGELOG entries

When a pull request changes runtime or workflow behavior, add one line to
`CHANGELOG.md` under `## [Unreleased]`, in the same commit. Use the categories
`### Added`, `### Changed`, `### Fixed`, `### Removed`, `### Deprecated`, and
`### Security`. Write the line in the imperative mood, with a link to the pull
request or the issue.

## Pull requests

Target `development`. Write the title as `FROM <source-branch> TO <target-branch>`.
Close each issue with its own keyword in the body:

```bash
gh pr create --base development \
  --title "FROM feat/42-slack-thread-replies TO development" \
  --body "Closes #42"
```

`Closes`, `Fixes`, and `Resolves` work. A bare `#42` links the issue and does not
close the issue. When the pull request merges into `development`,
[`close-issues-on-development.yml`](../.github/workflows/close-issues-on-development.yml)
closes each linked issue. A pull request from a fork gets a read-only token, so
close its issue by hand.

## Releases

A release is a version bump that merges to `main`. The `release` skill
(`.agro/skills/release/SKILL.md`) owns the procedure, and
`.github/workflows/release.yml` publishes the image, the CLI, and the GitHub
Release. Do not create a release tag or a `release/<version>` branch by hand.
