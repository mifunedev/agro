import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, sep } from "node:path";
import {
  ExecutionExitError,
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
import { renderComposeEnv, renderComposeVars } from "../lib/config-render.js";
import { getAgroConfigValue, agroConfigPath, readAgroConfig, VOLUME_NAME, type AgroConfig } from "../lib/agro-config.js";
import { resolveProjectRoot } from "../lib/project.js";
import { DEFAULT_SANDBOX_NAME, agroEnvPair, agroEnvValue } from "../lib/layout.js";
import {
  ensureNodeIdentity,
  entryRoot,
  legacyHomeVolume,
  listEntries,
  materialize,
  materializeOptions,
  readSandboxEntry,
  registryRoot,
  resolveSandboxEntry,
  type SandboxEntry,
} from "../lib/registry.js";
import { ensureSandboxPassword } from "../lib/secrets.js";
import type { HandOutcome } from "../lib/hands/provider.js";
import type { HandShell } from "./hands.js";
import * as prompt from "../lib/prompt.js";
import { AGRO_VERSION, officialImageRef } from "../lib/version.js";
import { BRAIN_LABEL, brainHandFilters, brainNetwork, dockerCall, HAND_PREFIX } from "../lib/hands/docker-provider.js";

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

const ENTRY_IDENTITY_KEYS = ["SANDBOX_NAME", "AGRO_NODE_ID", "AGRO_HOME_VOLUME"] as const;

export function composeChildEnv(
  root: string,
  overrides: Record<string, string> = {},
): NodeJS.ProcessEnv | undefined {
  const file = agroConfigPath(root);
  if (!existsSync(file)) {
    return Object.keys(overrides).length === 0 ? undefined : { ...process.env, ...overrides };
  }
  const config = readAgroConfig(file);
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of ENTRY_IDENTITY_KEYS) delete env[key];
  for (const { key, value } of renderComposeVars(config)) env[key] = value;
  env.SANDBOX_NAME = config.name || DEFAULT_SANDBOX_NAME;
  return { ...env, ...overrides };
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
  if (!existsSync(agroConfigPath(entry.root))) return entry;
  const config = ensureNodeIdentity(entry.root, entry.config, composeProjectName(entry.config));
  materialize(entry.root, materializeOptions(config), config);
  return { root: entry.root, config };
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
  const env = composeChildEnv(root, imageRef === undefined ? {} : agroEnvPair("SANDBOX_IMAGE", imageRef));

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
  return configuredString(root, "name");
}

export function containerNameFor(configuredName: string | undefined): string {
  return configuredName || (fromProcessEnv("SANDBOX_NAME") ?? DEFAULT_CONTAINER_NAME);
}

export function composeProjectName(config: AgroConfig | undefined): string {
  return containerNameFor(config?.name);
}

export function sandboxContainerName(root: string): string {
  return containerNameFor(configuredContainerName(root));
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
  return { root, container: sandboxContainerName(root) };
}

export const SHELL_ENTRY =
  'cd ~/.agro/workspaces/harness 2>/dev/null || cd ~/harness 2>/dev/null || cd ~; s=$(getent passwd "$(id -un)" 2>/dev/null | cut -d: -f7); exec "${s:-/bin/sh}" -l';

export type HandShellResolver = (ref: string, provider: string | undefined) => Promise<HandOutcome<HandShell>>;

export interface ShellOptions extends SandboxTargetOptions {
  provider?: string;
  resolveHand?: HandShellResolver;
  inContainer?: () => boolean;
}

interface DockerNode {
  container: string;
  state: string;
  name: string;
  handName: string;
  role: string;
}

const DOCKER_NODE_FORMAT =
  '{{.Names}}\t{{.State}}\t{{.Label "agro.name"}}\t{{.Label "agro.hand.name"}}\t{{.Label "agro.role"}}';

function dockerNodes(run: LifecycleRunner): DockerNode[] {
  const r = run("docker", ["ps", "-a", "--filter", "label=agro.node=1", "--format", DOCKER_NODE_FORMAT], {
    stdio: "capture",
  });
  if (r.error || r.status !== 0) return [];
  return (r.stdout ?? "")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const [container = "", state = "", name = "", handName = "", role = ""] = line.trim().split("\t");
      return { container, state, name: name === "" ? container : name, handName, role };
    });
}

