# Spec: one node noun with profiles (docker provider)

Status: PROPOSAL. The operator decided each item under "Decisions". No open item remains in this file. `spec-agro-console.md` C2 holds one open console item. The last item of this file closed on 2026-12-17: console nodes keep the agro-node VM image and the user sandbox (decision 22). An ADR must supersede the naming and verb parts of ADR #1756 before any implementation. ADR #1766 supersedes them, and the operator accepted ADR #1766 on 2026-12-17. `spec-agro-console.md` holds the console and exe.dev providers. Each citation `file:line` refers to `mifunedev/agro` at `fd4ad46e` (v0.51.2).

## Goal

A user states an intent, and one command meets it:

```
"I want a sandbox"  ──►  agro node create s1 --profile base    (build and test; disposable)
"I want a hand"     ──►  agro node create h1 --profile hand    (dev environment)
"I want a brain"    ──►  agro node create b1 --profile brain
                           │
                           └─► agro node shell b1 ──► herdr ──► claude (login)
```

Decision 21 gives the role of each profile.

## Scope

In scope: the `agro node` verbs and flags, the profiles, the docker, console, and exe.dev providers, the console API, and the docs.

Not in scope:

- Implementation before the ADR is accepted.
- A change to the one docker image `mifunetu`, except the login user (decision 22). Each docker profile uses the image as it is. A move of console nodes from the console VM image `agro-node` to `mifunetu` is a separate effort (council, 2026-12-17).
- A rename of the other uses of "sandbox" (decision 5).
- A new provider.

## Profiles

On docker, each profile uses the one docker image `mifunetu`. On console, each profile uses the console VM image `agro-node` (agro-console@f9d11cc3 scripts/node-image.mts:67, provider-catalog.yaml:41). The profile sets the installs and the mounts. The diagram shows the docker image.

```
base    ┌───────────────┐
        │ mifunetu      │                       no agro · no socket
        └───────────────┘
hand    ┌───────────────┐
        │ + agro + guard│                       agro · no socket
        │ mifunetu      │
        └───────────────┘
brain   ┌───────────────┐
        │ + workspace   │
        │ + harness     │                       agro · socket ◄── host root
        │ + agro + guard│
        │ mifunetu      │
        └───────────────┘
```

Roles (decision 21, guidance only): a hand serves a dev environment. A base runs build and test, then the user destroys the base. A brain holds the socket and creates the other nodes.

```
hand h1   pnpm dev                    (stays up; agro CLI)
base ci   pnpm build && pnpm test     (docker exec; no agro CLI)
          agro node destroy ci --yes  (disposable)
```

## Command shape

```
agro node create <name>
      --provider docker | console | exedev
      --profile  base | hand | brain        (default: hand; decision 8)
      --spec <size>                         (providers with sizes; default n4; decisions 3, 13)
      --memory 6g --cpus 3                  (new; docker only; overrides --spec)
      --harness claude                      (brain only; default claude; decision 8)
      --operator                            (console and exe.dev; see spec-agro-console.md)
```

## Command map

```
NOW                                          NEW
agro hands create --name X --docker-socket   agro node create X --profile brain
agro hands create --name X                   agro node create X --profile hand
docker run … mifunetu                        agro node create X --profile base
agro workspace create
agro harness install claude                  (done by --profile brain)
agro hands recreate X --docker-socket        agro node recreate X --profile brain
agro hands list                              agro node list
agro shell X                                 agro node shell X (decision 16)
agro hands exec X --project o/r -- cmd       agro node exec X --project o/r -- cmd
agro hands destroy X                         agro node destroy X
agro hands …                                 alias for one release (see Migration)
```

## Change a profile in place

The name and the home volume stay the same.

```
base ──recreate --profile hand──► hand ──recreate --profile brain──► brain
 ▲                                                                     │
 └──────────────────── recreate --profile base ◄───────────────────────┘
                           (drops the socket)
```

## List

SIZE shows the `--spec` name (decision 3).

```
$ agro node list
NAME  PROVIDER  PROFILE  SIZE  STATUS
b1    docker    brain    n4    running
h1    docker    hand     n4    running
```

