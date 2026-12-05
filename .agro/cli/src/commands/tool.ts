import { userInfo } from "node:os";
import {
  ExecutionSpawnError,
  resolveExecutionTarget,
  resolveTargetStatus,
  runningInsideSandbox,
} from "../lib/execution/index.js";
import type { LocalIdentity } from "../lib/execution/local-target.js";
import { messageOf, spawnRunner, type LifecycleRunner } from "../lib/execution/runner.js";
import {
  collectProbes,
  homeOf,
  hostBinaryUnderPrefix,
  hostPrefix,
  hostTargetFor,
  installedCell,
  isInteractive,
  isReachable,
  markSandboxInstall,
  onPath,
  removeInstalled,
  sandboxRefusal,
  unreachableReason,
  writeInstalledNote,
  writeTable,
  uninstallFromHost,
  type Collected,
  type RemovalOutcome,
} from "../lib/execution/status.js";
import type { ExecutionTarget } from "../lib/execution/target.js";
import { sourceDocsUrl } from "../lib/docs.js";
import { harnessBinPath, SANDBOX_HARNESS_PREFIX } from "../lib/harnesses/catalog.js";
import { NAMES } from "../lib/layout.js";
import {
  readHostConfig,
  recordHarnessRoot,
  resolveHarnessRoot,
  writeHostConfig,
  type HostToolReceipt,
} from "../lib/host-config.js";
import { resolveExistingWorkspace } from "../lib/host-workspace.js";
import { resolveProjectRoot } from "../lib/project.js";
import { ask as promptAsk, askYesNo, confirm } from "../lib/prompt.js";
import {
  findTool,
  hostCapableToolIds,
  installableToolIds,
  resolveToolInstallArgv,
  resolveToolUninstallArgv,
  toolIds,
  TOOL_CATALOG,
  TOOL_HOST_PLATFORM,
  type ToolEntry,
} from "../lib/tools/catalog.js";
import { configuredContainerName, DEFAULT_CONTAINER_NAME } from "./lifecycle.js";


const ROOT_TOOL_REMOVAL_DOCS = `${sourceDocsUrl("docs/installation.md")}#remove-a-root-level-tool`;

export interface ToolIO {
  stdout: (s: string) => void;
  stderr: (s: string) => void;
  confirm?: (question: string) => Promise<boolean>;
  ask?: (question: string) => Promise<string>;
}

export interface ToolOptions {
  bin: string;
  cwd?: string;
  run?: LifecycleRunner;
  json?: boolean;
  env?: NodeJS.ProcessEnv;
  host?: boolean;
  path?: string;
  interactive?: boolean;
  homedir?: () => string;
  force?: boolean;
  platform?: NodeJS.Platform;
  identity?: () => LocalIdentity;
}

export interface ToolInstallOptions extends ToolOptions {
  yes?: boolean;
}

export type ToolLocation = "sandbox" | "host" | "unknown";

interface ToolRow {
  id: string;
  title: string;
  binary: string;
  kind: string;
  installed: boolean | null;
  version: string | null;
  installable: boolean;
  hostCapable: boolean;
  hostRoot: boolean;
  location: ToolLocation;
  docs: string;
}

type ProbeUser = "root" | "sandbox" | undefined;

function targetFor(
  root: string,
  run: LifecycleRunner,
  env?: NodeJS.ProcessEnv,
): ExecutionTarget {
  const name = configuredContainerName(root) ?? DEFAULT_CONTAINER_NAME;
  return resolveExecutionTarget({
    projectRoot: root,
    container: name,
    run,
    ...(env ? { env } : {}),
  });
}

function sandboxMarkerPath(entry: ToolEntry): string {
  return `${SANDBOX_HARNESS_PREFIX}/share/agro/tools/${entry.id}.installed`;
}

async function sandboxMarkerExists(target: ExecutionTarget, entry: ToolEntry): Promise<boolean> {
  const r = await target.exec({
    argv: ["test", "-f", sandboxMarkerPath(entry)],
    user: "sandbox",
    stdio: "capture",
  });
  return r.exitCode === 0;
}

function sandboxTargetRoot(target: ExecutionTarget): string {
  return target.kind === "docker-compose" ? "/home/sandbox/harness" : target.workspace.targetRoot;
}

