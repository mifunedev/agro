import { spawnSync } from "node:child_process";
import {
  accessSync,
  chmodSync,
  constants,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { messageOf } from "../lib/execution/runner.js";
import { isHostFolder } from "../lib/hands/provider.js";
import { IMAGE_ROOT, toPosix } from "../lib/install-kind.js";
import {
  BIN_LINK,
  BIN_TARGET,
  CLI_DIR,
  CLI_PACKAGE,
  CURRENT_LINK,
  GUARD_BIN_LINK,
  GUARD_BIN_TARGET,
  INSTALL_SET,
  isCliVersion,
  parseInstallSet,
  SAFETY_NET_VERSION,
  serializeInstallSet,
  STAGED_GUARD_BIN,
  STAGED_GUARD_MANIFEST,
  stagedDir,
  type InstallSet,
} from "../lib/install-set.js";
import { agroEnvValue } from "../lib/layout.js";
import { AGRO_PRODUCT } from "../lib/product.js";

export type RunResult = { status: number | null; stdout: string; stderr: string };
export type SelfUpgradeIO = { stdout: (s: string) => void; stderr: (s: string) => void };

export interface SelfUpgradeDeps {
  env: NodeJS.ProcessEnv;
  currentVersion: string;
  home: string;
  contractFile: string;
  imageRoot: string;
  fetch(url: string): Promise<Buffer>;
  npm(args: string[], cwd?: string): RunResult;
  runNode(file: string, args: string[]): RunResult;
}

export interface SelfUpgradeOptions {
  dryRun: boolean;
  argv1: string | undefined;
  version?: string;
  rollback?: boolean;
}

export const DEFAULT_ARTIFACT_URL = "https://github.com/mifunedev/agro/releases/latest/download/agro.js";
export const PROBE_TIMEOUT_MS = 30_000;
export const NODE_CONTRACT_FILE = "/etc/mifunetu-contract";
export const ROLLBACK_FLOOR = "0.50.0";
export const INSTALL_MAPS_SINCE = "0.51.0";

const CONTRACT = /^[1-9][0-9]*$/;
const RELEASE = /^[0-9]+\.[0-9]+\.[0-9]+$/;
const PROVENANCE = /^https:\/\/slsa\.dev\/provenance\//;

const PREFIX = `${AGRO_PRODUCT.bin} update`;
const ABSOLUTE_NODE_SHEBANG = /^#!\/\S*\/node$/;
const SEMVER = /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const PERMISSION_DENIED = /EACCES|permission denied/i;

function npmPrefixOf(posixTarget: string): string | undefined {
  if (!posixTarget.includes(`/node_modules/${AGRO_PRODUCT.packageName}/`)) return undefined;
  const lib = posixTarget.indexOf("/lib/node_modules/");
  return posixTarget.slice(0, lib !== -1 ? lib : posixTarget.indexOf("/node_modules/"));
}

function compareCore(a: string, b: string): number {
  const core = (v: string) => v.replace(/^v/, "").split(/[-+]/)[0].split(".").map(Number);
  const [x, y] = [core(a), core(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

function withPinnedShebang(current: Buffer, artifact: Buffer): Buffer {
  const currentLine = current.subarray(0, Math.max(current.indexOf(0x0a), 0)).toString("utf8");
  const artifactEnd = artifact.indexOf(0x0a);
  if (!ABSOLUTE_NODE_SHEBANG.test(currentLine) || artifactEnd < 0) return artifact;
  return Buffer.concat([Buffer.from(currentLine), artifact.subarray(artifactEnd)]);
}

function refuse(target: string, io: SelfUpgradeIO, cause?: string): number {
  const why = cause === undefined ? "" : ` (${cause})`;
  io.stderr(`${PREFIX}: cannot upgrade ${target}${why}; upgrade it with the mechanism that installed it\n`);
  return 1;
}

function upgradeNpm(target: string, prefix: string, opts: SelfUpgradeOptions, deps: SelfUpgradeDeps, io: SelfUpgradeIO): number {
  const { dryRun } = opts;
  const global = deps.npm(["prefix", "-g"]);
  if (global.status !== 0) throw new Error(`npm prefix -g failed (exit ${global.status}) ${global.stderr.trim()}`);
  const globalPrefix = global.stdout.trim();
  if (toPosix(realpathSync(prefix)) !== toPosix(realpathSync(globalPrefix))) {
    io.stderr(`${PREFIX}: cannot upgrade ${target}; its prefix ${prefix} is not the global npm prefix ${globalPrefix}\n`);
    return 1;
  }
  const args = ["i", "-g", `${AGRO_PRODUCT.packageName}@${opts.version ?? "latest"}`];
  if (dryRun) {
    io.stdout(`${PREFIX}: [dry-run] would run npm ${args.join(" ")}\n`);
    return 0;
  }
  const result = deps.npm(args);
  if (result.status !== 0) {
    const hint = PERMISSION_DENIED.test(result.stderr) ? `; re-run as the user who owns ${prefix}` : "";
    io.stderr(`${PREFIX}: npm ${args.join(" ")} failed (exit ${result.status})${hint}\n${result.stderr}`);
    return 1;
  }
  const probe = deps.runNode(target, ["--version"]);
  if (probe.status !== 0) throw new Error(`npm succeeded but ${target} --version exited ${probe.status} ${probe.stderr.trim()}`);
  const version = probe.stdout.trim();
  io.stdout(`${PREFIX}: ${version === deps.currentVersion ? "already at" : "upgraded to"} ${version}\n`);
  return 0;
}

async function replaceStandalone(target: string, url: string, deps: SelfUpgradeDeps, io: SelfUpgradeIO): Promise<number> {
  let artifact: Buffer;
  try {
    artifact = await deps.fetch(url);
  } catch (err) {
    throw new Error(`download failed: ${url}: ${messageOf(err)}`);
  }
  if (artifact.subarray(0, 2).toString("utf8") !== "#!") throw new Error(`invalid artifact from ${url}: no #! shebang`);
  const tmp = join(dirname(target), `.agro-update-${process.pid}`);
  try {
    writeFileSync(tmp, withPinnedShebang(readFileSync(target), artifact));
    chmodSync(tmp, 0o755);
    const probe = deps.runNode(tmp, ["--version"]);
    if (probe.status !== 0) throw new Error(`invalid artifact from ${url}: --version exited ${probe.status} ${probe.stderr.trim()}`);
    const version = probe.stdout.trim();
    if (!SEMVER.test(version)) throw new Error(`invalid artifact from ${url}: --version printed "${version}", not a SemVer version`);
    const order = compareCore(version, deps.currentVersion);
    if (order < 0) throw new Error(`${url} offers ${version}, lower than the running ${deps.currentVersion}; refusing to downgrade`);
    if (order === 0) {
      io.stdout(`${PREFIX}: already current (${version})\n`);
      return 0;
    }
    renameSync(tmp, target);
    io.stdout(`${PREFIX}: upgraded ${target} to ${version}\n`);
    return 0;
  } finally {
    rmSync(tmp, { force: true });
  }
}

function usesStagedInstall(opts: SelfUpgradeOptions, deps: SelfUpgradeDeps): boolean {
  if (opts.rollback || existsSync(join(deps.home, INSTALL_SET))) return true;
  if (!opts.argv1) return false;
  try {
    return toPosix(realpathSync(opts.argv1)).startsWith(deps.imageRoot);
  } catch {
    return false;
  }
}

function readInstallSet(path: string): InstallSet | undefined {
  if (!existsSync(path)) return undefined;
  const parsed = parseInstallSet(readFileSync(path, "utf8"));
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.value;
}

function carriedInstalls(target: string, live: InstallSet | undefined): Pick<InstallSet, "harnesses" | "workspaces"> {
  if (live === undefined || compareCore(target, INSTALL_MAPS_SINCE) < 0) return {};
  const { harnesses, workspaces } = live;
  return { ...(harnesses === undefined ? {} : { harnesses }), ...(workspaces === undefined ? {} : { workspaces }) };
}

function validInstallSet(set: InstallSet): string {
  const text = serializeInstallSet(set);
  const parsed = parseInstallSet(text);
  if (!parsed.ok) throw new Error(parsed.error);
  return text;
}

function relink(link: string, target: string): void {
  const next = `${link}.new`;
  mkdirSync(dirname(link), { recursive: true });
  rmSync(next, { force: true });
  symlinkSync(target, next);
  renameSync(next, link);
}

function ensureLink(link: string, target: string): void {
  let linked: string | undefined;
  try {
    linked = readlinkSync(link);
  } catch {
    linked = undefined;
  }
  if (linked !== target) relink(link, target);
}

function makeLive(home: string, version: string): void {
  relink(join(home, CURRENT_LINK), version);
  ensureLink(join(home, BIN_LINK), BIN_TARGET);
  ensureLink(join(home, GUARD_BIN_LINK), GUARD_BIN_TARGET);
}

function stagedGuardVersion(dir: string): unknown {
  try {
    return JSON.parse(readFileSync(join(dir, STAGED_GUARD_MANIFEST), "utf8"))?.version;
  } catch {
    return undefined;
  }
}

function npmOut(deps: SelfUpgradeDeps, args: string[], cwd?: string): string {
  const result = deps.npm(args, cwd);
  if (result.status !== 0) throw new Error(`npm ${args.join(" ")} exited ${result.status} ${result.stderr.trim()}`.trimEnd());
  return result.stdout.trim();
}

function targetVersion(opts: SelfUpgradeOptions, deps: SelfUpgradeDeps): string {
  if (opts.version !== undefined) return opts.version;
  const latest = npmOut(deps, ["view", `${CLI_PACKAGE}@latest`, "version"]);
  if (!isCliVersion(latest)) throw new Error(`${CLI_PACKAGE}@latest names ${JSON.stringify(latest)}, not a version`);
  return latest;
}

function targetContract(deps: SelfUpgradeDeps, target: string): number {
  const text = npmOut(deps, ["view", `${CLI_PACKAGE}@${target}`, "agro.baselayerContract"]);
  if (text === "") return 1;
  if (!CONTRACT.test(text)) {
    throw new Error(`${CLI_PACKAGE}@${target} has agro.baselayerContract ${JSON.stringify(text)}, not a positive integer`);
  }
  return Number(text);
}

function nodeContract(file: string): number {
  let text: string;
  try {
    text = readFileSync(file, "utf8").trim();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return 1;
    throw err;
  }
  if (!CONTRACT.test(text)) throw new Error(`${file} holds ${JSON.stringify(text)}, not a positive integer contract`);
  return Number(text);
}

function stagedRecord(dir: string, version: string): { integrity: unknown; baselayerContract: unknown } {
  const lock = JSON.parse(readFileSync(join(dir, "package-lock.json"), "utf8"));
  const locked = lock?.packages?.[`node_modules/${CLI_PACKAGE}`] ?? {};
  const manifest = JSON.parse(readFileSync(join(dir, "node_modules", CLI_PACKAGE, "package.json"), "utf8"));
  if (locked.version !== version || manifest?.version !== version) throw new Error(`${dir} does not hold ${CLI_PACKAGE}@${version}`);
  return { integrity: locked.integrity, baselayerContract: manifest.agro?.baselayerContract ?? 1 };
}

interface StagedVersion {
  version: string;
  dir: string;
  integrity: string;
  provenance: string;
}

function stageAndVerify(home: string, version: string, deps: SelfUpgradeDeps): StagedVersion {
  const pkg = `${CLI_PACKAGE}@${version}`;
  const dir = join(home, CLI_DIR, `.${version}.staging-${process.pid}`);
  const step = <T>(name: string, run: () => T): T => {
    try {
      return run();
    } catch (err) {
      throw new Error(`${name} of ${version} failed: ${messageOf(err)}`);
    }
  };
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  try {
    step("stage", () => npmOut(deps, ["i", "--prefix", dir, "--save-exact", pkg, `cc-safety-net@${SAFETY_NET_VERSION}`]));
    return step("verify", () => {
      const guard = stagedGuardVersion(dir);
      if (guard !== SAFETY_NET_VERSION || !existsSync(join(dir, STAGED_GUARD_BIN))) {
        throw new Error(`the staged cc-safety-net is ${JSON.stringify(guard)}, not ${SAFETY_NET_VERSION}`);
      }
      const audit = deps.npm(["audit", "signatures"], dir);
      if (audit.status !== 0) throw new Error(`npm audit signatures exited ${audit.status} ${audit.stderr.trim()}`.trimEnd());
      if (!audit.stdout.includes("verified attestation")) throw new Error("npm audit signatures reported no verified attestation");
      const probe = deps.runNode(join(dir, "node_modules", ".bin", AGRO_PRODUCT.bin), ["--version"]);
      const printed = probe.stdout.trim();
      if (probe.status !== 0 || printed !== version) {
        throw new Error(`the staged ${AGRO_PRODUCT.bin} --version printed ${JSON.stringify(printed)} (exit ${probe.status}), not ${version}`);
      }
      const provenance = npmOut(deps, ["view", pkg, "dist.attestations.provenance.predicateType"]);
      if (!PROVENANCE.test(provenance)) throw new Error(`${pkg} has no npm provenance attestation`);
      const { integrity } = stagedRecord(dir, version);
      return { version, dir, integrity: integrity as string, provenance };
    });
  } catch (err) {
    rmSync(dir, { recursive: true, force: true });
    throw err;
  }
}

function settle(home: string, staged: StagedVersion): void {
  const dir = join(home, stagedDir(staged.version));
  rmSync(dir, { recursive: true, force: true });
  renameSync(staged.dir, dir);
}

function stageRunningVersion(home: string, version: string, deps: SelfUpgradeDeps): StagedVersion | string {
  if (!RELEASE.test(version)) return `the running version ${version} is not a published release`;
  try {
    return stageAndVerify(home, version, deps);
  } catch (err) {
    return messageOf(err);
  }
}

export function dockerBrainImageRoute(bin: string, name: string, home = "<volume>"): string {
  return (
    `copy the flags of the brain (spec, cpus, memory, and desc) from ${bin} node list --json; ` +
    `then ${bin} node destroy ${name} --provider docker --keep-volume, then ${bin} node create --provider docker --name ${name} --profile brain --volume ${home}`
  );
}

export function handFolderImageRoute(bin: string, name: string, folder: string): string {
  const flags = "--provider docker";
  return (
    `${bin} node fetch ${name} ${flags} --project <owner>/<repo> for each project; destroy keeps the hand home in the host folder ${folder}; ` +
    `copy the flags of the hand (spec, profile, desc, and app options) from ${bin} node list --json; ` +
    `then ${bin} node destroy ${name} ${flags}, then ${bin} node create ${flags} --name ${name} --volume ${folder}, then ${bin} node update ${name} ${flags}`
  );
}

export function consoleBrainImageRoute(name: string): string {
  return `${name} is a console brain and keeps its image; a new image means moving the work off the brain and replacing the brain, with operator approval`;
}

function stagedUpdate(opts: SelfUpgradeOptions, deps: SelfUpgradeDeps, io: SelfUpgradeIO): number {
  const live = readInstallSet(join(deps.home, INSTALL_SET));
  const from = live?.version ?? deps.currentVersion;
  const target = targetVersion(opts, deps);
  if (target === from) {
    io.stdout(`${PREFIX}: already at ${target}\n`);
    return 0;
  }
  const needed = targetContract(deps, target);
  const runs = nodeContract(deps.contractFile);
  if (needed > runs) {
    const name = deps.env.SANDBOX_NAME || "<name>";
    const bin = AGRO_PRODUCT.bin;
    const home = deps.env.SANDBOX_VOLUME ?? "";
    const folder = isHostFolder(home) ? home : undefined;
    const handRoute =
      folder === undefined
        ? `${bin} node fetch ${name} --provider <provider> --project <owner>/<repo> for each project; ` +
          `destroy deletes a home volume and keeps a host folder, so push or fetch any other work first; ` +
          `copy the flags of the hand (spec, profile, desc, and app options) from ${bin} node list --json; ` +
          `then ${bin} node destroy ${name} --provider <provider>, then ${bin} node create --provider <provider> --name ${name} --project <owner>/<repo>; ` +
          `a home in a host folder needs --volume <folder> in place of --project <owner>/<repo>`
        : handFolderImageRoute(bin, name, folder);
    io.stderr(
      `${PREFIX}: NEEDS-IMAGE: ${bin} ${target} needs baselayer contract ${needed}; this node runs ${runs}; nothing changed\n` +
        `next: ${bin} node recreate keeps the image of the node; replace the node to get a new image\n` +
        `next (docker brain, on the host): ${bin} update --version ${target}, then ${dockerBrainImageRoute(bin, name, folder)}\n` +
        `next (console brain): ${consoleBrainImageRoute(name)}\n` +
        `next (hand, from its brain): ${bin} update --version ${target}, then ${handRoute}\n`,
    );
    return 1;
  }
  const dir = join(deps.home, stagedDir(target));
  if (opts.dryRun) {
    io.stdout(`${PREFIX}: [dry-run] would stage ${target} in ${dir}, verify it, and upgrade from ${from}\n`);
    return 0;
  }
  const staged = [stageAndVerify(deps.home, target, deps)];
  const recordPath = join(deps.home, INSTALL_SET);
  let previous = live?.version ?? null;
  let notice = "";
  try {
    if (live === undefined) {
      const running = stageRunningVersion(deps.home, deps.currentVersion, deps);
      if (typeof running === "string") notice = `${PREFIX}: rollback is not available: ${running}\n`;
      else {
        staged.push(running);
        previous = running.version;
      }
    }
    const record = validInstallSet({
      version: target,
      integrity: staged[0].integrity,
      provenance: staged[0].provenance,
      previous,
      baselayerContract: needed,
      ...carriedInstalls(target, live),
    });
    writeFileSync(`${recordPath}.tmp`, record);
  } catch (err) {
    for (const { dir } of staged) rmSync(dir, { recursive: true, force: true });
    throw err;
  }
  for (const version of staged) settle(deps.home, version);
  makeLive(deps.home, target);
  renameSync(`${recordPath}.tmp`, recordPath);
  const keep = [target, previous];
  const cliDir = join(deps.home, CLI_DIR);
  for (const entry of readdirSync(cliDir)) {
    if (isCliVersion(entry) && !keep.includes(entry)) rmSync(join(cliDir, entry), { recursive: true, force: true });
  }
  io.stdout(`${notice}${PREFIX}: staged ${target}; verified; upgraded from ${from} to ${target}\n`);
  return 0;
}

function stagedRollback(opts: SelfUpgradeOptions, deps: SelfUpgradeDeps, io: SelfUpgradeIO): number {
  const path = join(deps.home, INSTALL_SET);
  const live = readInstallSet(path);
  const nothing = (why: string): number => {
    io.stderr(`${PREFIX}: ${why}; nothing to roll back\n`);
    return 1;
  };
  if (live === undefined) return nothing(`no install-set.json at ${path}`);
  if (live.previous === null) return nothing("install-set.json names no previous version");
  const dir = join(deps.home, stagedDir(live.previous));
  if (!existsSync(dir)) return nothing(`previous version ${live.previous} has no directory ${dir}`);
  const { integrity, baselayerContract } = stagedRecord(dir, live.previous);
  const record = validInstallSet({
    version: live.previous,
    integrity: integrity as string,
    provenance: live.provenance,
    previous: live.version,
    baselayerContract: baselayerContract as number,
    ...carriedInstalls(live.previous, live),
  });
  if (opts.dryRun) {
    io.stdout(`${PREFIX}: [dry-run] would roll back from ${live.version} to ${live.previous}\n`);
    return 0;
  }
  writeFileSync(`${path}.tmp`, record);
  makeLive(deps.home, live.previous);
  renameSync(`${path}.tmp`, path);
  io.stdout(`${PREFIX}: rolled back from ${live.version} to ${live.previous}\n`);
  return 0;
}

export async function runSelfUpgrade(opts: SelfUpgradeOptions, given: SelfUpgradeDeps, io: SelfUpgradeIO): Promise<number> {
  const deps: SelfUpgradeDeps = { ...given, npm: (args, cwd = given.home) => given.npm(args, cwd) };
  if (opts.version !== undefined && compareCore(opts.version, ROLLBACK_FLOOR) < 0) {
    io.stderr(
      `${PREFIX}: refusing ${opts.version}: the rollback floor is ${ROLLBACK_FLOOR}, the first release with --rollback; nothing changed\n`,
    );
    return 1;
  }
  try {
    if (usesStagedInstall(opts, deps)) return opts.rollback ? stagedRollback(opts, deps, io) : stagedUpdate(opts, deps, io);
  } catch (err) {
    io.stderr(`${PREFIX}: ${messageOf(err)}\n`);
    return 1;
  }
  if (!opts.argv1) return refuse("(empty argv[1])", io);
  let target: string;
  try {
    target = realpathSync(opts.argv1);
  } catch (err) {
    return refuse(opts.argv1, io, messageOf(err));
  }
  try {
    const prefix = npmPrefixOf(toPosix(target));
    if (prefix !== undefined) return upgradeNpm(target, prefix, opts, deps, io);
    if (basename(target) !== AGRO_PRODUCT.bin || lstatSync(opts.argv1).isSymbolicLink()) return refuse(target, io);
    if (opts.version !== undefined) {
      io.stderr(`${PREFIX}: cannot pin ${target} to ${opts.version}; --version needs an npm or a user-space install\n`);
      return 1;
    }
    const url = agroEnvValue(deps.env, "JS_URL") ?? DEFAULT_ARTIFACT_URL;
    if (opts.dryRun) {
      io.stdout(`${PREFIX}: [dry-run] would download ${url} over ${target}\n`);
      return 0;
    }
    const dir = dirname(target);
    try {
      accessSync(dir, constants.W_OK);
    } catch {
      io.stderr(`${PREFIX}: ${dir} is not writable; re-run as the user who owns ${target}\n`);
      return 1;
    }
    return await replaceStandalone(target, url, deps, io);
  } catch (err) {
    io.stderr(`${PREFIX}: ${messageOf(err)}\n`);
    return 1;
  }
}

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

function capture(command: string, args: string[], shell: boolean, timeout?: number, cwd?: string): RunResult {
  const result = spawnSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], shell, timeout, cwd });
  if (result.error) return { status: null, stdout: "", stderr: result.error.message };
  return { status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

export function defaultDeps(currentVersion: string): SelfUpgradeDeps {
  const win32 = process.platform === "win32";
  return {
    env: process.env,
    currentVersion,
    home: homedir(),
    contractFile: NODE_CONTRACT_FILE,
    imageRoot: IMAGE_ROOT,
    fetch: download,
    npm: (args, cwd) => capture(win32 ? "npm.cmd" : "npm", args, win32, undefined, cwd),
    runNode: (file, args) => capture(process.execPath, [file, ...args], false, PROBE_TIMEOUT_MS),
  };
}