function attachShell(bin: string, run: LifecycleRunner, cmd: string, args: string[]): number {
  const r = run(cmd, args, { stdio: "inherit" });
  if (r.error?.code === "ENOENT") {
    throw new Error(`${cmd} is required for \`${bin} shell\` but was not found on PATH`);
  }
  assertSpawned(r, cmd);
  return r.status ?? 1;
}

function openContainer(
  bin: string,
  run: LifecycleRunner,
  io: LifecycleIO,
  node: Pick<DockerNode, "container" | "handName" | "role"> & { state: string | undefined },
  name: string,
): number {
  const { container, state } = node;
  if (state !== undefined && state !== "running") {
    const hand = node.role === "hand";
    const status = state === "paused" ? "paused" : "stopped";
    const remedy = hand
      ? `${bin} hands resume ${node.handName === "" ? name : node.handName}`
      : state === "paused"
        ? `docker unpause ${container}`
        : `${bin} restart ${name}`;
    io.stderr(`${bin} shell: ${name} is ${status}. Run \`${remedy}\`.\n`);
    return 1;
  }
  return attachShell(bin, run, "docker", ["exec", "-it", "--user", "sandbox", container, "sh", "-c", SHELL_ENTRY]);
}

function foundLine(found: string[]): string {
  return found.length === 0 ? "Found no nodes." : `Found: ${[...new Set(found)].sort().join(", ")}.`;
}

export async function runShell(opts: ShellOptions, io: LifecycleIO): Promise<number> {
  const run = opts.run ?? spawnRunner;
  const { bin, name } = opts;
  const command = `${bin} shell`;
  const local = opts.provider === undefined;
  if (opts.provider === "docker" && name !== undefined) {
    const inContainer = opts.inContainer ?? (await import("./hands.js")).insideContainer;
    if (!inContainer()) {
      const hands = dockerNodes(run).filter((n) => n.role === "hand");
      const hand = hands.find((n) => n.handName === name) ?? hands.find((n) => n.name === name);
      if (hand !== undefined) return openContainer(bin, run, io, hand, name);
      io.stderr(`${bin} shell: no docker hand named ${name}. ${foundLine(hands.map((n) => n.handName || n.name))}\n`);
      return 1;
    }
  }
  const entries = local ? listEntries() : [];
  const isEntry = name !== undefined && entries.includes(name);
  if (isEntry) readSandboxEntry(entryRoot(name), command);
  const unnamed = local && name === undefined ? resolveSandboxTarget(opts, command) : undefined;
  const nodes = local ? dockerNodes(run) : [];
  const openEntry = ({ root, container }: SandboxTarget): number => {
    const node = nodes.find((n) => n.container === container);
    return openContainer(
      bin,
      run,
      io,
      { container, state: node?.state, handName: node?.handName ?? "", role: node?.role ?? "brain" },
      name ?? basename(root),
    );
  };
  if (unnamed !== undefined) return openEntry(unnamed);
  if (local && name !== undefined) {
    const node = nodes.find((n) => n.name === name) ?? nodes.find((n) => n.handName === name);
    if (node !== undefined) return openContainer(bin, run, io, node, name);
    if (isEntry) return openEntry(resolveSandboxTarget(opts, command));
  }
  if (name === undefined) {
    io.stderr(`${bin} shell: --provider needs a hand name\n`);
    return 1;
  }
  const resolveHand = opts.resolveHand ?? (await import("./hands.js")).resolveHandShell;
  const hand = await resolveHand(name, opts.provider);
  if (hand.ok) {
    return attachShell(bin, run, "ssh", ["-t", ...hand.value.options, "--", hand.value.dest, SHELL_ENTRY]);
  }
  if (local) {
    io.stderr(`${bin} shell: no node named ${name}. ${foundLine([...nodes.map((n) => n.name), ...entries])}\n`);
  }
  io.stderr(`${bin} shell: ${hand.error}\n`);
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
  const root = sandboxRoot(opts, `${opts.bin} ${verb}`);
  return runComposeAt(root, [...COMPOSE_VERBS[verb], ...extra], opts.run, verb);
}

export function runComposeAt(
  root: string,
  args: string[],
  run: LifecycleRunner = spawnRunner,
  label: string = args[0] ?? "",
): number {
  const script = requireLifecycleScript(root, "docker-compose.sh");
  const env = composeChildEnv(root);
  return withComposeEnvFile(root, (extraArgs) => {
    const r = run("bash", [script, ...extraArgs, ...args], { stdio: "inherit", ...(env ? { env } : {}) });
    assertSpawned(r, `bash ${script} ${label}`);
    return r.status ?? 1;
  });
}