async function runSandboxStartScript(
  entry: ToolEntry,
  target: ExecutionTarget,
  bin: string,
  io: ToolIO,
): Promise<number> {
  if (entry.startScript === undefined) return 0;
  const controlDir = `${sandboxTargetRoot(target)}/${NAMES.controlDir}`;
  const present = await target.exec({
    argv: ["test", "-f", `${controlDir}/${entry.startScript}`],
    user: "sandbox",
    stdio: "capture",
  });
  if (present.exitCode !== 0) {
    io.stdout(`${entry.id}: ${entry.startScript} not found under ${controlDir}; not starting ${entry.id}.\n`);
    return 0;
  }
  const r = await target.exec({
    argv: ["bash", "-lc", 'exec bash "$1/$2"', "start-script", controlDir, entry.startScript],
    user: "sandbox",
    stdio: "inherit",
  });
  if (r.exitCode !== 0) {
    io.stderr(`${bin} tool: starting ${entry.id} with ${entry.startScript} failed (exit ${r.exitCode}).\n`);
  }
  return r.exitCode;
}

function platformOf(opts: ToolOptions): NodeJS.Platform {
  return opts.platform ?? process.platform;
}

function isRootUser(opts: ToolOptions): boolean {
  const identity = opts.identity ?? (() => ({ name: userInfo().username, uid: userInfo().uid }));
  return identity().uid === 0;
}

async function tryExec(
  target: ExecutionTarget,
  argv: readonly string[],
  user: ProbeUser,
  env?: Record<string, string>,
): Promise<{ exitCode: number; stdout: string } | null> {
  try {
    const r = await target.exec({
      argv: [...argv],
      ...(user ? { user } : {}),
      stdio: "capture",
      ...(env ? { env } : {}),
    });
    return { exitCode: r.exitCode, stdout: r.stdout };
  } catch (err) {
    if (err instanceof ExecutionSpawnError) return null;
    throw err;
  }
}

async function probeInstalled(
  target: ExecutionTarget,
  entry: ToolEntry,
  user: ProbeUser,
  env?: Record<string, string>,
): Promise<boolean | null> {
  const r = await tryExec(target, entry.verifyArgv, user, env);
  return r === null ? null : r.exitCode === 0;
}

async function probeVersion(
  target: ExecutionTarget,
  entry: ToolEntry,
  user: ProbeUser,
): Promise<string | null> {
  if (entry.versionArgv === undefined) return null;
  const r = await tryExec(target, entry.versionArgv, user);
  if (r === null || r.exitCode !== 0) return null;
  const first = r.stdout.trim().split("\n")[0] ?? "";
  return first === "" ? null : first;
}

function rowOf(
  entry: ToolEntry,
  installed: boolean | null,
  version: string | null,
  location: ToolLocation,
): ToolRow {
  const onHost = location === "host";
  const installable = onHost
    ? entry.hostCapable && resolveToolInstallArgv(entry, true) !== undefined
    : entry.installArgv !== undefined;
  const kind = onHost && entry.kind === "baked-in" ? (installable ? "installable" : "system") : entry.kind;
  return {
    id: entry.id,
    title: entry.title,
    binary: entry.binary,
    kind,
    installed,
    version,
    installable,
    hostCapable: entry.hostCapable,
    hostRoot: entry.hostInstallUser === "root",
    location,
    docs: sourceDocsUrl(entry.docsPath),
  };
}

function collectRows(
  root: string,
  run: LifecycleRunner,
  home: string,
  env?: NodeJS.ProcessEnv,
  only?: readonly ToolEntry[],
): Promise<Collected<ToolRow>> {
  return collectProbes(
    targetFor(root, run, env),
    only ?? TOOL_CATALOG,
    run,
    home,
    env,
    async (target, entry, site) => {
      const installed = await probeInstalled(target, entry, site.user);
      const version = installed === true ? await probeVersion(target, entry, site.user) : null;
      return rowOf(entry, installed, version, installed === null ? "unknown" : site.location);
    },
    (entry) => rowOf(entry, null, null, "unknown"),
  );
}

function renderTable(collected: Collected<ToolRow>, io: ToolIO, bin: string): void {
  const rows = collected.items;
  writeTable(io.stdout, ["TOOL", "KIND", "INSTALLED"], rows.map((r) => [
    r.id,
    r.hostRoot ? `${r.kind} (root)` : r.kind,
    installedCell(r.installed),
  ]));
  if (rows.some((r) => r.hostRoot)) {
    io.stdout("\n(root) installs on the host as root through `sudo -n`.\n");
  }
  writeInstalledNote(io.stdout, rows, collected.hostPrefix, bin);
}

