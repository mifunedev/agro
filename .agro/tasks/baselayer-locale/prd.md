# PRD: UTF-8 locale and 256-color TERM in every mifunetu shell

Status: DRAFT

## User Stories

### US-001: Default LANG and TERM in the mifunetu system zshrc

**Description:** As the operator, I want each interactive zsh on a `mifunetu` node to start with a UTF-8 `LANG` and a 256-color `TERM` so that Herdr renders correctly. The first Herdr client must not decide the result.

**Acceptance Criteria:**

- [ ] `.devcontainer/mifunetu/zshrc` sets `LANG=C.UTF-8` when `LANG` is empty or names a locale that the node does not support.
- [ ] `.devcontainer/mifunetu/zshrc` sets `LC_ALL=C.UTF-8` when `LC_ALL` names a locale that the node does not support, and keeps an empty `LC_ALL` empty.
- [ ] `.devcontainer/mifunetu/zshrc` unsets each `LC_*` category variable other than `LC_ALL` (for example `LC_CTYPE=UTF-8` from a macOS ssh client) when it names a locale that the node does not support, and keeps each supported value unchanged.
- [ ] The locale support check runs one time at shell start, never from `precmd` or `PROMPT`, and needs no new package.
- [ ] `.devcontainer/mifunetu/zshrc` contains the line `[[ -n $TERM && $TERM != xterm ]] || export TERM=xterm-256color`, and no longer contains `[[ -n $TERM ]] || export TERM=xterm-256color`.
- [ ] `.devcontainer/mifunetu/zshrc` keeps `[[ -n $COLORTERM ]] || export COLORTERM=truecolor` and contains no unconditional `export LANG=`, `export LC_ALL=`, or `export TERM=` line.
- [ ] The `mifunetu` stage of `.devcontainer/Dockerfile` does not change, and `.devcontainer/mifunetu/zshrc` contains no `agro` string in any letter case.
- [ ] `.agro/scripts/__tests__/mifunetu-image.test.ts` asserts the `LANG`, `LC_ALL`, and `TERM` rules and replaces the old TERM assertion. The test makes no docker, compose, agro, npm, or process call.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/mifunetu-image.test.ts` exits 0.
- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]` `### Fixed` that states the user-visible effect and links the issue.

### US-002: Live manual review in a local mifunetu image

**Description:** As the operator, I want a live command transcript so that each required behavior has proof. The transcript comes from throwaway containers of a locally built `mifunetu` image.

**Acceptance Criteria:**

- [ ] Before any create, `docker ps -a --filter name=ltm` and `docker volume ls --filter name=ltm` print no resource.
- [ ] `docker build --target mifunetu -t ltm-mifunetu:local -f .devcontainer/Dockerfile .` exits 0.
- [ ] `docker exec -it -u sandbox <ltm container> zsh -l` with `TERM=xterm` and no `LANG` prints `LANG=C.UTF-8`, `locale` reports `LC_CTYPE="C.UTF-8"`, and `TERM=xterm-256color`.
- [ ] (external) An `ssh -t` login to user `sandbox`, with `TERM=xterm` and no `LANG`, prints the same three values. The advisor records reasoned evidence: `agro shell` runs `exec zsh -l` over `ssh -t`, and that shell reads `/etc/zsh/mifunetu.zshrc`. The operator confirms the check live in the post-release walkthrough.
- [ ] A Herdr pane, started from a session with no `LANG` and `TERM=xterm`, prints `LANG=C.UTF-8` and `TERM=xterm-256color`.
- [ ] A shell started with the supported user value `LANG=C.UTF-8`, `LANG=POSIX`, `LC_ALL=POSIX`, or `TERM=screen-256color` keeps that value unchanged.
- [ ] A shell started through `docker exec` with `LANG=en_US.UTF-8` prints `LANG=C.UTF-8`, and a shell started with `LC_ALL=en_US.UTF-8` prints `LC_ALL=C.UTF-8`. In both shells `locale` reports `LC_CTYPE="C.UTF-8"` and prints no `Cannot set` warning.
- [ ] Each `ltm` container, volume, and image that the story creates is removed, and `docker ps -a --filter name=ltm`, `docker volume ls --filter name=ltm`, and `docker images --filter reference='ltm*'` print no resource at the end.
- [ ] The transcript is in `.agro/tasks/baselayer-locale/evidence/manual-review.md`.

## Summary

Verified current state:

- `.devcontainer/Dockerfile` line 1 starts the stage `mifunetu` from `node:24.22.1-trixie-slim`. No file in `.devcontainer/` sets `LANG` or an `LC_*` variable. A shell is in the POSIX locale unless the client sends a locale.
- `.devcontainer/mifunetu/zshrc` sets `TERM=xterm-256color` only when `TERM` is empty. `docker exec -it` sets `TERM=xterm`, so `TERM` stays `xterm`.
- The `mifunetu` stage copies `.devcontainer/mifunetu/zshrc` to `/etc/zsh/mifunetu.zshrc` and sources it from the end of `/etc/zsh/zshrc`. Each interactive zsh reads it: the `docker exec` path, the `ssh -t` path of `agro shell` to a docker hand, and each Herdr pane shell.
- The sshd configuration in `START_SCRIPT` of `.agro/cli/src/lib/hands/docker-provider.ts` has `SetEnv` for `SANDBOX_*` only and no `AcceptEnv`. An image `ENV` does not reach an sshd login session.
- The Herdr server keeps the environment of the first client that starts it. Each later pane inherits that environment.

