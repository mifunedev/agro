# PRD: Record the dedicated VM statement one time per machine

Status: APPROVED by the task brief

## User Stories

### US-001: Detect an isolated node from marker files

**Description:** As a supervisor, I want one executable isolation check so that a recorded dedicated VM passes without a new operator statement in each session.

**Acceptance Criteria:**

- [ ] `.agro/skills/supervisor/SKILL.md` § Harness folder and operator rules holds one Bash block that defines and runs `isolated_node`.
- [ ] The block prints the first marker that exists and exits 0. The markers are `/etc/agro/sandbox`, `/etc/mifunetu-contract`, `/.dockerenv`, and `/etc/agro/dedicated-vm`.
- [ ] Without a marker, the block prints nothing on stdout, prints a message on stderr, and exits nonzero.
- [ ] A test proves that the block names the three constants of `.agro/cli/src/lib/execution/detect.ts` and `/etc/agro/dedicated-vm`, and no other marker.
- [ ] A test proves that a harness folder without a marker does not pass the check.
- [ ] The skill states that only the operator creates `/etc/agro/dedicated-vm`, one time per machine, and never on a personal laptop host. The skill states that an agent never creates the file.
- [ ] The skill gives the operator command `sudo install -D -m 0644 /dev/null /etc/agro/dedicated-vm`.
- [ ] The new tests fail against the skill text of `origin/development`.
- [ ] The harness root block and the Antigravity CLI mapping stay byte-identical, and their existing tests pass.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/supervisor/SKILL.md` exits 0.

### US-002: Document the dedicated VM marker

**Description:** As an operator, I want the marker in the security page so that I can record a dedicated VM one time.

**Acceptance Criteria:**

- [ ] `docs/security-considerations.md` § 4 names `/etc/agro/dedicated-vm`. The page gives one command that creates the file and one command that removes the file.
- [ ] The page warns the operator not to create the file on a personal laptop host. The page states that AGRO does not verify the statement.
- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]` that links the issue.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh docs/security-considerations.md` exits 0.

### US-003: Capture the review evidence

**Description:** As a reviewer, I want a command transcript so that I can confirm the check on a real VM.

**Acceptance Criteria:**

- [ ] `.agro/tasks/supervisor-isolation-marker/evidence/manual-review.md` records the block from the skill on this VM, with the output and the exit status.
- [ ] The transcript records the pass path with the markers under a new temporary directory. The run does not write to `/etc`.
- [ ] The transcript records the cleanup of the temporary directory.

## Summary

PR #1851 added an isolation check to `/supervisor`. A dedicated VM has no container marker, so the check requires an operator statement in each session. The statement is a stable fact about the machine. This change stores the statement in one marker file.

Verified facts:

- `.agro/cli/src/lib/execution/detect.ts` already owns three marker paths: `/etc/agro/sandbox`, `/etc/mifunetu-contract`, and `/.dockerenv`. The skill omits `/etc/mifunetu-contract`.
- This VM has none of the three files and no `/etc/agro` folder.
- `~/.agro/config.json` and `~/.agro/workspaces/harness` also exist on a laptop host. They do not prove isolation.
- `https://exe.dev/docs/machines.md` lets a user register a personal machine, with the example name `my-laptop`. An exe.dev signal therefore does not prove a dedicated VM.
- The exe.dev documentation does not define a file that identifies a VM.

Affected surfaces from `AGENTS.md`:

