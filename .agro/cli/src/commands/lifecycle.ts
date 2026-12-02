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
import { getAgroConfigValue, agroConfigPath, readAgroConfig, VOLUME_NAME, type AgroConfig } from "../lib/agro-config.js";
import { resolveProjectRoot } from "../lib/project.js";
import { DEFAULT_SANDBOX_NAME, agroEnvPair, agroEnvValue } from "../lib/layout.js";
import {
  ensureNodeIdentity,
  legacyHomeVolume,
  materialize,
  materializeOptions,
  registryRoot,
  resolveSandboxEntry,
  type SandboxEntry,
} from "../lib/registry.js";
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

export function composeProjectName(config: AgroConfig | undefined): string {
  return fromProcessEnv("SANDBOX_NAME") ?? (config?.name || DEFAULT_CONTAINER_NAME);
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
  const run = opts.run ?? spawnRunner;
  const root = sandboxRoot(opts, `${opts.bin} ${verb}`);
  const script = requireLifecycleScript(root, "docker-compose.sh");
  return withComposeEnvFile(root, (extraArgs) => {
    const r = run("bash", [script, ...extraArgs, ...COMPOSE_VERBS[verb], ...extra], {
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
  const homeVolume = fromProcessEnv("AGRO_HOME_VOLUME") ?? config?.storage?.homeVolume;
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

type DockerOutcome<T> = { ok: true; value: T } | { ok: false; error: string };

function dockerCapture(run: LifecycleRunner, args: string[]): DockerOutcome<string> {
  const r = run("docker", args, { stdio: "capture" });
  if (r.error === undefined && r.status === 0) return { ok: true, value: r.stdout ?? "" };
  const detail = (r.stderr ?? "").trim() || r.error?.message || `exit ${r.status ?? "unknown"}`;
  return { ok: false, error: `docker ${args.slice(0, 2).join(" ")} failed: ${detail}` };
}

function brainNetwork(nodeId: string): string {
  return `agro-net-${nodeId}`;
}

function brainHandFilters(nodeId: string): string[] {
  return ["--filter", "label=agro.hand=1", "--filter", `label=agro.brain=${nodeId}`];
}

function attachedHands(run: LifecycleRunner, nodeId: string): DockerOutcome<AttachedHand[]> {
  const listed = dockerCapture(run, [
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

function removeHands(run: LifecycleRunner, nodeId: string, hands: AttachedHand[]): DockerOutcome<void> {
  for (const hand of hands) {
    const removed = dockerCapture(run, ["rm", "-f", hand.id]);
    if (!removed.ok) return removed;
    const repository = `agro-hand-${hand.name}`;
    const tags = dockerCapture(run, ["image", "ls", "--format", "{{.Tag}}", repository]);
    if (!tags.ok) return tags;
    for (const tag of tags.value.split(/\s+/).filter((value) => value.startsWith("fork"))) {
      const image = dockerCapture(run, ["image", "rm", `${repository}:${tag}`]);
      if (!image.ok) return image;
    }
  }
  const volumes = dockerCapture(run, ["volume", "ls", "-q", ...brainHandFilters(nodeId)]);
  if (!volumes.ok) return volumes;
  for (const volume of volumes.value.split(/\s+/).filter((value) => value !== "")) {
    const removed = dockerCapture(run, ["volume", "rm", volume]);
    if (!removed.ok) return removed;
  }
  return { ok: true, value: undefined };
}

export function destroyConfirmationPhrase(root: string): string {
  return sandboxName(root);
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
    const interactive = process.stdin.isTTY === true || io.ask !== undefined;
    if (!interactive) {
      io.stderr(
        `${opts.bin} destroy: refusing to destroy \`${name}\` without a terminal — ` +
          "re-run with --yes to confirm non-interactively\n",
      );
      return 1;
    }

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

    if (nodeId !== undefined) {
      io.stdout(`\`down -v\` also removes the brain network ${brainNetwork(nodeId)}.\n\n`);
    }
    if (hands.length > 0) {
      io.stdout(
        "--with-hands first removes these hands with their volumes and fork images:\n\n" +
          `  ${hands.map((hand) => hand.name).join("\n  ")}\n\n`,
      );
    }

    const askFn = io.ask ?? prompt.ask;
    const answer = (await askFn(`Type the sandbox name \`${name}\` to destroy it:`)).trim();
    if (answer !== name) {
      io.stderr(`${opts.bin} destroy: aborted — nothing was removed\n`);
      return 1;
    }
  }

  if (nodeId !== undefined && hands.length > 0) {
    const removed = removeHands(run, nodeId, hands);
    if (!removed.ok) {
      io.stderr(`${opts.bin} destroy: ${removed.error}; the brain was not destroyed\n`);
      return 1;
    }
    io.stdout(`removed ${hands.length} hand(s): ${hands.map((hand) => hand.name).join(", ")}\n`);
  }

  const code = runComposeVerb("destroy", { ...opts, name: basename(root) });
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
