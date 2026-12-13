# PRD: Hand shell and cross-provider hands list

Status: DRAFT

## User Stories

### US-001: Brain-local hand description store

**Description:** As an agent on a brain, I want one file with a short description per hand so that I can pick a hand.

**Acceptance Criteria:**

- [ ] A new module `.agro/cli/src/lib/hands/descriptions.ts` reads and writes `hands.json` in the directory that `hostStateHome(env, home)` returns.
- [ ] Each key has the form `<provider>:<name>`, and each value is a string.
- [ ] A write goes to a temp file in the same directory, then `renameSync` replaces `hands.json`.
- [ ] Two writes that start at the same time both keep their keys. A unit test proves this with a lock file that the module creates with flag `wx`.
- [ ] A missing `hands.json` reads as an empty map. A malformed `hands.json` returns an error that names the path.
- [ ] `prune(provider, liveNames)` removes each key of `provider` whose name is not in `liveNames`, and keeps the keys of other providers.

### US-002: List hands across all providers

**Description:** As an agent on a brain, I want `agro hands list` to show every provider so that I see each hand of this brain.

**Acceptance Criteria:**

- [ ] Without `--provider`, `agro hands list` runs the preflight and `list()` of `console`, `exedev`, and `docker`, in that order.
- [ ] Each preflight stops after 5 seconds and counts as a failure.
- [ ] When a provider fails, stderr gets one line `skipped <provider>: <reason>`, and the other providers still print rows.
- [ ] When at least one provider answers, the command exits 0. When no provider answers, the command exits 1.
- [ ] The text output is one table with the columns `NAME`, `PROVIDER`, `STATUS`, and `DESC`. `DESC` shows `-` when no description exists.
- [ ] Each `--json` row keeps every key that the provider printed before this change, and adds the keys `provider` and `desc`.
- [ ] With `--provider <p>`, the command lists only provider `<p>`. A preflight failure of `<p>` exits 2, as before.
- [ ] After a provider answers, the command calls `prune` for that provider. A provider that fails gets no prune.

### US-003: Set hand descriptions

**Description:** As an agent on a brain, I want to set and change a hand description so that the list stays useful.

**Acceptance Criteria:**

- [ ] `agro hands create --desc "<text>"` stores `<text>` under the key of the created hand for each provider.
- [ ] With `--count <N>`, each created hand gets the same description.
- [ ] A new verb `agro hands describe <hand> "<text>"` resolves `<hand>` through the selected provider and stores `<text>`. `HANDS_VERBS` in `.agro/cli/src/command-table.ts` includes `describe`.
- [ ] `agro hands describe` for a hand that the provider does not resolve exits 1 and writes nothing.
- [ ] `agro hands --help` lists `--desc` and `describe`.

### US-004: Docker hand shell theme and name

**Description:** As the operator, I want a docker hand to show the agro zsh prompt so that I know the node.

**Acceptance Criteria:**

- [ ] `create` and `fork` of the docker provider write the content of `.agro/install/.zshrc`, imported as `agro-asset:.agro/install/.zshrc`, to `/home/sandbox/.zshrc` as user `sandbox`.
- [ ] The write runs only when `/home/sandbox/.zshrc` is empty or missing. A unit test proves that a non-empty file stays unchanged.
- [ ] `docker run` of a hand passes `-e SANDBOX_NAME=<hand>`.
- [ ] `START_SCRIPT` writes `SetEnv SANDBOX_NAME=<hand>` to `/etc/ssh/sshd_config.d/agro.conf`.
- [ ] `.agro/scripts/__tests__/mifunetu-image.test.ts` passes without a change to the `mifunetu` stage of `.devcontainer/Dockerfile`.

### US-005: Attach to a hand with agro shell

**Description:** As the operator, I want `agro shell <hand>` to open a shell on a hand so that one command attaches to a sandbox or a hand.

**Acceptance Criteria:**

- [ ] When `<name>` matches a registered sandbox and no hand, `agro shell <name>` behaves as before.
- [ ] When `<name>` matches no registered sandbox and exactly one hand across all providers, `agro shell <name>` runs `ssh -t` with the options of `sshOptions` and the remote command `zsh -l`.
- [ ] On the hand, the shell runs as user `sandbox` with `HOME=/home/sandbox`.
- [ ] When `<name>` matches a registered sandbox and a hand, the command exits 1 with a message that contains `ambiguous`.
- [ ] When `<name>` matches hands of two providers, the command exits 1 and names each provider.
- [ ] When `<name>` matches nothing, the error lists the registered sandboxes and the hand names.

### US-006: Documentation, skill, and changelog

**Description:** As an agent, I want the docs and the hands skill to describe the change so that I need not read code.

**Acceptance Criteria:**