function renderDetail(collected: Collected<ToolRow>, io: ToolIO, bin: string): void {
  renderTable(collected, io, bin);
  for (const r of collected.items) {
    io.stdout(`\n${r.id} — ${r.title}\n`);
    io.stdout(`  version:    ${r.version ?? "—"}\n`);
    io.stdout(`  installable: ${r.installable ? "yes" : "no"}\n`);
    io.stdout(`  on the host: ${r.hostCapable ? "yes" : "no"}\n`);
    io.stdout(`  see ${r.docs}\n`);
  }
}

export async function runToolList(opts: ToolOptions, io: ToolIO): Promise<number> {
  const run = opts.run ?? spawnRunner;
  const root = resolveProjectRoot(opts.cwd);
  const collected = await collectRows(root, run, homeOf(opts), opts.env);
  if (opts.json) {
    io.stdout(`${JSON.stringify(collected.items, null, 2)}\n`);
  } else {
    renderTable(collected, io, opts.bin);
  }
  return 0;
}

function unknownTool(name: string, io: ToolIO, bin: string): number {
  io.stderr(`${bin} tool: unknown tool "${name}"\n\n`);
  io.stderr(`Known tools:\n${toolIds().map((t) => `  ${t}`).join("\n")}\n`);
  return 1;
}

export async function runToolStatus(
  name: string | undefined,
  opts: ToolOptions,
  io: ToolIO,
): Promise<number> {
  const run = opts.run ?? spawnRunner;
  const root = resolveProjectRoot(opts.cwd);

  let only: ToolEntry | undefined;
  if (name !== undefined) {
    only = findTool(name);
    if (!only) return unknownTool(name, io, opts.bin);
  }

  const collected = await collectRows(root, run, homeOf(opts), opts.env, only ? [only] : undefined);
  if (opts.json) {
    io.stdout(`${JSON.stringify(only ? collected.items[0] : collected.items, null, 2)}\n`);
  } else {
    renderDetail(collected, io, opts.bin);
  }
  return 0;
}

async function confirmDownload(
  entry: ToolEntry,
  opts: ToolInstallOptions,
  io: ToolIO,
  host = false,
): Promise<boolean> {
  const size = host ? entry.hostDownloadSize : entry.downloadSize;
  if (size === undefined) return true;
  if (opts.yes === true) return true;

  const question = `${entry.id} downloads ${size}. Continue?`;
  if (io.confirm !== undefined) return io.confirm(question);
  if (process.stdin.isTTY === true) return confirm(question, false);

  io.stderr(
    `${entry.id} downloads ${size} and this is not an interactive terminal.\n` +
      "Re-run with --yes to accept the download.\n",
  );
  return false;
}

function hostCapableList(bin: string): string {
  return `Tools that install on the host:\n${hostCapableToolIds().map((t) => `  ${bin} tool install ${t} --host`).join("\n")}\n`;
}

