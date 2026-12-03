import { assertSpawned, messageOf, spawnRunner, type LifecycleRunner } from "../lib/execution/runner.js";
import { setConfigField } from "../lib/env-file.js";
import {
  findAgroConfigField,
  agroConfigFieldPaths,
  agroConfigPath,
  readAgroConfig,
  RECORDED_FIELDS,
} from "../lib/agro-config.js";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { brainHarnessRoot, resolveHandProviderId, retiredHandsNotice } from "../lib/hands/provider.js";
import {
  handProviderError,
  HANDS_PROVIDER_FIELD,
  hostConfigPath,
  isHandProviderId,
  readHostConfig,
  writeHostConfig,
} from "../lib/host-config.js";
import { resolveProjectRoot } from "../lib/project.js";
import * as prompt from "../lib/prompt.js";
import { ensureNodeIdentity, resolveSandboxRoot } from "../lib/registry.js";
import { isSecretKey, type SecretKey } from "../lib/secrets.js";
import { composeProjectName, namedVolumeNames } from "./lifecycle.js";

export interface ConfigIO {
  stdout: (s: string) => void;
  stderr: (s: string) => void;
}

export interface ConfigOptions {
  bin: string;
  cwd?: string;
  sandbox?: string;
  force?: boolean;
  run?: LifecycleRunner;
  env?: NodeJS.ProcessEnv;
  home?: string;
}

const HOME_PATH_FIELD = "storage.homePath";
const NAME_FIELD = "name";

const SECRET_KEY_BY_CONFIG_PATH: Record<string, SecretKey> = {
  "langfuse.publickey": "LANGFUSE_PUBLIC_KEY",
  "langfuse.secretkey": "LANGFUSE_SECRET_KEY",
};

export function secretKeyForConfigPath(key: string): SecretKey | undefined {
  if (isSecretKey(key)) return key;
  const upper = key.toUpperCase();
  if (isSecretKey(upper)) return upper;
  return SECRET_KEY_BY_CONFIG_PATH[key.toLowerCase()];
}

function currentHomePath(root: string): string | undefined {
  return readAgroConfig(agroConfigPath(root)).storage?.homePath;
}

function existingNamedVolume(root: string, run: LifecycleRunner): string | undefined {
  const file = agroConfigPath(root);
  const config = existsSync(file) ? readAgroConfig(file) : undefined;
  for (const volume of namedVolumeNames(root, config)) {
    const result = run("docker", ["volume", "inspect", volume], { stdio: "capture" });
    if (result.error === undefined && result.status === 0) return volume;
  }
  return undefined;
}

function configRoot(opts: ConfigOptions, command: string): string {
  return opts.sandbox === undefined
    ? resolveProjectRoot(opts.cwd)
    : resolveSandboxRoot({ name: opts.sandbox, command });
}

function hostScope(opts: ConfigOptions): { env: NodeJS.ProcessEnv; home: string } {
  return { env: opts.env ?? process.env, home: opts.home ?? homedir() };
}

function reportRetiredHands(root: string, opts: ConfigOptions, io: ConfigIO): void {
  const { env, home } = hostScope(opts);
  const notice = retiredHandsNotice(root, env, home, opts.bin);
  if (notice !== undefined) io.stderr(`${opts.bin} config: ${notice}\n`);
}

function reportHandProvider(opts: ConfigOptions, io: ConfigIO): void {
  const { env, home } = hostScope(opts);
  try {
    io.stderr(`${hostConfigPath(env, home)}: ${HANDS_PROVIDER_FIELD} ${resolveHandProviderId(env, home)}\n`);
  } catch (error) {
    io.stderr(`${opts.bin} config show: ${messageOf(error)}\n`);
  }
}

function setHandProvider(value: string, opts: ConfigOptions, io: ConfigIO): number {
  const { env, home } = hostScope(opts);
  reportRetiredHands(brainHarnessRoot(env, home), opts, io);
  const path = hostConfigPath(env, home);
  try {
    if (!isHandProviderId(value)) throw handProviderError(path);
    const config = readHostConfig(env, home);
    if (config.hands?.provider === value) {
      io.stdout(`${path}: ${HANDS_PROVIDER_FIELD} already ${value}\n`);
      return 0;
    }
    writeHostConfig({ ...config, hands: { ...config.hands, provider: value } }, env, home);
  } catch (error) {
    io.stderr(`${opts.bin} config set: ${messageOf(error)}\n`);
    return 1;
  }
  io.stdout(`${path}: set ${HANDS_PROVIDER_FIELD}=${value}\n`);
  return 0;
}

export function configFieldList(): string {
  return [...agroConfigFieldPaths(), `${HANDS_PROVIDER_FIELD} (host config)`]
    .map((path) => `  ${path}`)
    .join("\n");
}

export async function runConfigShow(opts: ConfigOptions, io: ConfigIO): Promise<number> {
  const root = configRoot(opts, `${opts.bin} config show`);
  const config = readAgroConfig(agroConfigPath(root));
  io.stdout(`${JSON.stringify(config, null, 2)}\n`);
  reportRetiredHands(root, opts, io);
  reportHandProvider(opts, io);
  return 0;
}

