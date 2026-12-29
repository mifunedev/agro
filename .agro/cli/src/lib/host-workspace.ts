import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { NAMES, REGISTRY_SUBDIR } from "./layout.js";
import { spawnRunner, type LifecycleRunner, type RunResult } from "./execution/runner.js";
import { isNodeHome, nodeHomeMarker, workspacesRoot } from "./host-config.js";
import { SANDBOX_NAME_PATTERN } from "./registry.js";
import { isDirectory } from "./project.js";

export const AGRO_REPO_URL = "https://github.com/mifunedev/agro.git";

const IGNORABLE_ENTRIES: readonly string[] = [
  REGISTRY_SUBDIR,
  "escalate",
  NAMES.configFile,
];

export type HostWorkspaceAction = "reused" | "cloned";

const STATE_HOME_DIRS: readonly string[] = [NAMES.userStateDir];

function stateHomes(home: string): string[] {
  return STATE_HOME_DIRS.map((name) => join(home, name));
}

export function stateHomeRootRefusal(
  bin: string,
  root: string,
  home: string,
  verb = "harness",
): string | undefined {
  const target = resolve(root);
  const enclosing = stateHomes(home).find((state) => target === state);
  if (enclosing === undefined) return undefined;
  return (
    `${bin} ${verb}: the ${verb} root ${target} is the state home ${enclosing} itself.\n` +
    `A workspace there collides with AGRO state and blocks every command run from ${home}.\n` +
    `Move it out — for example \`mv ${enclosing} ${join(home, "agro")}\` — then re-run this command.\n`
  );
}

export interface HostWorkspaceResult {
  root: string;
  action: HostWorkspaceAction;
}

function nodeHomeRefusal(root: string): string {
  return `${root} belongs to the home of a docker node — choose another name or path`;
}

function isIgnorableEntry(name: string): boolean {
  return name.startsWith(".") || IGNORABLE_ENTRIES.includes(name);
}

function assertCloned(result: RunResult, root: string): void {
  const status = result.error ? (result.error.code ?? "spawn failed") : result.status;
  if (result.error || result.status !== 0) {
    throw new Error(`could not clone ${AGRO_REPO_URL} into ${root} (exit status ${String(status)})`);
  }
}

function cloneInto(target: string, run: LifecycleRunner, root: string, ref: string | undefined): void {
  const branch = ref !== undefined ? ["--branch", ref] : [];
  assertCloned(run("git", ["clone", ...branch, AGRO_REPO_URL, target], { stdio: "inherit" }), root);
}

function cloneThroughStaging(root: string, run: LifecycleRunner, ref: string | undefined): void {
  const staging = mkdtempSync(join(dirname(root), "agro-clone-"));
  try {
    const checkout = join(staging, "agro");
    cloneInto(checkout, run, root, ref);
    for (const name of readdirSync(checkout)) {
      const destination = join(root, name);
      if (existsSync(destination)) {
        throw new Error(`could not move ${name} into ${root} — the path already exists`);
      }
      renameSync(join(checkout, name), destination);
    }
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

export function ensureHostWorkspace(
  path: string,
  run: LifecycleRunner = spawnRunner,
  ref?: string,
): HostWorkspaceResult {
  const root = resolve(path);

  if (isNodeHome(root)) throw new Error(nodeHomeRefusal(root));
  if (existsSync(join(root, ".git"))) return { root, action: "reused" };

  const stats = statSync(root, { throwIfNoEntry: false });
  if (stats === undefined) {
    rmSync(nodeHomeMarker(root), { force: true });
    mkdirSync(dirname(root), { recursive: true });
    cloneInto(root, run, root, ref);
    return { root, action: "cloned" };
  }

  if (!stats.isDirectory()) {
    throw new Error(`${root} exists and is not a directory — choose another harness root`);
  }

  const blocking = readdirSync(root).filter((name) => !isIgnorableEntry(name));
  if (blocking.length > 0) {
    throw new Error(
      `${root} holds files but no git checkout (${blocking.sort().join(", ")}) — choose an empty directory or an existing AGRO checkout`,
    );
  }

  cloneThroughStaging(root, run, ref);
  return { root, action: "cloned" };
}

export function listHostWorkspaces(env: NodeJS.ProcessEnv, home: string): string[] {
  const root = workspacesRoot(env, home);
  if (!isDirectory(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => SANDBOX_NAME_PATTERN.test(name))
    .filter((name) => !isNodeHome(join(root, name)) && existsSync(join(root, name, ".git")))
    .sort();
}

export type WorkspaceResolution =
  | { ok: true; root: string }
  | { ok: false; refusal: string };

export function resolveExistingWorkspace(
  bin: string,
  path: string,
  env: NodeJS.ProcessEnv,
  home: string,
): WorkspaceResolution {
  const root = resolve(path);
  const nodeHome = isNodeHome(root);
  if (!nodeHome && existsSync(join(root, ".git"))) return { ok: true, root };

  const existing = listHostWorkspaces(env, home);
  const inventory =
    existing.length === 0
      ? "No host workspace exists yet.\n"
      : `Workspaces that exist: ${existing.join(", ")}\n`;
  return {
    ok: false,
    refusal:
      `${bin} harness: ${nodeHome ? nodeHomeRefusal(root) : `no AGRO workspace at ${root}.`}\n` +
      inventory +
      `Create one with \`${bin} workspace create <name>\`, then re-run this command.\n` +
      `Choose another root with \`--workspace <name>\` or \`--path <dir>\`.\n`,
  };
}
