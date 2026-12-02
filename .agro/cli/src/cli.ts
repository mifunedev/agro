import { messageOf } from "./lib/execution/runner.js";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { runClipboard } from "./commands/clipboard.js";
import { runUpdate } from "./commands/update.js";
import { DEFAULT_ARTIFACT_URL, defaultDeps, runSelfUpgrade } from "./commands/self-upgrade.js";
import {
  configFieldList,
  runConfigRepo,
  runConfigSet,
  runConfigShow,
} from "./commands/config.js";
import {
  runSecretGet,
  runSecretList,
  runSecretSet,
  secretKeyList,
} from "./commands/secret.js";
import {
  runLangfuseApply,
  runLangfuseDisable,
  runLangfuseSetup,
  runLangfuseStatus,
} from "./commands/langfuse.js";
import {
  runComposeConfig,
  runComposeVerb,
  runDestroy,
  runGateway,
  runShell,
  composeVerbs,
  DEFAULT_CONTAINER_NAME,
  type ComposeVerb,
  type LifecycleIO,
} from "./commands/lifecycle.js";
import { isHelpFlag, runSandboxCommand, type ParseResult } from "./controllers/sandbox.js";
import { EGRESS_LOG_LINES, EGRESS_LOG_PATH, runEgress } from "./commands/egress.js";
import { runAuth } from "./commands/auth.js";
import { runHands } from "./commands/hands.js";
import { PromptInterruptedError } from "./lib/prompt.js";
import { InvalidSandboxEntryError } from "./lib/agro-config.js";
export { isHelpFlag, parseSandboxArgs, printSandboxHelp } from "./controllers/sandbox.js";
export type { ParseResult, SandboxArgs } from "./controllers/sandbox.js";
import {
  runHarnessInstall,
  runHarnessList,
  runHarnessStatus,
  runHarnessUninstall,
} from "./commands/harness.js";
import {
  runWorkspaceCreate,
  runWorkspaceList,
} from "./commands/workspace.js";
import { RUN_ISOLATIONS, runRun, type RunIsolation } from "./commands/run.js";
import { AGRO_REPO_URL } from "./lib/host-workspace.js";
import { harnessIds } from "./lib/harnesses/catalog.js";
import {
  runToolInstall,
  runToolList,
  runToolStatus,
  runToolUninstall,
} from "./commands/tool.js";
import { runToolSetup } from "./commands/t3-mobile.js";
import { hostCapableToolIds, installableToolIds, toolIds } from "./lib/tools/catalog.js";
import { sourceDocsUrl } from "./lib/docs.js";
import { AGRO_PRODUCT, resolveProduct, stateNames, type Product } from "./lib/product.js";
import { resolveControlDir } from "./lib/layout.js";
import { KVM_DEVICE, MSB_VERSION, sandboxFallbackWarning } from "./lib/execution/index.js";
import {
  fetchRemoteSource,
  DEFAULT_REPO_URL,
  type FetchRemoteSourceOptions,
} from "./lib/remote.js";
import { AGRO_VERSION as VERSION } from "./lib/version.js";
import {
  AGRO_COMMANDS,
  CONFIG_VERBS,
  EGRESS_VERBS,
  INSTALLER_SUBCOMMANDS,
  LANGFUSE_VERBS,
  SECRET_VERBS,
  WORKSPACE_SUBCOMMANDS,
  isOneOf,
  type ConfigIntegration,
  type ConfigVerb,
  type EgressVerb,
  type InstallerSubcommand,
  type LangfuseVerb,
  type SecretVerb,
  type WorkspaceSubcommand,
} from "./command-table.js";

const DEFAULT_SOURCE_CONTROL_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../..",
);

interface Integration {
  description: string;
  runner: () => Promise<number>;
}

const INTEGRATIONS: Record<string, Integration> = {
  langfuse: {
    description: "Configure Langfuse tracing: enable, base URL, keys, segmentation, verify",
    runner: () =>
      runLangfuseSetup(
        { bin: resolveProduct(process.argv[1]).bin },
        stdio(),
      ),
  },
} satisfies Record<ConfigIntegration, Integration>;

export function isVersionFlag(arg: string | undefined): boolean {
  return arg === "--version" || arg === "-v";
}

function integrationLines(): string {
  const names = Object.keys(INTEGRATIONS);
  if (names.length === 0) return "  (none)";
  const width = Math.max(...names.map((n) => n.length));
  return names
    .map((n) => `  ${n.padEnd(width)}  ${INTEGRATIONS[n].description}`)
    .join("\n");
}

export function printAgroHelp(product: Product = AGRO_PRODUCT): void {
  const { bin, title } = product;
  process.stdout.write(`${bin} — ${title} (v${VERSION})

Usage:
  ${bin} sandbox <args...>      Create, list, and upgrade sandboxes (create|list|upgrade)
  ${bin} shell [name]           Open a shell on any node, brain or hand, as sandbox
  ${bin} config <args...>       Read and write ${stateNames(bin).configFile} (show|set), or run a wizard
  ${bin} secret <args...>       Read and write the gitignored root .env (set|get|list)
  ${bin} langfuse <args...>     Render, check, or disable Langfuse tracing files (apply|status|disable)
  ${bin} self-upgrade           Upgrade the installed ${bin} CLI
  ${bin} vendor                 Vendor or upgrade the ${stateNames(bin).controlDir}/ control plane
  ${bin} stop [name]            Stop the sandbox, preserving volumes
  ${bin} restart [name]         Restart the sandbox service
  ${bin} logs [name]            Tail sandbox logs (follows)
  ${bin} ps [name]              Show sandbox service status
  ${bin} destroy [name]         Remove the sandbox and wipe its named volumes
  ${bin} compose config         Print the resolved docker compose configuration
  ${bin} egress <args...>       Read the egress proxy log or reload its allowlist (log|reload)
  ${bin} workspace <args...>    Create and list host AGRO workspaces (create|list)
  ${bin} run -- <command...>    Run a command in an ephemeral container at the repository root
  ${bin} hands <args...>        Manage hands and console VMs (list|create|check|exec|fetch|fork|pause|resume|destroy)
  ${bin} auth <args...>         Sign in to agro-console (login|status|logout|token)
  ${bin} harness <args...>      Install and inspect agent CLI harnesses
  ${bin} tool <args...>         Install and inspect sandbox tooling
  ${bin} gateway <args...>      Manage a messaging client session (pi|hermes|openclaw)
  ${bin} clipboard <args...>    Upload file batches in the sandbox (start|stop)
  ${bin} --version              Print version
  ${bin} --help                 Show this help

Integrations:
${integrationLines()}
`);
}

function printConfigHelp(bin: string = AGRO_PRODUCT.bin): void {
  process.stdout.write(`${bin} config — Read and write ${stateNames(bin).configFile}, the tracked non-secret settings

Usage:
  ${bin} config show [--sandbox <name>]
  ${bin} config set <field> <value> [--sandbox <name>] [--force]
  ${bin} config repo                  Create your own GitHub repo and point origin at it
  ${bin} config <integration>         Run an integration wizard
  ${bin} config <integration> --help

${stateNames(bin).configFile} holds every non-secret setting and is tracked by git. Credentials live
in the gitignored root .env — write those with \`${bin} secret set <KEY>\`. Apply a
change with \`${bin} stop <name> && ${bin} sandbox create <name>\`. Field
reference:
${sourceDocsUrl("docs/configuration.md")}

\`${bin} config set storage.homePath <dir>\` refuses the change when the sandbox's named
volume already exists, because the next start would orphan every file in it. Pass
--force to change it anyway.

Fields:
${configFieldList()}

Integrations:
${integrationLines()}
`);
}

