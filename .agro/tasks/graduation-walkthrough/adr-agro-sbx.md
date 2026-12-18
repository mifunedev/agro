**Status:** Accepted. The operator accepted this record on 2026-12-17. Supersedes: parts of #1756 (`ADR: one baselayer image for docker nodes (mifunetu), tiers by install, and the Docker socket only on a brain`) and #1710 (`ADR: Node model — name = hostname, provider/role labels, a network per brain, and one agro shell`).

Superseded parts:

- #1756 decision 1: the tier name `sandbox`.
- #1756 decision 7: graduation with `--docker-socket`.
- #1756 decision 9: the first brain with `--docker-socket`, and the manual setup steps.
- #1756 decision 10: the door table under `agro hands`, and the "no deprecation window" rule for this rename only.
- #1756 decision 12: the marker name.
- #1756 ALT-12: the rejected new verb.
- #1710 option 3: the top-level `agro shell` as the one interactive door.

Sources: `.agro/tasks/graduation-walkthrough/spec-agro.md` (decisions 1–22) and `.agro/tasks/graduation-walkthrough/spec-agro-console.md` (K1–K3). Both are on branch `task/grade-sandbox-spec`. Each `file:line` citation refers to `mifunedev/agro` at `fd4ad46e` (v0.51.2).

## Architecture Brief

### Classification

ARCHITECTURAL. This change alters a public CLI contract (the noun and its verbs) and the shared vocabulary. It alters a security boundary: which node gets the host socket, and which caller can make a brain. It also alters lifecycle transitions and provider portability.

### Current State