async function installOnHost(
  entry: ToolEntry,
  opts: ToolInstallOptions,
  io: ToolIO,
  run: LifecycleRunner,
  status: string,
): Promise<number> {
  const bin = opts.bin;
  const env = opts.env ?? process.env;
  const home = homeOf(opts);
  const flagged = opts.host === true || opts.path !== undefined;

  if (!entry.hostCapable) {
    io.stderr(sandboxRefusal(bin, "tool", status));
    io.stderr(`\n${bin} tool: ${entry.id} cannot be installed on the host.\n`);
    io.stderr(`${(entry.notHostCapableReason ?? entry.notInstallableReason)?.(bin) ?? ""}\n\n`);
    io.stderr(hostCapableList(bin));
    return 1;
  }

  const platform = platformOf(opts);
  if (platform !== TOOL_HOST_PLATFORM) {
    io.stderr(sandboxRefusal(bin, "tool", status));
    io.stderr(
      `\n${bin} tool: a host install needs ${TOOL_HOST_PLATFORM}; this host is ${platform}.\n` +
        `Every tool installer in the catalog is Debian-specific. Install ${entry.id} with your own package manager, or start the sandbox.\n`,
    );
    return 1;
  }

  if (!flagged && !isInteractive(opts)) {
    io.stderr(
      sandboxRefusal(bin, "tool", status) +
        `Or install on the host with \`${bin} tool install ${entry.id} --host\`.\n`,
    );
    return 1;
  }

  let root: string;
  let recorded: string | undefined;
  try {
    recorded = readHostConfig(env, home).harnessRoot;
    root = resolveHarnessRoot(opts.path, env, home);
  } catch (err) {
    io.stderr(`${bin} tool: ${messageOf(err)}\n`);
    return 1;
  }
  const sticky = opts.path === undefined && recorded !== undefined && recorded !== "";

  if (!flagged) {
    if (!(await askYesNo(io.ask ?? promptAsk, `${unreachableReason(status)} Install ${entry.title} on the host?`, false))) {
      io.stderr(sandboxRefusal(bin, "tool", status));
      return 1;
    }
  }
  if (sticky) io.stdout(`using the recorded harness root ${root}\n`);

  const resolved = resolveExistingWorkspace(bin, "tool", root, env, home);
  if (!resolved.ok) {
    io.stderr(resolved.refusal);
    return 1;
  }
  root = resolved.root;
  io.stdout(`host workspace ${root}\n`);

  const prefix = hostPrefix(home);
  const installEnv: Record<string, string> = { NPM_USER_PREFIX: prefix };
  const target = hostTargetFor(root, prefix, run, env);

  let hasReceipt: boolean;
  try {
    hasReceipt = readHostConfig(env, home).hostTools?.[entry.id] !== undefined;
  } catch (err) {
    io.stderr(`${bin} tool: ${messageOf(err)}\n`);
    return 1;
  }
  const updatesOwnInstall =
    entry.updatesOnRerun === true && (hasReceipt || hostBinaryUnderPrefix(entry, prefix));
  if (
    !updatesOwnInstall &&
    await probeInstalled(target, entry, undefined, installEnv) === true &&
    (hasReceipt || entry.hostInstallUser === "root" || !hostBinaryUnderPrefix(entry, prefix))
  ) {
    io.stdout(`${entry.id}: already installed (${entry.binary})\n`);
    try {
      recordHarnessRoot(root, env, home);
    } catch (err) {
      io.stderr(`${bin} tool: could not record the harness root: ${messageOf(err)}\n`);
      return 1;
    }
    return 0;
  }

  const sudo = entry.hostInstallUser === "root" && !isRootUser(opts);
  if (sudo && (await tryExec(target, ["sudo", "-n", "true"], undefined))?.exitCode !== 0) {
    io.stderr(
      `${bin} tool: ${entry.id} installs as root on the host and needs passwordless \`sudo\`.\n` +
        `\`sudo -n true\` failed. Configure passwordless sudo for this user, or run as root.\n`,
    );
    return 1;
  }

  if (!(await confirmDownload(entry, opts, io, true))) return 1;

  io.stdout(`installing ${entry.title} on the host…\n`);
  const argv = resolveToolInstallArgv(entry, true)!;
  const r = await target.exec({
    argv: sudo ? ["sudo", "-n", "--", ...argv] : argv,
    stdio: "inherit",
    env: installEnv,
  });
  if (r.exitCode !== 0) {
    io.stderr(`${bin} tool: installing ${entry.id} failed (exit ${r.exitCode}).\n`);
    return r.exitCode;
  }

  const installedAt = new Date().toISOString();
  const receipt: HostToolReceipt =
    entry.hostInstallUser === "root"
      ? { scope: "root", binary: entry.binary, installedAt, workspaceRoot: root }
      : { prefix, binary: entry.binary, binPath: harnessBinPath(prefix), installedAt, workspaceRoot: root };
  try {
    const config = readHostConfig(env, home);
    writeHostConfig(
      {
        ...config,
        harnessRoot: root,
        hostTools: { ...(config.hostTools ?? {}), [entry.id]: receipt },
      },
      env,
      home,
    );
  } catch (err) {
    io.stderr(`${bin} tool: could not record the install: ${messageOf(err)}\n`);
    return 1;
  }

  if (entry.hostInstallUser === "root") {
    io.stdout(`${entry.id} installed on the host — see ${sourceDocsUrl(entry.docsPath)}\n`);
    return 0;
  }
  io.stdout(`${entry.id}: installed at ${prefix} — see ${sourceDocsUrl(entry.docsPath)}\n`);
  if (!onPath(prefix, env)) {
    io.stdout(`Add this line to your shell profile: export PATH="${harnessBinPath(prefix)}:$PATH"\n`);
  }
  io.stdout(`Run ${entry.binary} from the AGRO workspace: cd ${root}\n`);
  return 0;
}

