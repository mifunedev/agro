# Manual review transcript: agro-skill-other-verbs (US-005)

- Date: 2026-12-26
- Branch: `task/1861-agro-skill-other-verbs`
- HEAD: `416a88c4` (`git -C <dir> rev-parse --short HEAD`, exit 0)
- Execution location: sandbox worktree `/home/sandbox/harness/.worktrees/task/1861-agro-skill-other-verbs`
- No node, VM, or paid run ran in this transcript. The replay evidence is in `evidence/replay.md`.

`<dir>` below is `/home/sandbox/harness/.worktrees/task/1861-agro-skill-other-verbs`.

## 1. Skill description

```
$ grep -n '^description:\|^## Other verbs' <dir>/.agro/skills/agro/SKILL.md
3:description: |
106:## Other verbs
exit=0

$ cat -n <dir>/.agro/skills/agro/SKILL.md | sed -n '1,19p'
     1	---
     2	name: agro
     3	description: |
     4	  Run, choose, or explain an agro node, agro tool, agro harness, agro gateway,
     5	  or agro workspace command: the profiles base, hand, and brain, and where work
     6	  runs. TRIGGER when: asked to run, choose, or explain one of these commands or
     7	  an AGRO node; asked where to run a build, a test, or a dev server; asked to
     8	  offload work to a node; asked to list, create, fork, recreate, update, pause,
     9	  resume, destroy, describe, check, shell into, exec on, fetch from, or set the
    10	  lifecycle of a node; asked to install a tool or a harness, start a gateway,
    11	  or create a host workspace. Do NOT trigger on the word AGRO alone, for
    12	  example an edit to this repository. Do NOT trigger for agro auth or agro
    13	  config: use installed help. For the usage of an installed tool, use its
    14	  skill, for example /t3 or /agent-browser. For AGRO validation, use
    15	  /validate-agro. For interactive processes, use /herdr. For checkout
    16	  isolation, use /worktrees. For the lifecycle of a persistent Docker
    17	  workspace, use the lifecycle docs.
    18	license: MIT
    19	---
exit=0
```

## 2. `## Other verbs` table

```
$ awk 'NR>=106 && NR<=127 {print NR": "$0}' <dir>/.agro/skills/agro/SKILL.md
106: ## Other verbs
107: 
108: This skill owns `agro node`. Its references own `tool`, `harness`, `gateway`, and `workspace`: read the reference before you use the verb. Each other verb has one owner. Read the owner before you use the verb.
109: 
110: | Verb | Owner |
111: |---|---|
112: | `auth` | [Console sign-in](../../../docs/lifecycle-commands.md#console-sign-in-agro-auth) |
113: | `config` | [Configuration](../../../docs/configuration.md) |
114: | `secret` | [Configuration § Secrets](../../../docs/configuration.md#secrets) |
115: | `langfuse` | [Langfuse](../../../docs/integrations/langfuse.md) |
116: | `self-upgrade`, alias `update` | [Upgrading the CLI](../../../docs/lifecycle-commands.md#upgrading-the-cli-agro-self-upgrade) |
117: | `vendor` | [Equipping a checkout](../../../docs/lifecycle-commands.md#equipping-a-checkout-agro-vendor) |
118: | `restart` | [The verbs](../../../docs/lifecycle-commands.md#the-verbs) |
119: | `compose` | [`agro compose config`](../../../docs/lifecycle-commands.md#agro-compose-config-not-agro-config) |
120: | `egress` | [Configuration § Egress allowlist](../../../docs/configuration.md#egress-allowlist) |
121: | `workspace` | [Workspace](references/workspace.md) |
122: | `harness` | [Harness](references/harness.md) |
123: | `tool` | [Tool](references/tool.md) |
124: | `gateway` | [Gateway](references/gateway.md) |
125: | `escalate` | [`/escalate`](../escalate/SKILL.md) |
126: | `clipboard` | [Clipboard files](../../../docs/lifecycle-commands.md#clipboard-files-agro-clipboard) |
127: | A retired verb | Each retired verb exits 1 and names its replacement. See [Removed verbs](../../../docs/lifecycle-commands.md#removed-verbs). |
exit=0
```