export async function runConfigSet(
  key: string,
  value: string,
  opts: ConfigOptions,
  io: ConfigIO,
): Promise<number> {
  const secretKey = secretKeyForConfigPath(key);
  if (secretKey !== undefined) {
    io.stderr(
      `${opts.bin} config set: ${secretKey} is a secret — agro.json is tracked by git.\n` +
        `Set it with \`${opts.bin} secret set ${secretKey}\` instead.\n`,
    );
    return 1;
  }

  if (key === HANDS_PROVIDER_FIELD) return setHandProvider(value, opts, io);

  if (RECORDED_FIELDS.some((field) => field === key)) {
    io.stderr(`${opts.bin} config set: ${key} is recorded by agro and cannot be set\n`);
    return 1;
  }

  if (!findAgroConfigField(key)) {
    io.stderr(`${opts.bin} config set: unknown field "${key}"\n\nFields:\n${configFieldList()}\n`);
    return 1;
  }

  const root = configRoot(opts, `${opts.bin} config set`);
  reportRetiredHands(root, opts, io);

  if (key === HOME_PATH_FIELD && opts.force !== true && currentHomePath(root) !== value) {
    const volume = existingNamedVolume(root, opts.run ?? spawnRunner);
    if (volume !== undefined) {
      io.stderr(
        `${opts.bin} config set: ${HOME_PATH_FIELD} refused — the named volume ${volume} already exists.\n` +
          `The next start would mount ${value} at /home/sandbox instead, and every file already ` +
          `in ${volume} would be orphaned there, invisible to the sandbox.\n` +
          "Pass --force to change it anyway.\n",
      );
      return 1;
    }
  }

  let outcome: string;
  try {
    if (key === NAME_FIELD && opts.sandbox !== undefined) {
      const current = readAgroConfig(agroConfigPath(root));
      ensureNodeIdentity(root, current, composeProjectName(current));
    }
    outcome = setConfigField(root, key, value);
  } catch (error) {
    io.stderr(`${opts.bin} config set: ${messageOf(error)}\n`);
    return 1;
  }

  io.stdout(
    outcome === "already-set"
      ? `agro.json: ${key} already ${value}\n`
      : `agro.json: set ${key}=${value} (${outcome})\n`,
  );
  return 0;
}

export interface RepoIO extends ConfigIO {
  ask?: (q: string) => Promise<string>;
  isTTY?: boolean;
}

export type RepoOptions = ConfigOptions;

interface PlannedCommand {
  cmd: string;
  args: string[];
}

const UPSTREAM_REMOTE = "agro";

function repoUrl(owner: string, name: string): string {
  return `git@github.com:${owner}/${name}.git`;
}

function shellLine(step: PlannedCommand): string {
  return `${step.cmd} ${step.args.join(" ")}`;
}

function manualSteps(owner: string, name: string, visibility: string): PlannedCommand[] {
  return [
    { cmd: "gh", args: ["repo", "create", `${owner}/${name}`, `--${visibility}`] },
    { cmd: "git", args: ["remote", "rename", "origin", UPSTREAM_REMOTE] },
    { cmd: "git", args: ["remote", "add", "origin", repoUrl(owner, name)] },
    { cmd: "git", args: ["push", "-u", "origin", "HEAD"] },
  ];
}

function printManual(io: RepoIO, steps: PlannedCommand[], lead: string): void {
  io.stdout(`\n${lead}\n\n`);
  for (const step of steps) io.stdout(`    ${shellLine(step)}\n`);
  io.stdout("\n");
}

function validateSegment(kind: string, value: string): string | undefined {
  if (value === "") return `${kind} is required`;
  if (value.startsWith("-")) return `invalid ${kind} "${value}" (must not start with "-")`;
  if (!/^[A-Za-z0-9._-]+$/.test(value)) {
    return `invalid ${kind} "${value}" (use letters, digits, ".", "_" or "-")`;
  }
  return undefined;
}

async function askOn(io: RepoIO, question: string): Promise<string> {
  const askFn = io.ask ?? prompt.ask;
  return (await askFn(question)).trim();
}

async function confirmOn(io: RepoIO, question: string, defaultYes: boolean): Promise<boolean> {
  const answer = (await askOn(io, `${question} ${defaultYes ? "[Y/n]" : "[y/N]"}`)).toLowerCase();
  if (answer === "") return defaultYes;
  return /^y/.test(answer);
}

async function askVisibility(io: RepoIO): Promise<string> {
  io.stdout("  Repository visibility\n    1) private (recommended)\n    2) public\n");
  for (;;) {
    const answer = await askOn(io, "Choose [1-2] (default 1):");
    if (answer === "" || answer === "1") return "private";
    if (answer === "2") return "public";
    io.stderr("  Invalid choice. Pick 1 or 2.\n");
  }
}