export function printSecretHelp(bin: string = AGRO_PRODUCT.bin): void {
  process.stdout.write(`${bin} secret — Read and write the gitignored root .env

Usage:
  ${bin} secret set <KEY> [--sandbox <name>]   Prompt for the value (input hidden)
  ${bin} secret get <KEY> [--sandbox <name>]   Print the raw value
  ${bin} secret list [--sandbox <name>]        List the keys that hold a value

Without --sandbox all three verbs act on the equipped project root; with it they
act on the registry entry \`${bin} sandbox list\` names.

The value is never read from the command line — an argument would land in your
shell history. \`${bin} secret get\` is the only command that prints a raw value;
\`${bin} secret list\` never does. .env is mode 0600 and gitignored; every non-secret
setting belongs in ${stateNames(bin).configFile} (\`${bin} config set\`).

Keys:
${secretKeyList()}
`);
}

export function printLangfuseHelp(bin: string = AGRO_PRODUCT.bin): void {
  process.stdout.write(`${bin} langfuse — Render, check, or disable the Langfuse tracing files

Usage:
  ${bin} langfuse apply     Render ~/.config/agro/langfuse.env and every harness tracing file
  ${bin} langfuse status    Show the resolved settings and whether each generated file is current
  ${bin} langfuse disable   Set langfuse.enabled=false, delete the credential fragment, rewrite the files

\`${bin} config langfuse\` is the interactive wizard that writes these settings.
\`apply\` never prompts and never installs anything; the bootstrap runs it.
It reads langfuse.* from ${stateNames(bin).configFile} and the keys from the gitignored .env,
and writes nothing when langfuse.enabled is not true. Each verb writes under the $HOME
of the user who runs it.

\`status\` exits non-zero when a generated file is missing or differs from a fresh render,
so it works as a check. \`disable\` keeps the non-secret settings and the .env keys, so
re-enabling needs no re-prompt; already-running harnesses keep their loaded credentials
until restarted.

${sourceDocsUrl("docs/integrations/langfuse.md")}
`);
}

export function printSelfUpgradeHelp(bin: string = AGRO_PRODUCT.bin): void {
  process.stdout.write(`${bin} self-upgrade — Upgrade the installed ${bin} CLI

Usage:
  ${bin} self-upgrade [--dry-run]
  ${bin} update [--dry-run]

Upgrades exactly one thing: the ${bin} executable that is running. It writes no
project file — no ${stateNames(bin).controlDir}/, no ${stateNames(bin).configFile}, no .env — and it never asks for sudo.

The upgrade follows the realpath of the running executable:
  npm-managed    realpath under node_modules/${AGRO_PRODUCT.packageName}/ in the
                 global npm prefix (\`npm prefix -g\`): runs
                 \`npm i -g ${AGRO_PRODUCT.packageName}@latest\`. Another prefix,
                 such as the npx cache or a project node_modules, is refused.
  standalone     a regular file named ${bin} (install.sh) in a writable
                 directory: downloads AGRO_JS_URL (default
                 ${DEFAULT_ARTIFACT_URL})
                 into the same directory, checks its #! line and SemVer
                 \`--version\`, then renames it over the executable. A lower
                 version is refused; an equal version keeps the executable. A
                 pinned absolute Node shebang stays in place.

Every other executable, such as /opt/agro in the sandbox image, a checkout's
dist/${bin}.js, or a symbolic link, is refused: upgrade it with the mechanism
that installed it.

Flags:
  --dry-run       Print the planned npm command (after the prefix check) or
                  download URL without changing anything.

Project payload vendoring (${stateNames(bin).controlDir}/) is \`${bin} vendor\`; its --from,
--from-remote, --ref and --force flags are not accepted here.
`);
}

export function printVendorHelp(bin: string = AGRO_PRODUCT.bin): void {
  process.stdout.write(`${bin} vendor — Vendor or upgrade the ${stateNames(bin).controlDir}/ control plane

Usage:
  ${bin} vendor [--from <dir> | --from-remote [--ref <ref>]] [--dry-run] [--force]

Writes ONLY the ${stateNames(bin).controlDir}/ control plane (skills, scripts, CLI) into the
current directory. An empty directory is equipped from scratch; everything else
in your project is left untouched — it writes no ${stateNames(bin).configFile}, .env, AGENTS.md,
.gitignore or .devcontainer/.

Payload source precedence: --from <dir> > --from-remote > the CLI's own bundled
${stateNames(bin).controlDir}/ payload > a remote fetch announced on one line.

Flags:
  --from <dir>    A built AGRO checkout to vendor from.
  --from-remote   Fetch the source checkout from the public AGRO repo
                  instead (shallow git clone into a temp dir, removed after
                  the run). Conflicts with --from.
  --ref <ref>     Branch or tag for --from-remote (default: the clone's
                  default branch).
  --dry-run       Preview the changes without writing anything.
  --force         Override the up-to-date / downgrade gate.
`);
}

export function printShellHelp(bin: string = AGRO_PRODUCT.bin): void {
  process.stdout.write(`${bin} shell — Open a shell on any node, brain or hand, as the user sandbox

Usage:
  ${bin} shell [name] [--provider console|exedev|docker]

The command finds [name] in this order:
  1. A docker container with the labels agro.node=1 and agro.name=[name].
     A docker hand also matches on its hand name.
  2. A sandbox entry from \`${bin} sandbox list\`.
  3. A hand from the provider in \`--provider\` or \`hands.provider\`.
\`--provider\` skips steps 1 and 2.

A docker node opens with \`docker exec -it --user sandbox <container>\`. A remote
hand opens with \`ssh -t <destination>\`. The shell starts in
~/.agro/workspaces/harness, else in ~/harness, else in ~, and runs the login
shell of the user.

Omit [name] when exactly one sandbox is registered, or inside a checkout that a
sandbox was created for. The container of an entry is the entry's own name, or
"${DEFAULT_CONTAINER_NAME}" when the entry sets none. When no node matches, the command
exits 1 and lists the nodes that it found.
`);
}

export function printHarnessHelp(bin: string = AGRO_PRODUCT.bin): void {
  process.stdout.write(`${bin} harness — Install and inspect agent CLI harnesses

Usage:
  ${bin} harness list                     List known harnesses and their state
  ${bin} harness install <name>           Install a harness into the sandbox or the host
  ${bin} harness uninstall <name>         Remove a harness the same way it was installed
  ${bin} harness status [name]            Show installed state

\`install\` and \`uninstall\` act on the running sandbox. When no sandbox is
reachable they act on the host. A host install needs an existing AGRO workspace
and creates none — run \`${bin} workspace create\` first. The fallback root is
the workspace registry entry \`~/.agro/workspaces/harness\`. \`--workspace <name>\`
chooses another entry and \`--path <dir>\` a directory outside the registry. A
successful install records the root as \`harnessRoot\` in \`~/.agro/config.json\`. The
install prefix is always \`~/.local\`.

On the host, \`uninstall\` removes only the harness \`install\` recorded, from the
prefix in that record. Without a record it refuses, and \`--force\` overrides. In
the sandbox it needs no record. See \`docs/harnesses/overview.md\`.

Flags:
  --json           Machine-readable output (list/status)
  --host           Install on the host when the sandbox is not running (install)
  --workspace <name>  Workspace registry entry to clone into; implies --host (install)
  --path <dir>     Harness root outside the registry; implies --host (install)
  --force          Remove without a recorded host install (uninstall)

Harnesses:
${harnessIds().map((h) => `  ${h}`).join("\n")}
`);
}

