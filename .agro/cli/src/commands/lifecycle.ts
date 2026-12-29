import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, sep } from "node:path";
import {
  ExecutionSpawnError,
  HostOnlyError,
  resolveExecutionTarget,
  runningInsideSandbox,
} from "../lib/execution/index.js";
import {
  assertSpawned,
  messageOf,
  requireLifecycleScript,
  spawnRunner,
  type LifecycleRunner,
  type RunResult,
} from "../lib/execution/runner.js";
import { renderComposeEnv } from "../lib/config-render.js";
import { getAgroConfigValue, agroConfigPath, readAgroConfig } from "../lib/agro-config.js";
import { resolveProjectRoot } from "../lib/project.js";
import { DEFAULT_SANDBOX_NAME, agroEnvPair } from "../lib/layout.js";
import {
  SANDBOX_NAME_PATTERN,
  entryRoot,
  listEntries,
  materialize,
  registryRoot,
  resolveSandboxEntry,
  type SandboxEntry,
} from "../lib/registry.js";
import type { execOnBase as ExecOnBase, HandSource, HandsDeps, ListedHand, stoppedBase as StoppedBase } from "./hands.js";
import { handName, isHostFolder } from "../lib/hands/provider.js";
import { HAND_PROVIDER_IDS, isHandProviderId } from "../lib/host-config.js";
import type { BrainNode, DockerHandProvider } from "../lib/hands/docker-provider.js";
import * as prompt from "../lib/prompt.js";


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
  const { root, container: name } = resolveSandboxTarget(opts, `${opts.bin} node shell`);
  const target = resolveExecutionTarget({ projectRoot: root, container: name, run });
  const notRunning = `container \`${name}\` not running? start it with \`${opts.bin} restart ${name}\`\n`;
  let code: number;
  try {
    let user: string;
    try {
      user = target.nodeUser();
    } catch (err) {
      if (err instanceof ExecutionSpawnError) throw err;
      io.stderr(`${messageOf(err)}\n${notRunning}`);
      return 1;
    }
    code = target.attach({ argv: ["zsh"], user });
  } catch (err) {
    if (err instanceof ExecutionSpawnError && err.code === "ENOENT") {
      throw new Error(`${err.binary} is required for \`${opts.bin} node shell\` but was not found on PATH`);
    }
    throw err;
  }
  if (code !== 0) io.stderr(notRunning);
  return code;
}

export interface ShellCommandOptions extends SandboxTargetOptions {
  handSources?: (operator: boolean) => HandSource[];
  provider?: string;
  operator?: boolean;
  stdinIsTTY?: () => boolean;
}

function registeredSandbox(name: string): boolean {
  return SANDBOX_NAME_PATTERN.test(name) && existsSync(entryRoot(name));
}

export const HAND_LOGIN_SHELL = 'command -v zsh >/dev/null 2>&1 && exec zsh -l; exec "${SHELL:-/bin/sh}" -l';

function shellToBase(
  opts: ShellCommandOptions,
  row: ListedHand,
  base: { execOnBase: typeof ExecOnBase; stoppedBase: typeof StoppedBase },
  io: LifecycleIO,
): number {
  const stopped = base.stoppedBase(row.hand, opts.bin);
  if (stopped !== undefined) {
    io.stderr(`${stopped}\n`);
    return 1;
  }
  const { execOnBase } = base;
  const tty = (opts.stdinIsTTY ?? (() => process.stdin.isTTY === true))();
  const ran = execOnBase(opts.run ?? spawnRunner, row.hand, ["sh", "-c", HAND_LOGIN_SHELL], tty);
  if (ran.ok) return ran.status;
  io.stderr(`${ran.error}\n`);
  return 1;
}

function sshToHand(
  opts: ShellCommandOptions,
  row: ListedHand,
  sshOptions: (hand: ListedHand["hand"]) => string[],
  sshRefusal: (hand: ListedHand["hand"], ref: string) => string | undefined,
  io: LifecycleIO,
): number {
  const name = handName(row.hand);
  const dest = row.hand.sshDest;
  const refusal = sshRefusal(row.hand, name);
  if (refusal !== undefined) {
    io.stderr(`${refusal}\n`);
    return 1;
  }
  if (dest === null) {
    io.stderr(
      `hand \`${name}\` on ${row.provider} has no ssh destination; start it with \`${opts.bin} node resume ${name} --provider ${row.provider}\`\n`,
    );
    return 1;
  }
  const run = opts.run ?? spawnRunner;
  const r = run("ssh", ["-t", ...sshOptions(row.hand), "--", dest, HAND_LOGIN_SHELL], { stdio: "inherit" });
  if (r.error?.code === "ENOENT") {
    throw new Error(`ssh is required for \`${opts.bin} node shell\` but was not found on PATH`);
  }
  assertSpawned(r, `ssh ${dest}`);
  return r.status ?? 255;
}

