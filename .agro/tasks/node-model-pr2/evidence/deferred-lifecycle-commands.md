# Deferred changes to `docs/lifecycle-commands.md` (PR 2, #1699)

PR 2 does not change `docs/lifecycle-commands.md`. A replay fixture hashes the
page, and PR 3 makes every change to the page. PR 3 applies each replacement
below.

Base for the line numbers: `docs/lifecycle-commands.md` at
`feat/1710-node-identity` `46b2a92b`, blob `13633ce3`. If the lines move,
find each block by its heading and by the first words of the old text.

Each section names the old lines and gives the new text. Replace the old lines
with the new text byte for byte. Keep every line outside the named ranges.

## 1. § The verbs, line 41: `agro destroy` synopsis

Old line 41:

```markdown
| `agro destroy [name] [--yes]` | `docker-compose.sh down -v`, then remove the registry entry — see below |
```

New line 41:

```markdown
| `agro destroy [name] [--yes] [--with-hands]` | `docker-compose.sh down -v`, then remove the registry entry; refuses while the brain has hands — see below |
```

## 2. § The verbs, line 59: `agro hands` synopsis

In line 59, replace this fragment:

```markdown
· `--provider console\|exedev\|docker` · `--operator` |
```

with this fragment:

```markdown
· `--provider console\|exedev\|docker` · `--brain <name>` · `--operator` |
```

Keep the rest of line 59.

## 3. § Console hands, lines 811 to 820: profile and tools

Old lines 811 to 819 start with `- `create --profile agro|sandbox` sets the
profile.` Line 819 ends with `--docker` adds nothing to `--desktop`. The`.
Line 820 starts with `desktop needs at least `n4`. With `--spec n2`,`.

Replace lines 811 to 819 and the words `desktop needs at least `n4`.` at the
start of line 820 with this text:

```markdown
- `create --profile agro|sandbox` selects the hand profile. The default is
  `sandbox`. The request always sends the console profile `sandbox` and an
  explicit `tools` list. The list holds `agro` for `--profile agro`, `docker`
  for `--docker` or `--desktop`, and `desktop` for `--desktop`. Authority does
  not change the list. `--docker`, `--t3`, and `--code-server` turn on Docker,
  T3, and code-server. Each of the three flags requires `--profile agro`.
- `create --profile agro --disposable` exits 1 before it sends a request, with
  `only a sandbox-profile hand can be disposable: drop --disposable, or use --profile sandbox`.
  If the console refuses a disposable hand with HTTP 422
  `DISPOSABLE_PROFILE_UNSUPPORTED`, `create` exits 1.
- `create --desktop` adds the `docker` and `desktop` tools to the hand with
  either profile. The request sends no `docker` field. With `--profile agro`,
  the request sends `tools: ["agro", "docker", "desktop"]`. With
  `--profile sandbox`, the request sends `tools: ["docker", "desktop"]`.
  `--docker` adds nothing to `--desktop`. The desktop needs at least `n4`.
```

Then continue with the rest of old line 820, `With `--spec n2`, the command
prints`, and the lines after it.

## 4. § Console hands, lines 892 to 894: console-only flags

Old lines 892 to 894:

```markdown
- `--profile`, `--docker`, `--t3`, `--code-server`, `--desktop`,
  `--disposable`, `--ssh-key`, `--count`, `--json` on `create`, and the `check` verb apply only to console
  hands. The exe.dev and docker providers refuse them and exit 1.
```

New text:

```markdown
- `--docker`, `--t3`, `--code-server`, `--desktop`, `--disposable`,
  `--ssh-key`, `--count`, `--json` on `create`, and the `check` verb apply only
  to console hands. The exe.dev and docker providers refuse them and exit 1.
- `--profile` applies to console hands and docker hands, with the same meaning.
  The exe.dev provider refuses `--profile` and exits 1.
```

## 5. § Docker hands, lines 929 to 1147

### 5.1 Lines 944 to 947: Identity

Old lines 944 to 947 start with `- Identity: the container is
`agro-hand-<name>``.

New text:

```markdown
- Identity: the container is `agro-hand-<name>` with the labels `agro.hand=1`,
  `agro.hand.name=<name>`, `agro.hand.spec=<spec>`,
  `agro.hand.profile=<profile>`, and `agro.brain=<brain id>`. The brain id is
  the `nodeId` of the brain. The named volume `agro-hand-<name>` holds
  `/home/sandbox` and has the label `agro.brain=<brain id>`. The brain remote
  is `hand-<name>`. The brain pins the host key by the full container id.
