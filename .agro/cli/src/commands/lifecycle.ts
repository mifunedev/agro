import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, sep } from "node:path";
import {
  ExecutionExitError,
  ExecutionSpawnError,
  HostOnlyError,
  resolveExecutionTarget,
  runningInsideSandbox,
} from "../lib/execution/index.js";
import {
  assertSpawned,
  requireLifecycleScript,
  spawnRunner,
  type LifecycleRunner,
  type RunResult,
} from "../lib/execution/runner.js";
import { renderComposeEnv } from "../lib/config-render.js";
import { getAgroConfigValue, agroConfigPath, readAgroConfig } from "../lib/agro-config.js";
import { resolveProjectRoot } from "../lib/project.js";
import { DEFAULT_SANDBOX_NAME, agroEnvPair, agroEnvValue } from "../lib/layout.js";
import {
  SANDBOX_NAME_PATTERN,
  entryRoot,
  listEntries,
  materialize,
  registryRoot,
  resolveSandboxEntry,
  type SandboxEntry,
} from "../lib/registry.js";
import type { HandSource, ListedHand } from "./hands.js";
import { handName } from "../lib/hands/provider.js";
import type { BrainNode, DockerHandProvider } from "../lib/hands/docker-provider.js";
import { setEnvValue } from "../lib/env-file.js";
import { ensureSandboxPassword } from "../lib/secrets.js";
import * as prompt from "../lib/prompt.js";
import { AGRO_VERSION, officialImageRef } from "../lib/version.js";


export interface LifecycleIO {
  stdout: (s: string) => void;
  stderr: (s: string) => void;
  ask?: (q: string) => Promise<string>;
}

export type { LifecycleRunner, RunResult };

export interface LifecycleOptions {
  bin: string;
  cwd?: string;
  run?: LifecycleRunner;
}

export interface SandboxTargetOptions extends LifecycleOptions {
  name?: string;
}

export const COMPOSE_ENV_DIR_PREFIX = "oh-compose-env-";

function composeEnvDir(): string {
  return mkdtempSync(join(tmpdir(), COMPOSE_ENV_DIR_PREFIX));
}

function writeComposeEnv(root: string, dir: string): string {
  const file = join(dir, "compose.env");
  writeFileSync(file, renderComposeEnv(readAgroConfig(agroConfigPath(root))), {
    mode: 0o600,
    encoding: "utf8",
  });
  return file;
}

