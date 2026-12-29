# PRD: Prune the legacy skills

Status: APPROVED

The operator gave this contract and its Definition of Done on 2026-12-28. The contract authorizes US-001 to US-003. US-004 and US-005 wait for the operator decision.

## User Stories

### US-001: Freeze the rubric and record the baseline

**Description:** As an operator, I want a frozen rubric for workflow alignment so that each skill gets the same measure.

**Acceptance Criteria:**

- [ ] `rubric.md` has 6 to 15 criteria, and the weights sum to 1.00.
- [ ] `rubric.md` states the cutoff, and its commit is older than each score.
- [ ] `evidence/scope.md` records the search of `ryaneggz/pages`.
- [ ] `evidence/usage.md` records the use of each skill in the session records.
- [ ] `grades.md` records the baseline round before the candidate round.

### US-002: Grade the candidates and the fold

**Description:** As an operator, I want a score and a verdict for each candidate so that I can decide each removal.

**Acceptance Criteria:**

- [ ] Each candidate has a score from at most 3 graders in 1 batch, and a verdict: keep or remove.
- [ ] Each skill that #1887 created or changed has a score.
- [ ] `grades.md` records a verdict for the `validate-agro` fold.
- [ ] `reports.mjs` accepts each report that enters a mean.

### US-003: Review the changes of #1887 against the vision

**Description:** As an operator, I want a verdict for each change of #1887 so that no change adds machinery for its own sake.

**Acceptance Criteria:**

- [ ] `vision-review.md` gives each change a verdict: aligned, revise, or revert.
- [ ] Each verdict has a reason and `file:line` evidence.
- [ ] `prd.json` has a `blocked` reason, and the branch has no edit outside `.agro/tasks/skill-prune/`.

### US-004: Remove langfuse and the approved skills

**Description:** As an agent, I want only the skills that support the default workflows so that the skill list stays small.

**Acceptance Criteria:**

- [ ] Each approved skill folder is absent, and `langfuse` is absent.
- [ ] No caller, doc, script, test, or manifest entry names a removed skill.
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0.
- [ ] `CHANGELOG.md` has an entry under `## [Unreleased]`.

### US-005: Apply the approved revisions of #1887

**Description:** As an operator, I want each approved revise or revert so that the kept skills match the vision.

**Acceptance Criteria:**

- [ ] Each approved revise or revert is in the diff.
- [ ] The diff has no unapproved change.

### US-006: Verify the result

**Description:** As a reviewer, I want executed evidence so that I can accept the PR with little reading.

**Acceptance Criteria:**

- [ ] `pnpm run typecheck`, `pnpm run build`, and `pnpm run test` exit 0.
- [ ] `evidence/manual-review.md` holds the commands and their observed output.

## Summary

The base is `5d1a8977`. `.agro/skills/` holds 34 skills. The operator keeps 20 skills and removes `langfuse`. The other skills are candidates. The operator reports that `/code-review` replaced most of `/audit`.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/supervisor/SKILL.md` | § Default advisor workflow | Workflow that the rubric measures |
| `.agro/skills.lock` | `skills` | Manifest entries of vendored skills |
| `.agro/manifest.json` | `retire` | Skills that `agro vendor` removes from a checkout |
| `.agro/scripts/link-providers.sh` | `required_files`, `required_execs` | Files that must exist |
| `.claude/protected-paths.txt` | Skill list | Protected skills |
| `.agro/scripts/__tests__/helpers/sandbox-routing.ts` | `instructionFiles` | 13 hash-pinned files. An edit needs a paid replay |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| Skill list of a session | Removed | Each removed skill leaves the list |

## Storage

N/A. The change edits tracked text files only.

## Architectural Decisions

- One frozen rubric scores all skills. A separate frozen rubric compares the two fold options.
- The verdict of a pair follows its source half: `audit` for `audit-apply`, and `health-check` for `health-check-reclaim`.
- A keep-list skill never gets the verdict remove.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/` | Present cases | Links, manifest, and skill text |

## Design Principles

- Delete an obsolete path. Do not leave a dormant alternative.
- Apply YAGNI.

## Out of Scope

- A merge of the PR.
- The `agro config langfuse` and `agro langfuse` commands, and their docs.

## Open Questions

None. The operator decided on 2026-12-28:

- Remove langfuse, behavioral-training, typesafe-ai, t3, health-check with health-check-reclaim, and audit with audit-apply.
- Keep state-machines, and get a proposal for its place in the workflow.
- T3 Code: docs only, no CLI change. One paid replay of about 13 USD.
- D2a: package 2 of `vision-review.md`.
- Move explainer-video to `ryaneggz/pages`. The operator merges that PR before the removal here.

`prd.json` holds the current stories and criteria, which replace the criteria of US-004 and US-005 above.

## Acceptance Criteria

- [ ] The advisor records the operator decision before a removal edit.
- [ ] CI is green on the PR, and the PR is ready. The advisor does not merge.

## Lessons

- Six graders ran at the same time in D2, against the limit of 3. A parallel dispatch of two rounds counts as one load. Each later round ran alone.
- The four `/simplify` angles ran with three reviewers, to keep the limit of 3.
- A guard blocked a read-only search of the US-004 worker, because of an output label. The worker then read the same tracked files with the Read tool instead of a stop. No secret was read. The brief must say: stop at the block and report it.
- Guards also blocked commands of the US-007 workers. The workers dropped each operation.
- A folder name without a trailing slash hides callers. Search for `skills/<name>` with and without the slash.
- `retire` also needs the scripts and tests that a removed skill leaves behind. `/code-review` found this.
- `tmux new-session` with separate arguments starts no shell, so `~/.zshenv` does not load. One quoted string starts the shell first.
- Typecheck and vitest in one worktree at the same time can fail with `ETXTBSY`. Run them one after the other.
- The advisor did not run `next.sh --claim`, because its Stop hook escalates and the contract forbids that.
- Finding, not changed: the hashes of `ci-status`, `delegate`, and `release` in `.agro/skills.lock` do not match their content.
- Finding, not verified: the T3 Code server did not start with the new tmux command. A harmless command did.
- `/code-review` ran two times. Pass 1 found 6 points: 5 repairs, and the stale routing hash that the replay replaced. Pass 2 found 1 gap in `/delegate` § Find the task checkout. The advisor read the diff of its repair.
- A guard blocked the advisor from the removal of an untracked report folder outside the worktree. The folder stays for the operator.