Selected approach: change two conditional defaults in `.devcontainer/mifunetu/zshrc`. `LANG` has the lowest precedence of the locale variables, so a default `LANG` never overrides a user-set `LC_ALL` or `LC_*` value. glibc in Debian trixie has a built-in `C.UTF-8` locale, so the image needs no `locales` package. The zshrc covers all three entry paths with one change, and an image `ENV` would not cover the ssh path.

## Key Integration Points
| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.devcontainer/mifunetu/zshrc` | `TERM` and `LANG` defaults | System zsh defaults of the baselayer |
| `.devcontainer/Dockerfile` | stage `mifunetu`, `COPY .devcontainer/mifunetu/zshrc /etc/zsh/mifunetu.zshrc` | Installs the zshrc; no change |
| `.agro/scripts/__tests__/mifunetu-image.test.ts` | `describe("mifunetu system zsh default")` | Static contract of the zshrc |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `START_SCRIPT` | sshd configuration of a docker hand; no change |
| `CHANGELOG.md` | `## [Unreleased]` | Changelog entry |

## Interface Integration Points
| Surface | Change Type | Description |
|---|---|---|
| Interactive zsh on a `mifunetu` node | Changed default | `LANG=C.UTF-8` when `LANG` is empty; `TERM=xterm-256color` when `TERM` is empty or `xterm` |

## Storage
N/A: the change is a shell startup default and keeps no state.

## Architectural Decisions

- The baselayer zshrc is the single source of the shell defaults. The fix stays in the `mifunetu` stage files, and the baselayer stays agro-free (ADR #1635, ADR #1756).
- A supported user-set `LANG`, `LC_ALL`, or `LC_*` value wins. A `TERM` other than empty or `xterm` wins.
- Debian `sshd_config` has `AcceptEnv LANG LC_*`, so an ssh client can send a locale that the node does not have, for example `LANG=en_US.UTF-8` from WSL. Programs then fall back to the non-UTF-8 C locale. The zshrc replaces an unsupported `LANG` or `LC_ALL` with `C.UTF-8`. The check runs one time at shell start (supervisor direction on PR #1761).

## Test Plan (TDD)
| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/mifunetu-image.test.ts` | LANG default line present; TERM default line covers empty and `xterm`; COLORTERM line kept; no unconditional export | The zshrc contract of US-001 |
| `.agro/tasks/baselayer-locale/evidence/manual-review.md` | docker exec, ssh, Herdr pane, user override | The live behavior of US-002 |

## Design Principles

- Choose the smallest change that covers every entry path.
- Keep the baselayer agro-free.
- Never override a value that the user sets.

## Out of Scope

- `AcceptEnv` or `SendEnv` in the sshd configuration of a docker hand.
- An image `ENV LANG`, which does not reach an sshd login session.
- A `locales` package or a locale other than `C.UTF-8`.
- bash login shells.

## Open Questions
None

## Acceptance Criteria
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/mifunetu-image.test.ts` exits 0.
- [ ] The transcript proves required behaviors 1 to 4 live in a locally built `mifunetu` image.
- [ ] The `mifunetu` stage contains no agro string.
- [ ] No `ltm` resource remains after the live review.

## Lessons

- The first `/code-review` found that an unsupported `LC_*` value (macOS `LC_CTYPE=UTF-8`) overrides the `LANG` default. The fix is in this PR (`89e879c8`). The second pass found nothing.
- The early finding "sshd has no AcceptEnv" was incomplete. Debian `sshd_config` has `AcceptEnv LANG LC_* COLORTERM NO_COLOR`, and the Debian ssh client sends `LANG LC_*`. A default must handle an unsupported forwarded value, not only an empty one.
- Herdr 0.7.4 sets the pane `TERM` itself. In a pane, `LANG` is the value that the fix changes.
- `brief.md` and `evidence/` are gitignored. Add them with `git add -f`.
- The upgrade smoke test installs harnesses from the live npm registry. A registry propagation gap (`ETARGET` for `@aws-sdk/credential-provider-login@^3.973.0`) failed it one time, and a rerun passed.
- The ssh criterion is external with reasoned evidence, because the secret-exposure guard denied the throwaway key. The operator confirms it after the release.
- Guard events:
  - Taken remedy: `analysis.unsupported-heredoc` denied a python stdin edit of `prd.md`. The advisor used the Edit tool, which is the remedy that the guard names.
  - Disclosed: `analysis.strict-unparseable` denied a compound logging command. The advisor ran simple commands.
  - Disclosed: the secret-exposure guard denied a `/proc/<pid>/environ` read. The advisor did not retry it.
  - Disclosed: the secret-exposure guard denied the throwaway ssh key creation. The advisor did not retry it.