export function withComposeEnvFile<T>(root: string, fn: (extraArgs: string[]) => T): T {
  if (!existsSync(agroConfigPath(root))) return fn([]);
  const dir = composeEnvDir();
  try {
    return fn(["--extra-env-file", writeComposeEnv(root, dir)]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function withComposeEnvFileAsync<T>(
  root: string,
  fn: (extraArgs: string[]) => Promise<T>,
): Promise<T> {
  if (!existsSync(agroConfigPath(root))) return await fn([]);
  const dir = composeEnvDir();
  try {
    return await fn(["--extra-env-file", writeComposeEnv(root, dir)]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export interface SandboxOptions extends LifecycleOptions {
  /** `--image` was passed (run the prebuilt image; implies `--no-build`). */
  image?: boolean;
  /** Explicit ref from `--image=<ref>`; when set it wins over `agro.json`. */
  imageRef?: string;
  /** `--no-build` was passed (suppress the local build, reuse an existing image). */
  noBuild?: boolean;
  /** Print the docker compose argv instead of provisioning anything. */
  printArgv?: boolean;
}

function sandboxEntry(opts: Pick<SandboxTargetOptions, "name" | "cwd">, command: string): SandboxEntry {
  const entry = resolveSandboxEntry({ name: opts.name, cwd: opts.cwd, command });
  if (existsSync(agroConfigPath(entry.root))) {
    const repo = entry.config.repo;
    materialize(entry.root, repo === undefined || repo === "" ? {} : { repo }, entry.config);
  }
  return entry;
}

function sandboxRoot(opts: Pick<SandboxTargetOptions, "name" | "cwd">, command: string): string {
  return sandboxEntry(opts, command).root;
}

export const DEFAULT_CONTAINER_NAME = DEFAULT_SANDBOX_NAME;

function configuredField(root: string, path: string): unknown {
  const file = agroConfigPath(root);
  if (!existsSync(file)) return undefined;
  try {
    return getAgroConfigValue(readAgroConfig(file), path);
  } catch {
    return undefined;
  }
}

function configuredString(root: string, path: string): string | undefined {
  const value = configuredField(root, path);
  return typeof value === "string" && value !== "" ? value : undefined;
}

function fromProcessEnv(key: string): string | undefined {
  const value = process.env[key];
  return value !== undefined && value !== "" ? value : undefined;
}

function dockerSocketConfigured(root: string): boolean {
  return configuredField(root, "access.dockerSocket") !== undefined;
}

async function maybePromptDockerSocket(root: string, io: LifecycleIO, bin: string): Promise<void> {
  if (dockerSocketConfigured(root)) return;
  const interactive = process.stdin.isTTY === true || io.ask !== undefined;
  if (!interactive) return;
  const envDir = join(root, ".devcontainer");
  if (!existsSync(envDir)) return;
  const askFn = io.ask ?? prompt.ask;
  const answer = (
    await askFn(
      "Mount host Docker socket into the sandbox? (effectively host root — enable only if the agent must drive Docker) [y/N]",
    )
  )
    .trim()
    .toLowerCase();
  const enabled = answer === "y" || answer === "yes";
  setEnvValue(root, "DOCKER_SOCKET", enabled ? "true" : "false", bin);
  io.stdout(
    enabled
      ? "DOCKER_SOCKET=true — host Docker socket will be mounted\n"
      : "DOCKER_SOCKET=false — host Docker socket stays unmounted\n",
  );
}

export function configuredImage(root: string): string | undefined {
  return agroEnvValue(process.env, "SANDBOX_IMAGE") ?? configuredString(root, "image.ref");
}

export async function runSandbox(opts: SandboxOptions, io: LifecycleIO): Promise<number> {
  const run = opts.run ?? spawnRunner;
  const root = resolveProjectRoot(opts.cwd);

  // `--image` implies `--no-build` (skipping the build is the whole point);
  // `--no-build` on its own suppresses the build without pinning an image.
  const useImage = opts.image === true || opts.imageRef !== undefined;
  const useNoBuild = useImage || opts.noBuild === true;
  const imageRef = useImage
    ? (opts.imageRef ?? configuredImage(root) ?? officialImageRef(AGRO_VERSION))
    : undefined;
  const env: NodeJS.ProcessEnv | undefined =
    imageRef === undefined ? undefined : { ...process.env, ...agroEnvPair("SANDBOX_IMAGE", imageRef) };

  if (opts.printArgv === true) {
    const script = requireLifecycleScript(root, "docker-compose.sh");
    return withComposeEnvFile(root, (extraArgs) => {
      const r = run(
        "bash",
        [
          script,
          "--repo-dir",
          root,
          ...extraArgs,
          "--print-argv",
          "up",
          "-d",
          useNoBuild ? "--no-build" : "--build",
        ],
        { stdio: "inherit", ...(env ? { env } : {}) },
      );
      assertSpawned(r, `bash ${script}`);
      return r.status ?? 1;
    });
  }

  if (runningInsideSandbox()) {
    io.stderr(`${new HostOnlyError(`\`${opts.bin} sandbox\``).message}\n`);
    return 1;
  }
  await maybePromptDockerSocket(root, io, opts.bin);
  requireLifecycleScript(root, "docker-compose.sh");
  ensureSandboxPassword(root);

  if (imageRef !== undefined) {
    io.stdout(`image mode: ${imageRef} (skipping local build)\n`);
  } else if (useNoBuild) {
    io.stdout("no-build mode: reusing the existing image (skipping local build)\n");
  }

  try {
    await withComposeEnvFileAsync(root, async (extraArgs) => {
      const target = resolveExecutionTarget({
        projectRoot: root,
        run,
        build: !useNoBuild,
        ...(extraArgs.length > 0 ? { extraEnvFile: extraArgs[1] } : {}),
        ...(env ? { env } : {}),
      });
      await target.provision();
    });
    return 0;
  } catch (err) {
    if (err instanceof ExecutionExitError) return err.exitCode;
    if (err instanceof HostOnlyError) {
      io.stderr(`${err.message}\n`);
      return 1;
    }
    throw err;
  }
}

export function configuredContainerName(root: string): string | undefined {
  return fromProcessEnv("SANDBOX_NAME") ?? configuredString(root, "name");
}

function sandboxName(root: string): string {
  return configuredContainerName(root) ?? DEFAULT_CONTAINER_NAME;
}

export interface SandboxTarget {
  root: string;
  container: string;
}

export function resolveSandboxTarget(
  opts: Pick<SandboxTargetOptions, "name" | "cwd">,
  command: string,
): SandboxTarget {
  const root = sandboxRoot(opts, command);
  return { root, container: sandboxName(root) };
}

export function runShell(opts: SandboxTargetOptions, io: LifecycleIO): number {
  const run = opts.run ?? spawnRunner;
  const { root, container: name } = resolveSandboxTarget(opts, `${opts.bin} shell`);
  const target = resolveExecutionTarget({ projectRoot: root, container: name, run });
  let code: number;
  try {
    code = target.attach({ argv: ["zsh"], user: "sandbox" });
  } catch (err) {
    if (err instanceof ExecutionSpawnError && err.code === "ENOENT") {
      throw new Error(`${err.binary} is required for \`${opts.bin} shell\` but was not found on PATH`);
    }
    throw err;
  }
  if (code !== 0) {
    io.stderr(`container \`${name}\` not running? start it with \`${opts.bin} restart ${name}\`\n`);
  }
  return code;
}

export interface ShellCommandOptions extends SandboxTargetOptions {
  handSources?: () => HandSource[];
}

function registeredSandbox(name: string): boolean {
  return SANDBOX_NAME_PATTERN.test(name) && existsSync(entryRoot(name));
}

export const HAND_LOGIN_SHELL = 'command -v zsh >/dev/null 2>&1 && exec zsh -l; exec "${SHELL:-/bin/sh}" -l';

function sshToHand(
  opts: ShellCommandOptions,
  row: ListedHand,
  sshOptions: (hand: ListedHand["hand"]) => string[],
  io: LifecycleIO,
): number {
  const name = handName(row.hand);
  const dest = row.hand.sshDest;
  if (dest === null) {
    io.stderr(
      `hand \`${name}\` on ${row.provider} has no ssh destination; start it with \`${opts.bin} hands resume ${name} --provider ${row.provider}\`\n`,
    );
    return 1;
  }
  const run = opts.run ?? spawnRunner;
  const r = run("ssh", ["-t", ...sshOptions(row.hand), "--", dest, HAND_LOGIN_SHELL], { stdio: "inherit" });
  if (r.error?.code === "ENOENT") {
    throw new Error(`ssh is required for \`${opts.bin} shell\` but was not found on PATH`);
  }
  assertSpawned(r, `ssh ${dest}`);
  return r.status ?? 255;
}

export async function runShellCommand(opts: ShellCommandOptions, io: LifecycleIO): Promise<number> {
  const name = opts.name;
  if (name === undefined) return runShell(opts, io);
  const sandbox = registeredSandbox(name);
  if (sandbox) resolveSandboxTarget(opts, `${opts.bin} shell`);
  const { allHandSources, handsNamed, listAllHands, providersOf, sshOptions } = await import("./hands.js");
  const sources = opts.handSources?.() ?? allHandSources(io, {}, opts.bin);
  const fanOut = await listAllHands({ sources, stderr: io.stderr });
  const matches = handsNamed(fanOut, name);
  if (sandbox && matches.length > 0) {
    io.stderr(
      `\`${name}\` is ambiguous: it names a registered sandbox and a hand on ${providersOf(matches)}; rename one of them\n`,
    );
    return 1;
  }
  if (sandbox) return runShell(opts, io);
  if (matches.length > 1) {
    io.stderr(`\`${name}\` is ambiguous: hands with this name exist on ${providersOf(matches)}\n`);
    return 1;
  }
  if (matches.length === 1) return sshToHand(opts, matches[0], sshOptions, io);
  const sandboxes = listEntries();
  const hands = fanOut.rows.map((row) => handName(row.hand));
  const failed = fanOut.failures.map((failure) => failure.provider);
  io.stderr(
    `no sandbox or hand named \`${name}\`\n` +
      `  sandboxes: ${sandboxes.length > 0 ? sandboxes.join(", ") : "(none)"}\n` +
      `  hands: ${hands.length > 0 ? hands.join(", ") : "(none)"}\n` +
      (failed.length > 0 ? `  not checked: ${failed.join(", ")} failed, so the hand list can be incomplete\n` : ""),
  );
  return 1;
}

const COMPOSE_VERBS = Object.freeze({
  stop: Object.freeze(["stop"]),
  restart: Object.freeze(["restart"]),
  logs: Object.freeze(["logs", "-f"]),
  ps: Object.freeze(["ps"]),
  destroy: Object.freeze(["down", "-v"]),
});

export type ComposeVerb = keyof typeof COMPOSE_VERBS;

export function composeVerbs(): ComposeVerb[] {
  return Object.keys(COMPOSE_VERBS) as ComposeVerb[];
}

const HOST_ONLY_COMPOSE_VERBS: ReadonlySet<ComposeVerb> = new Set(["stop", "restart", "destroy"]);

function hostOnlyRefusal(bin: string, verb: string): string {
  return `${new HostOnlyError(`\`${bin} ${verb}\``).message}\n`;
}

export function runComposeVerb(
  verb: ComposeVerb,
  opts: SandboxTargetOptions,
  extra: string[] = [],
): number {
  if (HOST_ONLY_COMPOSE_VERBS.has(verb) && runningInsideSandbox()) {
    process.stderr.write(hostOnlyRefusal(opts.bin, verb));
    return 1;
  }
  return runCompose(verb, COMPOSE_VERBS[verb], opts, extra);
}

function runCompose(verb: ComposeVerb, composeArgs: readonly string[], opts: SandboxTargetOptions, extra: string[] = []): number {
  const run = opts.run ?? spawnRunner;
  const root = sandboxRoot(opts, `${opts.bin} ${verb}`);
  const script = requireLifecycleScript(root, "docker-compose.sh");
  return withComposeEnvFile(root, (extraArgs) => {
    const r = run("bash", [script, ...extraArgs, ...composeArgs, ...extra], {
      stdio: "inherit",
    });
    assertSpawned(r, `bash ${script} ${verb}`);
    return r.status ?? 1;
  });
}

export function runComposeConfig(opts: SandboxTargetOptions, extra: string[] = []): number {
  const run = opts.run ?? spawnRunner;
  const root = sandboxRoot(opts, `${opts.bin} compose config`);
  const script = requireLifecycleScript(root, "docker-compose.sh");
  return withComposeEnvFile(root, (extraArgs) => {
    const r = run("bash", [script, ...extraArgs, "config", ...extra], { stdio: "inherit" });
    assertSpawned(r, `bash ${script} config`);
    return r.status ?? 1;
  });
}

export function namedVolumes(root: string): string[] {
  let text: string;
  try {
    text = readFileSync(join(root, ".devcontainer", "docker-compose.yml"), "utf8");
  } catch {
    return [];
  }
  const lines = text.split("\n");
  const start = lines.findIndex((line) => /^volumes:\s*$/.test(line));
  if (start === -1) return [];
  const names: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) break;
    const match = /^ {2}([A-Za-z0-9][A-Za-z0-9_.-]*):\s*$/.exec(line);
    if (match) names.push(match[1]);
  }
  return names;
}

export interface DestroyOptions extends SandboxTargetOptions {
  yes?: boolean;
  keepVolume?: boolean;
  dockerHands?: () => DockerHandProvider;
}

export function destroyConfirmationPhrase(root: string): string {
  return sandboxName(root);
}

async function confirmByName(
  opts: DestroyOptions,
  io: LifecycleIO,
  name: string,
  noun: string,
  explain: () => void,
): Promise<boolean> {
  if (opts.yes === true) return true;
  const interactive = process.stdin.isTTY === true || io.ask !== undefined;
  if (!interactive) {
    io.stderr(
      `${opts.bin} destroy: refusing to destroy \`${name}\` without a terminal — ` +
        "re-run with --yes to confirm non-interactively\n",
    );
    return false;
  }
  io.stdout(`\n${prompt.bold(`${opts.bin} destroy — ${name}`)}\n\n`);
  explain();
  const askFn = io.ask ?? prompt.ask;
  const answer = (await askFn(`Type the ${noun} name \`${name}\` to destroy it:`)).trim();
  if (answer !== name) {
    io.stderr(`${opts.bin} destroy: aborted — nothing was removed\n`);
    return false;
  }
  return true;
}

