# PRD: Apply the skill side-effect audit

Status: APPROVED

## User Stories

### US-001: Measure how a flagged skill behaves

**Description:** As an operator, I want a measured result for `disable-model-invocation: true` so that no flag stops an agent workflow.

**Acceptance Criteria:**

- [ ] `gate.md` records fresh Claude Code sessions on scratch skills, with the version, the prompt, and the output of the Skill tool.
- [ ] `gate.md` covers a plain request, a caller skill, and a typed `/name`. It also covers a read of the skill file and an unflagged control.
- [ ] `gate.md` lists each flag and each split as `apply` or `deferred`, with the evidence.
- [ ] The commit of `gate.md` is older than the first commit that edits a skill.

### US-002: Record the rulings in the side-effect rule

**Description:** As a skill author, I want the four rulings in the rule text so that one text decides each skill.

**Acceptance Criteria:**

- [ ] `skill-builder/SKILL.md` § Side-effect rule states: count only the effects that the call reaches, and do not count a handoff.
- [ ] The same section states that an instruction to put text in an issue or a PR is a step.
- [ ] The same section states that a request that stores nothing is not a post to a service.
- [ ] The same section names `escalate` as the only exception and gives the reason.
- [ ] No other file states these rulings.

### US-003: Set and remove the flags

**Description:** As an operator, I want each side-effect skill with no agent caller to be manual-only so that only an operator starts the skill.

**Acceptance Criteria:**

- [ ] Each skill that `gate.md` marks `apply` for a flag sets `disable-model-invocation: true`.
- [ ] `compact-handoff` does not set the field.
- [ ] No skill that `gate.md` marks `deferred` changes its mode.

### US-004: Split the skills that mix advice and actions

**Description:** As an agent, I want the advice part to load automatically so that a manual-only action part does not remove the conventions.

**Acceptance Criteria:**

- [ ] For each split that `gate.md` marks `apply`, the advice skill keeps its name and has no side-effect step.
- [ ] Each action part sets `disable-model-invocation: true`.
- [ ] Each caller in `AGENTS.md`, skills, docs, hooks, and scripts points to the correct part.
- [ ] The action part keeps every procedure step that leaves the source skill.
- [ ] The provider link check exits 0, and `.agro/manifest.json` covers each new skill.
- [ ] `CHANGELOG.md` has an entry under `## [Unreleased]`.

### US-005: Verify the result

**Description:** As an operator, I want independent evidence so that I can trust the new modes.

**Acceptance Criteria:**

- [ ] Two reviewers classify each changed skill. Each skill conforms, is the recorded exception, or is `deferred` in `gate.md`.
- [ ] `triggers.md` records should-trigger and should-not-trigger queries in fresh sessions for each split pair.
- [ ] `evidence/manual-review.md` holds a transcript that shows a flagged skill and an advice skill in a fresh session.

## Summary

`audit.md` classifies the 31 skills. 23 skills have a side effect and no flag. One skill has a flag and no side effect. The operator approved four rulings and the application of the recommendations in one PR. US-001 decides which recommendations are safe, because other skills and unattended runs call some of the skills.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/skill-builder/SKILL.md` | § Side-effect rule, protocol step 2 | The one copy of the rule |
| `.agro/skills/*/SKILL.md` | frontmatter | The mode of each skill |
| `.agro/skills/delegate/SKILL.md` | § Task lifecycle, § Waves | Main caller of `/git`, `/worktrees`, `/prd`, `/escalate` |
| `.agro/manifest.json` | `include`, `retire` | Shipped files |
| `.agro/scripts/link-providers.sh` | link check | Provider links |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| Skill list of a session | Changed | Flagged skills leave the list. The operator types `/name` |

## Storage

N/A. The change edits text files only.

## Architectural Decisions

- `skill-builder` § Side-effect rule is the source of truth.
- A split applies only when no skill and no unattended workflow must start the action part.
- `escalate` stays automatic, because an unattended session has no operator to type the command.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/*skill*.test.ts` | Present cases | Links and required text of the skills |
| `.agro/skills/delegate/scripts/__tests__/next.test.mjs` | Present cases | The `/git` contract |
| Fresh sessions | US-001 and US-005 cases | Load behavior |

## Design Principles

- Make the smallest change that makes a skill conform.
- Move the present text. Do not write new text for the same rule.
- Record a change as `deferred` when the change can stop an unattended workflow.

## Out of Scope

- The behavior of other harnesses for this field.
- A merge of the PR.

## Open Questions

None

## Acceptance Criteria

- [ ] `pnpm run typecheck`, `pnpm run build`, and `pnpm run test` exit 0.
- [ ] CI is green on the PR.
- [ ] The PR body maps R, G, A, and V to evidence.

## Lessons

- A search for a caller by `/name` misses a caller that names the skill without a slash. The audit missed the spec caller this way. Fixed in this PR: `gate.md` defers spec.
- A frontmatter edit of a hash-pinned skill needs a paid replay. The replay of 17 cases cost 13.11 USD. Dropped: the pin does its job. Plan one replay after the last edit of the 13 files.
- A split leaves copies of rules in both halves. Three of the four `/simplify` reviewers found the same copies. Fixed in this PR.
- A wording repair can break a test that pins the wording. The first repair of the supervisor text broke `supervisor-skill.test.ts`, because the worker did not search for the old text in the tests. Fixed in this PR.
- The flag stops the Skill tool only. A file link still lets an agent do the steps. Dropped: the PR records the limit, and no skill uses such a link for flagged steps.
- `audit/SKILL.md` and `audit/references/full.md` describe a locked log append. `audit-run.sh` prints one line to stderr. This text is older than this change. Dropped: it does not change a verdict.
- A split moves a step but can break the callers of the old sequence. `/code-review` found eight such gaps, for example a default workflow that made `/delegate` skip the task setup. The two-reviewer audit checked side effects only and did not find them. Fixed in this PR.
- A repair can open a new gap, so a review that runs only before the repairs is not sufficient. The second `/code-review` found six issues, and two reviews of the repair commits found five and six more. Fixed in this PR.
- `FETCH_HEAD` changes on each fetch of any remote and on a failed fetch. Its time is evidence for one ref only when the file holds the line of that ref. Fixed in this PR.
- A guard that moves from a script to skill text is weaker. `/audit-apply` has its argument checks in a script again. Fixed in this PR.
