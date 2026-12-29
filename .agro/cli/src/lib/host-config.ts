import { messageOf } from "./execution/runner.js";
import {
  accessSync,
  constants,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { HARNESS_ALIASES } from "./harnesses/catalog.js";
import { resolveControlDir, resolveUserStateHome } from "./layout.js";
import { SANDBOX_NAME_PATTERN } from "./registry.js";

const HOST_CONFIG_MODE = 0o644;

export const HOST_CONFIG_FILE = "config.json";

export const WORKSPACES_SUBDIR = "workspaces";

const NODES_SUBDIR = "nodes";

const MAX_LINKS = 40;

export const DEFAULT_WORKSPACE_NAME = "harness";

export const HAND_PROVIDER_IDS = ["console", "exedev", "docker"] as const;

export type HandProviderId = (typeof HAND_PROVIDER_IDS)[number];

export const HANDS_PROVIDER_FIELD = "hands.provider";

export interface HostHandsSettings {
  provider?: HandProviderId;
}

export interface HostHarnessReceipt {
  prefix: string;
  binary: string;
  binPath: string;
  installedAt: string;
  workspaceRoot?: string;
}

export interface HostRootToolReceipt {
  scope: "root";
  binary: string;
  installedAt: string;
}

export type HostToolReceipt = Omit<HostHarnessReceipt, "workspaceRoot"> | HostRootToolReceipt;

export function isRootToolReceipt(receipt: HostToolReceipt): receipt is HostRootToolReceipt {
  return (receipt as Partial<HostRootToolReceipt>).scope === "root";
}

export interface HostConfig {
  version: 1;
  harnessRoot?: string;
  hostHarnesses?: Record<string, HostHarnessReceipt>;
  hostTools?: Record<string, HostToolReceipt>;
  hands?: HostHandsSettings;
  [key: string]: unknown;
}

export function hostStateHome(env: NodeJS.ProcessEnv, home: string): string {
  return resolveUserStateHome(env, home);
}

export function hostConfigPath(env: NodeJS.ProcessEnv, home: string): string {
  return join(hostStateHome(env, home), HOST_CONFIG_FILE);
}

export function assertWorkspaceName(name: string): void {
  if (!SANDBOX_NAME_PATTERN.test(name)) {
    throw new Error(
      `invalid workspace name "${name}" — use lowercase letters, digits and dashes, starting with a letter or digit`,
    );
  }
}

export function workspacesRoot(env: NodeJS.ProcessEnv, home: string): string {
  return join(hostStateHome(env, home), WORKSPACES_SUBDIR);
}

export function workspaceRoot(name: string, env: NodeJS.ProcessEnv, home: string): string {
  assertWorkspaceName(name);
  return join(workspacesRoot(env, home), name);
}

export interface HostPath {
  folder: boolean;
  empty: boolean;
  realPath: string;
}

export function readHostPath(path: string): HostPath | undefined {
  const found = statSync(path, { throwIfNoEntry: false });
  if (found === undefined) return undefined;
  const folder = found.isDirectory();
  return { folder, empty: folder && isEmptyFolder(path), realPath: realpathSync(path) };
}

function isEmptyFolder(path: string): boolean {
  try {
    return readdirSync(path).length === 0;
  } catch {
    return false;
  }
}

export function isReadableFolder(path: string): boolean {
  try {
    accessSync(path, constants.R_OK | constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export function nodesRoot(env: NodeJS.ProcessEnv, home: string): string {
  return join(hostStateHome(env, home), NODES_SUBDIR);
}

export function nodeHomePath(name: string, env: NodeJS.ProcessEnv, home: string): string {
  assertWorkspaceName(name);
  return join(nodesRoot(env, home), name);
}

export function isInNodesTree(path: string, env: NodeJS.ProcessEnv, home: string): boolean {
  const roots = lexicalAndReal(nodesRoot(env, home));
  return lexicalAndReal(path).some((found) => roots.some((root) => found === root || found.startsWith(`${root}/`)));
}

export function nodesTreeRefusal(path: string, env: NodeJS.ProcessEnv, home: string): string {
  return `${path} is in ${nodesRoot(env, home)}, which holds the homes of docker nodes, and a node can write there — use a path outside it`;
}

export function rootRefusal(root: string, env: NodeJS.ProcessEnv, home: string): string | undefined {
  const inside = [root, resolveControlDir(root)].find((path) => isInNodesTree(path, env, home));
  return inside === undefined ? undefined : nodesTreeRefusal(inside, env, home);
}

export function assertTrustedRoot(root: string, env: NodeJS.ProcessEnv, home: string): void {
  const refusal = rootRefusal(root, env, home);
  if (refusal !== undefined) throw new Error(refusal);
}

function lexicalAndReal(path: string): string[] {
  const lexical = resolve(path);
  return [lexical, realPathOfNearest(lexical, { left: MAX_LINKS })];
}

function realPathOfNearest(path: string, links: { left: number }): string {
  if (existsSync(path)) return realpathSync.native(path);
  const found = join(realPathOfNearest(dirname(path), links), basename(path));
  const target = linkTarget(found);
  if (target === undefined || links.left === 0) return found;
  links.left -= 1;
  return realPathOfNearest(isAbsolute(target) ? target : `${dirname(found)}/${target}`, links);
}

function linkTarget(path: string): string | undefined {
  try {
    return readlinkSync(path);
  } catch {
    return undefined;
  }
}

export function defaultHarnessRoot(env: NodeJS.ProcessEnv, home: string): string {
  return join(workspacesRoot(env, home), DEFAULT_WORKSPACE_NAME);
}

export function validateHostConfig(value: unknown): HostConfig {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${HOST_CONFIG_FILE}: must contain a JSON object`);
  }
  const record = value as Record<string, unknown>;

  if (record.version !== undefined && record.version !== 1) {
    throw fieldError("version", "must be 1");
  }

  const harnessRoot = record.harnessRoot;
  if (harnessRoot !== undefined) {
    if (typeof harnessRoot !== "string" || harnessRoot === "") {
      throw fieldError("harnessRoot", "must be a non-empty string");
    }
    if (!isAbsolute(harnessRoot)) {
      throw fieldError("harnessRoot", "must be an absolute path");
    }
  }

  const hostHarnesses = record.hostHarnesses;
  if (hostHarnesses !== undefined) validateReceipts(hostHarnesses, "hostHarnesses", "harness");

  const hostTools = record.hostTools;
  if (hostTools !== undefined) validateReceipts(hostTools, "hostTools", "tool", true);

  const hands = record.hands;
  if (hands !== undefined) {
    if (!hands || typeof hands !== "object" || Array.isArray(hands)) {
      throw fieldError("hands", "must be a JSON object");
    }
    const provider = (hands as Record<string, unknown>).provider;
    if (provider !== undefined && !isHandProviderId(provider)) throw handProviderError();
  }

  return { ...(record as HostConfig), version: 1 };
}

export function isHandProviderId(value: unknown): value is HandProviderId {
  return (HAND_PROVIDER_IDS as readonly unknown[]).includes(value);
}

export function handProviderError(path = HOST_CONFIG_FILE): Error {
  return new Error(`${path}: ${HANDS_PROVIDER_FIELD} must be one of ${HAND_PROVIDER_IDS.join(", ")}`);
}

function absoluteField(value: unknown, path: string): string {
  if (typeof value !== "string" || value === "") {
    throw fieldError(path, "must be a non-empty string");
  }
  if (!isAbsolute(value)) throw fieldError(path, "must be an absolute path");
  return value;
}

function validateReceipts(value: unknown, field: string, noun: string, allowRootScope = false): void {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw fieldError(field, `must be a JSON object keyed by ${noun} id`);
  }
  for (const [id, receipt] of Object.entries(value as Record<string, unknown>)) {
    if (id === "") throw fieldError(field, `must use a non-empty ${noun} id as each key`);
    const at = `${field}.${id}`;
    if (!receipt || typeof receipt !== "object" || Array.isArray(receipt)) {
      throw fieldError(at, "must be a JSON object");
    }
    const entry = receipt as Record<string, unknown>;
    if (allowRootScope && entry.scope !== undefined) {
      if (entry.scope !== "root") throw fieldError(`${at}.scope`, 'must be "root" when present');
      for (const key of ["prefix", "binPath"]) {
        if (entry[key] !== undefined) throw fieldError(`${at}.${key}`, 'must be absent when scope is "root"');
      }
    } else {
      absoluteField(entry.prefix, `${at}.prefix`);
      absoluteField(entry.binPath, `${at}.binPath`);
    }
    if (typeof entry.binary !== "string" || entry.binary === "") {
      throw fieldError(`${at}.binary`, "must be a non-empty string");
    }
    if (typeof entry.installedAt !== "string" || entry.installedAt === "") {
      throw fieldError(`${at}.installedAt`, "must be a non-empty string");
    }
    if (entry.workspaceRoot !== undefined) {
      absoluteField(entry.workspaceRoot, `${at}.workspaceRoot`);
    }
  }
}

export function readHostConfig(env: NodeJS.ProcessEnv, home: string): HostConfig {
  const path = hostConfigPath(env, home);
  if (!existsSync(path)) return { version: 1 };

  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch (error) {
    const detail = messageOf(error);
    throw new Error(`could not read ${path}: ${detail}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new Error(`${basename(path)} is not valid JSON: ${path}`);
  }
  return withCanonicalHarnessIds(validateHostConfig(parsed));
}

function withCanonicalHarnessIds(config: HostConfig): HostConfig {
  if (config.hostHarnesses === undefined) return config;
  const harnesses = { ...config.hostHarnesses };
  for (const [alias, { canonical }] of Object.entries(HARNESS_ALIASES)) {
    if (!Object.hasOwn(harnesses, alias)) continue;
    harnesses[canonical] ??= harnesses[alias];
    delete harnesses[alias];
  }
  return { ...config, hostHarnesses: harnesses };
}

export function writeHostConfig(config: HostConfig, env: NodeJS.ProcessEnv, home: string): void {
  const path = hostConfigPath(env, home);
  const validated = validateHostConfig({ ...config, version: 1 });
  const body = `${JSON.stringify(validated, null, 2)}\n`;
  const tmp = `${path}.tmp.${process.pid}`;
  mkdirSync(dirname(path), { recursive: true });
  try {
    writeFileSync(tmp, body, { mode: HOST_CONFIG_MODE, encoding: "utf8" });
    renameSync(tmp, path);
  } catch (error) {
    try {
      unlinkSync(tmp);
    } catch {
      /* the temp file never landed */
    }
    throw error;
  }
}

export function resolveHarnessRoot(
  explicit: string | undefined,
  env: NodeJS.ProcessEnv,
  home: string,
): string {
  const root = resolve(explicit || readHostConfig(env, home).harnessRoot || defaultHarnessRoot(env, home));
  assertTrustedRoot(root, env, home);
  return root;
}

export function recordHarnessRoot(root: string, env: NodeJS.ProcessEnv, home: string): void {
  const config = readHostConfig(env, home);
  const recorded = config.harnessRoot;
  if (typeof recorded === "string" && recorded !== "" && resolve(recorded) === root) return;
  writeHostConfig({ ...config, harnessRoot: root }, env, home);
}

function fieldError(path: string, requirement: string): Error {
  return new Error(`${HOST_CONFIG_FILE}: ${path} ${requirement}`);
}
