# PRD: SHELL is the login shell in every mifunetu docker exec session

Status: DRAFT

## User Stories

### US-001: Set SHELL in the mifunetu image

**Description:** As the operator, I want `SHELL=/bin/zsh` in each `docker exec` session on a `mifunetu` node. A Herdr server started from that session then runs zsh in each pane.

**Acceptance Criteria:**

- [ ] The `mifunetu` stage of `.devcontainer/Dockerfile` contains the line `ENV SHELL=/bin/zsh` after the `useradd -m -u 1000 -s /bin/zsh sandbox` line.
- [ ] `.devcontainer/Dockerfile` contains `ENV SHELL=` one time only, and the `base` stage does not contain `ENV SHELL`.
- [ ] The `mifunetu` stage adds no `agro` string in any letter case, and `.devcontainer/mifunetu/zshrc` does not change.
- [ ] `.agro/scripts/__tests__/mifunetu-image.test.ts` asserts the three rules above. The test reads files only and makes no docker, compose, agro, npm, or process call.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/mifunetu-image.test.ts` exits 0.
- [ ] `hadolint .devcontainer/Dockerfile` reports no new finding.
- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]` `### Fixed` that states the user-visible effect and links the issue.

### US-002: Live manual review in a local mifunetu image

**Description:** As the operator, I want a live command transcript so that each required behavior has proof. The transcript comes from throwaway `ltm` containers of a locally built `mifunetu` image.

**Acceptance Criteria:**

- [ ] Before each create, `docker ps -a --filter name=ltm`, `docker volume ls --filter name=ltm`, and `docker images --filter reference='ltm*'` print no resource.
- [ ] `docker build --target mifunetu -t ltm-mifunetu:local -f .devcontainer/Dockerfile .` exits 0.
- [ ] `docker exec -it -u sandbox -w /home/sandbox <ltm container> zsh -l` prints `SHELL=/bin/zsh` for `echo "SHELL=$SHELL"`.
- [ ] `docker exec -it -u sandbox <ltm container> bash` and `docker exec -it -u sandbox <ltm container> sh` each print `SHELL=/bin/zsh`.
- [ ] `docker exec -it -u sandbox -e SHELL=/bin/bash <ltm container> zsh -l` prints `SHELL=/bin/bash`.
- [ ] A Herdr pane, started from a `docker exec -it -u sandbox <ltm container> zsh -l` session, runs `zsh`: `ps -o comm= -p <pane pid>` prints `zsh`, and the pane shows the `mifunetu` prompt. No check reads `/proc/<pid>/environ`.
- [ ] The same Herdr check on `ghcr.io/mifunedev/mifunetu:0.51.1` shows the pane process `sh` and the bare `$ ` prompt.
- [ ] Each `ltm` container, volume, and image that the story creates is removed, and the three `ltm` filters print no resource at the end.
- [ ] The transcript is in `.agro/tasks/baselayer-shell/evidence/manual-review.md`.
- [ ] (external) The operator confirms a zsh Herdr pane on `agro-sbx-grad` after the operator recreates it on `mifunetu:0.51.2`. The advisor does not touch `agro-sbx-grad`.

## Summary

Verified current state, from the supervisor's read-only checks on `agro-sbx-grad` (`mifunetu:0.51.1`):

- `docker exec -it -u sandbox -w /home/sandbox agro-sbx-grad zsh -l` leaves `SHELL` empty. `docker exec` copies the image environment and sets no `SHELL`. Only a login program such as `sshd` or `su -` sets `SHELL` from passwd.
- The passwd shell of user `sandbox` is `/bin/zsh` (`useradd -m -u 1000 -s /bin/zsh sandbox` in the `mifunetu` stage).
- Herdr 0.7.4 starts each pane with `$SHELL` and falls back to `/bin/sh`. The Herdr server inherits the environment of its first client. A Herdr server started from a `docker exec` session therefore runs `/bin/sh` panes, with the bare `$ ` prompt and no zsh configuration.
- A VS Code attach sets `SHELL`, so Herdr started from VS Code gets zsh panes.