export function printWorkspaceHelp(bin: string = AGRO_PRODUCT.bin): void {
  process.stdout.write(`${bin} workspace — Create and list host AGRO workspaces

Usage:
  ${bin} workspace create [<name>] [--ref <ref>]
                                   Clone the AGRO repository into a registry entry
  ${bin} workspace list              List every host workspace

A host workspace is an AGRO checkout under \`~/.agro/workspaces/<name>\`. \`create\`
clones ${AGRO_REPO_URL} into that entry, and reuses an existing checkout. The
implicit name is \`harness\`. Pass \`default\` to create that named workspace.
\`--path <dir>\` creates the workspace outside the registry instead.

\`create\` records no default. A host install selects its root with
\`${bin} harness install <harness> --workspace <name>\`, and that install records the
root as \`harnessRoot\`. \`list\` marks the recorded root.

Flags:
  --json           Machine-readable output
  --path <dir>     Create the workspace at a directory outside the registry
  --ref <ref>      Clone this branch or tag instead of the default branch (create
                   only). A missing ref exits 1 and leaves no target directory.
                   An existing checkout is reused as is.
`);
}

export function printRunHelp(bin: string = AGRO_PRODUCT.bin): void {
  process.stdout.write(`${bin} run — Run a command in an ephemeral container

Usage:
  ${bin} run [--isolation container|microvm] [--image <ref>] [--sandbox <name>] -- <command...>
  ${bin} run --prune

\`run\` starts a throwaway container, runs the command, and removes the container.
It mounts the git repository root, or the current directory outside a repository,
at the same path, and runs the command in the current directory as the host uid
and gid. The container uses the default Docker network. The exit code is the exit
code of the command. Run it on the host; inside a sandbox it exits 1.

The image is \`--image\`, else \`image.ref\` in ${stateNames(bin).configFile}, else the
official image for this CLI version.

With \`--isolation microvm\`, the command runs as the user sandbox in a throwaway
msb microVM with its own kernel. The run needs msb ${MSB_VERSION} and read and write
access to ${KVM_DEVICE}. The image is \`--image\`, else \`run.microvm.image\` in
${stateNames(bin).configFile}, else ghcr.io/mifunedev/mifunetu:<version> for this CLI
version. A CLI version without a release tag needs \`--image\` or \`run.microvm.image\`.
The microVM mode does not support \`run.services\` or \`access.egress: "allowlist"\` yet.

With \`--sandbox <name>\`, the command runs in an existing sandbox in place of a
throwaway one. The run uses the workspace of the sandbox, mounts no host path, and
leaves the sandbox running. The sandbox must be running. With the default isolation,
the target is the registered ${bin} sandbox <name>, as \`${bin} shell <name>\` uses.
With \`--isolation microvm --sandbox <name>\`, the target is the running msb microVM
<name>. \`--image\` cannot be combined with \`--sandbox\`.

Before each command, \`run\` removes the containers, networks, and microVMs that
earlier runs on this host left behind when they were killed (their recorded PID is
no longer running). \`--prune\` runs only that sweep, prints one line for each
removed resource, and exits 1 when a removal fails. The sweep assumes that each
host or container that shares one Docker daemon has its own hostname and sees
the PIDs of the runs with that hostname.

Options:
  --isolation <mode>  container (default) or microvm
  --image <ref>       Image to run the command in
  --sandbox <name>    Existing sandbox to run the command in
  --prune             Remove the resources of dead runs on this host and exit
  -h, --help          Show this help
`);
}

export function printGatewayHelp(bin: string = AGRO_PRODUCT.bin): void {
  process.stdout.write(`${bin} gateway — Manage a messaging client session (Slack bridge)

Usage:
  ${bin} gateway <pi|hermes|openclaw> [--attach]   start the client session (--attach after)
  ${bin} gateway <pi|hermes|openclaw> --restart    restart the session
  ${bin} gateway <pi|hermes|openclaw> --stop       stop the session
  ${bin} gateway status                            show all sessions

Only a LEADING --help/-h is intercepted here; everything else passes through
verbatim to the vendored ${stateNames(bin).controlDir}/scripts/gateway.sh with ${stateNames(bin).envPrefix}PROJECT_ROOT set to
the equipped project root. Exits with the script's exit code.
`);
}

function printIntegrationHelp(name: string, integration: Integration, bin: string): void {
  process.stdout.write(`${bin} config ${name} — ${integration.description}

Usage:
  ${bin} config ${name}

This launches an interactive wizard. It takes no flags.
`);
}


export function printToolHelp(bin: string = AGRO_PRODUCT.bin): void {
  process.stdout.write(`${bin} tool — Install and inspect sandbox tooling

Tooling that is not an agent CLI (see \`${bin} harness\`) — a headless browser, a
tunnel client, the GitHub CLI, an isolation runtime's own binary.

Usage:
  ${bin} tool list                      List known tools and their state
  ${bin} tool status [name]             Show installed state and version
  ${bin} tool install <name>            Install a tool into the sandbox or the host
  ${bin} tool uninstall <name>          Remove a tool the same way it was installed
  ${bin} tool setup t3-mobile <enable|pair|disable|status>  Set up T3 Code phone access on this machine

Most tools are baked into the image and are report-only; \`install\` works on:
${installableToolIds().map((t) => `  ${t}`).join("\n")}

\`install\` is the only door: it probes the running sandbox, installs the tool
into the persistent home volume, and reports. It never rebuilds or restarts the
sandbox. A large download is confirmed first, and a non-interactive run without
--yes installs nothing.

When no sandbox is reachable, \`install\` and \`uninstall\` act on the host. A host
install needs Linux, because every installer is Debian-specific, and it works
only on these tools:
${hostCapableToolIds().map((t) => `  ${t}`).join("\n")}

A host install needs an existing AGRO workspace — \`--path <dir>\`, then
\`harnessRoot\` in \`~/.agro/config.json\`, then \`~/.agro/workspaces/harness\`. It creates
no workspace: run \`${bin} workspace create\` first. It installs into
\`~/.local\` and records the install as \`hostTools\` in that same file. On the host,
\`uninstall\` removes only what \`install\` recorded, from the prefix in that record.
Without a record it refuses, and \`--force\` overrides.
\`uninstall\` refuses each root-level tool, marked \`(root)\` in \`${bin} tool list\`,
with and without \`--force\`. The refusal links the manual removal steps.

Flags:
  --yes            Accept a large download without prompting
  --json           Machine-readable output (list/status)
  --host           Install on the host when the sandbox is not running (install)
  --path <dir>     Harness root outside the registry; implies --host (install)
  --force          Remove without a recorded host install (uninstall)

Tools:
${toolIds().map((t) => `  ${t}`).join("\n")}
`);
}

export function printComposeVerbHelp(verb: ComposeVerb, bin: string = AGRO_PRODUCT.bin): void {
  const what: Record<ComposeVerb, string> = {
    stop: "Stop the sandbox, preserving volumes for a later restart",
    restart: "Restart the sandbox service",
    logs: "Tail the sandbox compose logs (follows until interrupted)",
    ps: "Show sandbox service status",
    destroy: "Remove the sandbox and wipe its named volumes",
  };
  process.stdout.write(`${bin} ${verb} — ${what[verb]}

Usage:
  ${bin} ${verb} [name] [-- <extra docker compose args>]

Runs ${stateNames(bin).controlDir}/scripts/docker-compose.sh inside the sandbox entry, the single
implementation. \`${bin}\` is the only lifecycle door. [name] is a sandbox entry from
\`${bin} sandbox list\`; with exactly one registered sandbox it can be omitted.

See ${sourceDocsUrl("docs/lifecycle-commands.md")} for every verb.
`);
}