| Surface | Status |
|---|---|
| Host and sandbox | Applied: the check reads files on the current node |
| Lifecycle door | Not applicable: no `agro` verb changes |
| Canonical and provider surfaces | Applied: edits stay in `.agro/`, and the link check runs |
| Root and scaffold | Applied to the root. The scaffold has no copy of this text |
| Interactive and headless processes | Not applicable: no process changes |
| Local and remote operation | Applied: a recorded VM needs no operator at launch |
| Parallel operation | Not applicable: the check only reads files |
| Public documentation | Applied: the security page |
| Verification | Applied: the supervisor skill test, the STE checker, the link check, and CI |

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/supervisor/SKILL.md` | § Harness folder and operator rules, Isolation check | Owns the check |
| `.agro/cli/src/lib/execution/detect.ts` | `SANDBOX_MARKER_FILE`, `MIFUNETU_CONTRACT_FILE`, `DOCKERENV_FILE` | Owns the image and container marker paths; read only |
| `.agro/scripts/__tests__/supervisor-skill.test.ts` | `rootBlock` | Expects one Bash block in the section; must select by function name |
| `docs/security-considerations.md` | § 4, Dedicated VM | Public boundary statement |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `/supervisor` | Changed rule | Accepts a recorded dedicated VM |
| `/etc/agro/dedicated-vm` | Added file contract | Records the operator statement |

## Storage

One empty file, `/etc/agro/dedicated-vm`, on each dedicated VM. Root owns the file. The file stays outside `$HOME`, so a copy of the home folder does not carry the statement to a laptop.

## Architectural Decisions

- The operator statement stays the evidence. The file stores the statement, and no code guesses.
- A new file is necessary. `/etc/agro/sandbox` on a VM would change the execution target of `agro`.
- `detect.ts` does not change. A dedicated VM is a host for the `agro` CLI, not a sandbox.
- The check rejects provider and hypervisor signals, because a personal machine can also show them.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/supervisor-skill.test.ts` | each marker alone, no marker, harness folder without a marker, marker list equals the `detect.ts` constants plus the VM marker | US-001 |
| `.agro/scripts/__tests__/supervisor-skill.test.ts` | existing root block and Antigravity CLI cases | PR #1851 behavior stays |

## Design Principles

- Keep one source of truth for each marker path.
- Preserve human judgment where automation cannot prove the decision.
- Use the smallest change that removes the repeated prompt.

## Out of Scope

- Changes to `agro` verbs, node profiles, and VM provisioning.
- Creation of the marker on this VM. The operator runs that command.
- Automatic detection of a personal laptop.

## Open Questions

None

## Acceptance Criteria

- [ ] The supervisor test file passes.
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0.
- [ ] Typecheck and build exit 0.
- [ ] CI is green on the PR head.

## Lessons

- **The blocker report could weaken the check.** Evidence: the first code review. The skill sent the marker command to the operator without the laptop condition. Outcome: fixed in this PR. The report now asks whether the machine is a dedicated VM. The report gives the command for a dedicated VM only, and names the container sandbox for a laptop.
- **A new marker needs a step for each existing machine.** Evidence: the first code review. A statement in a brief no longer permits a launch, and no text told the operator. Outcome: fixed in this PR. The skill, the security page, and the changelog state the step.
- **A provider signal does not prove a dedicated VM.** Evidence: `https://exe.dev/docs/machines.md` lets a user register a personal machine, with the example name `my-laptop`. Outcome: fixed in this PR. The check reads only marker files.
- **The supervisor skill omitted one image marker.** Evidence: `detect.ts` owns `/etc/mifunetu-contract`, and the old check did not name it. Outcome: fixed in this PR. A test compares the block with the `detect.ts` constants.
- **The marker holds no machine ID.** Evidence: the security review noted that a disk clone or a restore of `/etc` also copies the file. Outcome: dropped, because the operator owns the statement and can remove the file.
- **No hook stops an agent that creates the marker.** Evidence: the security review found only a text rule. Outcome: dropped, because the finding is below the report threshold and the security page states that AGRO does not verify the statement.
- **The simplify pass found two test-only duplicates.** Evidence: commit `190e12ba`. Outcome: fixed in this PR.
- **The advisor changed the tree while a worker was active.** Evidence: a red check replaced `SKILL.md` and overwrote an uncommitted worker edit. Outcome: dropped, because the finding is a process observation. Each later red check ran after the worker stopped.
- **The worker committed before it acted on an STE finding.** Evidence: repair round 1 of US-001 in `c3a6a72d`. Outcome: dropped, because the STE checker caught the finding.
- **Seven `zsh` tests fail on this VM.** Evidence: `evidence/baseline.md` records the same failures before the change. Outcome: dropped, because CI installs `zsh` and passes.