- `agro hands` holds the node verbs. `--docker-socket` on `create` and `recreate` makes a brain (#1756 decisions 7 and 9; lifecycle-commands.md:47).
- `agro sandbox` exits 1 with a refusal (retired-verbs.ts:9-22; #1756 decision 10).
- The banner shows three tiers: `sandbox`, `hand`, and `brain` (tier-banner.sh:25-39). `agro hands create` installs sshd and `agro` on each docker node (docker-provider.ts:51-60, 961), so no command makes the #1756 tier `sandbox`.
- Docker `--spec nN` gives N CPUs and 2N GiB, default `n2` (lifecycle-commands.md:1091-1092). The console uses other values, default `n4` (lifecycle-commands.md:784-786).
- The console uses the profiles `agro` and `sandbox`. Brain authority forces `sandbox` (lifecycle-commands.md:780-782). Docker and exe.dev refuse `--operator` (lifecycle-commands.md:738-739).
- `recreate` refuses a hand that a brain in the other mode made (lifecycle-commands.md:986-988).
- `agro shell` is the one top-level interactive door (#1710 option 3; lifecycle-commands.md:105).
- 0.40.0 removed the console verbs `agro node create|list|delete` (CHANGELOG.md:200). `node` is not on the retired-verb list (retired-verbs.ts:1).

### Decision Drivers

- One command for each intent ("a sandbox", "a hand", "a brain"), the same on each provider.
- "Hand" names a relation, not a capability. `agro hands create --docker-socket` makes a brain.
- One size vocabulary and one profile vocabulary for docker, console, and exe.dev.
- Release 0.51.0 broke `agro sandbox`. The next change must give users a window.
- The hero copy, the CLI output, and the Console already say "node".

### Invariants

- The socket gives host root (#1756 decision 8). Only `brain` gets the socket. A CLI refusal inside a brain guards against mistakes. It is not a security boundary.
- `mifunetu` is the one docker image. Only the login user changes (spec-agro.md § Scope, decision 22).
- `agro` is the one lifecycle door. A raw `docker run` is not a supported path.
- Destroy of a brain needs the typed name (#1756 decision 6; lifecycle-commands.md:1243-1245, 1257-1259).
- `recreate` keeps the name and the home volume.
- A console brain token cannot make a brain. Operator authority can (K2).
- A machine name follows the convention `agro-<profile>[-<n>]`, for example `agro-brain`, `agro-hand`, `agro-base`, and `agro-hand-2` (operator decision on 2026-12-15, spec-agro.md decision 6). Every AGRO machine name matches `agro-*`, so `docker ps | grep agro-` finds each one. Existing machines, for example `agro-sbx-local`, keep their names, because their names still match `agro-*`. No code generates the prefix.

### Options Considered

1. Do nothing. Keep `agro hands` and `--docker-socket`. No churn, but the intent and the command do not match, and the providers keep two vocabularies.
2. Profiles under the `agro hands` noun. Add `--profile base|hand|brain` and the shared size scale, and retire `--docker-socket`. No rename and no alias. But `agro hands create --profile brain` keeps the relation-versus-capability problem.
3. The spec as decided: `agro node <verb>` with `--profile base|hand|brain`, one `--spec` scale, host-only docker brain authority, and a one-release `agro hands` alias (decisions 1–20, K1–K3).
4. The noun `sbx`. Five independent design graders recommended `node`, and the operator rejected `sbx` on 2026-12-14. "sbx" is an opaque abbreviation that a screen reader spells letter by letter. The noun stuttered next to the earlier machine names (`… sbx create agro-sbx-brain`). This decision supersedes the earlier choice of `sbx`. It also supersedes the earlier rejection of `agro node`, which argued that a docker container is a process, not a machine (spec-agro.md decision 6).
5. `agro sandbox <verb>`. Rejected: 0.51.0 retired `agro sandbox` with another meaning, so old scripts would run new behavior (decision 6).

### Recommendation

Option 3, in the epic order of spec-agro.md § Delta as epics.

- Noun (decision 6): `agro node <verb>` holds each node verb, `shell` included. `agro sandbox` keeps its refusal, and the refusal names `agro node`. `agro hands` joins the retired-verb list when the alias ends. The noun `sbx` gets no alias, because no release shipped it (decision 4).
- Machine names (decision 6, operator decision on 2026-12-15): `agro-<profile>[-<n>]`, for example `agro-brain` and `agro-hand-2`. This convention replaces `agro-sbx-<profile>[-<n>]`. Reasons: the prefix sets AGRO machines apart from other resources (`docker ps | grep agro-`), the name does not stutter as `agro node create agro-node-brain` does, and the name drops the retired noun "sbx".
- Alias (decisions 4, 14, 15, 16): `agro hands`, `agro shell`, and `agro destroy` stay as aliases for one release. The next release removes them. After that, `agro hands` and `--docker-socket` exit 1 and name the new form.
- Profiles (decisions 1, 2, 8, 11): `--profile base|hand|brain`, default `hand`. `base` has no sshd and no `agro`; `shell` and `exec` on `base` use `docker exec` from the host or a brain. `brain` adds the socket, `agro workspace create`, and the harness install (`--harness`, default `claude`).
- Sizes (decisions 3, 13, 17): one `--spec` scale with the console size names, default `n4`. Docker maps `--spec` to `--cpus` and `--memory` from the console table (mifunedev/website content/docs/console/nodes.md:42-49):

  | `--spec` | CPUs | Memory |
  |---|---|---|
  | `n2` | 1 | 2 GB |
  | `n4` | 2 | 4 GB |
  | `n8` | 4 | 8 GB |
  | `n16` | 4 | 16 GB |
  | `n32` | 8 | 32 GB |
  | `n64` | 8 | 64 GB |

  `--memory` and `--cpus` are new docker-only overrides. The console refuses them and names `--spec` (C4). exe.dev `--spec` exits 1 until the operator confirms the exe.dev sizes (decision 13).
- Docker brain authority (decision 7): host only. Inside a brain, the CLI refuses `create --profile brain`, `recreate --profile brain`, and the destroy of a brain. The CLI detects a brain by `/var/run/docker.sock` plus the `agro` install (tier-banner.sh:25-33).
- Host recreate (decision 12): the host recreates a docker hand of either mode. The "other mode" refusal goes away.
- Console and exe.dev (K1–K3, decisions 10, 18, 19, 20): for one release, the old console profile `agro` maps to `brain`, and `sandbox` maps to `hand` (operator revision on 2026-12-17: the console web UI sends `agro` for Brain, agro-console apps/web/components/node-role.ts:3). A brain token that sends `agro` gets HTTP 403, the same as for `brain`. A console brain needs `--operator`. The console API refuses the destroy of an operator-made brain from a brain token. exe.dev gets the same profiles; a brain create or destroy needs `--operator`.
- Operator credentials on a brain (decision 9): a documented rule only.
- Vocabulary (decision 5): "sandbox" as a noun means a node of each profile, and the CLI noun is `node`. The other uses keep one meaning each (registry sandbox, `--sandbox` of `agro config`, the `.devcontainer/` sandbox, the `/etc/agro/sandbox` marker). Decision 22 renames the `sandbox` user.
- Node user (decision 22, operator decision on 2026-12-15): the login user of the image `mifunetu` is `mifunetu`, uid 1000 (unchanged), home `/home/mifunetu`. The prompt reads `mifunetu@<node name>`, for example `mifunetu@agro-brain`. Reason: the user name matches the image name, so the prompt names the image that a visitor is in. Today the user is `sandbox` (current: .devcontainer/Dockerfile:64, 107-108). This applies to docker nodes. Console nodes keep the user `sandbox`. Epic: E11.
- Agent skill (operator decision on 2026-12-17): the `/agro` skill replaces `/hands` inside E10, with no pointer skill. The skill triggers on `agro` CLI use, not on the bare word AGRO. Source: `.agro/tasks/graduation-walkthrough/spec-agro-skill.md`.

### Tradeoffs / Consequences

- A second CLI change after 0.51.0. The one-release alias and the refusal texts reduce the break.
- A pre-0.40.0 `agro node create` script without `--provider console` makes a docker hand.
- Docker `--spec` changes meaning. Example: `n4` goes from 4 CPUs and 8 GiB to 2 CPUs and 4 GB. The default goes from `n2` to `n4`; both give 2 CPUs, and the memory goes from 4 GiB to 4 GB (assumption: the docker mapping uses the GB values of the console table as written). For one release, docker `--spec` prints the old and the new meaning on stderr (E5).
- On docker, `n16` and `n64` give fewer CPUs per GB than the smaller sizes. That follows from the console table.
- A brain cannot make a brain on docker. A hand that a brain made graduates from the host with `agro node recreate <name> --profile brain` (decision 12).
- `base` has no sshd and no `agro`, so only the host or a brain can open it.
- Console and exe.dev work depends on the console team: C1, C3, C4, and C6 each have a precondition, and C1–C8 land in the `mifunedev/agro-console` repository.
- Operator credentials on a brain stay a documented risk, not a technical control (decision 9).
- The node user changes on docker nodes (decision 22). Console nodes keep the user `sandbox`. 76 files under `.devcontainer`, `.agro/scripts`, `.agro/install`, `.agro/cli/src`, and `docs` name `/home/sandbox`. The harness bind mount moves from `/home/sandbox/harness` to `/home/mifunetu/harness`. The ssh destination and the `docker exec` user change from `sandbox` to `mifunetu`. Each stored git remote `sandbox@<host>` needs a new URL.
- An existing docker node keeps the user `sandbox` until a recreate on the new image. The uid stays 1000, so the home volume keeps valid ownership. Absolute paths in the volume that name `/home/sandbox` break.
- Migration rule (decision 22, operator decision on 2026-12-15): new images create only `mifunetu` (uid 1000, home `/home/mifunetu`). New images keep a compatibility symlink `/home/sandbox → /home/mifunetu` for one release, the same window as the `agro hands` alias (decision 14). The next release removes the symlink. The CLI records the login user in a docker node label at create, and reaches a docker node without the label as `sandbox`. Console nodes keep the user `sandbox`.
- Resolved: does the console VM use the image `mifunetu`? console-provider.ts:210 uses `sandbox@`. Resolved 2026-12-17: No. Console keeps agro-node and user sandbox; see spec-agro.md.

### Retirement / Consolidation

- `--docker-socket`, replaced by `--profile brain`.
- The `agro hands` noun, and the top-level `agro shell` and `agro destroy`, after the alias release.
- The console profiles `agro` and `sandbox`, mapped to `brain` and `hand` for one release (K1).
- The manual `agro workspace create` and `agro harness install` steps for a new brain. The verbs stay for repair.
- The "other mode" `recreate` refusal.
- The docker scale "N CPUs and 2N GiB".
- The user `sandbox` in new images, replaced by `mifunetu` (decision 22). The symlink `/home/sandbox` stays for one release, and the next release removes the symlink.
- The `agro sandbox` refusal stays. Its text, and the `stop` and `ps` refusals, name `agro node` (E1).

### Migration / Sequencing

1. E0: accept this ADR.
2. E1 (noun and aliases), E5 (sizes and the stderr notice), E8 (vocabulary and banner), and E11 (node user) in parallel.
3. E2: profiles and `base`.
4. E3 (brain setup), E4 (profile change through `recreate`), E6 (`list` with PROFILE and SIZE), and E7 (safety and host-only authority).
5. E10: docs, the hands skill, and one paid routing replay.
6. Console C1–C8 in the order of spec-agro-console.md, after E0 and E5.
7. Alias removal and removal of the symlink `/home/sandbox` in the next release (decisions 14 and 22).

Existing docker hands and brains need no recreate. `list` derives the profile from the socket mount and the `agro` install. Registry sandboxes follow lifecycle-commands.md:117-122 with the new verbs: `agro node destroy <name> --keep-volume`, `agro node create <name> --profile brain --volume <volume>`, then `agro node shell <name>`.

### Validation

- Before C1, C3, C4, and C6: the console team confirms each precondition (old profiles, own dockerd, current size table, destroy behavior).
- E2 and E5: a fresh-state transcript of `agro node create --profile base|hand|brain` that checks the socket mount, the installed set, and the `--spec` limits with `docker inspect` on the host.
- E7: a test shows that inside a brain, `agro node create --profile brain` exits 1, and that a host `recreate` accepts either mode.
- E1: a test shows that `agro hands <verb>` runs `agro node <verb>` and prints the new form on stderr.
- E10: re-record the routing replay for `.agro/skills/hands/SKILL.md` within the 12 USD cap (.agro/tasks/tier-model/brief.md:27).
- This recommendation is wrong if users depend on brain-to-brain creation, if console constraints block K1, K2, or the size names, or if scripts use docker `--spec` broadly.

### Non-Goals

- Implementation before this ADR is accepted.
- A change to `mifunetu` other than the login user (decision 22).
- A rename of the other uses of "sandbox" (decision 5).
- A rename of existing machines, for example `agro-sbx-local`. Their names still match `agro-*`.
- Code that generates the `agro-` prefix. The machine name convention is a naming rule only.
- A new provider.
- An egress policy for hands.
- The retirement of the `agro` image (#1755).

### Decision Record

PROPOSE ADR: `agro node` with `--profile base|hand|brain`, one `--spec` scale on every provider, and host-only brain authority — supersedes parts of #1756 and #1710.


