# Manual review of the docker node name change

The advisor ran each command on the host against real Docker containers. `agro-pr` is the CLI built from commit `a803e6ba`. `agro` is the released CLI 0.57.0.
The file `live.log` in this directory holds the full output. Each section letter below names the same section of that file.

| Section | Observed result | Exit status |
|---|---|---|
| A | `create --name ncn-new` gives the container `ncn-new`, the host name `ncn-new`, and the volume `ncn-new_workspace` | 0 |
| B | The released CLI makes `agro-hand-ncn-old`. `list` shows `ncn-old`. `recreate` renames the container to `ncn-old`. The volume stays `agro-hand-ncn-old`, and the marker file stays | 0 |
| C | `create --name ncn-busy` refuses, because an unrelated container has that name. `destroy ncn-busy` refuses, because the container has no node label | 1 |
| D | `create` without `--volume` refuses a kept `ncn-new_workspace`. `create --name ncn-new --volume ncn-new_workspace` mounts it, and the marker file stays | 1, then 0 |
| E | `create --profile brain --volume ncn-brain_workspace` gives the container `ncn-brain` and prints the `next:` line | 0 |
| F | The released CLI 0.57.0 in that brain rejects the host name `ncn-brain` | 1 |
| G | The new CLI in that brain lists the nodes. It creates the node `123456` and reaches `123456.agro-hands` over SSH. `destroy` of the brain from inside the brain refuses | 0, then 1 |
| H | `recreate` of the legacy brain `agro-hand-ncn-brain` gives `ncn-brain` on the same volume and prints the `next:` line | 0 |
| I | `fork ncn-old` gives `ncn-fork` with the volume `ncn-fork_workspace` and the marker file | 0 |
| J | `create --name a` refuses a name of 1 character | 1 |
| K | `destroy ncn-new` keeps the volume that `--volume` mounted, after a recreate and with labels that name the node | 0 |
| L | The cleanup removes each test container, volume, and fork image | 0 |
| N | `recreate` restores `agro-hand-ncn-int` from the backup `agro-hand-ncn-int-recreate-old` | 0 |
| O | `recreate ncn-int` refuses while an unrelated container has that name, and both containers stay. After the removal of that container, `recreate` gives `ncn-int` on the same volume with the marker file | 1, then 0 |
| Q | CLI 0.57.0 mounts the kept volume `ncn-mix_workspace`. `destroy` keeps that volume, also after a `recreate` | 0 |

Section R records the entry count and the hash of the lists of containers, volumes, and images before the run and after the cleanup. Each pair is equal.
The operator approved the creation and the deletion of the test brain `ncn-brain` on 2026-12-27.

The run does not cover Podman.
