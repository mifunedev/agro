import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { join } from "node:path";
import { agroConfigPath, configCheckout, writeAgroConfig, type AgroConfig } from "../lib/agro-config.js";
import { HostOnlyError, runningInsideSandbox } from "../lib/execution/index.js";
import { messageOf, spawnRunner, type LifecycleRunner } from "../lib/execution/runner.js";
import {
  assertSandboxName,
  ensureNodeIdentity,
  entryRoot,
  materialize,
  readSandboxEntry,
  registryRoot,
} from "../lib/registry.js";
import { brainNetwork, dockerCall } from "../lib/hands/docker-provider.js";
import { composeProjectName, runComposeAt, runSandbox, type LifecycleIO } from "./lifecycle.js";

export interface SandboxRenameOptions {
  bin: string;
  from: string;
  to: string;
  run?: LifecycleRunner;
  hostname?: string;
}

const REMOVE_CONTAINERS = ["rm", "--stop", "--force"];

export function renameLockPath(name: string): string {
  return join(registryRoot(), `.rename-${name}.lock`);
}

function takeLock(path: string): boolean {
  try {
    writeFileSync(path, `${process.pid}\n`, { flag: "wx", mode: 0o600 });
    return true;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "EEXIST") return false;
    throw error;
  }
}

function containerExists(run: LifecycleRunner, name: string): boolean {
  const r = run("docker", ["container", "inspect", name], { stdio: "capture" });
  return r.error === undefined && r.status === 0;
}

function runningNodeId(run: LifecycleRunner, name: string): string | undefined {
  const r = run(
    "docker",
    ["container", "inspect", "-f", '{{.State.Running}} {{index .Config.Labels "agro.node.id"}}', name],
    { stdio: "capture" },
  );
  if (r.error !== undefined || r.status !== 0) return undefined;
  const [running, nodeId] = (r.stdout ?? "").trim().split(" ");
  return running === "true" ? nodeId : undefined;
}

function removeProjectNetworks(run: LifecycleRunner, project: string, keep: string): string[] {
  const listed = dockerCall(run, [
    "network",
    "ls",
    "--filter",
    `label=com.docker.compose.project=${project}`,
    "--format",
    "{{.Name}}",
  ]);
  if (!listed.ok) return [listed.error];
  const warnings: string[] = [];
  for (const network of listed.value.split("\n").map((line) => line.trim())) {
    if (network === "" || network === keep) continue;
    const removed = dockerCall(run, ["network", "rm", network]);
    if (!removed.ok) warnings.push(`could not remove the network ${network}: ${removed.error}`);
  }
  return warnings;
}

function retarget(root: string, config: AgroConfig, name: string): void {
  const next = { ...config, name };
  writeAgroConfig(root, next);
  const checkout = configCheckout(next);
  materialize(root, checkout === undefined ? {} : { checkout }, next);
}

function buildsLocally(config: AgroConfig): boolean {
  return configCheckout(config) !== undefined && config.image?.mode === "build";
}

export async function runSandboxRename(opts: SandboxRenameOptions, io: LifecycleIO): Promise<number> {
  const { bin, from, to } = opts;
  const prefix = `${bin} sandbox rename:`;
  const refuse = (message: string): number => {
    io.stderr(`${prefix} ${message}\n`);
    return 1;
  };
  try {
    entryRoot(from);
    assertSandboxName(to, opts.hostname ?? hostname());
  } catch (error) {
    return refuse(messageOf(error));
  }
  if (from === to) return refuse(`the new name is the old name ${from}.`);
  if (runningInsideSandbox()) {
    io.stderr(`${new HostOnlyError(`\`${bin} sandbox rename\``).message}\n`);
    return 1;
  }
  if (process.env.SANDBOX_NAME === from) {
    return refuse(`this shell runs inside ${from}. Run the rename on the host.`);
  }
  const fromRoot = entryRoot(from);
  if (!existsSync(agroConfigPath(fromRoot))) {
    return refuse(`no sandbox entry named ${from}. Run \`${bin} sandbox list\`.`);
  }

  mkdirSync(registryRoot(), { recursive: true });
  const locks: string[] = [];
  try {
    for (const name of [from, to]) {
      const lock = renameLockPath(name);
      if (!takeLock(lock)) {
        return refuse(`a rename of ${name} is in progress. Remove ${lock} only when no rename runs.`);
      }
      locks.push(lock);
    }
    return await renameLocked({ ...opts, run: opts.run ?? spawnRunner }, io, prefix);
  } catch (error) {
    return refuse(messageOf(error));
  } finally {
    for (const lock of locks) rmSync(lock, { force: true });
  }
}