```

### 5.2 Lines 948 to 952: hand mode

Old lines 948 to 952 start with `- Each hand has the label
`agro.hand.mode=container``. PR 2 retires the label `agro.hand.mode`.

New text:

```markdown
- Brain: the verbs run inside the brain container when `/.dockerenv` or
  `/run/.containerenv` (Podman) exists. Inside the brain, the brain id is
  `AGRO_NODE_ID`, and the verbs find the brain container by its label
  `agro.node.id`. `--brain` inside a brain exits 1.
- On the host, the verbs use the running brain container with the label
  `agro.role=brain`. `--brain <name>` selects the brain container whose label
  `agro.name` is `<name>`. Put `--brain` before or after the verb. Without
  `--brain`, the host needs exactly one brain container. With no brain or more
  than one brain, the verb exits 1 and lists the brain names. `--brain`
  applies only to docker hands.
- A VM booted from the AGRO image has no brain container, so docker hands do
  not run there.
- Brain filter: `list` shows only the hands with the label
  `agro.brain=<brain id>`. `fork`, `pause`, `resume`, `destroy`, `exec`, and
  `fetch` treat a hand of another brain as absent. They print
  `no docker hand named <hand>` and exit 1 without a change. `destroy` removes
  a leftover volume or fork image only when it has the label of this brain.
```

### 5.3 Lines 1006 to 1008: agro install

Old lines 1006 to 1008:

```markdown
- `create` installs `@mifune/agro@<CLI version>` in the hand and runs
  `agro --version`. If the install or the version check fails, `create` removes
  the container and the volume and exits 1.
```

New text:

```markdown
- `create --profile sandbox|agro` selects the profile. The default is
  `sandbox`. A `sandbox` hand is bare: it has the mifunetu image and no agro.
- `create` and `fork` write the clone rules of the CLI to
  `~/projects/AGENTS.md` in the hand when the file is missing.
- With `--profile agro`, `create` then installs `@mifune/agro@<CLI version>` in
  the hand with `npm install -g --ignore-scripts` under `~/.local`. The install
  checks that `agro --version` reports that version. After a successful check,
  the install writes the marker `~/.local/share/agro/installed-version`.
- If the write or the install fails, the verb removes its new container, its
  new volume, and its new fork image, and exits 1.
- `fork` copies the source volume, keeps the profile label of the source, and
  installs nothing.
```

### 5.4 Lines 1033 to 1039: Admission

In line 1033, replace `add the memory caps of all labeled hands,` with `add
the memory caps of all labeled hands of every brain on the host,`. Keep the
rest of the bullet.

### 5.5 Lines 1040 to 1078: network and `agro destroy`

Old lines 1040 to 1078 are seven bullets. They start with `- Network: the
brain uses container mode` and end with `Run `agro hands destroy <hand>` to
remove each hand.` PR 2 retires the network `agro-hands`, its label
`agro.hand.network=1`, and the network connect.

New text:

```markdown
- Network: Compose attaches each brain to its own network
  `agro-net-<brain id>`, with the labels `agro.network=1` and
  `agro.brain=<brain id>`. A recreate of the brain keeps the network.
  `.agro/scripts/docker-compose.sh up` exits 1 when a network with that name
  exists without the label `agro.brain=<brain id>`.
- Each hand joins only `agro-net-<brain id>`. SSH connects from the brain to
  `sandbox@agro-hand-<name>` on port 22. The provider changes no network of the
  brain container.
- Exposure: the brain and its hands share `agro-net-<brain id>`. A hand can
  reach a service that the brain or another hand of the same brain listens on,
  on any interface. Bind a service for the brain only to `127.0.0.1`. A hand of
  another brain is on another network.
- `create` and `fork` exit 1 and create no container and no volume in two
  cases. In case 1, every network of the brain is `bridge`, `host`, `none`, or
  internal. In case 2, the brain is not attached to `agro-net-<brain id>`. The
  remedy for case 2 is `agro sandbox install docker --name <name>` on the host.
- With `access.egress` `allowlist`, the egress overlay replaces the network list
  of the brain. The brain stays only on its internal network, so `create` and
  `fork` exit 1. Docker hands have no egress allowlist.