export function printDestroyHelp(bin: string = AGRO_PRODUCT.bin): void {
  process.stdout.write(`${bin} destroy — Remove the sandbox and wipe its named volumes

Usage:
  ${bin} destroy [name] [--yes] [--with-hands]

Runs ${stateNames(bin).controlDir}/scripts/docker-compose.sh with \`down -v\`. This is the one destructive
lifecycle verb: \`-v\` deletes the named
volumes, and those volumes hold every agent CLI login, the gh CLI token, and
the SSH keys. \`down -v\` also removes the brain network agro-net-<nodeId>.
Use \`${bin} stop\` when you only want the containers gone.

While hands carry the label agro.brain=<nodeId>, destroy names them and exits 1
before it asks or removes anything: an attached hand blocks the removal of
agro-net-<nodeId>. Pass --with-hands to remove them first.

Before removing anything it names the volumes it will delete and asks you to
type the sandbox name. A blank line, or any other answer, aborts and changes
nothing. Once \`down -v\` succeeds the registry entry is removed too.

Flags:
  --yes   Skip the prompt. Required when stdin is not a terminal — without a
          terminal and without --yes, \`${bin} destroy\` refuses rather than guess.
  --with-hands
          Remove each attached hand with its volume and fork images, and any
          leftover hand volume or fork image labeled agro.brain=<nodeId>, then
          run \`down -v\`. The prompt names the hands it will remove.

See ${sourceDocsUrl("docs/lifecycle-commands.md")} for the full mapping.
`);
}

export function printEgressHelp(bin: string = AGRO_PRODUCT.bin): void {
  process.stdout.write(`${bin} egress — Read the egress proxy log or reload its allowlist

Usage:
  ${bin} egress log [name]      Print the last ${EGRESS_LOG_LINES} lines of the proxy access log; prefix denied lines with DENIED
  ${bin} egress reload [name]   Rewrite egress-allow.txt and send the proxy \`squid -k reconfigure\`

Both verbs run ${stateNames(bin).controlDir}/scripts/docker-compose.sh \`exec proxy\` in the sandbox entry.
The log is ${EGRESS_LOG_PATH} in the proxy container. \`reload\` keeps the sandbox running.
Both verbs need a docker sandbox with access.egress allowlist; any other sandbox exits 1.
[name] is a sandbox entry from \`${bin} sandbox list\`; with exactly one registered sandbox it can be omitted.

See ${sourceDocsUrl("docs/lifecycle-commands.md")} for every verb.
`);
}

export interface EgressArgs {
  help: boolean;
  verb?: EgressVerb;
  name?: string;
}

export function parseEgressArgs(rest: string[], bin: string = AGRO_PRODUCT.bin): ParseResult<EgressArgs> {
  if (rest.length === 0 || isHelpFlag(rest[0])) return { ok: true, args: { help: true } };
  const [head, ...tail] = rest;
  if (!isOneOf(EGRESS_VERBS, head)) {
    return {
      ok: false,
      error: `${bin} egress: unknown subcommand "${head}" — expected ${EGRESS_VERBS.join(" or ")}`,
      showHelp: true,
    };
  }
  if (isHelpFlag(tail[0])) return { ok: true, args: { help: true } };
  if (tail.length > 0 && tail[0].startsWith("-")) {
    return { ok: false, error: `${bin} egress ${head}: unknown flag "${tail[0]}"` };
  }
  if (tail.length > 1) return { ok: false, error: `${bin} egress ${head}: unexpected argument "${tail[1]}"` };
  return { ok: true, args: tail.length === 0 ? { help: false, verb: head } : { help: false, verb: head, name: tail[0] } };
}

export function printComposeHelp(bin: string = AGRO_PRODUCT.bin): void {
  process.stdout.write(`${bin} compose — Inspect the resolved docker compose setup

Usage:
  ${bin} compose config [-- <extra docker compose args>]

Subcommands:
  config   Print the compose configuration ${stateNames(bin).controlDir}/scripts/docker-compose.sh
           resolves from .devcontainer/.env and ${stateNames(bin).controlDir}/config.json

Namespaced under \`${bin} compose\` because \`${bin} config <integration>\` already means
"run an integration wizard", and \`${bin} config show/set\` reads and writes ${stateNames(bin).configFile}.

See ${sourceDocsUrl("docs/lifecycle-commands.md")} for every verb.
`);
}

export interface SandboxFlag {
  rest: string[];
  sandbox?: string;
}

export function extractSandboxFlag(
  command: string,
  rest: string[],
): ParseResult<SandboxFlag> {
  const kept: string[] = [];
  let sandbox: string | undefined;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] !== "--sandbox") {
      kept.push(rest[i]);
      continue;
    }
    const value = rest[i + 1];
    if (value === undefined) {
      return { ok: false, error: `${command}: --sandbox requires a sandbox name` };
    }
    sandbox = value;
    i++;
  }
  return { ok: true, args: sandbox === undefined ? { rest: kept } : { rest: kept, sandbox } };
}

export interface LangfuseArgs {
  help: boolean;
  verb?: LangfuseVerb;
}

export function parseLangfuseArgs(rest: string[], bin: string = AGRO_PRODUCT.bin): ParseResult<LangfuseArgs> {
  if (rest.length === 0 || isHelpFlag(rest[0])) return { ok: true, args: { help: true } };
  const [head, ...tail] = rest;
  if (!(LANGFUSE_VERBS as readonly string[]).includes(head)) {
    return {
      ok: false,
      error: `${bin} langfuse: unknown subcommand "${head}" — expected apply, status, or disable`,
      showHelp: true,
    };
  }
  if (isHelpFlag(tail[0])) return { ok: true, args: { help: true } };
  if (tail.length > 0) {
    return { ok: false, error: `${bin} langfuse ${head}: unexpected argument "${tail[0]}"` };
  }
  return { ok: true, args: { help: false, verb: head as LangfuseVerb } };
}

export interface ConfigArgs {
  help: boolean;
  verb?: ConfigVerb;
  integration?: string;
  integrationHelp: boolean;
  key?: string;
  value?: string;
  sandbox?: string;
  force?: boolean;
}

export function parseConfigArgs(input: string[], bin: string = AGRO_PRODUCT.bin): ParseResult<ConfigArgs> {
  const scoped = extractSandboxFlag(`${bin} config`, input);
  if (!scoped.ok) return scoped;
  const forced = scoped.args.rest.includes("--force");
  const rest = scoped.args.rest.filter((arg) => arg !== "--force");
  const args: ConfigArgs = {
    help: false,
    integrationHelp: false,
    ...(scoped.args.sandbox === undefined ? {} : { sandbox: scoped.args.sandbox }),
    ...(forced ? { force: true } : {}),
  };
  if (rest.length === 0 || isHelpFlag(rest[0])) {
    return { ok: true, args: { ...args, help: true } };
  }

  const [head, ...tail] = rest;
  if (!(CONFIG_VERBS as readonly string[]).includes(head)) {
    if (tail.length > 0 && isHelpFlag(tail[0])) {
      return { ok: true, args: { ...args, integration: head, integrationHelp: true } };
    }
    if (tail.length > 0) {
      return {
        ok: false,
        error: `${bin} config ${head}: unexpected argument "${tail[0]}". This wizard takes no flags.`,
      };
    }
    return { ok: true, args: { ...args, integration: head } };
  }

  const verb = head as ConfigVerb;
  if (isHelpFlag(tail[0])) return { ok: true, args: { ...args, help: true } };

  if (verb === "show" || verb === "repo") {
    if (tail.length > 0) {
      return { ok: false, error: `${bin} config ${verb}: unexpected argument "${tail[0]}"` };
    }
    return { ok: true, args: { ...args, verb } };
  }

  const [key, value, ...extra] = tail;
  if (key === undefined || value === undefined) {
    return {
      ok: false,
      error: `${bin} config set: a field and a value are required, e.g. \`${bin} config set access.sshPort 2222\``,
      showHelp: true,
    };
  }
  if (extra.length > 0) {
    return {
      ok: false,
      error: `${bin} config set: unexpected argument "${extra[0]}" — quote a value that contains spaces`,
    };
  }
  return { ok: true, args: { ...args, verb, key, value } };
}

