# Spec: one node noun with profiles (console provider)

Status: PROPOSAL. The operator decided each item under "Decisions". An ADR must supersede the naming and verb parts of ADR #1756 before any implementation. `spec-agro.md` holds the shared shape, the docker provider, the ADR inputs, the migration, and decisions 1 to 20. One open item remains: the definition of a console `base` profile (C2). Each citation `file:line` refers to `mifunedev/agro` at `fd4ad46e` (v0.51.2).

## Same verbs, other provider

```
agro node create v1 --provider console --profile hand  --spec n4
agro node create v2 --provider console --profile brain --spec n8 --operator
agro node create v3 --provider console --profile hand  --spec n8 --desktop
agro node exec   v1 --project mifunedev/agro -- pwd
agro node shell  v2
agro node destroy v1
```

## Brain per provider

```
docker brain                          console brain
┌─────────────────────────┐           ┌─────────────────────────┐
│ workspace + harness     │           │ workspace + harness     │
│ agro + guard            │           │ agro + guard            │
│ mifunetu container      │           │ console VM (agro-node)  │
└──────────┬──────────────┘           │  └─ its own dockerd     │
           │ /var/run/docker.sock     └─────────────────────────┘
           ▼                                   no host socket
     HOST DOCKER = host root                   the VM is the boundary
```

The docker column is #1756 decision 8. The console column is decision 19 (precondition in C3). A docker node runs the docker image `mifunetu`. A console node runs the console VM image `agro-node` (agro-console@f9d11cc3 scripts/node-image.mts:67, provider-catalog.yaml:41).

## Command map

```
NOW                                                     NEW
agro hands create --provider console --profile sandbox  agro node create X --provider console --profile hand   (K1)
agro hands create --provider console --profile agro     agro node create X --provider console --profile brain --operator   (K1)
agro hands create … --docker / --t3 / --code-server     same flags (tools, not profiles)
agro hands create … --operator                          agro node create … --operator
agro hands fetch X --project o/r                        agro node fetch X --project o/r
```

## Authority

```
                     token                      can create
brain authority      ~/.agro/brain-token        base, hand
(default)            this brain's sandboxes     never a brain

operator authority   agro auth login            base, hand, brain
(--operator)         the whole operator account
```

Today `--operator` selects operator authority, and the brain token gives brain authority (lifecycle-commands.md:737-752).

| Boundary | Enforcement point | Failure |
|---|---|---|
| K2: a brain token never creates a brain. | The CLI checks `--profile brain` before the request. The console API refuses a brain request with a brain token. | Exit 1. The message names `--operator`. |
| A brain token lists only its own sandboxes. | The console API filters the list by token, as today (lifecycle-commands.md:663). | The list omits each sandbox that `--operator` created. |
| Operator credentials stay off a brain. | Documentation (E10, C8), decision 9. | The brain gains operator authority. The operator owns that risk. |
| K3: exe.dev creates a brain only with `--operator`. | The CLI, before `ssh exe.dev new`. exe.dev verbs need no brain token; the only check is `ssh exe.dev whoami` (lifecycle-commands.md:865-867). | Exit 1, no exe.dev call. |
| Destroy a brain. | Console: the console API admin check (lifecycle-commands.md:844-845) and decision 10. exe.dev: the CLI, before `ssh exe.dev rm` (K3). | Exit 1, no change. |

## Decisions

- K1. Old console profiles (decided; operator revision on 2026-12-17): for one release, `agro` maps to `brain` and `sandbox` maps to `hand`. Reason: the console web UI sends `agro` for Brain (agro-console apps/web/components/node-role.ts:3). A brain token that sends `agro` gets HTTP 403, the same as for `brain` (K2). A console brain needs `--operator` (K2, decision 10). See decision 18 (precondition in C1).
- K2. Console brain (decided): `--profile brain` needs `--operator`. Reason: brain authority forces the profile `sandbox` today (lifecycle-commands.md:780-782).
- K3. exe.dev (decided, a change): the same profiles apply. `--profile brain` and the `destroy` of a brain need `--operator`, which reads the `agro auth login` credentials. Without them, the CLI exits 1 before any exe.dev call (C7). Reason: one vocabulary covers every provider. Decision 13 holds the exe.dev sizes.