## 3. References

```
$ ls <dir>/.agro/skills/agro/references/
gateway.md
harness.md
node.md
tool.md
workspace.md
exit=0

$ (cd <dir>/.agro/skills/agro/references && wc -l tool.md harness.md gateway.md workspace.md)
  40 tool.md
  35 harness.md
  38 gateway.md
  32 workspace.md
 145 total
exit=0
```

### 3a. Corrected rules in the references

Each grep runs in `<dir>/.agro/skills/agro/references`.

```
$ grep -n 'without `--headless`\|Print the setup steps\|--headless <--attach' gateway.md
15:- `agro gateway pi` refuses `--attach`, `--restart`, and `--stop` without `--headless`.
22:| `agro gateway <hermes\|openclaw>` | Print the setup steps. Start no session. |
23:| `agro gateway pi --headless <--attach\|--restart\|--stop>` | Manage the headless Pi session. |
exit=0

$ grep -n 'non-interactive `install` refuses\|`--host` selects the host only\|refuses `docker-engine` and `desktop`' tool.md
12:Both. On the host, `install` and `uninstall` act on the running sandbox. When no sandbox is reachable, `uninstall` acts on the host. Without `--host`, `install` asks before a host install, and a non-interactive `install` refuses.
16:- A host install needs Linux. With a reachable sandbox, `--host` selects the host only for a host-only tool.
17:- `gh`, `docker-engine`, and `desktop` are host-only tools. `uninstall` removes `gh` from the host and refuses `docker-engine` and `desktop`, which install as root.
exit=0

$ grep -n 'reachable sandbox takes the install\|on-demand harness' harness.md
14:- A host install needs an existing AGRO workspace and creates none. Run [workspace](workspace.md) `create` first. An on-demand harness, for example `t3code`, needs no install and no workspace.
15:- A reachable sandbox takes the install, even with `--host`, `--workspace`, or `--path`. `--workspace <name>` and `--path <dir>` select the host root.
exit=0

$ grep -n '`list` omits' workspace.md
21:- The implicit name is `harness`. `--path <dir>` creates the workspace outside the registry. `list` omits a workspace that `--path` created.
exit=0
```

## 4. Built CLI (print only)

```
$ pnpm --dir <dir>/.agro/cli run build

> @mifune/agro@0.56.0 build <dir>/.agro/cli
> node build.mjs


  dist/agro.js  560.7kb

⚡ Done in 22ms
exit=0

$ node <dir>/.agro/cli/dist/agro.js sandbox
agro sandbox: removed. Use the node lifecycle doors:
  create a brain        agro node create --provider docker --profile brain (on the host)
  list nodes            agro node list
  get a new image       replace the node: https://github.com/mifunedev/agro/blob/main/docs/lifecycle-commands.md#needs-image-a-release-that-needs-a-new-image
exit=1

$ node <dir>/.agro/cli/dist/agro.js sandbox upgrade
agro sandbox upgrade: removed. `agro node recreate <name>` keeps the image of the node.
agro sandbox upgrade: to move a registry sandbox to a docker brain with a new image, run on the host: agro update --version <target>, then agro node destroy <name> --keep-volume, then agro node create --provider docker --name <name> --profile brain --volume <volume>
agro sandbox upgrade: to get a new image for a docker brain, run on the host: agro update --version <target>, then copy the flags of the brain (spec, cpus, memory, and desc) from agro node list --json; then agro node destroy <name> --provider docker --keep-volume, then agro node create --provider docker --name <name> --profile brain --volume <volume>
exit=1

$ node <dir>/.agro/cli/dist/agro.js config --help | grep -n -A3 'recreate'
12:`agro node recreate <name>` applies the change and keeps the image of the node.
13-Move a registry sandbox first:
14-run `agro node destroy <name> --keep-volume` on the host, then
15-`agro node create --provider docker --name <name> --profile brain --volume <volume>`. Field
exit=0 (node), grep=0

$ node <dir>/.agro/cli/dist/agro.js workspace --help | head -5
agro workspace — Create and list host AGRO workspaces

Usage:
  agro workspace create [<name>] [--ref <ref>]
                                   Clone the AGRO repository into a registry entry
exit=0
```