export interface SecretArgs {
  help: boolean;
  verb?: SecretVerb;
  key?: string;
  sandbox?: string;
}

export function parseSecretArgs(input: string[], bin: string = AGRO_PRODUCT.bin): ParseResult<SecretArgs> {
  const scoped = extractSandboxFlag(`${bin} secret`, input);
  if (!scoped.ok) return scoped;
  const rest = scoped.args.rest;
  const args: SecretArgs = {
    help: false,
    ...(scoped.args.sandbox === undefined ? {} : { sandbox: scoped.args.sandbox }),
  };
  if (rest.length === 0 || isHelpFlag(rest[0])) {
    return { ok: true, args: { ...args, help: true } };
  }

  const [head, ...tail] = rest;
  if (!(SECRET_VERBS as readonly string[]).includes(head)) {
    return {
      ok: false,
      error: `${bin} secret: unknown subcommand "${head}" — expected set, list, or get`,
      showHelp: true,
    };
  }

  const verb = head as SecretVerb;
  if (isHelpFlag(tail[0])) return { ok: true, args: { ...args, help: true } };

  if (verb === "list") {
    if (tail.length > 0) {
      return { ok: false, error: `${bin} secret list: unexpected argument "${tail[0]}"` };
    }
    return { ok: true, args: { ...args, verb } };
  }

  const [key, ...extra] = tail;
  if (key === undefined) {
    return { ok: false, error: `${bin} secret ${verb}: a key is required`, showHelp: true };
  }
  if (extra.length > 0) {
    return {
      ok: false,
      error:
        verb === "get"
          ? `${bin} secret get: takes only a key`
          : `${bin} secret set: takes only a key — the value is prompted for, never passed on the command line where your shell history would keep it`,
    };
  }
  return { ok: true, args: { ...args, verb, key } };
}

export interface DestroyArgs {
  help: boolean;
  yes: boolean;
  withHands: boolean;
  name?: string;
}

export function parseDestroyArgs(rest: string[], bin: string = AGRO_PRODUCT.bin): ParseResult<DestroyArgs> {
  const args: DestroyArgs = { help: false, yes: false, withHands: false };
  if (isHelpFlag(rest[0])) return { ok: true, args: { ...args, help: true } };
  for (const token of rest) {
    if (token === "--yes") {
      args.yes = true;
    } else if (token === "--with-hands") {
      args.withHands = true;
    } else if (token.startsWith("-")) {
      return {
        ok: false,
        error: `${bin} destroy: unknown flag "${token}" — accepts a sandbox name, --yes, and --with-hands`,
      };
    } else if (args.name === undefined) {
      args.name = token;
    } else {
      return { ok: false, error: `${bin} destroy: unexpected argument "${token}"` };
    }
  }
  return { ok: true, args };
}

export interface ComposeArgs {
  help: boolean;
  subcommand?: "config";
  passthrough: string[];
}

export function parseComposeArgs(rest: string[], bin: string = AGRO_PRODUCT.bin): ParseResult<ComposeArgs> {
  const args: ComposeArgs = { help: false, passthrough: [] };
  if (rest.length === 0 || isHelpFlag(rest[0])) {
    return { ok: true, args: { ...args, help: true } };
  }
  if (rest[0] !== "config") {
    return {
      ok: false,
      error: `${bin} compose: unknown subcommand "${rest[0]}"`,
      showHelp: true,
    };
  }
  args.subcommand = "config";
  const tail = rest.slice(1);
  if (isHelpFlag(tail[0])) return { ok: true, args: { ...args, help: true } };
  const sep = tail.indexOf("--");
  if (sep === -1 && tail.length > 0) {
    return {
      ok: false,
      error: `${bin} compose config: unexpected argument "${tail[0]}" — pass extra docker compose args after \`--\``,
    };
  }
  if (sep !== -1) args.passthrough = tail.slice(sep + 1);
  return { ok: true, args };
}

export interface SelfUpgradeArgs {
  help: boolean;
  dryRun: boolean;
}

export interface VendorArgs {
  help: boolean;
  fromDir?: string;
  fromRemote: boolean;
  ref?: string;
  force: boolean;
  dryRun: boolean;
}

const VENDOR_ONLY_FLAGS = ["--from", "--from-remote", "--ref", "--force"];

export function parseSelfUpgradeArgs(
  rest: string[],
  bin: string = AGRO_PRODUCT.bin,
): ParseResult<SelfUpgradeArgs> {
  const args: SelfUpgradeArgs = { help: false, dryRun: false };
  for (const arg of rest) {
    if (VENDOR_ONLY_FLAGS.includes(arg)) {
      return {
        ok: false,
        error: `${bin} self-upgrade: ${arg} belongs to the project-payload command; run \`${bin} vendor ${arg}\` — ${bin} self-upgrade upgrades only the installed CLI`,
        showHelp: true,
      };
    }
    if (arg === "--dry-run") {
      args.dryRun = true;
      continue;
    }
    if (isHelpFlag(arg)) {
      args.help = true;
      return { ok: true, args };
    }
    return { ok: false, error: `${bin} self-upgrade: unexpected argument "${arg}"`, showHelp: true };
  }
  return { ok: true, args };
}

export function parseVendorArgs(
  rest: string[],
  bin: string = AGRO_PRODUCT.bin,
): ParseResult<VendorArgs> {
  const args: VendorArgs = { help: false, fromRemote: false, force: false, dryRun: false };
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === "--from") {
      const value = rest[i + 1];
      if (value === undefined) {
        return { ok: false, error: `${bin} vendor: --from requires a directory` };
      }
      args.fromDir = value;
      i++;
      continue;
    }
    if (arg === "--from-remote") {
      args.fromRemote = true;
      continue;
    }
    if (arg === "--ref") {
      const value = rest[i + 1];
      if (value === undefined) {
        return { ok: false, error: `${bin} vendor: --ref requires a ref argument (branch or tag)` };
      }
      args.ref = value;
      i++;
      continue;
    }
    if (arg === "--dry-run") {
      args.dryRun = true;
      continue;
    }
    if (arg === "--force") {
      args.force = true;
      continue;
    }
    if (isHelpFlag(arg)) {
      args.help = true;
      return { ok: true, args };
    }
    return { ok: false, error: `${bin} vendor: unexpected argument "${arg}"`, showHelp: true };
  }
  if (args.fromRemote && args.fromDir !== undefined) {
    return {
      ok: false,
      error: `${bin} vendor: --from-remote conflicts with --from — pass exactly one payload source`,
    };
  }
  if (args.ref !== undefined && !args.fromRemote) {
    return { ok: false, error: `${bin} vendor: --ref requires --from-remote` };
  }
  return { ok: true, args };
}

export interface ShellArgs {
  help: boolean;
  name?: string;
  provider?: string;
}

export function parseShellArgs(rest: string[], bin: string = AGRO_PRODUCT.bin): ParseResult<ShellArgs> {
  const args: ShellArgs = { help: false };
  if (isHelpFlag(rest[0])) return { ok: true, args: { help: true } };
  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (token === "--provider" || token.startsWith("--provider=")) {
      const value = token === "--provider" ? rest[++i] : token.slice("--provider=".length);
      if (value === undefined || value === "") return { ok: false, error: `${bin} shell: --provider requires a value` };
      args.provider = value;
      continue;
    }
    if (token.startsWith("-")) {
      return { ok: false, error: `${bin} shell: unknown flag "${token}"` };
    }
    if (args.name !== undefined) {
      return { ok: false, error: `${bin} shell: unexpected argument "${token}"` };
    }
    args.name = token;
  }
  return { ok: true, args };
}

