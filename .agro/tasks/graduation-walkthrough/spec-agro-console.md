# Spec: one sandbox noun with profiles (console provider)

Status: PROPOSAL. The operator decided each item under "Decisions". An ADR must supersede the naming and verb parts of ADR #1756 before any implementation. `spec-agro.md` holds the shared shape and the docker provider.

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

One size flag works on every provider. Docker keeps two overrides.

```
--spec n2 | n4 | n8        all providers   (default n4 = 2 CPUs / 4 GB)
--memory 6g --cpus 3       docker only     (overrides --spec)
```

The console refuses `--memory` and `--cpus` and names `--spec`.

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
agro hands create --provider console --profile sandbox  agro sandbox create X --provider console --profile hand
agro hands create --provider console --profile agro     agro sandbox create X --provider console --profile hand
agro hands create … --docker / --t3 / --code-server     same flags (tools, not profiles)
agro hands create … --operator                          agro sandbox create … --operator
agro hands fetch X --project o/r                        agro sandbox fetch X --project o/r
```

## List

One table holds the sandboxes of each provider:

```
$ agro sandbox list
NAME  PROVIDER  PROFILE  SIZE    STATUS
b1    docker    brain    n4      running
h1    docker    hand     n4      running
v1    console   hand     n4      running
v2    console   brain    n8      running
```

## Authority

```
                     token                      can create
brain authority      ~/.agro/brain-token        base, hand
(default)            this brain's sandboxes     never a brain

operator authority   agro auth login            base, hand, brain
(--operator)         the whole operator account
```

- A brain token does not list the sandboxes that `--operator` created.
- The boundary holds only while the operator credentials stay off the brain. If the operator runs `agro auth login` inside a brain, an agent in that brain can use `--operator`.

## Decisions

1. Console profile names: the console adopts `base`, `hand`, and `brain`, and the console API renames its profiles. The current profiles `sandbox` and `agro` both become `hand`, because both give a node with `agro` and no host socket. One image with tiers by install (ADR #1756) replaces the image split.
2. Console brain: `--profile brain` needs `--operator`. A brain token creates only `base` and `hand`, so a brain cannot create a peer brain.
3. Sizes: `--spec n2|n4|n8` on every provider, default `n4` (2 CPUs, 4 GB). `--memory` and `--cpus` stay as docker-only overrides.
4. exe.dev: the same profiles apply. `--profile brain` needs operator authority. The ADR lists the `--spec` values that exe.dev supports. If exe.dev has no size choice, `--spec` refuses.

## Facts to confirm before the ADR

- What the current console profile `agro` installs. If it gives a brain, map it to `brain`, not `hand`.
- The CPUs and memory of `n2` and `n8` on the console. Docker copies the same values.

## Source

`docs/lifecycle-commands.md` lines 737 to 755 give the console authority rules. Lines 774 to 790 give the current console profiles, tools, and specs.

## Delta as epics

Current state: v0.51.2 (`fd4ad46e`). Each epic maps one gap between the current console provider and this spec. `spec-agro.md` holds the shared epics E0 to E10. Each console epic names the shared epic that it extends.

| Epic | Current state (v0.51.2) | Spec state | Depends on |
|---|---|---|---|
| C1 Console API profiles | The console API accepts the profiles `agro` and `sandbox`. This epic belongs to the agro-console repository. | The console API accepts `base`, `hand`, and `brain`. The API maps `agro` and `sandbox` to `hand` for one release. | E0 |
| C2 CLI profiles | `--profile agro\|sandbox`. `--docker`, `--t3`, and `--code-server` require the profile `agro`. | `--profile base\|hand\|brain`, default `hand`. `--docker`, `--t3`, and `--code-server` need `hand` or `brain`. `base` refuses them. | C1, E2 |
| C3 Console brain | With brain authority, the console forces the profile `sandbox`. No verb sets up a workspace and a harness on a console VM. | `--profile brain --operator` creates the VM, then runs `agro workspace create` and the harness install in it, as E3 does for docker. | C2, E3 |
| C4 Sizes | `--spec nN` gives N GB, default `n4`. Outside the free tier, the CLI falls back to `n4`. The desktop needs `n4` or larger. | `--spec` uses the one E5 scale. The CLI refuses `--memory` and `--cpus` and names `--spec`. The free-tier and desktop rules use the new scale. | E5, C1 |
| C5 List | Console rows show NAME, PROVIDER, STATUS, and DESC. A brain token does not list the nodes that `--operator` created. | Console rows show PROFILE and SIZE. The console API returns the profile. The token rule stays. | C1, E6 |
| C6 Authority | Brain authority forces the console tools of the profile `sandbox`. Operator authority creates each profile. | A brain token creates only `base` and `hand`. `--profile brain` without `--operator` exits 1 and names `--operator`. | C1, E7 |
| C7 exe.dev | The exe.dev provider has its own create flags. The profiles and the sizes that exe.dev supports are not recorded. | exe.dev takes `base`, `hand`, and `brain`. `--profile brain` needs operator authority. The ADR lists the exe.dev sizes. | E0, E2 |
| C8 Docs and tests | `docs/lifecycle-commands.md` lines 737 to 790 describe the console profiles `agro` and `sandbox`. | The docs and the console provider tests use the new profiles, sizes, and authority rules. This epic is part of E10. | C2 to C7 |

Order: C1 and C7 after E0. C2 after C1 and E2. C4 after E5. C3, C5, and C6 after C2. C8 last, with E10.

Facts to confirm before C1 starts:

- What the current console profile `agro` installs. If it gives a brain, C1 maps it to `brain`, not `hand`.
- The CPUs and memory of each console `nN`. The answer decides the E5 scale.
- Which create flags and sizes exe.dev supports today. The answer sets the scope of C7.