## 5. Tests

The block shows the `RUN` line and the summary. Lines 3 to 28 of the output are CLI help text that the tests print. The block omits them.

```
$ pnpm --dir <dir> exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts .agro/scripts/__tests__/agro-skill.test.ts .agro/cli/src/__tests__/retired-verbs.test.ts .agro/cli/src/__tests__/execution-target.test.ts .agro/scripts/__tests__/provision-python.test.ts .agro/cli/src/__tests__/cli-first-help.test.ts .agro/cli/src/__tests__/docs-reference.test.ts
 RUN  v4.1.12 <dir>

 Test Files  7 passed (7)
      Tests  215 passed (215)
   Start at  18:43:51
   Duration  1.31s (transform 1.09s, setup 38ms, import 1.52s, tests 1.28s, environment 0ms)
exit=0
```

## 6. Lifecycle docs: NEEDS-IMAGE and the recreate next line

```
$ grep -n 'NEEDS-IMAGE\|next.*node recreate' <dir>/docs/lifecycle-commands.md
54:| get a new image | replace the node: see [NEEDS-IMAGE](#needs-image-a-release-that-needs-a-new-image) |
138:| change the baselayer | `sandbox upgrade` | for a registry sandbox, the move to a brain below; for a node, replace the node as [NEEDS-IMAGE](#needs-image-a-release-that-needs-a-new-image) states, because a recreate keeps the image |
364:   [NEEDS-IMAGE](#needs-image-a-release-that-needs-a-new-image).
417:### NEEDS-IMAGE: a release that needs a new image
429:agro update: NEEDS-IMAGE: agro <version> needs baselayer contract <N>; this node runs <M>; nothing changed
430:next: agro node recreate keeps the image of the node; replace the node to get a new image
438:recreates no container. Only a NEEDS-IMAGE release needs a new image.
824:  `<hand>: NEEDS-IMAGE: agro <version> needs baselayer contract <N>; <hand> runs <M>; nothing changed`
826:  `next: agro node fetch <hand> --provider <provider> --project <owner>/<repo> for each project; destroy deletes the hand home, so push or fetch any other work first; copy the flags of the hand (spec, profile, desc, and app options) from agro node list --json; then agro node destroy <hand> --provider <provider>, then agro node create --provider <provider> --name <hand> --project <owner>/<repo>; agro node recreate keeps the image of the node`.
829:  `next: on the host: copy the flags of the brain (spec, cpus, memory, and desc) from agro node list --json; then agro node destroy <brain> --provider docker --keep-volume, then agro node create --provider docker --name <brain> --profile brain --volume <volume>; agro node recreate keeps the image of the node`.
exit=0
```

### 6a. The registry sandbox move updates the CLI first

```
$ grep -n -B3 -A4 'agro update --version <target>' <dir>/docs/lifecycle-commands.md
156-  recovery path.
157-- To change the baselayer or apply a configuration change, move the sandbox
158-  to a `mifunetu` brain. To change the baselayer, first run
159:  `agro update --version <target>` on the host. Then:
160-  1. Run `agro node destroy <name> --keep-volume`.
161-  2. Run `agro node create --provider docker --name <name> --profile brain --volume <volume>`.
162-     `<volume>` is the home volume of the sandbox, `<name>_workspace`.
163-  3. Run `agro node shell <name>`.
exit=0
```