export async function runConfigRepo(opts: RepoOptions, io: RepoIO): Promise<number> {
  const run = opts.run ?? spawnRunner;
  const isTTY = io.isTTY ?? process.stdin.isTTY === true;

  if (!isTTY) {
    io.stderr(
      `${opts.bin} config repo: creating a repo on your GitHub account needs an interactive terminal; ` +
        "re-run it from a TTY.\n",
    );
    return 1;
  }

  io.stdout(`\n${prompt.bold("Version this harness in your own repo")}\n`);
  io.stdout(
    "  Creates a repo on your GitHub account, keeps the upstream you cloned from\n" +
      `  as the "${UPSTREAM_REMOTE}" remote, and pushes this branch to yours.\n`,
  );

  if (!(await confirmOn(io, "Version this harness in your own repo?", false))) {
    printManual(
      io,
      manualSteps("<your-user>", "<repo>", "private"),
      "Skipped — nothing was created and no remote was touched. To do it later, run " +
        `\`${opts.bin} config repo\`, or by hand:`,
    );
    return 0;
  }

  const owner = await askOn(io, "GitHub owner (user or org):");
  const ownerError = validateSegment("GitHub owner", owner);
  if (ownerError) {
    io.stderr(`${opts.bin} config repo: ${ownerError}\n`);
    return 1;
  }

  const name = await askOn(io, "Repository name [agro]:");
  const repoName = name === "" ? "agro" : name;
  const nameError = validateSegment("repository name", repoName);
  if (nameError) {
    io.stderr(`${opts.bin} config repo: ${nameError}\n`);
    return 1;
  }

  const visibility = await askVisibility(io);
  const url = repoUrl(owner, repoName);
  const manual = manualSteps(owner, repoName, visibility);

  let root: string;
  try {
    root = resolveProjectRoot(opts.cwd);
  } catch (error) {
    io.stderr(`${opts.bin} config repo: ${messageOf(error)}\n`);
    printManual(io, manual, "Nothing was changed. Finish this by hand from your checkout:");
    return 1;
  }
  const capture = { stdio: "capture", cwd: root } as const;

  const auth = run("gh", ["auth", "status"], capture);
  if (auth.error?.code === "ENOENT") {
    printManual(io, manual, "gh is not on PATH — finish this by hand:");
    return 0;
  }
  assertSpawned(auth, "gh auth status");
  if (auth.status !== 0) {
    printManual(
      io,
      manual,
      "gh is not authenticated (`gh auth login`) — finish this by hand once it is:",
    );
    return 0;
  }

  const remotesResult = run("git", ["remote"], capture);
  assertSpawned(remotesResult, "git remote");
  if (remotesResult.status !== 0) {
    printManual(io, manual, "`git remote` failed — is this a git repo? Finish this by hand:");
    return 0;
  }
  const remotes = (remotesResult.stdout ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

  let originUrl = "";
  if (remotes.includes("origin")) {
    const shown = run("git", ["remote", "get-url", "origin"], capture);
    assertSpawned(shown, "git remote get-url origin");
    originUrl = (shown.stdout ?? "").trim();
  }

  const originIsTarget = originUrl !== "" && sameRemote(originUrl, owner, repoName);
  if (!originIsTarget && remotes.includes("origin") && remotes.includes(UPSTREAM_REMOTE)) {
    io.stderr(
      `${opts.bin} config repo: origin already points at ${originUrl} and a "${UPSTREAM_REMOTE}" remote ` +
        `already exists — nothing was changed. Sort the remotes out by hand:\n`,
    );
    printManual(io, manual.slice(2), "Remaining steps:");
    return 1;
  }

  const steps: PlannedCommand[] = [];
  const exists = run("gh", ["repo", "view", `${owner}/${repoName}`], capture);
  assertSpawned(exists, "gh repo view");
  if (exists.status === 0) {
    io.stdout(`  ${owner}/${repoName} already exists — skipping creation.\n`);
  } else {
    steps.push(manual[0]);
  }

  if (originIsTarget) {
    io.stdout("  origin already points at your repo — leaving the remotes alone.\n");
  } else {
    if (remotes.includes("origin")) steps.push(manual[1]);
    steps.push(manual[2]);
  }
  steps.push(manual[3]);

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    io.stdout(`  $ ${shellLine(step)}\n`);
    const result = run(step.cmd, step.args, { stdio: "inherit", cwd: root });
    if (result.error || result.status !== 0) {
      const detail = result.error?.message ?? `exit ${result.status}`;
      io.stderr(`${opts.bin} config repo: ${shellLine(step)} failed (${detail}) — stopping here.\n`);
      const remaining = steps.slice(i + 1);
      if (remaining.length > 0) {
        printManual(io, remaining, "Not run. Finish by hand once the failure is fixed:");
      }
      return 1;
    }
  }

  io.stdout(
    `\n  Done — origin is ${url}` +
      `${remotes.includes("origin") && !originIsTarget ? `, upstream kept as "${UPSTREAM_REMOTE}"` : ""}.\n`,
  );
  return 0;
}

function sameRemote(url: string, owner: string, name: string): boolean {
  const normalized = url.replace(/\.git$/, "").toLowerCase();
  const slug = `${owner}/${name}`.toLowerCase();
  return normalized.endsWith(`:${slug}`) || normalized.endsWith(`/${slug}`);
}
