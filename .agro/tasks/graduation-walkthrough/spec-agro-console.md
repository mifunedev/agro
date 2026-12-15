# Spec: one sandbox noun with profiles (console provider)

Status: PROPOSAL. The operator decided each item under "Decisions", except where an item names an open decision. An ADR must supersede the naming and verb parts of ADR #1756 before any implementation. `spec-agro.md` holds the shared shape, the docker provider, the ADR inputs, the migration, and every open decision (O1 to O10). Each citation `file:line` refers to `mifunedev/agro` at `fd4ad46e` (v0.51.2).

## Same verbs, other provider

```
agro sandbox create v1 --provider console --profile hand  --spec n4
agro sandbox create v2 --provider console --profile brain --spec n8 --operator
agro sandbox create v3 --provider console --profile hand  --spec n8 --desktop
agro sandbox exec   v1 --project mifunedev/agro -- pwd
agro sandbox shell  v2
agro sandbox destroy v1
```

## Sizes

`spec-agro.md` decision 3 sets the default size, and open decision O1 sets the size names. The console refuses `--memory` and `--cpus` and names `--spec`.

## Brain per provider

```
docker brain                          console brain
┌─────────────────────────┐           ┌─────────────────────────┐
│ workspace + harness     │           │ workspace + harness     │
│ agro + guard            │           │ agro + guard            │
│ mifunetu container      │           │ console VM              │
└──────────┬──────────────┘           │  └─ its own dockerd     │
           │ /var/run/docker.sock     └─────────────────────────┘
           ▼                                   no host socket
     HOST DOCKER = host root                   the VM is the boundary
```

## Command map

```
NOW                                                     NEW
agro hands create --provider console --profile sandbox  agro sandbox create X --provider console --profile hand   (O2)
agro hands create --provider console --profile agro     agro sandbox create X --provider console --profile hand   (O2)
agro hands create … --docker / --t3 / --code-server     same flags (tools, not profiles)
agro hands create … --operator                          agro sandbox create … --operator
agro hands fetch X --project o/r                        agro sandbox fetch X --project o/r
```

## List

`agro sandbox list` shows the sandboxes of each provider in one table, with the columns of `spec-agro.md` § List:

```
v1    console   hand     <size>  running
v2    console   brain    <size>  running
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
| Decision 2. | The CLI checks `--profile brain` before the request. The console API refuses a brain request with a brain token. | Exit 1. The message names `--operator`. |
| A brain token lists only its own sandboxes. | The console API filters the list by token, as today (lifecycle-commands.md:663). | The list omits each sandbox that `--operator` created. |
| Operator credentials stay off a brain. | Open: O10. | The brain gains operator authority. |
| exe.dev creates a brain only with operator authority. | The exe.dev provider refuses `--profile brain` without operator authority (decision 3). | Exit 1. |
| Destroy a brain (today). | Console: the console API decides; without the admin role, it returns HTTP 403 (lifecycle-commands.md:844-845). exe.dev: each caller with an SSH key on the exe.dev account runs `ssh exe.dev rm` (lifecycle-commands.md:865-867, 882). | Console: exit 1. exe.dev: no check; the VM goes away. |

## Decisions

1. Old console profiles: open, see `spec-agro.md` O2.
2. Console brain (decided): `--profile brain` needs `--operator`. Reason: brain authority forces the profile `sandbox` today (lifecycle-commands.md:780-782).
3. exe.dev (decided, a change): the same profiles apply, and `--profile brain` needs operator authority. Today exe.dev refuses `--operator` (lifecycle-commands.md:738-739) and `--profile` (lifecycle-commands.md:856-858). Reason: one vocabulary covers every provider. O3 holds the exe.dev sizes.

## Delta as epics

Each epic maps one gap between the current console provider and this spec. Each console epic names the shared epic in `spec-agro.md` that it extends.

| Epic | Current state (v0.51.2) | Spec state | Depends on |
|---|---|---|---|
| C1 Console API profiles | The CLI sends the console API the profile `agro` or `sandbox` (lifecycle-commands.md:774). This epic belongs to the agro-console repository. | The console API accepts `base`, `hand`, and `brain`. The API maps `agro` and `sandbox` (O2) for one release, so existing console nodes keep working. Then agro-console ends the map. The sizes use the O1 names. This epic is `spec-agro.md` E9. | E0, E5, O1, O2 |
| C2 CLI profiles | `--profile agro\|sandbox`. `--docker`, `--t3`, and `--code-server` require `agro` (lifecycle-commands.md:774-776). | `--profile base\|hand\|brain`, default `hand` (O9). The three flags need `hand` or `brain`. `base` refuses them. | C1, E2 |
| C3 Console brain | With brain authority, the console forces the profile `sandbox` (lifecycle-commands.md:780-782). The user equips a brain by hand (lifecycle-commands.md:48). | `--profile brain --operator` creates the VM, then runs `agro workspace create` and the harness install, as E3 does. | C2, E3 |
| C4 Sizes | The console default is `n4` (O1). Outside the free tier, the CLI falls back to `n4` (lifecycle-commands.md:771-773). The desktop needs `n4` or larger (lifecycle-commands.md:782-787). | `--spec` uses the O1 scale. The CLI refuses `--memory` and `--cpus`. The free-tier and desktop rules use the O1 scale. | E5, C1, O1 |
| C5 List | Rows show NAME, PROVIDER, STATUS, and DESC (lifecycle-commands.md:625-626). | Rows show PROFILE and SIZE. The console API returns the profile. | C1, E6 |
| C6 Authority | Brain authority forces the tools of the profile `sandbox` (lifecycle-commands.md:780-782). Operator authority picks either profile (lifecycle-commands.md:774). | The Authority table. | C1, E7 |
| C7 exe.dev | exe.dev refuses `--operator` and `--profile` (lifecycle-commands.md:738-739, 856-858). | Decision 3. | E0, E2, O3 |
| C8 Docs and tests | `docs/lifecycle-commands.md` lines 737 to 790 describe the profiles `agro` and `sandbox`. | The docs and the console provider tests use the new profiles, sizes, and authority rules. This epic is part of E10. | C2 to C7 |

Order: C1 after E0 and E5. C7 after E0. C2 after C1 and E2. C4 after E5. C3, C5, and C6 after C2. C8 last, with E10.