export async function runToolInstall(
  name: string,
  opts: ToolInstallOptions,
  io: ToolIO,
): Promise<number> {
  const run = opts.run ?? spawnRunner;
  const root = resolveProjectRoot(opts.cwd);

  const entry = findTool(name);
  if (!entry) return unknownTool(name, io, opts.bin);

  const hostOnly = entry.installArgv === undefined && entry.hostInstallArgv !== undefined;
  const refuseContainer = (): number => {
    io.stderr(`${opts.bin} tool: ${entry.id} cannot be installed by this command.\n\n`);
    io.stderr(`${entry.notInstallableReason?.(opts.bin) ?? ""}\n\n`);
    io.stderr(`Installable tools:\n${installableToolIds().map((t) => `  ${t}`).join("\n")}\n`);
    return 1;
  };

  if (entry.installArgv === undefined && (!hostOnly || runningInsideSandbox(opts.env ?? process.env))) {
    return refuseContainer();
  }

  const target = targetFor(root, run, opts.env);
  const status = await resolveTargetStatus(target);

  if (!isReachable(status) || (hostOnly && opts.host === true)) {
    return await installOnHost(entry, opts, io, run, status);
  }

  if (entry.installArgv === undefined) return refuseContainer();

  const already = await probeInstalled(target, entry, "sandbox");
  if (already === true && entry.updatesOnRerun !== true && await sandboxMarkerExists(target, entry)) {
    io.stdout(`${entry.id}: already installed (${entry.binary})\n`);
    return await runSandboxStartScript(entry, target, opts.bin, io);
  }
  if (already === null) {
    io.stderr("docker is required to install into the running sandbox but was not found on PATH\n");
    return 1;
  }

  if (!(await confirmDownload(entry, opts, io))) return 1;

  io.stdout(`installing ${entry.title} into the sandbox…\n`);
  const r = await target.exec({
    argv: [...entry.installArgv],
    user: entry.installUser ?? "sandbox",
    stdio: "inherit",
  });
  if (r.exitCode !== 0) {
    io.stderr(`${opts.bin} tool: installing ${entry.id} failed (exit ${r.exitCode}).\n`);
    return r.exitCode;
  }

  if (!(await markSandboxInstall(target, sandboxMarkerPath(entry), true, opts.bin, "tool", io))) return 1;

  const started = await runSandboxStartScript(entry, target, opts.bin, io);
  if (started !== 0) return started;

  io.stdout(`${entry.id}: installed — see ${sourceDocsUrl(entry.docsPath)}\n`);
  return 0;
}

async function removeTool(
  entry: ToolEntry,
  target: ExecutionTarget,
  prefix: string,
  user: ProbeUser,
  opts: ToolOptions,
  io: ToolIO,
  host = false,
): Promise<RemovalOutcome> {
  const argv = resolveToolUninstallArgv(entry, prefix, host)!;
  const installed = await probeInstalled(target, entry, user);
  return removeInstalled(entry, "tool", argv, installed, target, prefix, user, opts, io);
}

export async function runToolUninstall(
  name: string,
  opts: ToolOptions,
  io: ToolIO,
): Promise<number> {
  const run = opts.run ?? spawnRunner;
  const root = resolveProjectRoot(opts.cwd);

  const entry = findTool(name);
  if (!entry) return unknownTool(name, io, opts.bin);

  if (entry.hostInstallUser === "root") {
    io.stderr(
      `${opts.bin} tool: ${entry.id} cannot be removed by this command.\n` +
        `${opts.bin} does not remove system packages that it installed as root.\n` +
        `Remove ${entry.id} by hand: ${ROOT_TOOL_REMOVAL_DOCS}\n`,
    );
    return 1;
  }

  const refuseRemoval = (): number => {
    io.stderr(`${opts.bin} tool: ${entry.id} cannot be removed by this command.\n\n`);
    io.stderr(`${entry.notInstallableReason?.(opts.bin) ?? ""}\n`);
    return 1;
  };

  if (entry.uninstallArgv === null && entry.hostUninstallArgv === undefined) return refuseRemoval();

  const target = targetFor(root, run, opts.env);
  const reachable = isReachable(await resolveTargetStatus(target));
  if (entry.uninstallArgv === null && reachable) return refuseRemoval();
  if (!reachable) {
    return await uninstallFromHost("tool", entry, opts, io, run, (hostTarget, prefix) =>
      removeTool(entry, hostTarget, prefix, undefined, opts, io, true),
    );
  }

  const outcome = await removeTool(entry, target, SANDBOX_HARNESS_PREFIX, "sandbox", opts, io);
  if (outcome.dropReceipt && !(await markSandboxInstall(target, sandboxMarkerPath(entry), false, opts.bin, "tool", io))) {
    return 1;
  }
  return outcome.code;
}
