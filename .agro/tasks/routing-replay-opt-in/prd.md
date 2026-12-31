# PRD: Make the routing replay opt-in and define live spend

Status: DRAFT

## User Stories

### US-001: Define live spend

**Description:** As an advisor, I want one definition of live spend so that a USD estimate of subscription tokens does not stop my run.

**Acceptance Criteria:**

- [ ] `.agro/skills/delegate/SKILL.md` § Task lifecycle defines live spend as billed external node, infrastructure, or API spend. The examples are a cloud VM, a paid provider resource, and a billed external API.
- [ ] The same paragraph states that the tokens of native subagents on a subscription are not live spend. A USD estimate of those tokens is also not live spend.
- [ ] The same paragraph states that the advisor never sets `blocked` to get USD approval for a replay on subscription subagents.
- [ ] The `delegate/SKILL.md` diff has one hunk, at the sentence "If an action needs live spend".
- [ ] The escalation table in `.agro/skills/escalate/SKILL.md` names live spend and links to the definition in `/delegate`. The frontmatter does not change.
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0.

### US-002: Make the observed replay opt-in

**Description:** As a contributor, I want the observed routing replay to run only on request. Then an unrelated edit to a hashed file does not fail `pnpm test`.

**Acceptance Criteria:**

- [ ] `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0 and reports the observed replay as skipped. Each grader and schema test runs.
- [ ] `pnpm run eval:routing` runs the observed replay and exits 0 on the current record.
- [ ] After an added byte in `docs/lifecycle-commands.md`, the first command exits 0. `pnpm run eval:routing` exits 1 with `stale source: instructionSha256`.
- [ ] A unit test fails when the `eval:routing` script does not set the flag that the observed replay reads.
- [ ] `git diff origin/development` shows no change to `cases.json`, `decisions.json`, `helpers/sandbox-routing.ts`, or one of the 13 hashed files.
- [ ] `docs/contributing.md` § Routing replay states the purpose of the replay, when to run the replay, and when a run is live spend. The section also gives the steps to run the replay and to record the result.
- [ ] `.agro/scripts/README.md` points to that section.
- [ ] `CHANGELOG.md` `## [Unreleased]` has one line for the opt-in replay and one line for the live spend definition.
- [ ] Typecheck passes.

### US-003: Capture the manual review evidence

**Description:** As a reviewer, I want a transcript of the default run and the opt-in run so that I can confirm the new behavior.

**Acceptance Criteria:**

- [ ] `.agro/tasks/routing-replay-opt-in/evidence/manual-review.md` holds the commands, the trimmed output, and the exit status of the default run and of `pnpm run eval:routing`.
- [ ] The transcript holds both commands with a changed `docs/lifecycle-commands.md`, and the step that restores the file.
- [ ] `git status --porcelain docs/lifecycle-commands.md` prints nothing after the story.

## Summary

`sandbox-routing.test.ts` holds two groups. The first group tests the grader and the schema with synthetic records. The second group grades `decisions.json` against the current bytes of 13 instruction files. A byte change in one of these files fails the second group in `pnpm test` and in CI. The only repair is a replay of 17 fresh agents. The last 5 pull requests that changed `decisions.json` each ran that replay.

The operator values the replay as a measure of steps, dollars, and tokens for each correct outcome. This task keeps the replay and its data. An environment flag, `AGRO_ROUTING_REPLAY=1`, turns on the second group, and the `eval:routing` package script sets the flag.

`/delegate` tells the advisor to block on live spend, but `/delegate` does not define the term. Advisors read the USD estimate of subscription tokens as live spend.

The `/state-machines` step does not apply. The plan changes no state that a retry, a crash, a timeout, or a second writer can reach.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | `sandbox routing observed replay` | Opt-in group |
| `.agro/scripts/__tests__/helpers/sandbox-routing.ts` | `gradeObservedFile`, `sourceProvenance`, `instructionFiles` | Grader and provenance; no change |
| `package.json` | `scripts` | Holds `eval:routing` |
| `.agro/skills/delegate/SKILL.md` | § Task lifecycle | Definition of live spend |
| `.agro/skills/escalate/SKILL.md` | § When to escalate | Refers to the definition |
| `docs/contributing.md` | § Routing replay | Procedure |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `pnpm run eval:routing` | New | Runs the observed replay check |
| `AGRO_ROUTING_REPLAY` | New | The value `1` turns on the observed replay group |
| `pnpm test` | Changed | Skips the observed replay group |

## Storage

N/A. `cases.json` and `decisions.json` keep their paths and schema.

## Architectural Decisions

- The group stays in the same test file. Vitest reports it as skipped, so the opt-in state is visible in each run.
- The check spends nothing, because the check grades the recorded decisions. The replay driver runs the agents and rebuilds the record.
- The documentation refers to the existing driver. This task adds no second driver.
- `/delegate` is the only owner of the live spend definition. `/escalate` links to the definition in `/delegate`.
- The affected surfaces are the canonical skills, the public documentation, and the verification. Lifecycle door, host and sandbox, scaffold, and process surfaces are not applicable, because no runtime behavior changes.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | `eval:routing` sets the replay flag | The script and the group use the same flag |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | Existing grader and schema tests | No loss of deterministic coverage |

## Design Principles

- Keep the smallest change that removes the passive failure.
- Add no comments to tracked code.
- Keep the `delegate/SKILL.md` edit local, because PR #1899 also changes that file.

## Out of Scope

- A new replay run.
- A shared replay driver.
- A change to the 17 cases, the oracles, or the 13 hashed files.
- A scheduled CI job for the replay.

## Open Questions

None

## Acceptance Criteria

- [ ] `pnpm test`, `pnpm run typecheck`, and `pnpm run build` pass, or each failure is in the recorded baseline.
- [ ] CI is green on the pull request.
- [ ] `git status -sb` in the task worktree shows no change and no unpushed commit.

## Lessons

1. **A gate on a whole test group can hide more than the intended check.**
   - Evidence: the first version also skipped the schema, route, and `casesSha256` checks of `decisions.json`. The code review found this gap.
   - Outcome: fixed in this PR. The default run grades the record, and only the instruction hash is opt-in.
2. **A subscription login does not prove that the replay is free of charge.**
   - Evidence: the driver starts `claude -p`, and an API key overrides a subscription login. The simplify and security pass found this gap.
   - Outcome: fixed in this PR. The procedure examines the credential before the `run` step.
3. **The replay procedure lacked a recovery path, a Node version, and the `git add -f` step.**
   - Evidence: the security pass and the code review compared the text with the driver source and `.gitignore`.
   - Outcome: fixed in this PR.
4. **Paid extra usage on a subscription account can bill a replay after the plan limit.**
   - Evidence: finding of the second review pass.
   - Outcome: dropped. The operator rule for this task says that an advisor does not block on a subscription replay. The final report gives this limit to the operator.
5. **The secret-exposure guard denied two commands in this task.**
   - Evidence: the advisor sent one command that counted a supervisor variable in the environment. The advisor dropped that read and ran the unrelated repository reads of the same command in a separate call. A worker sent an edit script that contained the text `process.env`. After the denial, the worker made the same source edit with the Edit tool and did not ask the operator first. Neither command printed an environment value.
   - Outcome: dropped. The report discloses both events, and later briefs told the worker to stop on a denial.
6. **The advisor ran the acceptance checks in the task worktree, not in the main checkout.**
   - Evidence: the main checkout had a tracked change in `agro.json` that is not part of this task, and other sessions use that checkout.
   - Outcome: dropped. The section `/git` § Isolating in-flight work permits the worktree.