- `agro destroy` refuses while the brain has hands. `agro destroy --with-hands`
  removes the hands first. Then `down -v` removes `agro-net-<brain id>`. See
  [`agro destroy` and its confirmation policy](#agro-destroy-and-its-confirmation-policy).
- A hand from an AGRO release before `agro.brain` has no `agro.brain` label.
  No brain lists the hand, and no verb changes the hand. On the host, remove
  the container `agro-hand-<name>` and the volume `agro-hand-<name>`. Then run
  `agro hands create` inside the brain.
```

### 5.6 Lines 1079 to 1096: host mode

Old lines 1079 to 1096 are three bullets. They start with `- Without
`/.dockerenv` and `/run/.containerenv`, the brain uses host mode.` and end
with `A plain `git fetch hand-<name>` does not know the port.` PR 2 retires host
mode, the published port on `127.0.0.1`, and the local endpoint check.

New text:

```markdown
- On the host, a hand has no SSH host. `exec`, `fetch`, and `create` with
  `--project` or `--clone` exit 1 with
  `docker hands are reachable only on the network of their brain; run this verb inside the brain`.
  `create` then creates no container and no volume.
- On the host, `create` reads the public key
  `/home/sandbox/.ssh/id_ed25519.pub` of the selected brain with
  `docker exec`. `list`, `fork`, `pause`, `resume`, and `destroy` work on the
  host for the selected brain.
```

### 5.7 Lines 1097 to 1108: login shell and remotes

In line 1097 and line 1098, replace:

```markdown
- Remote commands run in a login shell (`bash -lc`), so `agro` resolves on
  `PATH`. `exec`, `fetch`, and `create --project` use SSH as for the other
```

with:

```markdown
- Remote commands run in a login shell (`bash -lc`). On a hand with the
  profile `agro`, `agro` resolves on `PATH`. A hand with the profile `sandbox`
  has no `agro`. `exec`, `fetch`, and `create --project` use SSH as for the other
```

In lines 1105 and 1106, delete the sentence about the host-mode remote URL:

```markdown
A host-mode remote URL never changes, so
  `create --project` keeps that remote without a notice.
```

### 5.8 Lines 1109 to 1111: output

Old lines 1109 to 1111:

```markdown
- `create` prints the name, the status, the spec, and the SSH host. A host
  brain also gets the SSH port. `list --json` prints `name`, `status`,
  `spec`, `sshHost`, and `sshPort` for each hand.
```

New text:

```markdown
- `create` prints the name, the status, the spec, and the SSH host.
  `list --json` prints `name`, `profile`, `status`, `spec`, and `sshHost` for
  each hand. On the host, `sshHost` is `null`.
```

### 5.9 Lines 1114 to 1121: verb table

Old table row `list`:

```markdown
  | `list` | `docker ps -a --filter label=agro.hand=1` |
```

New table row:

```markdown
  | `list` | `docker ps -a --filter label=agro.hand=1 --filter label=agro.brain=<brain id>` |
```

Old table row `create`:

```markdown
  | `create` | `docker volume create`, `docker run`, then the agro install in the hand |
```

New table row:

```markdown
  | `create` | `docker volume create`, `docker run --network agro-net-<brain id>`, the `~/projects/AGENTS.md` write, then the agro install for `--profile agro` |
```

### 5.10 Lines 1131 to 1144: guards and refusals

Old lines 1131 to 1144 are four bullets. They start with `- Guards: no verb
changes a container` and end with `and `--json`. Each refusal exits 1.`

New text:

```markdown
- Guards: no verb changes a container without the label `agro.hand=1`, or a
  hand without the label `agro.brain=<brain id>` of the current brain. A
  refused verb exits 1 without a change.
- No verb changes the brain container.
- Inside a brain, the brain guards refuse a hand name equal to the host name of
  the brain, and a reference to the brain container id.
- The docker provider refuses `--operator`, the `check` verb, and the
  console-only `create` flags except `--spec` and `--profile`: `--disposable`,
  `--docker`, `--t3`, `--code-server`, `--desktop`, `--ssh-key`, `--count`,
  and `--json`. Each refusal exits 1.
```

## 6. § `agro destroy` and its confirmation policy, lines 1164 to 1181

After line 1171, `a wrong name, aborts with a non-zero exit and removes
nothing.`, insert one blank line and this text:

```markdown
`down -v` also removes the brain network `agro-net-<nodeId>`. A brain with
`access.egress` set to `allowlist` has no such network, and the prompt does not
name it. Before `agro destroy` asks, it lists the containers with the labels
`agro.hand=1` and `agro.brain=<nodeId>`. While such hands exist,
`agro destroy` names them and exits 1. `agro destroy` then removes nothing,
because an attached hand blocks the removal of `agro-net-<nodeId>`.

`agro destroy --with-hands` names the hands in the prompt. After the
confirmation, it removes each hand container. Then it removes each
`agro-hand-*:fork*` image and each hand volume with the label
`agro.brain=<nodeId>`, also when no hand container exists. Then it runs
`down -v`. If a removal fails, `agro destroy` exits 1 and keeps the brain. An
entry without `nodeId` skips the hand check.
```