export interface WorkspaceArgs {
  help: boolean;
  subcommand?: WorkspaceSubcommand;
  name?: string;
  json: boolean;
  path?: string;
  ref?: string;
}

export function parseWorkspaceArgs(
  rest: string[],
  bin: string = AGRO_PRODUCT.bin,
): ParseResult<WorkspaceArgs> {
  const args: WorkspaceArgs = { help: false, json: false };
  if (rest.length === 0 || isHelpFlag(rest[0])) {
    return { ok: true, args: { ...args, help: true } };
  }

  const positionals: string[] = [];
  let expectPath = false;
  let expectRef = false;
  for (const token of rest) {
    if (expectPath) {
      expectPath = false;
      args.path = token;
    } else if (expectRef) {
      expectRef = false;
      args.ref = token;
    } else if (token === "--json") {
      args.json = true;
    } else if (token === "--path") {
      expectPath = true;
    } else if (token.startsWith("--path=")) {
      args.path = token.slice("--path=".length);
    } else if (token === "--ref") {
      expectRef = true;
    } else if (token.startsWith("--ref=")) {
      args.ref = token.slice("--ref=".length);
    } else if (token.startsWith("-")) {
      return { ok: false, error: `${bin} workspace: unknown flag "${token}"` };
    } else {
      positionals.push(token);
    }
  }
  if (expectPath || args.path === "") {
    return { ok: false, error: `${bin} workspace: --path requires a directory` };
  }
  if (expectRef || args.ref === "") {
    return { ok: false, error: `${bin} workspace: --ref requires a branch or tag` };
  }

  const [sub, name, ...extra] = positionals;
  if (!isOneOf(WORKSPACE_SUBCOMMANDS, sub)) {
    return {
      ok: false,
      error: `${bin} workspace: unknown subcommand "${sub}" — expected create or list`,
      showHelp: true,
    };
  }
  if (extra.length > 0) {
    return { ok: false, error: `${bin} workspace: unexpected argument "${extra[0]}"` };
  }
  if (sub === "list" && name !== undefined) {
    return { ok: false, error: `${bin} workspace list: unexpected argument "${name}"` };
  }
  if (sub === "list" && args.path !== undefined) {
    return { ok: false, error: `${bin} workspace list: --path applies to create only` };
  }
  if (sub === "list" && args.ref !== undefined) {
    return { ok: false, error: `${bin} workspace list: --ref applies to create only` };
  }
  if (args.path !== undefined && name !== undefined) {
    return {
      ok: false,
      error: `${bin} workspace: --path names a directory and <name> names a registry entry — pass one, not both`,
    };
  }
  args.subcommand = sub;
  if (name !== undefined) args.name = name;
  return { ok: true, args };
}

export interface RunArgs {
  help: boolean;
  prune?: boolean;
  image?: string;
  isolation?: RunIsolation;
  sandbox?: string;
  command: string[];
}

export function parseRunArgs(rest: string[], bin: string = AGRO_PRODUCT.bin): ParseResult<RunArgs> {
  if (isHelpFlag(rest[0])) return { ok: true, args: { help: true, command: [] } };
  const sep = rest.indexOf("--");
  const flags = sep === -1 ? rest : rest.slice(0, sep);
  if (flags.includes("--prune")) {
    if (flags.some((flag) => isHelpFlag(flag))) return { ok: true, args: { help: true, command: [] } };
    return rest.length === 1
      ? { ok: true, args: { help: false, prune: true, command: [] } }
      : { ok: false, error: `${bin} run: --prune takes no command and no other flag` };
  }
  const head = sep === -1 ? rest : rest.slice(0, sep);
  const command = sep === -1 ? [] : rest.slice(sep + 1);
  const args: RunArgs = { help: false, command };
  let expecting: "--image" | "--isolation" | "--sandbox" | undefined;
  let isolation: string | undefined;
  for (const token of head) {
    if (expecting === "--image") {
      expecting = undefined;
      args.image = token;
    } else if (expecting === "--isolation") {
      expecting = undefined;
      isolation = token;
    } else if (expecting === "--sandbox") {
      expecting = undefined;
      args.sandbox = token;
    } else if (token === "--image" || token === "--isolation" || token === "--sandbox") {
      expecting = token;
    } else if (token.startsWith("--image=")) {
      args.image = token.slice("--image=".length);
    } else if (token.startsWith("--isolation=")) {
      isolation = token.slice("--isolation=".length);
    } else if (token.startsWith("--sandbox=")) {
      args.sandbox = token.slice("--sandbox=".length);
    } else if (token.startsWith("-")) {
      return { ok: false, error: `${bin} run: unknown flag "${token}"` };
    } else {
      return {
        ok: false,
        error: `${bin} run: unexpected argument "${token}" — pass the command after \`--\``,
        showHelp: true,
      };
    }
  }
  if (expecting === "--image" || args.image === "") {
    return { ok: false, error: `${bin} run: --image requires an image reference` };
  }
  if (expecting === "--sandbox" || args.sandbox === "") {
    return { ok: false, error: `${bin} run: --sandbox requires a sandbox name` };
  }
  if (args.image !== undefined && args.sandbox !== undefined) {
    return { ok: false, error: `${bin} run: --image cannot be combined with --sandbox` };
  }
  if (expecting === "--isolation" || isolation !== undefined) {
    const mode = RUN_ISOLATIONS.find((m) => m === isolation);
    if (mode === undefined) {
      return { ok: false, error: `${bin} run: --isolation must be one of ${RUN_ISOLATIONS.join(", ")}` };
    }
    if (mode !== "container") args.isolation = mode;
  }
  if (command.length === 0) {
    return { ok: false, error: `${bin} run: pass the command after \`--\``, showHelp: true };
  }
  return { ok: true, args };
}

export interface InstallerArgs {
  help: boolean;
  subcommand?: InstallerSubcommand;
  name?: string;
  json: boolean;
  host: boolean;
  path?: string;
  workspace?: string;
  yes?: boolean;
  force: boolean;
}

export function parseHarnessArgs(rest: string[], bin: string = AGRO_PRODUCT.bin): ParseResult<InstallerArgs> {
  return parseInstallerArgs("harness", rest, bin);
}

export function parseToolArgs(rest: string[], bin: string = AGRO_PRODUCT.bin): ParseResult<InstallerArgs> {
  return parseInstallerArgs("tool", rest, bin);
}

