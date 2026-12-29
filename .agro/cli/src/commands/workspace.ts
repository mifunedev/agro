import { existsSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { messageOf, spawnRunner, type LifecycleRunner, type RunResult } from "../lib/execution/runner.js";
import { INSTALL_SET, recordInstallArgv } from "../lib/install-set.js";
import { homeOf, writeTable } from "../lib/execution/status.js";
import {
  DEFAULT_WORKSPACE_NAME,
  readHostConfig,
  workspaceRoot,
  workspacesRoot,
} from "../lib/host-config.js";
import {
  AGRO_REPO_URL,
  ensureHostWorkspace,
  listHostWorkspaces,
  stateHomeRootRefusal,
} from "../lib/host-workspace.js";

export interface WorkspaceIO {
  stdout: (s: string) => void;
  stderr: (s: string) => void;
}

export interface WorkspaceOptions {
  bin: string;
  run?: LifecycleRunner;
  json?: boolean;
  env?: NodeJS.ProcessEnv;
  path?: string;
  ref?: string;
  homedir?: () => string;
}

interface WorkspaceRow {
  name: string;
  root: string;
  default: boolean;
}

function recordedRoot(env: NodeJS.ProcessEnv, home: string): string | undefined {
  const configured = readHostConfig(env, home).harnessRoot;
  return typeof configured === "string" && configured !== "" ? resolve(configured) : undefined;
}

function failureOf(result: RunResult, step: string): string {
  const detail = (result.stderr ?? "").trim();
  if (detail !== "") return detail;
  return result.error === undefined ? `${step} exited ${result.status ?? "without a status"}` : messageOf(result.error);
}

function recordWorkspace(root: string, home: string, run: LifecycleRunner): string | undefined {
  const file = join(home, INSTALL_SET);
  if (!existsSync(file)) return undefined;
  const head = run("git", ["-C", root, "rev-parse", "HEAD"], { stdio: "capture" });
  const commit = (head.stdout ?? "").trim();
  if (head.status !== 0 || head.error !== undefined || commit === "") return failureOf(head, "git rev-parse HEAD");
  const [cmd, ...args] = recordInstallArgv(file, "workspaces", root, commit);
  const recorded = run(cmd, args, { stdio: "capture" });
  return recorded.status === 0 && recorded.error === undefined ? undefined : failureOf(recorded, "the install set record");
}

function renderTable(rows: WorkspaceRow[], io: WorkspaceIO): void {
  writeTable(
    io.stdout,
    ["WORKSPACE", "DEFAULT", "PATH"],
    rows.map((row) => [row.name, row.default ? "yes" : "no", row.root]),
  );
}

export async function runWorkspaceCreate(
  name: string | undefined,
  opts: WorkspaceOptions,
  io: WorkspaceIO,
): Promise<number> {
  const bin = opts.bin;
  const env = opts.env ?? process.env;
  const home = homeOf(opts);
  const run = opts.run ?? spawnRunner;

  if (opts.path !== undefined && name !== undefined) {
    io.stderr(
      `${bin} workspace: --path names a directory and <name> names a registry entry — pass one, not both\n`,
    );
    return 1;
  }

  let root: string;
  const chosen = name ?? DEFAULT_WORKSPACE_NAME;
  try {
    root = opts.path !== undefined ? resolve(opts.path) : workspaceRoot(chosen, env, home);
  } catch (err) {
    io.stderr(`${bin} workspace: ${messageOf(err)}\n`);
    return 1;
  }

  const nested = stateHomeRootRefusal(bin, root, home, "workspace");
  if (nested !== undefined) {
    io.stderr(nested);
    return 1;
  }

  let action: string;
  let cloning = false;
  const preexisting = existsSync(root);
  const announce = () => {
    cloning = true;
    const at = opts.ref !== undefined ? ` at ${opts.ref}` : "";
    if (!opts.json) io.stdout(`cloning ${AGRO_REPO_URL}${at} into ${root}…\n`);
  };
  try {
    const created = ensureHostWorkspace(root, env, home, run, opts.ref, announce);
    root = created.root;
    action = created.action;
  } catch (err) {
    if (opts.ref !== undefined && cloning) {
      if (!preexisting) rmSync(root, { recursive: true, force: true });
      io.stderr(
        `${bin} workspace: could not clone ref "${opts.ref}" — the ref does not exist in ${AGRO_REPO_URL} or the clone failed (${messageOf(err)})\n`,
      );
      return 1;
    }
    io.stderr(`${bin} workspace: ${messageOf(err)}\n`);
    return 1;
  }

  const recorded = recordWorkspace(root, home, run);
  if (recorded !== undefined) {
    io.stderr(`${bin} workspace: the workspace is ready, but recording it in ${join(home, INSTALL_SET)} failed: ${recorded}\n`);
    return 1;
  }

  if (opts.json) {
    io.stdout(`${JSON.stringify({ name: opts.path !== undefined ? null : chosen, root, action }, null, 2)}\n`);
    return 0;
  }

  io.stdout(
    action === "cloned"
      ? `host workspace cloned into ${root}\n`
      : `host workspace reused at ${root}\n`,
  );
  const selector = opts.path !== undefined ? `--path ${root}` : `--workspace ${chosen}`;
  io.stdout(`Install a harness into it: ${bin} harness install <harness> ${selector}\n`);
  return 0;
}

export async function runWorkspaceList(
  opts: WorkspaceOptions,
  io: WorkspaceIO,
): Promise<number> {
  const bin = opts.bin;
  const env = opts.env ?? process.env;
  const home = homeOf(opts);

  let rows: WorkspaceRow[];
  try {
    const recorded = recordedRoot(env, home);
    const registry = workspacesRoot(env, home);
    rows = listHostWorkspaces(env, home).map((name) => {
      const root = join(registry, name);
      return { name, root, default: recorded === root };
    });
  } catch (err) {
    io.stderr(`${bin} workspace: ${messageOf(err)}\n`);
    return 1;
  }

  if (opts.json) {
    io.stdout(`${JSON.stringify(rows, null, 2)}\n`);
    return 0;
  }

  if (rows.length === 0) {
    io.stdout(
      `No host workspace exists. Create one with \`${bin} workspace create <name>\`.\n`,
    );
    return 0;
  }

  renderTable(rows, io);
  return 0;
}