export function runComposeConfig(opts: SandboxTargetOptions, extra: string[] = []): number {
  const root = sandboxRoot(opts, `${opts.bin} compose config`);
  return runComposeAt(root, ["config", ...extra], opts.run);
}

const VOLUME_KEY_LINE = new RegExp(`^ {2}(${VOLUME_NAME.source.slice(1, -1)}):\\s*$`);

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
    const match = VOLUME_KEY_LINE.exec(line);
    if (match) names.push(match[1]);
  }
  return names;
}

export function namedVolumeNames(root: string, config: AgroConfig | undefined): string[] {
  const project = composeProjectName(config);
  const homeVolume = config === undefined ? fromProcessEnv("AGRO_HOME_VOLUME") : config.storage?.homeVolume;
  return namedVolumes(root).map((volume) =>
    volume === "workspace" ? (homeVolume ?? legacyHomeVolume(project)) : `${project}_${volume}`,
  );
}

export interface DestroyOptions extends SandboxTargetOptions {
  yes?: boolean;
  withHands?: boolean;
}

interface AttachedHand {
  id: string;
  name: string;
}

function attachedHands(run: LifecycleRunner, nodeId: string): HandOutcome<AttachedHand[]> {
  const listed = dockerCall(run, [
    "ps",
    "-a",
    ...brainHandFilters(nodeId),
    "--format",
    '{{.ID}}\t{{.Label "agro.hand.name"}}',
  ]);
  if (!listed.ok) return listed;
  const hands = listed.value
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const [id = "", name = ""] = line.trim().split("\t");
      return { id, name: name === "" ? id : name };
    });
  return { ok: true, value: hands };
}

function removeHands(run: LifecycleRunner, nodeId: string, hands: AttachedHand[]): HandOutcome<void> {
  for (const hand of hands) {
    const removed = dockerCall(run, ["rm", "-f", hand.id]);
    if (!removed.ok) return removed;
  }
  const images = dockerCall(run, ["image", "ls", "--filter", `label=${BRAIN_LABEL}=${nodeId}`, "--format", "{{.Repository}}:{{.Tag}}"]);
  if (!images.ok) return images;
  const forks = images.value.split(/\s+/).filter((ref) => {
    const [repository = "", tag = ""] = ref.split(":");
    return repository.startsWith(HAND_PREFIX) && tag.startsWith("fork");
  });
  for (const fork of forks) {
    const image = dockerCall(run, ["image", "rm", fork]);
    if (!image.ok) return image;
  }
  const volumes = dockerCall(run, ["volume", "ls", "-q", ...brainHandFilters(nodeId)]);
  if (!volumes.ok) return volumes;
  for (const volume of volumes.value.split(/\s+/).filter((value) => value !== "")) {
    const removed = dockerCall(run, ["volume", "rm", volume]);
    if (!removed.ok) return removed;
  }
  return { ok: true, value: undefined };
}

function entryHomeVolume(config: AgroConfig): string | undefined {
  const homePath = config.storage?.homePath;
  return homePath !== undefined && homePath !== "" ? undefined : config.storage?.homeVolume;
}

function existsByName(run: LifecycleRunner, kind: "volume" | "network", name: string): HandOutcome<boolean> {
  const listed = dockerCall(run, [kind, "ls", "--filter", `name=^${name}$`, "--format", "{{.Name}}"]);
  if (!listed.ok) return listed;
  return { ok: true, value: listed.value.split("\n").some((line) => line.trim() === name) };
}

function removeLeftovers(run: LifecycleRunner, config: AgroConfig): string[] {
  const problems: string[] = [];
  const volume = entryHomeVolume(config);
  if (volume !== undefined) {
    const found = existsByName(run, "volume", volume);
    if (!found.ok) problems.push(found.error);
    else if (found.value) {
      const removed = dockerCall(run, ["volume", "rm", volume]);
      if (!removed.ok) problems.push(`could not remove the volume ${volume}: ${removed.error}`);
    }
  }
  if (config.nodeId !== undefined) {
    const network = brainNetwork(config.nodeId);
    const found = existsByName(run, "network", network);
    if (!found.ok) problems.push(found.error);
    else if (found.value) {
      const attached = dockerCall(run, ["network", "inspect", "-f", "{{len .Containers}}", network]);
      if (!attached.ok) problems.push(attached.error);
      else if (attached.value.trim() !== "0") {
        problems.push(`the network ${network} still has ${attached.value.trim()} attached container(s)`);
      } else {
        const removed = dockerCall(run, ["network", "rm", network]);
        if (!removed.ok) problems.push(`could not remove the network ${network}: ${removed.error}`);
      }
    }
  }
  return problems;
}

