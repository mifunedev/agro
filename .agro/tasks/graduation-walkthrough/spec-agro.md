# Spec: one sandbox noun with profiles (docker provider)

Status: PROPOSAL. The operator decided the five scope questions below. An ADR must supersede the naming and verb parts of ADR #1756 before any implementation. `spec-agro-console.md` holds the console provider.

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
      --spec n2 | n4 | n8                   (all providers; default n4 = 2 CPUs / 4 GB)
      --memory 6g --cpus 3                  (docker only; overrides --spec)
      --harness claude                      (brain only; default claude)
      --operator                            (console and exe.dev; required for --profile brain)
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
agro hands …                                 alias for one release, then removed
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

The profile drives each rule:

```
only brain    ── gets the docker socket
destroy brain ── asks you to type its name; --yes skips the prompt
hand → brain  ── only from the host or the brain that created it
```

## Decisions

1. Bare profile name (decided): `base`.
2. Scope of `--profile brain` (decided): the socket, `agro workspace create`, and the harness install.
3. Sizes (decided): `--spec n2|n4|n8` on every provider, default `n4` (2 CPUs, 4 GB), the console default. `--memory` and `--cpus` stay as docker-only overrides. Docker cannot cap the disk on `overlay2` over `ext4`.
4. Migration (decided): `agro hands` stays an alias for one release. The 0.51.0 refusal text names `agro hands` and needs an update.
5. Vocabulary (decided): the console adopts the new profile names `base`, `hand`, and `brain`. The ADR gives each other use of "sandbox" (the registry sandboxes, the `--sandbox` flag, the `/etc/agro/sandbox` marker, and the `sandbox` user) a single meaning.

## Evidence for the change

- Each terminal defect in the walkthrough (`LANG`, `TERM`, `SHELL`) came from a raw `docker exec`, not from `agro shell`. Fixes: v0.51.1 and v0.51.2.
- "Hand" names a relation (a node that a brain made), not a kind of node. A brain is created with `agro hands create`.
- `agro hands exec <hand> --project <o/r> -- <cmd>` already has the proposed `exec` shape.

## Out of scope

- Implementation before the ADR is accepted.
- The console provider details. See `spec-agro-console.md`.

## Delta as epics

Current state: v0.51.2 (`fd4ad46e`). Each epic maps one gap between the current CLI and this spec.

| Epic | Current state (v0.51.2) | Spec state | Depends on |
|---|---|---|---|
| E0 ADR | ADR #1756 names `agro hands` and the `--docker-socket` flag. | An ADR supersedes the naming and verb parts of #1756. | none |
| E1 Noun | `agro sandbox` exits 1 with a refusal. `agro hands` holds every node verb. `agro shell` is a top-level verb. | `agro sandbox <verb>` holds every node verb, `shell` included. `agro hands` is an alias for one release. | E0 |
| E2 Profiles | Docker refuses `--profile`. `--docker-socket` makes a brain. No verb creates a bare node: the user runs `docker run`. | `--profile base\|hand\|brain` on each provider, default `hand`. `base` installs no `agro` and no sshd, so `shell` and `exec` use `docker exec`. | E1 |
| E3 Brain setup | The user runs `agro workspace create` and `agro harness install` in the brain. | `--profile brain` runs both. `--harness` picks the harness, default `claude`. | E2 |
| E4 Profile change | `recreate` keeps the socket or adds it with `--docker-socket`. No verb removes the socket or `agro`. | `recreate --profile <p>` moves in each direction. Each move keeps the name and the home volume. | E2 |
| E5 Sizes | Docker `--spec nN` gives N CPUs and 2N GB, default `n2` (2 CPUs, 4 GB). Console `--spec nN` gives N GB, default `n4`. The two scales conflict. | One `--spec` scale on each provider, default 2 CPUs and 4 GB. `--memory` and `--cpus` override `--spec` on docker. | E0 |
| E6 List | Columns: NAME, PROVIDER, STATUS, DESC. | Columns: NAME, PROVIDER, PROFILE, SIZE, STATUS. The profile comes from the installs and the mounts. | E2, E5 |
| E7 Safety | `agro hands destroy` refuses a brain. `agro destroy <brain>` asks for the typed name. Console brain authority forces the console profile `sandbox`. | `agro sandbox destroy` asks for the typed name of a brain. `--profile brain` on console and exe.dev needs `--operator`. | E1, E2 |
| E8 Vocabulary | The banner prints the tiers `sandbox`, `hand`, and `brain`. "Sandbox" has about seven meanings. | The banner prints `base`, `hand`, and `brain`. The glossary in `AGENTS.md` gives each other use of "sandbox" one meaning. | E0 |
| E9 Console | The console API offers the profiles `agro` and `sandbox`, sized by `nN` GB. | The console API offers `base`, `hand`, and `brain` on the E5 scale. This epic belongs to the agro-console repository. | E0, E5 |
| E10 Docs and replay | `docs/lifecycle-commands.md`, the `/hands` skill, the CLI tests, and the walkthrough docs use `agro hands`. | Each one uses `agro sandbox` and the profiles. One routing replay (about 10 USD) re-records the hashes. | E1 to E8 |

Order: E0, then E1, E5, and E8 in parallel, then E2, then E3, E4, E6, and E7, then E10. E9 runs in the agro-console repository after E0 and E5.

Decision conflict found: decision 3 sets the default to `n4` with 2 CPUs and 4 GB. On docker, `n4` gives 4 CPUs and 8 GB today, and `n2` gives 2 CPUs and 4 GB. E5 must pick one scale before E6 and E9 start.
