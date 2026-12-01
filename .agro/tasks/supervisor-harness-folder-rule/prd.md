# PRD: Harness folder rule on agro-supervisor

Status: DRAFT

## User Stories

### US-001: Add the agro-supervisor harness folder rule

**Description:** As the operator, I want a standing harness folder rule in the supervisor skill so that no supervised work on `agro-supervisor` starts from another directory. The rule covers every session, advisor spawn, and workspace operation on that machine.

**Acceptance Criteria:**

- [ ] `.agro/skills/supervisor/SKILL.md` has a `### Harness folder rule on agro-supervisor` subsection inside `## Role boundary`, after the behavior table and before `## Monitor capabilities`.
- [ ] The subsection states that the rule applies only on the `agro-supervisor` machine, and that the rule does not apply on `agro-sbx-local` or on any other machine.
- [ ] The subsection states that on `agro-supervisor` every session, every advisor spawn, and every workspace operation starts from `~/.agro/workspaces/harness`, and that an action that does not start from that folder is a violation.
- [ ] The subsection gives a machine check that uses `hostname`, and a working-directory check that compares the resolved pane directory from `herdr pane get` with the harness folder.
- [ ] `git grep -c "~/.agro/workspaces/harness" -- .agro/skills/supervisor/SKILL.md` prints a count of 1 or more.
- [ ] `.agro/skills/delegate/SKILL.md` has exactly one new line, and the line points to the supervisor subsection by its heading without a copy of the rule text.
- [ ] `CHANGELOG.md` has exactly one new line under `## [Unreleased]` in `### Changed`, and the line links the task PR.
- [ ] `git diff --name-only origin/development...HEAD` lists no path under `.claude/`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/supervisor/SKILL.md` exits 0.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/delegate/SKILL.md` exits 0.

## Summary

The operator decided to add a machine-scoped standing rule. The rule applies only on the `agro-supervisor` machine. Every session, advisor spawn, and workspace operation on `agro-supervisor` must start from the harness folder `~/.agro/workspaces/harness`. A start from another folder is a violation.

Verified current state:

- `.agro/skills/supervisor/SKILL.md` Duty 1 has only a sandbox example `herdr tab create --workspace w7 --cwd /home/sandbox/harness` and an instruction to confirm the resolved working directory with `herdr pane get`. That text is not this rule.
- `.agro/skills/delegate/SKILL.md` § Waves item 14 has only a parallel-shell working-directory rule. That text is not this rule.
- `agro-supervisor` is the exe.dev brain VM name. `.agro/cli/src/commands/__tests__/hands-exedev.test.ts` uses `hostname: () => "agro-supervisor"` and `"agro-supervisor.exe.xyz"`.
- `~/.agro/workspaces/harness` is the default harness root in `.agro/cli/src/cli.ts` and `.agro/cli/src/commands/hands.ts`.

Selected approach: put the full rule in `## Role boundary` of the supervisor skill. The rule governs all duties, not only tab creation in Duty 1. The delegate skill gets one pointer line. The changelog gets one entry.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/supervisor/SKILL.md` | `## Role boundary` | Holds the full machine-scoped rule |
| `.agro/skills/delegate/SKILL.md` | `## Waves` | Holds one pointer line to the supervisor rule |
| `CHANGELOG.md` | `## [Unreleased]` `### Changed` | Records the user-visible workflow change |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| Supervisor skill | Added rule | Machine-scoped harness folder rule for `agro-supervisor` |
| Delegate skill | Added pointer | One line that names the supervisor rule |

## Storage

N/A. The change edits prose in skill files and stores no state.

## Architectural Decisions

- The supervisor skill is the only source of the rule. The delegate skill holds a pointer, not a copy.
- Edit only the canonical `.agro/` sources. The `.claude/` paths are mirrors.
- Placement: `## Role boundary`, because the rule constrains sessions and workspace operations across every duty. Duty 1 already holds the working-directory confirmation step, and the rule refers to that step instead of a second copy.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/skills/ste/scripts/ste-check.sh` | Run against both skill files | STE conformance of the new text |
| `pnpm test` | Existing skill and link suites | No regression in skill structure or mirrors |

## Design Principles

- One source of truth for each policy.
- Keep the change to the smallest realistic edit.
- Scope the rule to one machine and state the scope explicitly.

## Out of Scope

- Changes to the sandbox example `--cwd /home/sandbox/harness` in Duty 1.
- Changes to `.claude/` mirrors, `envctl`, any `.env` file, or the sandbox environment.
- A manual review evidence story: the change has no user interface, server, CLI, or API change.

## Open Questions

None

## Acceptance Criteria

- [ ] Every US-001 criterion passes on the task branch.
- [ ] `pnpm test` exits 0, or each failure also appears in `evidence/baseline.md`.

## Lessons