## Delta as epics

Each epic maps one gap between the current console provider and this spec. Each console epic names the shared epic in `spec-agro.md` that it extends.

| Epic | Current state (v0.51.2) | Spec state | Depends on |
|---|---|---|---|
| C1 Console API profiles | The CLI sends the console API the profile `agro` or `sandbox` (lifecycle-commands.md:774). This epic belongs to the `mifunedev/agro-console` repository. | The console API accepts `base`, `hand`, and `brain`. The API maps `agro` to `brain` and `sandbox` to `hand` (K1) for one release, so existing console nodes keep working. A brain token that sends `agro` gets HTTP 403, the same as for `brain` (K2). Then Mifune Console ends the map. The sizes use the decision 3 names. Precondition: the console team confirms that `sandbox` installs no more than `hand` (lifecycle-commands.md:779-780). If `sandbox` installs more, C1 stops and returns to the operator. This epic is `spec-agro.md` E9. | E0, E5 |
| C2 CLI profiles | `--profile agro\|sandbox`. `--docker`, `--t3`, and `--code-server` require `agro` (lifecycle-commands.md:774-776). | `--profile base\|hand\|brain`, default `hand` (decision 8). `base` refuses the three flags. Open: the definition of a console `base` profile. Decision 11 (shell and exec through `docker exec`, no sshd) applies only to docker. | C1, E2 |
| C3 Console brain | With brain authority, the console forces the profile `sandbox` (lifecycle-commands.md:780-782). The user equips a brain by hand (lifecycle-commands.md:48). | `--profile brain --operator` creates the VM, then runs `agro workspace create` and the harness install, as E3 does. Precondition: the console team confirms that each console VM runs its own dockerd with no host socket (decision 19). | C2, E3 |
| C4 Sizes | The console default is `n4` (lifecycle-commands.md:785-786). Outside the free tier, the CLI falls back to `n4` (lifecycle-commands.md:771-773). The desktop needs `n4` or larger (lifecycle-commands.md:782-787). | `--spec` and the free-tier and desktop rules use the decision 3 names. The CLI refuses `--memory` and `--cpus` and names `--spec`. Console sizes: decision 17. Precondition: the console team confirms that the console table of decision 3 is current. | E5, C1 |
| C5 List | Rows show NAME, PROVIDER, STATUS, and DESC (lifecycle-commands.md:625-626). | Rows show PROFILE and SIZE. The console API returns the profile. | C1, E6 |
| C6 Authority | Brain authority forces the tools of the profile `sandbox` (lifecycle-commands.md:780-782). Operator authority picks either profile (lifecycle-commands.md:774). | The Authority table, with a test for decision 10 (decision 20). Precondition: confirm the API behavior today. If the API permits the destroy, C6 changes the API. | C1, E7 |
| C7 exe.dev | exe.dev refuses `--operator` and `--profile` (lifecycle-commands.md:738-739, 856-858). | K3. `--spec` exits 1 and names the providers with sizes (decision 13). Precondition: confirm that each existing exe.dev VM has `agro` and reads as `hand`. | E0, E2 |
| C8 Docs and tests | `docs/lifecycle-commands.md` lines 737 to 790 describe the profiles `agro` and `sandbox`. | The docs and the console provider tests use the new profiles, sizes, and authority rules. The docs name the one-release map of `agro` to `brain` and `sandbox` to `hand` (K1). The docs name the login user per provider: docker nodes `mifunetu` (decision 22), console nodes `sandbox` (console-provider.ts:210). This epic is part of E10. | C2 to C7 |

Order: C1 after E0 and E5. C2 after C1 and E2. C3 after C2 and E3. C4 after E5 and C1. C5 after C1 and E6. C6 after C1 and E7. C7 after E0 and E2. C8 after C2 to C7, with E10.
