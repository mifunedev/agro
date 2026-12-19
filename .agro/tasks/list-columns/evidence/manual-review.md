# Manual review: profile and size columns (E6)

This file records an observed run of the branch build on 2026-12-19 (UTC). The
run read one existing node, `agro-hand-mifune`. It created, changed, and removed
no container and no volume.

Commit under test: `fae917114bcabe28a605a698218da3fe38e946ad` on the branch
`feat/1804-list-columns`. The last code commit is `464cee91`. The only later
change is `.agro/tasks/list-columns/prd.json`.

Location: the sandbox, local. Each command ran from
`/home/sandbox/harness/.worktrees/task/list-columns`.

`AGRO_HOME` named the path
`/tmp/claude-1000/s/469865625148/scratchpad/agro-home-us003`. The path did not
exist before the run. The commands did not create it, so no cleanup was
necessary.

**A. Build and state before the run**

1. Build the CLI:

   ```bash
   pnpm build:harness
   ```

   Exit status: 0.

2. Record the nodes:

   ```bash
   docker ps -a --filter label=agro.hand=1 --format '{{.Names}} {{.State}}'
   ```

   Output:

   ```text
   agro-hand-mifune running
   ```

   Exit status: 0.

**B. The list**

1. Print the table:

   ```bash
   AGRO_HOME=/tmp/claude-1000/s/469865625148/scratchpad/agro-home-us003 node .agro/cli/dist/agro.js node list --provider docker </dev/null
   ```

   Output:

   ```text
   NAME    PROVIDER  PROFILE  SIZE   STATUS
   mifune  docker    hand     2c/4g  running
   ```

   Exit status: 0.

2. Print the JSON rows:

   ```bash
   AGRO_HOME=/tmp/claude-1000/s/469865625148/scratchpad/agro-home-us003 node .agro/cli/dist/agro.js node list --provider docker --json </dev/null
   ```

   Output:

   ```json
   [{"name":"mifune","status":"running","spec":"n2","sshHost":"agro-hand-mifune","sshPort":null,"installSet":null,"provider":"docker","profile":"hand","size":"2c/4g","desc":null}]
   ```

   Exit status: 0.

3. Print the table through the alias:

   ```bash
   AGRO_HOME=/tmp/claude-1000/s/469865625148/scratchpad/agro-home-us003 node .agro/cli/dist/agro.js hands list --provider docker </dev/null
   ```

   Output, with stdout and stderr together:

   ```text
   agro hands list: alias of `agro node list`; use `agro node list` instead
   NAME    PROVIDER  PROFILE  SIZE   STATUS
   mifune  docker    hand     2c/4g  running
   ```

   Exit status: 0.

**C. The help text**

1. Write the help to a scratch file:

   ```bash
   AGRO_HOME=/tmp/claude-1000/s/469865625148/scratchpad/agro-home-us003 node .agro/cli/dist/agro.js node --help </dev/null >/tmp/claude-1000/s/469865625148/scratchpad/help.txt
   ```

   Exit status: 0.

2. Print the Listing paragraph:

   ```bash
   sed -n '/^Listing:/,/^$/p' /tmp/claude-1000/s/469865625148/scratchpad/help.txt
   ```

   Output:

   ```text
   Listing:
     `list` without `--provider` ignores `hands.provider`. It runs the
     preflight and the list of console, exedev, and docker, in that order.
     Each preflight stops after 5 seconds and each list after
     15 seconds. Console fails without a sign-in. A failed provider
     prints `skipped <provider>: <reason>` on stderr. `list` exits 0 when at
     least one provider answers, else 1. With `--provider <p>`, `list` shows
     only provider <p> and exits 2 when its preflight fails.
     `list` prints one table with NAME, PROVIDER, PROFILE, SIZE, and STATUS.
     A - marks a value that the provider does not supply or that agro cannot
     read. An exe.dev row has no PROFILE and no SIZE. SIZE is the spec name. For
     a docker hand whose container limits differ from the `--spec` table, SIZE
     is the limits, for example 2c/4g for 2 CPUs and 4 GiB.
     `list --json` prints the keys of each provider plus provider, profile,
     size, and desc. An absent value is null. desc is the description of the
     hand in ${AGRO_HOME:-~/.agro}/hands.json.
     `list` removes the descriptions of the hands that an answering provider
     no longer lists.
   ```

   Exit status: not recorded for `sed`.

**D. The container facts**

1. Read the limits, the mount destinations, and the two labels:

   ```bash
   docker container inspect --format '{{.Name}} nanoCpus={{.HostConfig.NanoCpus}} memory={{.HostConfig.Memory}} mounts={{range .Mounts}}{{.Destination}},{{end}} spec="{{index .Config.Labels "agro.hand.spec"}}" profile="{{index .Config.Labels "agro.hand.profile"}}"' agro-hand-mifune
   ```

   Output:

   ```text
   /agro-hand-mifune nanoCpus=2000000000 memory=4294967296 mounts=/home/sandbox, spec="n2" profile="<no value>"
   ```

   Exit status: 0.

2. Compare the row with the facts:

   | Node | Fact | List value | Result |
   |---|---|---|---|
   | `mifune` | No profile label. No mount at `/var/run/docker.sock`. | `PROFILE` is `hand` | Match |
   | `mifune` | 2000000000 NanoCpus is 2 CPUs. 4294967296 bytes is 4 GiB. | `SIZE` is `2c/4g` | Match |
   | `mifune` | The spec label is `n2`. The current `n2` is 1 CPU and 2 GiB. | `SIZE` is not `n2`. The JSON `spec` is `n2`. | Match |
   | `mifune` | `docker ps` shows `running`. | `STATUS` is `running` | Match |

The node has the old `n2` meaning and no profile label. The list shows its real
limits and its derived profile without a recreate.

**E. State after the run**

1. Record the nodes again:

   ```bash
   docker ps -a --filter label=agro.hand=1 --format '{{.Names}} {{.State}}'
   ```

   Output:

   ```text
   agro-hand-mifune running
   ```

   Exit status: 0. The line equals the line in step A2.

**F. Cases that only the tests prove**

The run passed `--provider docker` to each list. The run did not contact console
or exe.dev. The Docker endpoint had one node. Only the tests prove the cases in
this list:

- The console rows, the exe.dev rows, and the list of all providers.
- A `-` in the table, and a `null` profile or size in the JSON.
- A node with a profile label: `base`, `hand`, or `brain`.
- An unlabeled node with the socket mount, which lists as `brain`.
- A size that equals the spec name, for example `n4`.
- A node with `--cpus` or `--memory` overrides, for example `1.5c/1536m`.
- A node with no valid spec label.
- One inspect call for two or more nodes, and no inspect call for zero nodes.
- A node that disappears before the inspect call.
- The prune of stored descriptions, and a `desc` value that is not `null`.