async function renameLocked(
  opts: SandboxRenameOptions & { run: LifecycleRunner },
  io: LifecycleIO,
  prefix: string,
): Promise<number> {
  const { bin, from, to, run } = opts;
  const fromRoot = entryRoot(from);
  const toRoot = entryRoot(to);
  if (existsSync(toRoot)) {
    io.stderr(`${prefix} the registry entry ${toRoot} already uses ${to}. Pick another name.\n`);
    return 1;
  }
  if (containerExists(run, to)) {
    io.stderr(`${prefix} a docker container already uses the name ${to}. Pick another name.\n`);
    return 1;
  }

  const entry = readSandboxEntry(fromRoot, `${bin} sandbox rename`);
  const config = ensureNodeIdentity(fromRoot, entry, composeProjectName(entry));
  const nodeId = config.nodeId as string;
  let moved = false;
  let failure: string | undefined;
  try {
    const removed = runComposeAt(fromRoot, REMOVE_CONTAINERS, run);
    if (removed !== 0) throw new Error(`could not remove the container ${from} (exit ${removed})`);
    for (const warning of removeProjectNetworks(run, from, brainNetwork(nodeId))) {
      io.stderr(`${prefix} warning: ${warning}\n`);
    }
    renameSync(fromRoot, toRoot);
    moved = true;
    retarget(toRoot, config, to);
    const code = await runSandbox(
      { bin, cwd: toRoot, run, ...(buildsLocally(config) ? {} : { noBuild: true }) },
      io,
    );
    if (code !== 0) throw new Error(`could not start ${to} (exit ${code})`);
    if (runningNodeId(run, to) !== nodeId) throw new Error(`${to} does not run with agro.node.id=${nodeId}`);
  } catch (error) {
    failure = messageOf(error);
  }
  if (failure === undefined) {
    io.stdout(`renamed ${from} to ${to}\nnext: ${bin} shell ${to}\n`);
    return 0;
  }

  io.stderr(`${prefix} ${failure}. Restoring ${from}.\n`);
  const problems: string[] = [];
  if (moved) {
    try {
      const code = runComposeAt(toRoot, REMOVE_CONTAINERS, run);
      if (code !== 0) problems.push(`could not remove the container ${to} (exit ${code})`);
    } catch (error) {
      problems.push(`could not remove the container ${to} (${messageOf(error)})`);
    }
    try {
      renameSync(toRoot, fromRoot);
      moved = false;
      retarget(fromRoot, config, from);
    } catch (error) {
      problems.push(`could not restore the entry ${fromRoot} (${messageOf(error)})`);
    }
  }
  if (!moved) {
    try {
      const code = await runSandbox({ bin, cwd: fromRoot, run, noBuild: true }, io);
      if (code !== 0) problems.push(`could not start ${from} (exit ${code})`);
    } catch (error) {
      problems.push(`could not start ${from} (${messageOf(error)})`);
    }
  }
  if (problems.length === 0) {
    io.stderr(`${prefix} restored ${from}. The rename did not happen.\n`);
    return 1;
  }
  const recovery = [
    `docker rm -f ${to}`,
    ...(moved ? [`mv ${toRoot} ${fromRoot}`] : []),
    `${bin} sandbox create ${from} --yes`,
  ];
  io.stderr(
    `${prefix} the restore failed: ${problems.join("; ")}.\n` +
      `${prefix} run these commands on the host to recover ${from}:\n` +
      recovery.map((line) => `  ${line}\n`).join(""),
  );
  return 1;
}