export function destroyConfirmationPhrase(root: string): string {
  return sandboxContainerName(root);
}

export async function runDestroy(opts: DestroyOptions, io: LifecycleIO): Promise<number> {
  if (runningInsideSandbox()) {
    io.stderr(hostOnlyRefusal(opts.bin, "destroy"));
    return 1;
  }
  const { root, config } = sandboxEntry(opts, `${opts.bin} destroy`);
  const name = destroyConfirmationPhrase(root);
  const run = opts.run ?? spawnRunner;
  const nodeId = config.nodeId;
  if (opts.yes !== true && process.stdin.isTTY !== true && io.ask === undefined) {
    io.stderr(
      `${opts.bin} destroy: refusing to destroy \`${name}\` without a terminal — ` +
        "re-run with --yes to confirm non-interactively\n",
    );
    return 1;
  }
  let hands: AttachedHand[] = [];
  if (nodeId !== undefined) {
    const listed = attachedHands(run, nodeId);
    if (!listed.ok) {
      io.stderr(`${opts.bin} destroy: ${listed.error}\n`);
      return 1;
    }
    hands = listed.value;
    if (hands.length > 0 && opts.withHands !== true) {
      io.stderr(
        `${opts.bin} destroy: refusing to destroy \`${name}\` while hands are attached to ${brainNetwork(nodeId)}:\n\n` +
          `  ${hands.map((hand) => hand.name).join("\n  ")}\n\n` +
          `Remove them with \`${opts.bin} hands destroy <hand>\`, or re-run with --with-hands to remove them too.\n`,
      );
      return 1;
    }
  }

  if (opts.yes !== true) {
    const homePath = config.storage?.homePath;
    io.stdout(`\n${prompt.bold(`${opts.bin} destroy — ${name}`)}\n\n`);

    if (homePath !== undefined && homePath !== "") {
      io.stdout("`docker compose down -v` removes the containers.\n");
      io.stdout(
        `This sandbox keeps its home on a host bind at ${homePath}, which \`down -v\`\n` +
          "does not touch — every agent CLI login, the gh CLI token, and the SSH keys\n" +
          "stay there. Delete that directory yourself if you also want them gone.\n\n",
      );
    } else {
      const volumes = namedVolumeNames(root, config);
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

    if (nodeId !== undefined && config.access?.egress !== "allowlist") {
      io.stdout(`It also removes the brain network ${brainNetwork(nodeId)}.\n\n`);
    }
    if (hands.length > 0) {
      io.stdout(
        "--with-hands first removes these hands with their volumes and fork images:\n\n" +
          `  ${hands.map((hand) => hand.name).join("\n  ")}\n\n`,
      );
    }
    if (nodeId !== undefined && opts.withHands === true) {
      io.stdout("--with-hands also removes leftover hand volumes and fork images of this brain.\n\n");
    }

    const askFn = io.ask ?? prompt.ask;
    const answer = (await askFn(`Type the sandbox name \`${name}\` to destroy it:`)).trim();
    if (answer !== name) {
      io.stderr(`${opts.bin} destroy: aborted — nothing was removed\n`);
      return 1;
    }
  }

  if (nodeId !== undefined && opts.withHands === true) {
    const removed = removeHands(run, nodeId, hands);
    if (!removed.ok) {
      io.stderr(`${opts.bin} destroy: ${removed.error}; the brain was not destroyed\n`);
      return 1;
    }
    if (hands.length > 0) {
      io.stdout(`removed ${hands.length} hand(s): ${hands.map((hand) => hand.name).join(", ")}\n`);
    }
  }

  const code = runComposeVerb("destroy", { ...opts, name: basename(root) });
  if (code !== 0) return code;
  const leftovers = removeLeftovers(run, config);
  if (leftovers.length > 0) {
    io.stderr(
      `${opts.bin} destroy: ${leftovers.join("; ")}. The entry ${root} stays. ` +
        `Fix the cause, then run \`${opts.bin} destroy ${basename(root)} --yes\` again.\n`,
    );
    return 1;
  }
  if (root.startsWith(registryRoot() + sep)) {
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