function parseInstallerArgs(noun: "harness" | "tool", rest: string[], bin: string): ParseResult<InstallerArgs> {
  const args: InstallerArgs = { help: false, json: false, host: false, force: false };
  if (noun === "tool") args.yes = false;
  if (rest.length === 0 || isHelpFlag(rest[0])) {
    return { ok: true, args: { ...args, help: true } };
  }

  const valueKeys: ("path" | "workspace")[] = noun === "harness" ? ["path", "workspace"] : ["path"];
  const positionals: string[] = [];
  let expectKey: "path" | "workspace" | undefined;
  for (const token of rest) {
    const key = valueKeys.find((k) => token === `--${k}` || token.startsWith(`--${k}=`));
    if (expectKey) {
      args[expectKey] = token;
      args.host = true;
      expectKey = undefined;
    } else if (token === "--json") {
      args.json = true;
    } else if (token === "--host") {
      args.host = true;
    } else if (token === "--force") {
      args.force = true;
    } else if (noun === "tool" && (token === "--yes" || token === "-y")) {
      args.yes = true;
    } else if (key && token === `--${key}`) {
      expectKey = key;
    } else if (key) {
      args[key] = token.slice(`--${key}=`.length);
      args.host = true;
    } else if (token.startsWith("-")) {
      return { ok: false, error: `${bin} ${noun}: unknown flag "${token}"` };
    } else {
      positionals.push(token);
    }
  }
  if (expectKey === "path" || args.path === "") {
    return { ok: false, error: `${bin} ${noun}: --path requires a directory` };
  }
  if (expectKey === "workspace" || args.workspace === "") {
    return { ok: false, error: `${bin} ${noun}: --workspace requires a name` };
  }
  if (args.path !== undefined && args.workspace !== undefined) {
    return {
      ok: false,
      error: `${bin} ${noun}: --workspace names a registry entry and --path names a directory — pass one, not both`,
    };
  }

  const [sub, name, ...extra] = positionals;
  if (!isOneOf(INSTALLER_SUBCOMMANDS, sub)) {
    return {
      ok: false,
      error: `${bin} ${noun}: unknown subcommand "${sub}" — expected list, install, uninstall, or status`,
      showHelp: true,
    };
  }
  if (extra.length > 0) {
    return { ok: false, error: `${bin} ${noun}: unexpected argument "${extra[0]}"` };
  }
  if ((sub === "install" || sub === "uninstall") && name === undefined) {
    return { ok: false, error: `${bin} ${noun} ${sub}: a ${noun} name is required`, showHelp: true };
  }
  if (sub === "list" && name !== undefined) {
    return { ok: false, error: `${bin} ${noun} list: unexpected argument "${name}"` };
  }
  if (sub !== "install" && args.host) {
    const hostFlags = noun === "harness" ? "--host, --workspace and --path" : "--host and --path";
    return { ok: false, error: `${bin} ${noun} ${sub}: ${hostFlags} apply to install only` };
  }
  if (sub !== "uninstall" && args.force) {
    return { ok: false, error: `${bin} ${noun} ${sub}: --force applies to uninstall only` };
  }
  args.subcommand = sub;
  if (name !== undefined) args.name = name;
  return { ok: true, args };
}



export interface GatewayArgs {
  help: boolean;
  passthrough: string[];
}

export function parseGatewayArgs(rest: string[]): ParseResult<GatewayArgs> {
  if (rest[0] === "--help" || rest[0] === "-h") {
    return { ok: true, args: { help: true, passthrough: [] } };
  }
  return { ok: true, args: { help: false, passthrough: [...rest] } };
}


export interface BundledPayloadPaths {
  sourceControlDir: string;
  exists?: (path: string) => boolean;
}

export function bundledPayloadExists(
  bundled: { sourceControlDir: string },
  exists: (path: string) => boolean = existsSync,
): boolean {
  return exists(join(bundled.sourceControlDir, "manifest.json"));
}

export type UpdateSource =
  | { kind: "local"; fromDir: string }
  | { kind: "remote"; ref?: string; notice?: string };

export function resolveVendorSource(
  args: Pick<VendorArgs, "fromDir" | "fromRemote" | "ref">,
  bundled: BundledPayloadPaths,
  bin: string = AGRO_PRODUCT.bin,
): UpdateSource {
  const exists = bundled.exists ?? existsSync;

  if (args.fromDir !== undefined) {
    return { kind: "local", fromDir: resolve(args.fromDir) };
  }
  if (args.fromRemote) {
    return { kind: "remote", ref: args.ref };
  }
  if (bundledPayloadExists(bundled, exists)) {
    return { kind: "local", fromDir: resolve(bundled.sourceControlDir, "..") };
  }
  return {
    kind: "remote",
    ref: args.ref,
    notice: `${bin} update: no bundled payload found — fetching ${DEFAULT_REPO_URL} (${args.ref ?? "default branch"})\n`,
  };
}


export interface RemoteSourceHooks {
  ref?: string;
  repoUrl?: string;
  fetch?: (opts: FetchRemoteSourceOptions) => string;
  mkdtemp?: () => string;
  rm?: (dir: string) => void;
  stdout?: (s: string) => void;
}

function readPayloadVersion(checkoutDir: string): string {
  try {
    const parsed = JSON.parse(
      readFileSync(join(resolveControlDir(checkoutDir), "cli", "package.json"), "utf8"),
    );
    if (parsed && typeof parsed.version === "string") return parsed.version;
  } catch {
  }
  return "unknown";
}

export async function runWithRemoteSource(
  hooks: RemoteSourceHooks,
  fn: (checkoutDir: string) => Promise<number> | number,
): Promise<number> {
  const fetch = hooks.fetch ?? fetchRemoteSource;
  const mkdtemp = hooks.mkdtemp ?? ((): string => mkdtempSync(join(tmpdir(), "oh-remote-")));
  const rm = hooks.rm ?? ((dir: string): void => rmSync(dir, { recursive: true, force: true }));
  const out = hooks.stdout ?? ((s: string): boolean => process.stdout.write(s));

  const checkoutDir = mkdtemp();
  try {
    fetch({ destDir: checkoutDir, repoUrl: hooks.repoUrl, ref: hooks.ref });
    out(`fetched payload v${readPayloadVersion(checkoutDir)} (installed CLI v${VERSION})\n`);
    return await fn(checkoutDir);
  } finally {
    rm(checkoutDir);
  }
}

function parsedArgs<T extends { help: boolean }>(
  parsed: ParseResult<T>,
  printHelp: () => void,
  helpExit = 0,
): T | number {
  if (!parsed.ok) {
    process.stderr.write(`${parsed.error}\n`);
    if (parsed.showHelp) printHelp();
    return 1;
  }
  if (parsed.args.help) {
    printHelp();
    return helpExit;
  }
  return parsed.args;
}