- [ ] `docs/lifecycle-commands.md` documents `agro shell <sandbox|hand>`, the resolution order, `agro hands list` without `--provider`, `--desc`, and `agro hands describe`.
- [ ] `.agro/skills/hands/SKILL.md` tells the agent to run `agro hands list`, to choose a hand by `DESC`, and to pass `--provider` from the `PROVIDER` column.
- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]` for each user-facing change.

### US-007: Manual review evidence

**Description:** As the operator, I want a command transcript so that I can verify the change before I merge.

**Acceptance Criteria:**

- [ ] The story writes `.agro/tasks/hand-shell-provider-list/evidence/manual-review.md` from a brain with a Docker socket.
- [ ] Before the story creates a hand, the story runs `agro hands list --provider docker`. If that command exits non-zero, the story sets `blocked` and creates nothing.
- [ ] The transcript runs `agro hands create --provider docker --name vfy --desc "verification hand"`, `agro hands list`, `agro hands list --json`, `agro shell vfy` with `id -un` and `pwd`, `agro hands destroy --provider docker vfy --yes`, and `agro hands list`.
- [ ] The transcript shows `sandbox`, `/home/sandbox`, the `[vfy]` prompt, the `vfy` row with `docker` and `verification hand`, and no `vfy` row after destroy.
- [ ] The story deletes hand `vfy` and its `hands.json` key.

## Summary

Verified current state:

- `agro shell` resolves only registered sandboxes through `resolveSandboxTarget` in `.agro/cli/src/commands/lifecycle.ts`. A hand is not a registered sandbox, so `agro shell <hand>` fails.
- The docker provider starts each hand with `--user root` so that `sshd` can run. A bare `docker exec` into a hand runs as root.
- A hand uses the `mifunetu` image stage. That stage creates an empty `/home/sandbox/.zshrc`. The agro prompt comes from `.agro/install/.zshrc` in the `base` stage only.
- `.agro/scripts/__tests__/mifunetu-image.test.ts` forbids the string `AGRO_` in the `mifunetu` stage. The theme cannot go into that image.
- `agro hands list` uses one provider from `--provider`, `hands.provider`, or the default `console`. The `Hand` type has no description field.

Selected approach: `agro shell` falls back to hands and attaches over SSH, which already logs in as `sandbox`. Hand creation seeds the theme into the hand volume. `agro hands list` queries every provider, and a brain-local file holds the descriptions.

## Key Integration Points
| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/hands/descriptions.ts` | new: `readDescriptions`, `setDescription`, `prune` | description store |
| `.agro/cli/src/lib/host-config.ts` | `hostStateHome` | store directory |
| `.agro/cli/src/commands/hands.ts` | `runHands`, `runList`, `parseCreate`, `runCreate`, `handsHelp`, `sshOptions` | list fan-out, `--desc`, `describe` |
| `.agro/cli/src/command-table.ts` | `HANDS_VERBS` | verb registry |
| `.agro/cli/src/lib/hands/provider.ts` | `resolveHandProviderId`, `HandProvider` | provider selection |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `START_SCRIPT`, `start`, `create`, `fork`, `dockerPreflight` | theme seed, `SANDBOX_NAME` |
| `.agro/cli/src/lib/hands/exedev-provider.ts` | `exedevPreflight` | preflight in fan-out |
| `.agro/cli/src/lib/hands/console-provider.ts` | `list` | console rows in fan-out |
| `.agro/cli/src/commands/lifecycle.ts` | `runShell`, `resolveSandboxTarget` | hand fallback |
| `.agro/cli/src/cli.ts` | `shell` dispatch | passes hand dependencies |
| `.agro/install/.zshrc` | file | theme source |

## Interface Integration Points
| Surface | Change Type | Description |
|---|---|---|
| `agro shell <name>` | extend | attaches to a hand when no sandbox has the name |
| `agro hands list` | change | all providers when `--provider` is absent; one table |
| `agro hands list --json` | extend | adds `provider` and `desc` to each row |
| `agro hands create --desc` | new flag | stores a description |
| `agro hands describe` | new verb | sets a description |
| `${AGRO_HOME:-~/.agro}/hands.json` | new file | brain-local descriptions |

## Storage
`hands.json` in the directory of `hostStateHome`. The file holds one JSON object. Each key is `<provider>:<name>`, and each value is a description string. Writes use a temp file, `renameSync`, and a lock file created with flag `wx`. The provider `list()` stays the source of truth for which hands exist.

## Architectural Decisions
- The provider owns the existence of a hand. The brain owns only the description.
- `agro shell` uses SSH for every provider. `docker exec -u sandbox -w /home/sandbox` stays a recovery path.
- The `mifunetu` image does not change. The theme seed runs at hand creation and never replaces a non-empty `~/.zshrc`.
- Verbs other than `list` and `describe` keep the provider selection of `hands.provider`.

## Test Plan (TDD)
| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/hands/__tests__/descriptions.test.ts` | missing file, malformed file, concurrent writes, prune | US-001 |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | fan-out, one provider fails, all fail, `--provider` filter, `--json` keys, prune, `--desc`, `describe` | US-002, US-003 |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | seed when empty, keep non-empty, `-e SANDBOX_NAME`, `SetEnv` | US-004 |
| `.agro/scripts/__tests__/mifunetu-image.test.ts` | unchanged | US-004 |
| `.agro/cli/src/commands/__tests__/shell-hand.test.ts` | sandbox only, one hand, ambiguous sandbox and hand, two providers, no match | US-005 |
| `.agro/scripts/__tests__/hands-skill.test.ts` | skill text | US-006 |

## Design Principles
- Keep one source of truth for each fact: the provider for existence, `hands.json` for descriptions.
- Keep the `mifunetu` image free of agro strings.
- A failure of one provider never hides the hands of another provider.
- Add no comments to tracked code.

## Out of Scope
- Changes to the provider selection of `exec`, `fetch`, `fork`, `pause`, `resume`, and `destroy`.
- Changes to the default user of a bare `docker exec` into a hand.
- Migration of existing hands. Existing hands get the theme at the next create or fork.
- Descriptions shared between brains.

## Open Questions
None

## Acceptance Criteria
- [ ] Each story in `prd.json` has `passes: true`.
- [ ] `pnpm test` at the repository root exits 0.
- [ ] `npm --prefix .agro/cli run typecheck` exits 0.
- [ ] CI on the task PR reports PASS.
- [ ] The PR `## Manual review` section holds the transcript of US-007.

## Lessons