Selected approach: add `ENV SHELL=/bin/zsh` to the `mifunetu` stage. The line is the smallest change that covers zsh, bash, and sh `docker exec` sessions. `docker exec -e SHELL=<value>` overrides an image `ENV`, so a user-set value stays unchanged. `sshd` and `su -` set `SHELL` from passwd and do not read the image value.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.devcontainer/Dockerfile` | `mifunetu` stage, `useradd -m -u 1000 -s /bin/zsh sandbox` | The new `ENV SHELL=/bin/zsh` line follows the user creation. |
| `.agro/scripts/__tests__/mifunetu-image.test.ts` | `stage()`, `mifunetuText`, `baseText`, "holds %s", "does not repeat the general layer %s" | Static assertions for the new line. |
| `CHANGELOG.md` | `## [Unreleased]` | The `### Fixed` entry. |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| Image environment of `mifunetu` and each image built from it | Added variable | `SHELL=/bin/zsh` in each `docker exec` and `docker run` process that sets no `SHELL`. |

## Storage

N/A. The change sets an image environment variable and stores no state.

## Architectural Decisions

- The image `ENV` is the source of `SHELL` for processes that no login program starts. The passwd entry stays the source for `sshd` and `su -`.
- The fix lives in the `mifunetu` stage, because the empty `SHELL` affects every node. The line holds no `agro` string, so the baselayer stays agro-free (ADR #1635, #1756).
- The `base` stage runs oh-my-zsh through `su - sandbox -c`. `su -` sets `SHELL` from passwd, so the new `ENV` does not change that build step.
- A zshrc rule does not cover bash and sh sessions. The `ENV` line covers all three.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/mifunetu-image.test.ts` | the `mifunetu` stage holds `ENV SHELL=/bin/zsh` after the `useradd` line | US-001 criterion 1 |
| `.agro/scripts/__tests__/mifunetu-image.test.ts` | the Dockerfile has one `ENV SHELL=` line; the `base` stage does not repeat `ENV SHELL` | US-001 criterion 2 |
| `.agro/tasks/baselayer-shell/evidence/manual-review.md` | live `docker exec` and Herdr pane checks | US-002 |

## Design Principles

- Choose the smallest change that makes the correct behavior unsurprising.
- Keep the baselayer agro-free.
- Prove each behavior live in throwaway `ltm` resources. Remove each resource.

## Out of Scope

- A change to Herdr or to its `/bin/sh` fallback.
- A change to `agro-sbx-grad`. The operator owns that container.
- A `SHELL` value for user `root`. The image default user is `sandbox`.

## Open Questions

None.

## Acceptance Criteria

- [ ] Each story passes.
- [ ] CI is green on the pull request head.
- [ ] `ghcr.io/mifunedev/mifunetu:0.51.2` and `@mifune/agro@0.51.2` are published.

## Lessons

- The 0.51.1 locale and TERM block in `.devcontainer/mifunetu/zshrc` stays. The operator asked `/simplify` to drop each rule that a live check shows a shell no longer needs. Evidence: section 3 of `evidence/manual-review.md`. Each rule changes a live result, and the `SHELL` fix replaces no rule. Outcome: dropped, because nothing is removed.
- `/simplify` folded three overlapping `SHELL` tests into one ordering and count test. The `holds` row and the base-stage `ENV SHELL` row repeated the count test. Evidence: commit `16b01717`, 102 tests in the file. Outcome: fixed in this PR.
- `/simplify` proposed `ENV LANG=C.UTF-8` in the `mifunetu` stage, so that a process that zsh does not start also gets a UTF-8 locale. Evidence: no stage and no compose file sets `LANG`. Outcome: dropped, because the change is outside the scope of #1763 and the operator asked for removals only.
- `/simplify` proposed a cache in `_locale_ok`, so that one locale value is checked one time. Evidence: one `locale` process for each set locale variable, about 1 to 3 ms each. Outcome: dropped, because a typical session sets only `LANG`.
- `/code-review` reported that US-002 passes while its operator criterion is open. Evidence: `/prd` labels that criterion `external`, and an `external` criterion does not block Close. The advisor tracks it in the PR under "What remains unverified". Outcome: dropped, because the record follows the `/prd` rule.
- The guard denied the US-001 worker a Python edit on stdin (`analysis.unsupported-heredoc`). The worker used the Edit tool, which is the named remedy. Evidence: the US-001 worker report. Outcome: dropped, because the remedy worked and no workaround occurred.
- A Herdr client with no terminal size gives a 4-column pane and starts a second server. Evidence: section 2 of `evidence/manual-review.md`. Use `stty cols 160 rows 40` inside `script -qec`. Outcome: dropped, because this is tooling friction.
- bash sets `SHELL` from passwd when the variable is empty. zsh and sh do not. Evidence: section 1 of `evidence/manual-review.md`, the 0.51.1 column. Outcome: dropped, because the image `ENV` covers all three shells.