async function main(argv: string[]): Promise<number> {
  const product = resolveProduct(process.argv[1]);
  const bin = product.bin;
  const [first, second] = argv;

  if (!first || isHelpFlag(first)) {
    printAgroHelp(product);
    return 0;
  }
  if (isVersionFlag(first)) {
    process.stdout.write(`${VERSION}\n`);
    return 0;
  }
  if (!Object.hasOwn(AGRO_COMMANDS, first)) return unknownCommand(first, product);

  const fallbackWarning = sandboxFallbackWarning();
  if (fallbackWarning !== undefined) process.stderr.write(fallbackWarning);

  if (first === "clipboard") return await runClipboard(argv.slice(1), stdio());

  if (first === "config") {
    const a = parsedArgs(
      parseConfigArgs(argv.slice(1), bin),
      () => printConfigHelp(bin),
      second === undefined ? 1 : 0,
    );
    if (typeof a === "number") return a;

    if (a.verb !== undefined) {
      const io = stdio();
      const scope = {
        bin,
        ...(a.sandbox === undefined ? {} : { sandbox: a.sandbox }),
        ...(a.force === true ? { force: true } : {}),
      };
      if (a.verb === "show") return await runConfigShow(scope, io);
      if (a.verb === "repo") return await runConfigRepo({ bin }, io);
      return await runConfigSet(a.key as string, a.value as string, scope, io);
    }

    const name = a.integration as string;
    const integration = INTEGRATIONS[name];
    if (!integration) {
      process.stderr.write(`${bin} config: unknown integration "${name}"\n\n`);
      printConfigHelp(bin);
      return 1;
    }
    if (a.integrationHelp) {
      printIntegrationHelp(name, integration, bin);
      return 0;
    }
    return await integration.runner();
  }

  if (first === "secret") {
    const a = parsedArgs(parseSecretArgs(argv.slice(1), bin), () => printSecretHelp(bin));
    if (typeof a === "number") return a;
    const io = stdio();
    const scope = a.sandbox === undefined ? { bin } : { bin, sandbox: a.sandbox };
    if (a.verb === "list") return await runSecretList(scope, io);
    if (a.verb === "get") return await runSecretGet(a.key as string, scope, io);
    return await runSecretSet(a.key as string, scope, io);
  }

  if (first === "langfuse") {
    const a = parsedArgs(
      parseLangfuseArgs(argv.slice(1), bin),
      () => printLangfuseHelp(bin),
      second === undefined ? 1 : 0,
    );
    if (typeof a === "number") return a;
    const io = stdio();
    if (a.verb === "status") return await runLangfuseStatus({ bin }, io);
    if (a.verb === "disable") return await runLangfuseDisable({ bin }, io);
    return await runLangfuseApply({ bin }, io);
  }

  if (first === "update" || first === "self-upgrade") {
    const a = parsedArgs(parseSelfUpgradeArgs(argv.slice(1), bin), () => printSelfUpgradeHelp(bin));
    if (typeof a === "number") return a;
    return await runSelfUpgrade(
      { dryRun: a.dryRun, argv1: process.argv[1] },
      defaultDeps(VERSION),
      stdio(),
    );
  }

  if (first === "vendor") {
    const a = parsedArgs(parseVendorArgs(argv.slice(1), bin), () => printVendorHelp(bin));
    if (typeof a === "number") return a;

    const { force, dryRun } = a;
    const io = stdio();
    const targetDir = process.cwd();
    const source = resolveVendorSource(a,{ sourceControlDir: DEFAULT_SOURCE_CONTROL_DIR }, bin);

    if (source.kind === "local") {
      return await runUpdate({ bin, targetDir, fromDir: source.fromDir, force, dryRun }, io);
    }
    if (source.notice) process.stdout.write(source.notice);
    return await runWithRemoteSource({ ref: source.ref }, (checkoutDir) =>
      runUpdate({ bin, targetDir, fromDir: checkoutDir, force, dryRun }, io),
    );
  }

  if (first === "sandbox") return runSandboxCommand(argv.slice(1), bin);

  if (first === "shell") {
    const a = parsedArgs(parseShellArgs(argv.slice(1), bin), () => printShellHelp(bin));
    if (typeof a === "number") return a;
    return await runShell(
      {
        bin,
        ...(a.name === undefined ? {} : { name: a.name }),
        ...(a.provider === undefined ? {} : { provider: a.provider }),
      },
      stdio(),
    );
  }

  if (first === "destroy") {
    const a = parsedArgs(parseDestroyArgs(argv.slice(1), bin), () => printDestroyHelp(bin));
    if (typeof a === "number") return a;
    return await runDestroy(
      { bin, yes: a.yes, withHands: a.withHands, ...(a.name !== undefined ? { name: a.name } : {}) },
      stdio(),
    );
  }

  if (first === "compose") {
    const a = parsedArgs(parseComposeArgs(argv.slice(1), bin), () => printComposeHelp(bin));
    if (typeof a === "number") return a;
    return runComposeConfig({ bin }, a.passthrough);
  }

  if (first === "egress") {
    const a = parsedArgs(
      parseEgressArgs(argv.slice(1), bin),
      () => printEgressHelp(bin),
      second === undefined ? 1 : 0,
    );
    if (typeof a === "number") return a;
    return runEgress(a.verb as EgressVerb,a.name === undefined ? { bin } : { bin, name: a.name }, stdio());
  }

  if (first === "auth") {
    return await runAuth(
      argv.slice(1),
      stdio(),
      {},
      bin,
    );
  }

  if (first === "hands") {
    return await runHands(
      argv.slice(1),
      stdio(),
      {},
      bin,
    );
  }

  if (first === "workspace") {
    const a = parsedArgs(parseWorkspaceArgs(argv.slice(1), bin), () => printWorkspaceHelp(bin));
    if (typeof a === "number") return a;
    const io = stdio();
    if (a.subcommand === "list") {
      return await runWorkspaceList({ bin, json: a.json }, io);
    }
    return await runWorkspaceCreate(
      a.name,
      {
        bin,
        json: a.json,
        ...(a.path !== undefined ? { path: a.path } : {}),
        ...(a.ref !== undefined ? { ref: a.ref } : {}),
      },
      io,
    );
  }

  if (first === "run") {
    const a = parsedArgs(parseRunArgs(argv.slice(1), bin), () => printRunHelp(bin));
    if (typeof a === "number") return a;
    return await runRun(
      {
        bin,
        command: a.command,
        ...(a.prune ? { prune: true } : {}),
        ...(a.image !== undefined ? { image: a.image } : {}),
        ...(a.isolation !== undefined ? { isolation: a.isolation } : {}),
        ...(a.sandbox !== undefined ? { sandbox: a.sandbox } : {}),
      },
      stdio(),
    );
  }

  if ((composeVerbs() as string[]).includes(first)) {
    const verb = first as ComposeVerb;
    const rest = argv.slice(1);
    if (isHelpFlag(rest[0])) {
      printComposeVerbHelp(verb, bin);
      return 0;
    }
    const sep = rest.indexOf("--");
    const head = sep === -1 ? rest : rest.slice(0, sep);
    const extra = sep === -1 ? [] : rest.slice(sep + 1);
    if (head.length > 0 && head[0].startsWith("-")) {
      process.stderr.write(`${bin} ${verb}: unknown flag "${head[0]}"\n`);
      return 1;
    }
    if (head.length > 1) {
      process.stderr.write(
        `${bin} ${verb}: unexpected argument "${head[1]}" — pass extra docker compose args after \`--\`\n`,
      );
      return 1;
    }
    return runComposeVerb(verb, head.length === 0 ? { bin } : { bin, name: head[0] }, extra);
  }

  if (first === "tool" && second === "setup") {
    return await runToolSetup(argv.slice(2), { bin }, stdio());
  }

  if (first === "harness" || first === "tool") {
    const harness = first === "harness";
    const a = parsedArgs(parseInstallerArgs(first, argv.slice(1), bin), () =>
      (harness ? printHarnessHelp : printToolHelp)(bin),
    );
    if (typeof a === "number") return a;
    const io = stdio();
    if (a.subcommand === "list") {
      return await (harness ? runHarnessList : runToolList)({ bin, json: a.json }, io);
    }
    if (a.subcommand === "status") {
      return await (harness ? runHarnessStatus : runToolStatus)(a.name, { bin, json: a.json }, io);
    }
    if (a.subcommand === "uninstall") {
      return await (harness ? runHarnessUninstall : runToolUninstall)(a.name as string, { bin, force: a.force }, io);
    }
    return await (harness ? runHarnessInstall : runToolInstall)(
      a.name as string,
      { bin, host: a.host, yes: a.yes, path: a.path, workspace: a.workspace },
      io,
    );
  }

  if (first === "gateway") {
    const a = parsedArgs(parseGatewayArgs(argv.slice(1)), () => printGatewayHelp(bin));
    if (typeof a === "number") return a;
    return runGateway(a.passthrough, { bin });
  }

  return unknownCommand(first, product);
}

function unknownCommand(first: string, product: Product): number {
  process.stderr.write(`${product.bin}: unknown command "${first}"\n\n`);
  printAgroHelp(product);
  return 1;
}

function stdio(): LifecycleIO {
  return {
    stdout: (s: string) => process.stdout.write(s),
    stderr: (s: string) => process.stderr.write(s),
  };
}

export async function runCli(argv: string[]): Promise<number> {
  try {
    return await main(argv);
  } catch (err) {
    if (err instanceof InvalidSandboxEntryError) {
      process.stderr.write(`${err.message}\n`);
      return 1;
    }
    if (err instanceof PromptInterruptedError) return 130;
    throw err;
  }
}

runCli(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err) => {
    const msg = messageOf(err);
    process.stderr.write(`${resolveProduct(process.argv[1]).bin}: ${msg}\n`);
    process.exit(2);
  },
);
