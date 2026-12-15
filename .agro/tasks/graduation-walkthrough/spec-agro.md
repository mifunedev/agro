# Spec: one sandbox noun with profiles (docker provider)

Status: PROPOSAL. The operator decided the items under "Decisions". The section "Open decisions" lists each open item. An ADR must supersede the naming and verb parts of ADR #1756 before any implementation. `spec-agro-console.md` holds the console and exe.dev providers. Each citation `file:line` refers to `mifunedev/agro` at `fd4ad46e` (v0.51.2).

## Goal

A user states an intent, and one command meets it:

```
"I want a sandbox"  ──►  agro sandbox create s1 --profile base
"I want a hand"     ──►  agro sandbox create h1 --profile hand
"I want a brain"    ──►  agro sandbox create b1 --profile brain
                           │
                           └─► agro sandbox shell b1 ──► herdr ──► claude (login)
```

## Profiles

Each profile uses the one image `mifunetu`. The profile sets the installs and the mounts.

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

## Command shape

```
agro sandbox create <name>
      --provider docker | console | exedev
      --profile  base | hand | brain        (default: hand)
      --spec n2 | n4 | n8                   (all providers; default n4 = 2 CPUs / 4 GB; scale: open decision O1)
      --memory 6g --cpus 3                  (new; docker only; overrides --spec)
      --harness claude                      (brain only; default claude)
      --operator                            (console and exe.dev; see spec-agro-console.md)
```

## Command map