## Safety rules

The docker socket gives host root (#1756 decision 8).

| Boundary | Enforcement point | Failure |
|---|---|---|
| Only `brain` gets the socket. | `create` and `recreate` mount `/var/run/docker.sock` only for `--profile brain`. Today `--docker-socket` sets the mount (lifecycle-commands.md:1048-1050). | A Docker endpoint other than the default unix socket: exit 1, no node. |
| Destroy a brain. | `agro node destroy` asks for the typed name, as `agro destroy` does today (lifecycle-commands.md:1243-1245, 1257-1259). `--yes` skips the prompt. | Wrong name: no change. No terminal and no `--yes`: the command refuses (lifecycle-commands.md:1254-1255). |
| Create, recreate to, or destroy a docker brain. | The CLI refuses inside a brain (decision 7). | Exit 1, no change. |
| `shell` and `exec` on `base`. | Decision 11: both verbs use `docker exec`, which needs the Docker endpoint, so only the host or a brain runs them. The caller gains no privilege. | No Docker endpoint: exit 1. |
| `--desktop` | Console only. Docker refuses `--desktop` today (lifecycle-commands.md:1215-1218). | Exit 1. |
| `--operator` | Docker refuses `--operator` today (lifecycle-commands.md:738-739), so `--operator` has no meaning on docker. Console and exe.dev: `spec-agro-console.md` § Authority. | Exit 1. |

## Decisions

1. Bare profile name (decided): `base`. Reason: "a sandbox with the sandbox profile" is a tautology.
2. Scope of `--profile brain` (decided): the socket, `agro workspace create`, and the harness install. Reason: a brain takes one command.
3. Sizes (decided; decision 3 revised: Docker uses the console vCPU table (operator-approved)): one `--spec` flag on each provider that offers sizes (exe.dev: decision 13). The console names and values apply, default `n4` (E5). Docker maps `--spec` to `--cpus` and `--memory` from the console table (mifunedev/website content/docs/console/nodes.md:42-49). CPUs and memory: `n2` 1, 2 GB; `n4` 2, 4 GB; `n8` 4, 8 GB; `n16` 4, 16 GB; `n32` 8, 32 GB; `n64` 8, 64 GB. Docker `--spec nN` changes from N CPUs and 2N GiB (lifecycle-commands.md:1091-1092) to the console table (E5). `--memory` and `--cpus` are new docker-only overrides; `agro hands create` has no such flags today (hands.ts:217, 808-819). Docker has no disk cap (lifecycle-commands.md:1219). Reason: one `--spec` scale means the same on each provider.
4. Alias (decided): `agro hands` stays an alias of `agro node` for one release. The earlier noun `sbx` gets no alias, because no release shipped it. Reason: users do not break twice right after 0.51.0.
5. Vocabulary (decided): "sandbox" as a noun means a node of each profile; the CLI noun is `node` (decision 6). Each other use keeps one meaning. Reason: one vocabulary covers every provider.
   - Registry sandbox, for example `agro-sbx-local` (lifecycle-commands.md:109-110): a legacy node; it moves by the Migration steps. Its name still matches `agro-*` (decision 6).
   - `--sandbox <name>` of `agro config` and `agro secret` (lifecycle-commands.md:76-78): it names a registry sandbox.
   - The `.devcontainer/` sandbox (AGENTS.md:100): the project container of a registry sandbox.
   - The `/etc/agro/sandbox` marker (#1756 decision 12): a file name only.
   - The `sandbox` user (current: .devcontainer/Dockerfile:64): the Linux account, uid 1000. Decision 22 renames the account to `mifunetu` on docker nodes. Console nodes keep the account `sandbox`.
6. Noun (decided; operator decision on 2026-12-14): `agro node <verb>` holds every node verb, `shell` included. Reason: one command meets each intent. Five independent design graders recommended `node`, and the operator approved it:
   - The hero copy, the CLI output, and the Console already say "node".
   - "sbx" is an opaque abbreviation. A screen reader spells it letter by letter.
   - The noun `sbx` stuttered next to the earlier machine names: `… sbx create agro-sbx-brain`.

   This decision supersedes the earlier noun `sbx` and the earlier rejection of `agro node`, which argued that a docker container is a process, not a machine. `agro node` does not reuse `agro sandbox`, which 0.51.0 retired with another meaning. `agro sandbox` stays on the retired-verb list, and `agro hands` joins the list when the alias ends (decision 15). Each retired-verb refusal names `agro node …`. 0.40.0 removed the console verbs `agro node create|list|delete` (CHANGELOG.md:200), so an old `agro node create` script without `--provider console` makes a docker hand. `agro node shell` supersedes #1710 option 3 (top-level `agro shell` as the one interactive door); decision 16 covers the alias.

   Machine names (operator decision on 2026-12-15): a node name follows the convention `agro-<profile>[-<n>]`, for example `agro-brain`, `agro-hand`, `agro-base`, and `agro-hand-2`. This convention replaces `agro-sbx-<profile>[-<n>]`. The convention is a naming rule only. No code generates the prefix. Reasons:
   - The prefix sets AGRO machines apart from other resources on the system: `docker ps | grep agro-`.
   - The name does not stutter next to the noun, as `agro node create agro-node-brain` does.
   - The name drops the retired noun "sbx".

   Existing machines, for example `agro-sbx-local`, keep their names. Their names still match `agro-*`, so they need no rename.
7. Docker brain authority (decided): host only. Inside a brain, the CLI refuses `create --profile brain`, `recreate --profile brain`, and the `destroy` of a brain. The CLI detects a brain by `/var/run/docker.sock` plus the `agro` install (.devcontainer/mifunetu/tier-banner.sh:25-33). The refusal guards against mistakes and is not a boundary (#1756 decision 8). Reason: one rule across providers; console brain authority forces the profile `sandbox`, so a console brain cannot request a brain-capable profile today (lifecycle-commands.md:780-782).
8. Defaults (decided): profile `hand`, harness `claude`. Reason: `agro hands create` without `--docker-socket` makes a hand today (lifecycle-commands.md:49), and the Goal flow logs in to `claude`. Decision 21 gives the role of each profile.
9. Operator credentials on a brain (decided): a documented rule only, with no CLI refusal. Today the `agro auth login` credentials give operator authority (lifecycle-commands.md:740-742, 749-750). Reason: a CLI refusal inside a socket holder is not a boundary (#1756 decision 8).
10. Console brain destroy (decided): the console API refuses the destroy of a brain that `--operator` created when a brain token sends it. Reason: it matches K2.
11. `base` (decided): `base` skips sshd and `agro`. `shell` and `exec` on `base` use `docker exec` from the host or a brain. Reason: it matches the #1756 tier `sandbox`.
12. Host recreate (decided): the host recreates a docker hand of either mode. Reason: the host is the brain authority (decision 7) and has root through Docker, so the refusal protects nothing.
13. exe.dev sizes (decided): exe.dev `--spec` exits 1 and names the providers with sizes until the operator confirms the exe.dev sizes. Reason: the exe.dev sizes are not confirmed.
14. Alias end (decided): the first release after the release that adds `agro node` removes the `agro hands` alias. Reason: decision 4 gives one release.
15. `agro hands` after the alias (decided): exit 1 with `agro hands: removed. Use agro node <verb>.` `--docker-socket` gets the same refusal and names `--profile brain`. Reason: it names the new door, as retired-verbs.ts:9-23 does.
16. Top-level verbs (decided): `agro shell` and `agro destroy` (lifecycle-commands.md:105-106) become aliases of `agro node shell` and `agro node destroy` for one release. `agro node destroy` takes `--keep-volume`. Reason: decision 6 puts every node verb under `agro node`.
17. Console sizes (decided): the ADR lists the console values of each size. Reason: one vocabulary, one meaning.
18. Old console profiles (decided; operator revision on 2026-12-17): for one release, `agro` maps to `brain` and `sandbox` maps to `hand` (K1). Reason: the console web UI sends `agro` for Brain (agro-console apps/web/components/node-role.ts:3). A brain token that sends `agro` gets HTTP 403, the same as for `brain` (K2).
19. Console dockerd (decided): each console VM runs its own dockerd with no host socket, so the console diagram stands. Reason: the VM is the boundary.
20. Console brain destroy test (decided): the console API refuses (decision 10), and C6 adds a test. Reason: a test holds decision 10.
21. Roles (decided; operator decision on 2026-12-15): guidance for users and docs, not a CLI rule.
   - A hand serves a dev environment, for example `pnpm dev`. A hand has the `agro` CLI.
   - A base runs build and test, for example `pnpm build && pnpm test`. A base needs no `agro` CLI, because a brain or the host reaches the base through `docker exec` (decision 11).
   - A base is disposable. Create the base, run the build and the test, then run `agro node destroy <name> --yes`.
   - If the host has the capacity, run build and test on a separate base. Then the build and the test do not starve the dev server of the hand of CPUs and memory.

   Reason: the build and the test need no `agro` CLI and keep no state, so a short-lived base fits them.
22. Node user (decided; operator decision on 2026-12-15): the login user of the docker image `mifunetu` is `mifunetu`, not `sandbox`. Decision 22 applies only to docker nodes. Console nodes keep the user `sandbox` (console-provider.ts:210).
   - The uid stays 1000.
   - The home directory is `/home/mifunetu`.
   - On a docker node, the prompt reads `mifunetu@<node name>`, for example `mifunetu@agro-brain`.

   Reason: the user name matches the image name, so the prompt names the image that a visitor is in.

   Current state (fd4ad46e): `.devcontainer/Dockerfile:64` runs `useradd -m -u 1000 -s /bin/zsh sandbox`, and `.devcontainer/Dockerfile:107-108` sets `USER sandbox` and `WORKDIR /home/sandbox`. The home is `/home/sandbox`, and the harness bind mount is `/home/sandbox/harness` (.devcontainer/docker-compose.yml:12-13).

   Blast radius: 76 files hold 353 lines with `/home/sandbox` under `.devcontainer`, `.agro/scripts`, `.agro/install`, `.agro/cli/src`, and `docs`. Of the 76 files, 30 are tests and 23 are docs. The kinds of reference:
   - Image build: the account, the sudoers file, the `docker` group, each `chown`, `USER`, `WORKDIR`, the `ENV` paths of tools, and `remoteUser` (.devcontainer/Dockerfile:51-218).
   - Mounts: the home volume at `/home/sandbox` and the harness bind mount at `/home/sandbox/harness` (docker-compose.yml:12-13, docker-compose.image-only.yml:9), `workspaceFolder` (devcontainer.json:5), and the healthcheck path (docker-compose.yml:34).
   - Login user in the CLI: the ssh destination `sandbox@<host>` of docker nodes (docker-provider.ts:589, hands.ts:507-512), and `docker exec -u sandbox` (cli.ts:316, lifecycle.ts:141, and `user: "sandbox"` in harness.ts, tool.ts, and execution/status.ts).
   - Scripts: the healthcheck, the smoke scripts, `gateway.sh`, `banner.sh`, and `path-env.sh`.
   - Docs: the 23 doc files, and the harness folder in the `AGENTS.md` glossary.
   - Stored state outside the image: git remotes `sandbox@<host>:projects/<owner>/<repo>` that the CLI writes (hands-docker.test.ts:338), and absolute paths in dotfiles on each home volume.

   Migration consequences:
   - The harness bind mount moves from `/home/sandbox/harness` to `/home/mifunetu/harness`. Each script and doc that names `/home/sandbox` changes.
   - On docker nodes, the ssh user changes from `sandbox` to `mifunetu`, so each stored git remote `sandbox@<host>` of a docker node needs a new URL.
   - An existing docker node keeps the user `sandbox` until a recreate on the new image. During that time, the CLI reaches old docker nodes as `sandbox` and new docker nodes as `mifunetu`.
   - `recreate` keeps the home volume, and the uid stays 1000, so file ownership on the volume stays valid. Absolute paths in the volume that name `/home/sandbox` break.
   - Console nodes: console-provider.ts:210 uses `sandbox@`, and that stays. Closed: does the console VM use the image `mifunetu`? No. Console nodes keep the agro-node VM image and the user sandbox. A console image change is a separate effort (council, 2026-12-17).

   Migration rule (decided; operator decision on 2026-12-15):
   - New images create only `mifunetu` (uid 1000) with the home `/home/mifunetu`. The image adds no second account.
   - New images keep a compatibility symlink `/home/sandbox → /home/mifunetu` for one release, the alias window of `agro hands` (decision 14). The next release removes the symlink.
   - At create, the CLI records the login user in a docker node label. The CLI reaches a docker node without the label as `sandbox`.

   Reason for the rule: the symlink keeps old absolute paths in the home volume and in scripts working for one release. The label lets one CLI reach old and new nodes.

## ADR inputs (decision numbers and ALT-12 from issue #1756)

| Decision | Supersedes in #1756 | Rejected alternative and reason | Main consequence |
|---|---|---|---|
| 1 `base` | Decision 1, the tier name `sandbox`. | `--profile sandbox`: a tautology. | The banner and the docs rename the tier (E8). |
| 2 brain scope | Decision 9, the manual `agro workspace create` and `agro harness install` steps. Decision 7, the flag `--docker-socket`. | `--profile brain` as the socket only: the manual steps stay. | A brain create needs the network for the harness install. |
| 3 sizes | None. #1756 has no size decision. | Keep docker `nN` and change the console names: the console default changes. Separate size flags per provider: two size vocabularies. Docker N GB with N/2 CPUs: `n16` to `n64` get more CPUs on docker than on the console. | Docker `--spec` changes meaning, and the CLI prints the old and the new meaning on stderr for one release (E5). |
| K1 console profiles | None. #1756 covers docker nodes. | Map both old profiles to `hand`: the console web UI sends `agro` for Brain (agro-console apps/web/components/node-role.ts:3). Keep `agro` and `sandbox`: two vocabularies. | For one release, the API maps `agro` to `brain` and `sandbox` to `hand` (C1). A brain token that sends `agro` gets HTTP 403, as for `brain`. |
| K2 console brain | None. #1756 covers docker nodes. | A brain token creates a brain: a brain then multiplies its authority without the operator. | The C6 enforcement (console § Authority). |
| K3 exe.dev | None. #1756 covers docker nodes. | Keep exe.dev outside the profiles: two vocabularies. | exe.dev gains `--profile`, and a brain create or destroy needs `--operator` (C7). |
| 4 alias | Decision 10, the rule "no deprecation window", for this rename only. | No window: users break twice in two releases. | The CLI keeps the `agro hands` parser for one release. |
| 5 vocabulary | Decision 1, the tier table. Decision 12, the marker name. | Rename brains to agents: "agent" means the coding-harness session, and `brain-token` and `brain-console-url` are console contract surfaces. | The console API changes (C1). |
| 6 noun | Decision 10, the door table under `agro hands`. ALT-12, the rejected new verb. | The noun `sbx`: a screen reader spells the opaque abbreviation letter by letter, and the noun stuttered next to the earlier machine names `agro-sbx-<profile>`. The operator decided on 2026-12-14, which supersedes the earlier rejection of `agro node`. On 2026-12-15 the operator changed the machine names to `agro-<profile>[-<n>]`. Keep `agro hands`: a hand names a relation, and `agro hands create` also makes brains. No change: the operator chose one command per intent. `agro sandbox`: 0.51.0 retired it with another meaning (#1756 decision 10), so old scripts would run new behavior. | A second CLI change right after 0.51.0. Decision 4 covers it. `agro sandbox` keeps its refusal; the refusal names `agro node`. A pre-0.40.0 `agro node create` script without `--provider console` makes a docker hand. |
| 7 host only | Decision 7, where the banner names `recreate --docker-socket` "(on the brain)" (.devcontainer/mifunetu/tier-banner.sh:37). | A creator label on each node: a second rule for one path. A brain creates brains through the socket: no guard against mistakes. | The CLI detects a brain and refuses (E7). |
| 8 defaults | None. | Profile `base`, or a required `--profile`: `agro hands create` makes a hand today. A required `--harness`: one more flag in the Goal flow. | `agro node create X` without flags makes a hand. |
| 9 operator credentials | None. | A CLI refusal: not a boundary inside a socket holder. | The docs carry the rule (E10, C8). |
| 10 console brain destroy | None. #1756 covers docker nodes. | The API permits it: a brain token then removes an operator brain. | C6 confirms the API behavior today. |
| 11 `base` | None. Today every docker node gets sshd and `agro` (docker-provider.ts:51-60, 961). | `base` keeps both: it differs from `hand` only by the guard. | `shell` and `exec` on `base` use `docker exec`. |
| 12 host recreate | The "other mode" refusal (lifecycle-commands.md:986-988). | Keep the refusal: a dead end for graduation. | A host `recreate` accepts either mode. A brain still refuses (decision 7). |
| 13 exe.dev sizes | None. | The ADR lists exe.dev sizes: no confirmed sizes exist. | exe.dev `--spec` exits 1 (C7). |
| 14 alias end | None. Decision 4 sets the window. | A later named release: the window gets no fixed end. | The `agro hands` parser ends one release after `agro node` ships. |
| 15 `agro hands` refusal | None. | The generic unknown-verb error: the error does not name the new door. | Old scripts exit 1 with the new command (E1). |
| 16 top-level verbs | #1710 option 3, with decision 6. | Both stay: two doors for one intent. | `agro shell` and `agro destroy` end after one release (E1, E7). |
| 17 console sizes | None. | Docker values only: one size name gets two meanings. | The console team confirms the values (precondition in C4). |
| 18 K1 revised | None. | Map `agro` to `hand`: the console web UI sends `agro` for Brain (agro-console apps/web/components/node-role.ts:3). | `agro` maps to `brain` and needs `--operator` (K2). If `sandbox` exceeds `hand`, C1 stops (precondition in C1). |
| 19 console dockerd | None. | Drop dockerd from the diagram: it contradicts the console design. | The console team confirms before C3 (precondition in C3). |
| 20 console destroy test | None. | C6 changes the API: decision 10 needs a change only if the API permits the destroy. | C6 adds a test; if the API permits the destroy, C6 changes the API (precondition in C6). |
| 21 roles | None. | Build and test on the hand: they compete with the dev server for the CPUs and memory of the hand. A CLI rule that refuses a test on a hand: the CLI cannot see the intent of a command. | The docs show a base for build and test and a hand for the dev server (E10). |
| 22 node user | None. #1756 keeps the user `sandbox` (.devcontainer/Dockerfile:64). | Keep `sandbox`: the prompt `sandbox@agro-brain` does not name the image. A second account `sandbox` with uid 1000: two names for one account. No symlink: old absolute paths that name `/home/sandbox` break at once. | Each mount, script, doc, and ssh destination that names `sandbox` changes (E11). Old nodes keep `sandbox` until a recreate. The symlink `/home/sandbox` stays for one release. A node label records the login user. |

## Evidence for the change

- The `SHELL` defect of the walkthrough came from a raw `docker exec` session (CHANGELOG.md:15).
- "Hand" names a relation (a node that a brain made). `agro hands create` also creates a brain (lifecycle-commands.md:47).
- `agro hands exec <hand> --project <o/r> -- <cmd>` already has the proposed `exec` shape (lifecycle-commands.md:87).

## Delta as epics

Each epic maps one gap between the current CLI and this spec.

| Epic | Current state (v0.51.2) | Spec state | Depends on |
|---|---|---|---|
| E0 ADR | #1756 decisions 7, 9, and 10 name `agro hands` and `--docker-socket`. | An ADR supersedes them (ADR inputs). | none |
| E1 Noun | The `agro sandbox` refusal names `agro hands` (retired-verbs.ts:1, 9-22). `agro hands` holds the node verbs (lifecycle-commands.md:87). `agro shell` is a top-level verb (lifecycle-commands.md:105). The `stop` and `ps` refusals name `agro hands` (retired-verbs.ts:31, 41). The hook `.agro/hooks/deny-env-dump.sh` matches and names `agro hands exec` (deny-env-dump.sh:32, 82, 347, 351). `.agro/scripts/install.sh` prints `agro hands create --provider docker --docker-socket` and `agro shell <name>` as the next steps (install.sh:67, 303, 304). | `agro sandbox` stays on the retired list (decision 6). `agro node <verb>` holds every node verb: `shell`, `exec`, `fetch`, `destroy --keep-volume` (decision 16), `fork`, `describe`, `pause`, `resume`, `update`, and `check`. Alias: decision 4. The `stop` and `ps` refusals name `agro node pause`, `agro node resume`, and `agro node list`. The `agro sandbox` refusals name `agro node create <name> --profile brain` (`install`), `agro node list` (`list`), and `agro node recreate <name>` (`upgrade`). E1 edits `.agro/hooks/deny-env-dump.sh` for the rename: the hook matches and names `agro node exec`. E1 edits `.agro/scripts/install.sh` for the rename: the next steps name `agro node create` with `--profile brain` and `agro node shell` (decision 16). | E0 |
| E2 Profiles | Docker refuses `--profile` (lifecycle-commands.md:1215-1218). `--docker-socket` makes a brain (lifecycle-commands.md:47). `create` always installs `agro` (docker-provider.ts:961). | `--profile base\|hand\|brain`, default `hand` (decision 8). `base` uses `docker exec` (decision 11). Role guidance: a hand serves the dev environment; a disposable base runs build and test (decision 21). | E1 |
| E3 Brain setup | The user runs `agro workspace create` and `agro harness install` in the brain (lifecycle-commands.md:48). | `--profile brain` runs both. `--harness` picks the harness, default `claude` (decision 8). | E2 |
| E4 Profile change | `recreate` takes only `--discard-container-changes` and `--docker-socket` (lifecycle-commands.md:87), so no flag removes the socket. | `recreate --profile <p>` moves in each direction and keeps the name and the home volume. | E2 |
| E5 Sizes | Docker and console `--spec` use two scales (lifecycle-commands.md:1091-1092, 784-786). The docker default is `n2`. | Docker maps `--spec` to `--cpus` and `--memory` from the console table (decision 3). Default `n2` → `n4` (a change for docker users; decision 3). New `--memory` and `--cpus` override it. For one release, docker `--spec` prints the old and the new meaning on stderr. Console sizes: decision 17 (precondition in C4). | E0 |
| E6 List | Columns NAME, PROVIDER, STATUS, DESC (lifecycle-commands.md:625-626). | Columns NAME, PROVIDER, PROFILE, SIZE, STATUS. `--json` adds `profile` and `size`. `list` derives the profile of a node without a profile label from the socket mount and the `agro` install. Proposal: for a docker node with the old `nN` meaning in its `agro.hand.spec` label (docker-provider.ts:844), SIZE shows the container limits, for example `2c/4g` (docker-provider.ts:856-861). | E2, E5 |
| E7 Safety | `agro hands destroy` refuses a brain (lifecycle-commands.md:1072-1075). `agro destroy` asks for the brain name (lifecycle-commands.md:1257-1259). `recreate` exits 1 only for a paused hand, a hand from a brain in the other mode, or a missing volume (lifecycle-commands.md:986-988). | `agro node destroy` asks for the typed name of a brain. The host-only refusals (decision 7). A host `recreate` accepts either mode (decision 12). | E1, E2 |
| E8 Vocabulary (docker only) | The banner `.devcontainer/mifunetu/tier-banner.sh` exists only in docker nodes. It prints the tiers `sandbox`, `hand`, and `brain` (tier-banner.sh:26-39). Its next-step commands name `agro hands` (tier-banner.sh:34, 37, 40). | The banner prints `base`, `hand`, and `brain`. E8 edits `.devcontainer/mifunetu/tier-banner.sh` for the rename: the next-step commands name `agro node`. The `AGENTS.md` glossary applies decision 5. | E0 |
| E9 Console | See `spec-agro-console.md` C1. | See C1. | See C1. |
| E10 Docs and replay | `docs/lifecycle-commands.md` (line 87) and `.agro/skills/hands/SKILL.md` (lines 54, 61) use `agro hands`. | Each doc, skill, and CLI test uses `agro node` and the profiles. One skill, `/agro`, replaces `/hands` and holds the agent guidance for the CLI (`spec-agro-skill.md`). One bounded trigger eval for `/agro` (60 calls, cap 12 USD) runs before the paid replay. One paid routing replay re-records the hashes. The replay has its own cap of 12 USD, separate from the eval cap (decided 2026-12-17). The last replay had a cap of 12 USD per run (.agro/tasks/tier-model/brief.md:27). | E1 |
| E11 Node user (docker only) | The image creates the user `sandbox` with the home `/home/sandbox` (.devcontainer/Dockerfile:64, 107-108). The CLI reaches each docker node as `sandbox` (docker-provider.ts:589, lifecycle.ts:141). | The docker image creates `mifunetu`, uid 1000, home `/home/mifunetu` (decision 22). On a docker node, the prompt reads `mifunetu@agro-brain`. The mounts, scripts, tests, and docs of the docker image name `/home/mifunetu`. The CLI records the login user in a docker node label at create, and reaches a docker node without the label as `sandbox`. Console nodes keep the user `sandbox` (console-provider.ts:210). The symlink `/home/sandbox → /home/mifunetu` stays for one release (decision 22). | E0 |

Order: E0, then E1, E5, E8, and E11 in parallel, then E2, then E3, E4, E6, and E7. E10 depends only on E1 (operator decision, 2026-12-17): E10 starts after E1 and runs in parallel with the later epics. E9 = C1 (console order).

## Migration

- Alias end: decision 14.
- During the alias window, `agro hands <verb>` runs `agro node <verb>` and prints the new command on stderr. `agro hands create --docker-socket` and `agro hands recreate --docker-socket` map to `--profile brain`.
- Retired-verb refusals, `agro sandbox` included: E1.
- Refusal after the alias ends, `--docker-socket` included: decision 15.
- Top-level `agro shell` and `agro destroy`: decision 16.
- Docker `--spec` users: the meaning changes (decision 3, E5).
- Scripts that parse the `list` text: use `--json` (E6).
- Existing docker hands and brains carry `agro.hand=1` and no profile label (docker-provider.ts:23). `list` derives the profile (E6). No node needs a recreate.
- A hand from a brain graduates from the host: `agro node recreate <name> --profile brain` (decision 12).
- Existing exe.dev nodes have no profile today (lifecycle-commands.md:856-858) and run `agro` (lifecycle-commands.md:871-872), so each reads as `hand` (precondition in C7).
- Registry sandboxes, for example `agro-sbx-local`, follow the path of lifecycle-commands.md:117-122 with the new verbs: `agro node destroy <name> --keep-volume`, `agro node create <name> --profile brain --volume <volume>`, then `agro node shell <name>`. Each registry sandbox keeps its name, which still matches `agro-*`.
- Existing console nodes (console C1): during the alias window, the CLI maps `--profile agro` to `brain` and `--profile sandbox` to `hand` (K1) and prints the new name. After the API map ends, each old node keeps running. An old `agro` node reads as `brain`, and an old `sandbox` node reads as `hand`.
- Node user (docker only): each existing docker node keeps the user `sandbox` until a recreate on the new image (decision 22, E11). The CLI reaches a docker node without the login-user label as `sandbox`. New docker images keep the symlink `/home/sandbox → /home/mifunetu` for one release, and the next release removes the symlink. Each stored git remote `sandbox@<host>` of a docker node needs a new URL. Console nodes keep the user `sandbox` and need no migration.

## Open decisions

None. Each former open item is a decision (13–22). Preconditions sit in their epics.

- Closed: does the console VM use the image `mifunetu` (decision 22)? No. Console nodes keep the agro-node VM image and the user sandbox. A console image change is a separate effort (council, 2026-12-17).