async function destroyBrain(opts: DestroyOptions, io: LifecycleIO, provider: DockerHandProvider, brain: BrainNode): Promise<number> {
  const keep = opts.keepVolume === true;
  const confirmed = await confirmByName(opts, io, brain.name, "brain", () => {
    io.stdout(
      keep
        ? `\`docker rm -f\` removes the brain container ${brain.container} and keeps its home volume:\n\n  ${brain.volume}\n\n`
        : `\`docker rm -f\` removes the brain container ${brain.container}, and \`docker volume rm\`\n` +
            `deletes its home volume with everything in it:\n\n  ${brain.volume}\n\n` +
            "That is the provider authentication the volume holds — every agent CLI\n" +
            "login, the gh CLI token, and the SSH keys. Sign-in starts over.\n\n",
    );
  });
  if (!confirmed) return 1;
  const removed = await provider.destroyBrain(brain, keep);
  if (!removed.ok) {
    io.stderr(`${opts.bin} destroy: ${removed.error}\n`);
    return 1;
  }
  const volume = keep ? `kept the volume ${brain.volume}` : `the volume ${brain.volume}`;
  io.stdout(`destroyed the brain ${brain.name}: removed the container ${brain.container} and ${volume}\n`);
  return 0;
}

export async function runDestroy(opts: DestroyOptions, io: LifecycleIO): Promise<number> {
  if (runningInsideSandbox()) {
    io.stderr(hostOnlyRefusal(opts.bin, "destroy"));
    return 1;
  }
  if (opts.name !== undefined && !registeredSandbox(opts.name)) {
    const provider = opts.dockerHands?.() ?? (await import("./hands.js")).dockerHandProvider();
    const brain = await provider.brain(opts.name);
    if (!brain.ok) {
      io.stderr(`${opts.bin} destroy: ${brain.error}\n`);
      return 1;
    }
    if (brain.value !== undefined) return destroyBrain(opts, io, provider, brain.value);
  }
  const { root, config } = sandboxEntry(opts, `${opts.bin} destroy`);
  const name = destroyConfirmationPhrase(root);

  const keep = opts.keepVolume === true;
  const confirmed = await confirmByName(opts, io, name, "sandbox", () => {
    const homePath = config.storage?.homePath;
    if (keep) {
      const volumes = namedVolumes(root).map((volume) => `${name}_${volume}`);
      io.stdout(
        "`docker compose down` removes the containers and keeps " +
          (volumes.length > 0 ? `these named volumes:\n\n  ${volumes.join("\n  ")}\n\n` : "every named volume this project owns.\n\n"),
      );
      if (homePath !== undefined && homePath !== "") io.stdout(`The home on the host bind at ${homePath} stays too.\n\n`);
    } else if (homePath !== undefined && homePath !== "") {
      io.stdout("`docker compose down -v` removes the containers.\n");
      io.stdout(
        `This sandbox keeps its home on a host bind at ${homePath}, which \`down -v\`\n` +
          "does not touch — every agent CLI login, the gh CLI token, and the SSH keys\n" +
          "stay there. Delete that directory yourself if you also want them gone.\n\n",
      );
    } else {
      const volumes = namedVolumes(root).map((volume) => `${name}_${volume}`);
      io.stdout("`docker compose down -v` removes the containers and deletes\n");
      io.stdout(
        volumes.length > 0
          ? `these named volumes with everything in them:\n\n  ${volumes.join("\n  ")}\n\n`
          : "every named volume this project owns, with everything in them.\n\n",
      );
      io.stdout(
        "That is the provider authentication those volumes hold — every agent CLI\n" +
          "login, the gh CLI token, and the SSH keys. Sign-in starts over.\n\n",
      );
    }
  });
  if (!confirmed) return 1;

  const code = keep
    ? runCompose("destroy", ["down"], { ...opts, name: basename(root) })
    : runComposeVerb("destroy", { ...opts, name: basename(root) });
  if (code === 0 && root.startsWith(registryRoot() + sep)) {
    rmSync(root, { recursive: true, force: true });
    io.stdout(`removed the sandbox entry ${root}\n`);
  }
  return code;
}

export function runGateway(args: string[], opts: LifecycleOptions): number {
  const run = opts.run ?? spawnRunner;
  const root = resolveProjectRoot(opts.cwd);
  const script = requireLifecycleScript(root, "gateway.sh");
  const r = run("bash", [script, ...args], {
    stdio: "inherit",
    env: { ...process.env, ...agroEnvPair("PROJECT_ROOT", root) },
  });
  assertSpawned(r, `bash ${script}`);
  return r.status ?? 1;
}