```
NOW                                          NEW
agro hands create --name X --docker-socket   agro sandbox create X --profile brain
agro hands create --name X                   agro sandbox create X --profile hand
docker run … mifunetu                        agro sandbox create X --profile base
agro workspace create
agro harness install claude                  (done by --profile brain)
agro hands recreate X --docker-socket        agro sandbox recreate X --profile brain
agro hands list                              agro sandbox list
agro shell X                                 agro sandbox shell X
agro hands exec X --project o/r -- cmd       agro sandbox exec X --project o/r -- cmd
agro hands destroy X                         agro sandbox destroy X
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

```
$ agro sandbox list
NAME  PROVIDER  PROFILE  SIZE    STATUS
b1    docker    brain    n4      running
h1    docker    hand     n4      running
```

## Safety rules

The docker socket gives host root (#1756 decision 8). Each rule names its enforcement point and its failure.

| Boundary | Enforcement point | Failure |
|---|---|---|
| Only `brain` gets the socket. | `create` and `recreate` mount `/var/run/docker.sock` only for `--profile brain`. Today `--docker-socket` sets the mount (lifecycle-commands.md:1048-1050). | A Docker endpoint other than the default unix socket: exit 1, no node. |
| Destroy a brain. | `agro sandbox destroy` asks for the typed name, as `agro destroy` does today (lifecycle-commands.md:1256-1258). `--yes` skips the prompt. | Wrong name: no change. No terminal and no `--yes`: exit 1 (lifecycle-commands.md:1254-1255). |
| `recreate --profile brain` (PROPOSAL). | `create` writes the label `agro.hand.creator` with the creator brain container id. `recreate --profile brain` accepts the host, or a brain whose id passes the brain identity check (lifecycle-commands.md:1117-1119) and matches the label. Today `agro.hand.owner` is a random nonce, not a creator (docker-provider.ts:684, 846). | Exit 1. The message names the creator. |
| `shell` and `exec` on `base`. | `base` has no `agro` and no sshd, so both verbs use `docker exec`. `docker exec` needs the Docker endpoint, so only the host or a brain can run `shell` and `exec` on `base`. The caller gains no privilege. | No Docker endpoint: exit 1. |
| `--desktop` | Console only. Docker refuses `--desktop` today (lifecycle-commands.md:1215-1218). | Exit 1. |
| Console and exe.dev brain authority | See `spec-agro-console.md` § Authority. | See there. |

## Decisions

1. Bare profile name (decided): `base`. Reason: "a sandbox with the sandbox profile" is a tautology.
2. Scope of `--profile brain` (decided): the socket, `agro workspace create`, and the harness install. Reason: a brain takes one command.
3. Sizes (decided): `--spec n2|n4|n8` on every provider, default `n4` (2 CPUs, 4 GB). `--memory` and `--cpus` are new docker-only overrides; `agro hands create` has no such flags today (hands.ts:217, 808-819). Docker cannot cap the disk on `overlay2` over `ext4`. Reason: the default follows the console default `n4` (lifecycle-commands.md:785-786). The scale is open decision O1.
4. Alias (decided): `agro hands` stays an alias for one release. Reason: users do not break twice right after 0.51.0.
5. Vocabulary (decided): the console adopts `base`, `hand`, and `brain`. The ADR gives each other use of "sandbox" one meaning: the registry sandboxes, the `--sandbox` flag, the `/etc/agro/sandbox` marker, and the `sandbox` user. Reason: one vocabulary covers every provider.
6. Noun (decided): `agro sandbox <verb>` holds every node verb, `shell` included. Reason: one command meets each intent.

## ADR inputs

| Decision | Supersedes in #1756 | Rejected alternative and reason | Main consequence |
|---|---|---|---|
| 1 `base` | Decision 1, the tier name `sandbox`. | `--profile sandbox`: a tautology. | The banner and the docs rename the tier (E8). |
| 2 brain scope | Decision 9, the manual `agro workspace create` and `agro harness install` steps. Decision 7, the flag `--docker-socket`. | `--profile brain` as the socket only: the manual steps stay. | A brain create needs the network for the harness install. |
| 3 sizes | None. #1756 has no size decision. | Separate size flags per provider: two size vocabularies. | O1(b) changes the meaning of docker `--spec`. |
| 4 alias | Decision 10, the rule "no deprecation window", for this rename only. | No window: users break twice in two releases. | The CLI keeps the `agro hands` parser for one release. |
| 5 vocabulary | Decision 1, the tier table. Decision 12, the marker name. | Rename brains to agents: "agent" means the coding-harness session, and `brain-token` and `brain-console-url` are console contract surfaces. | The console API changes (E9). |
| 6 noun | Decision 10, the door table under `agro hands`. ALT-12, the rejected new verb. | `agro node`: a node is a machine, and a docker container is a process on it. Keep `agro hands`: a hand names a relation, and `agro hands create` also makes brains. No change: the operator chose one command per intent. | A second CLI change right after 0.51.0. Decision 4 covers it. |

## Evidence for the change

- Each terminal defect in the walkthrough (`LANG`, `TERM`, `SHELL`) came from a raw `docker exec`, not from `agro shell` (CHANGELOG.md:15, 21).
- "Hand" names a relation (a node that a brain made). `agro hands create` also creates a brain (lifecycle-commands.md:47).
- `agro hands exec <hand> --project <o/r> -- <cmd>` already has the proposed `exec` shape (lifecycle-commands.md:87).

## Out of scope

- Implementation before the ADR is accepted.
- The console and exe.dev details. See `spec-agro-console.md`.

## Delta as epics

Each epic maps one gap between the current CLI and this spec.

| Epic | Current state (v0.51.2) | Spec state | Depends on |
|---|---|---|---|
| E0 ADR | #1756 decisions 7, 9, and 10 name `agro hands` and `--docker-socket`. | An ADR supersedes them (ADR inputs). | none |
| E1 Noun | `agro sandbox` exits 1 with a refusal (retired-verbs.ts:1, 17-22). `agro hands` holds the node verbs (lifecycle-commands.md:87). `agro shell` is a top-level verb (lifecycle-commands.md:105). | `agro sandbox <verb>` holds every node verb, `shell` included. `agro hands` is an alias for one release. | E0 |
| E2 Profiles | Docker refuses `--profile` (lifecycle-commands.md:1215-1218). `--docker-socket` makes a brain (lifecycle-commands.md:47). `create` always installs `agro` (docker-provider.ts:961). | `--profile base\|hand\|brain`, default `hand`. `base` uses `docker exec` (Safety rules). | E1 |
| E3 Brain setup | The user runs `agro workspace create` and `agro harness install` in the brain (lifecycle-commands.md:48). | `--profile brain` runs both. `--harness` picks the harness, default `claude`. | E2 |
| E4 Profile change | `recreate` takes only `--docker-socket` (lifecycle-commands.md:87). No verb removes the socket or `agro`. | `recreate --profile <p>` moves in each direction and keeps the name and the home volume. | E2 |
| E5 Sizes | Docker `--spec nN` gives N CPUs and 2N GB, default `n2` (lifecycle-commands.md:1091-1092, docker-provider.ts:26, 831). Console `n4` is 4 GB (lifecycle-commands.md:784). | One `--spec` scale (O1). New `--memory` and `--cpus` override it on docker. | E0, O1 |
| E6 List | Columns NAME, PROVIDER, STATUS, DESC (lifecycle-commands.md:625-626). | Columns NAME, PROVIDER, PROFILE, SIZE, STATUS. | E2, E5 |
| E7 Safety | `agro hands destroy` refuses a brain (lifecycle-commands.md:1072-1075). `agro destroy` asks for the brain name (lifecycle-commands.md:1256-1258). No creator check exists (docker-provider.ts:846). | `agro sandbox destroy` asks for the typed name of a brain. The `agro.hand.creator` label and its check (Safety rules). | E1, E2 |
| E8 Vocabulary | The banner prints the tiers `sandbox`, `hand`, and `brain` (tier-banner.sh:26-39). | The banner prints `base`, `hand`, and `brain`. The `AGENTS.md` glossary applies decision 5. | E0 |
| E9 Console | The console API offers the profiles `agro` and `sandbox` (lifecycle-commands.md:774). | The console API offers `base`, `hand`, and `brain` on the O1 scale. This epic belongs to the agro-console repository. | E0, E5 |
| E10 Docs and replay | `docs/lifecycle-commands.md` (line 87) and `.agro/skills/hands/SKILL.md` use `agro hands`. | Each doc, skill, and CLI test uses `agro sandbox` and the profiles. One paid routing replay re-records the hashes (#1756 capped one at 15 USD). | E1 to E8 |

Order: E0, then E1, E5, and E8 in parallel, then E2, then E3, E4, E6, and E7, then E10. E9 runs in the agro-console repository after E0 and E5.

## Migration

The operator decides each PROPOSAL item.

- Alias end (PROPOSAL): the first release after the release that adds `agro sandbox` removes the alias.
- During the alias window, `agro hands <verb>` runs `agro sandbox <verb>` and prints the new command on stderr.
- `agro sandbox` leaves the retired list (retired-verbs.ts:1). Its 0.51.0 refusal text (retired-verbs.ts:9-23) goes away.
- New refusal after the alias ends (PROPOSAL): `agro hands: removed. Use agro sandbox <verb>.` Exit 1.
- Existing docker hands and brains carry `agro.hand=1` and no profile label (docker-provider.ts:23). `list` derives the profile from the socket mount and the `agro` install. No node needs a recreate.
- Registry sandboxes, for example `agro-sbx-local`, follow the path of lifecycle-commands.md:117-122 with the new verbs: `agro destroy <name> --keep-volume`, `agro sandbox create <name> --profile brain --volume <volume>`, then `agro sandbox shell <name>`.
- Existing console nodes: see `spec-agro-console.md` epic C1. During the alias window, the CLI maps `--profile agro` and `--profile sandbox` to `hand` and prints the new name.

## Open decisions

| ID | Item | Options | Recommendation | Blocks |
|---|---|---|---|---|
| O1 | Size scale. Docker `n4` gives 4 CPUs and 8 GB today, so decision 3 conflicts with docker. | (a) Keep docker `nN` = N CPUs and 2N GB, default `n2`; the console adopts it. (b) Adopt the console names, `n4` = 2 CPUs and 4 GB; docker reads `nN` as N GB with N/2 CPUs, a break for docker `--spec` users. | (b): decision 3 follows the console default `n4`. | E5, E6, E9, C4, C5 |
| O2 | What the console profile `agro` installs. | Map it to `hand`, or to `brain` if it gives a brain. | `hand`, unless the console team finds a brain. | C1, console decision 1 |
| O3 | The CPUs and memory of console `n2` and `n8`. | Confirm with the console API. | Confirm before E5. | O1, E5, C4 |
| O4 | The create flags and sizes of exe.dev. | exe.dev offers sizes: the ADR lists the sizes. No sizes: `--spec` refuses. | `--spec` refuses until the operator confirms the sizes. | C7 |