function shellFlagRefusal(opts: ShellCommandOptions): string | undefined {
  const operator = opts.operator === true;
  if (opts.provider === undefined && !operator) return undefined;
  const flag = opts.provider !== undefined ? "--provider" : "--operator";
  if (opts.name === undefined) return `${flag} applies to a hand; name the hand to open`;
  if (opts.provider !== undefined && !isHandProviderId(opts.provider)) {
    return `--provider must be one of ${HAND_PROVIDER_IDS.join(", ")}`;
  }
  if (operator && opts.provider !== undefined && opts.provider !== "console") return "--operator applies only to console hands";
  return undefined;
}

export async function runShellCommand(opts: ShellCommandOptions, io: LifecycleIO): Promise<number> {
  const refusal = shellFlagRefusal(opts);
  if (refusal !== undefined) {
    io.stderr(`${opts.bin} node shell: ${refusal}\n`);
    return 1;
  }
  const name = opts.name;
  if (name === undefined) return runShell(opts, io);
  const operator = opts.operator === true;
  const explicitHand = opts.provider !== undefined || operator;
  const sandbox = !explicitHand && registeredSandbox(name);
  if (sandbox) resolveSandboxTarget(opts, `${opts.bin} node shell`);
  const { allHandSources, execOnBase, handsNamed, isBase, listAllHands, providersOf, sshOptions, sshRefusal, stoppedBase } = await import("./hands.js");
  const sources = (opts.handSources?.(operator) ?? allHandSources(io, {}, opts.bin, operator)).filter(
    (source) => opts.provider === undefined || source.provider === opts.provider,
  );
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
  if (matches.length === 1 && matches[0].provider === "docker" && isBase(matches[0].hand)) {
    return shellToBase(opts, matches[0], { execOnBase, stoppedBase }, io);
  }
  if (matches.length === 1) return sshToHand(opts, matches[0], sshOptions, sshRefusal, io);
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
  restart: Object.freeze(["restart"]),
  destroy: Object.freeze(["down", "-v"]),
});

export type ComposeVerb = keyof typeof COMPOSE_VERBS;

export function composeVerbs(): ComposeVerb[] {
  return Object.keys(COMPOSE_VERBS) as ComposeVerb[];
}

const HOST_ONLY_COMPOSE_VERBS: ReadonlySet<ComposeVerb> = new Set(["restart", "destroy"]);

const COMPOSE_VERB_COMMANDS: Readonly<Record<ComposeVerb, string>> = Object.freeze({
  restart: "restart",
  destroy: "node destroy",
});

function hostOnlyRefusal(bin: string, command: string): string {
  return `${new HostOnlyError(`\`${bin} ${command}\``).message}\n`;
}

export function runComposeVerb(
  verb: ComposeVerb,
  opts: SandboxTargetOptions,
  extra: string[] = [],
): number {
  if (HOST_ONLY_COMPOSE_VERBS.has(verb) && runningInsideSandbox()) {
    process.stderr.write(hostOnlyRefusal(opts.bin, COMPOSE_VERB_COMMANDS[verb]));
    return 1;
  }
  return runCompose(verb, COMPOSE_VERBS[verb], opts, extra);
}

function runCompose(verb: ComposeVerb, composeArgs: readonly string[], opts: SandboxTargetOptions, extra: string[] = []): number {
  const run = opts.run ?? spawnRunner;
  const root = sandboxRoot(opts, `${opts.bin} ${COMPOSE_VERB_COMMANDS[verb]}`);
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
}

export function destroyConfirmationPhrase(root: string): string {
  return sandboxName(root);
}

export interface TypedNameConfirmation {
  prefix: string;
  yes: boolean;
  interactive: boolean;
  ask: (question: string) => Promise<string>;
}

function lifecycleConfirmation(opts: DestroyOptions, io: LifecycleIO): TypedNameConfirmation {
  return {
    prefix: `${opts.bin} ${COMPOSE_VERB_COMMANDS.destroy}`,
    yes: opts.yes === true,
    interactive: process.stdin.isTTY === true || io.ask !== undefined,
    ask: io.ask ?? prompt.ask,
  };
}

async function confirmByName(
  confirmation: TypedNameConfirmation,
  io: LifecycleIO,
  name: string,
  noun: string,
  explain: () => void,
): Promise<boolean> {
  if (confirmation.yes) return true;
  if (!confirmation.interactive) {
    io.stderr(
      `${confirmation.prefix}: refusing to destroy \`${name}\` without a terminal — ` +
        "re-run with --yes to confirm non-interactively\n",
    );
    return false;
  }
  io.stdout(`\n${prompt.bold(`${confirmation.prefix} — ${name}`)}\n\n`);
  explain();
  const answer = (await confirmation.ask(`Type the ${noun} name \`${name}\` to destroy it:`)).trim();
  if (answer !== name) {
    io.stderr(`${confirmation.prefix}: aborted — nothing was removed\n`);
    return false;
  }
  return true;
}

export async function destroyBrain(
  confirmation: TypedNameConfirmation & { keepVolume: boolean },
  io: LifecycleIO,
  provider: Pick<DockerHandProvider, "destroyBrain">,
  brain: BrainNode,
): Promise<number> {
  const keep = confirmation.keepVolume;
  const inHostFolder = isHostFolder(brain.volume);
  const confirmed = await confirmByName(confirmation, io, brain.name, "brain", () => {
    if (inHostFolder) {
      io.stdout(`\`docker rm -f\` removes the brain container ${brain.container}. The host folder of its home stays:\n\n  ${brain.volume}\n\n`);
      return;
    }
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
    io.stderr(`${confirmation.prefix}: ${removed.error}\n`);
    return 1;
  }
  const volume = keep ? `kept the volume ${brain.volume}` : `the volume ${brain.volume}`;
  const home = inHostFolder ? `kept the host folder ${brain.volume}` : volume;
  io.stdout(`destroyed the brain ${brain.name}: removed the container ${brain.container} and ${home}\n`);
  return 0;
}

export async function runDestroy(opts: DestroyOptions, io: LifecycleIO): Promise<number> {
  if (runningInsideSandbox()) {
    io.stderr(hostOnlyRefusal(opts.bin, COMPOSE_VERB_COMMANDS.destroy));
    return 1;
  }
  const { root, config } = sandboxEntry(opts, `${opts.bin} ${COMPOSE_VERB_COMMANDS.destroy}`);
  const name = destroyConfirmationPhrase(root);

  const keep = opts.keepVolume === true;
  const confirmed = await confirmByName(lifecycleConfirmation(opts, io), io, name, "sandbox", () => {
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

export interface HandsDestroyFlags {
  args: string[];
  provider?: string;
  operator?: boolean;
}

export function handsDestroyArgs(flags: HandsDestroyFlags): string[] {
  return [
    ...(flags.provider === undefined ? [] : ["--provider", flags.provider]),
    ...(flags.operator === true ? ["--operator"] : []),
    "destroy",
    ...flags.args,
  ];
}

export interface DestroyCommandOptions extends LifecycleOptions, HandsDestroyFlags {
  handsDeps?: Partial<HandsDeps>;
}

export async function runDestroyCommand(opts: DestroyCommandOptions, io: LifecycleIO): Promise<number> {
  const explicitHand = opts.provider !== undefined || opts.operator === true;
  const name = opts.args.find((token) => !token.startsWith("-"));
  if (!explicitHand && name !== undefined && registeredSandbox(name)) {
    const unknown = opts.args.find(
      (token, i) => i !== opts.args.indexOf(name) && token !== "--yes" && token !== "-y" && token !== "--keep-volume",
    );
    if (unknown !== undefined) {
      io.stderr(`${opts.bin} node destroy: unexpected argument "${unknown}" — a registered sandbox accepts --keep-volume and --yes or -y\n`);
      return 1;
    }
    return runDestroy(
      {
        bin: opts.bin,
        name,
        yes: opts.args.includes("--yes") || opts.args.includes("-y"),
        keepVolume: opts.args.includes("--keep-volume"),
        ...(opts.run !== undefined ? { run: opts.run } : {}),
      },
      io,
    );
  }
  const { runHands } = await import("./hands.js");
  return runHands(handsDestroyArgs(opts), io, opts.handsDeps ?? {}, opts.bin);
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

export function runEscalate(args: string[], opts: LifecycleOptions): number {
  const run = opts.run ?? spawnRunner;
  const root = resolveProjectRoot(opts.cwd);
  const script = join(root, ".agro", "skills", "escalate", "scripts", "escalate.sh");
  if (!existsSync(script)) {
    throw new Error(`escalate script not found at ${script}`);
  }
  const r = run("bash", [script, ...args], {
    stdio: "inherit",
    env: { ...process.env, ...agroEnvPair("PROJECT_ROOT", root) },
  });
  assertSpawned(r, `bash ${script}`);
  return r.status ?? 1;
}
