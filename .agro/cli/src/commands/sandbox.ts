import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { messageOf, spawnRunner, type LifecycleRunner } from "../lib/execution/runner.js";
import {
  configCheckout,
  defaultAgroConfig,
  getAgroConfigValue,
  AGRO_CONFIG_FIELDS,
  SANDBOX_RUNTIME,
  agroConfigPath,
  readAgroConfig,
  writeAgroConfig,
  type AgroConfig,
} from "../lib/agro-config.js";
import { nonEmpty } from "../lib/execution/index.js";
import * as prompt from "../lib/prompt.js";
import {
  assertHostnameFits,
  assertSandboxName,
  ENTRY_NAME,
  ensureNodeIdentity,
  entryRoot,
  materialize,
  materializeOptions,
  nextDefaultName,
  readSandboxEntry,
  withNodeIdentity,
} from "../lib/registry.js";
import { composeProjectName, runSandbox, type LifecycleIO } from "./lifecycle.js";

export interface SandboxIO extends LifecycleIO {
  ask?: (q: string) => Promise<string>;
}

export interface SandboxCreateOptions {
  bin: string;
  name?: string;
  checkout?: string;
  homeMount?: string;
  yes?: boolean;
  dockerSocket?: boolean;
  image?: boolean;
  imageRef?: string;
  noBuild?: boolean;
  printArgv?: boolean;
  cwd?: string;
  run?: LifecycleRunner;
  hostname?: string;
}

export interface SandboxInstallOptions extends SandboxCreateOptions {
  runtime: string;
}

function hostTimezone(): string {
  const tz = process.env.TZ;
  return tz !== undefined && tz !== "" ? tz : "UTC";
}

function gitIdentity(run: LifecycleRunner, key: string): string {
  let result;
  try {
    result = run("git", ["config", "--global", key], { stdio: "capture" });
  } catch {
    return "";
  }
  if (result.error || result.status !== 0) return "";
  return (result.stdout ?? "").trim();
}

function isBuildCapable(repo: string | undefined): boolean {
  return repo !== undefined && existsSync(join(repo, ".devcontainer", "Dockerfile"));
}

function prepareHomeMount(value: string): string {
  const path = resolve(value);
  if (existsSync(path)) {
    if (!statSync(path).isDirectory()) {
      throw new Error(`--home-mount path exists and is not a directory: ${path}`);
    }
    return path;
  }
  mkdirSync(path, { recursive: true });
  return path;
}

function readSeedConfig(repo: string | undefined): AgroConfig | undefined {
  if (repo === undefined) return undefined;
  const file = agroConfigPath(repo);
  return existsSync(file) ? readAgroConfig(file) : undefined;
}

function assertInstallName(name: string, host: string, existing: AgroConfig | undefined): void {
  if (existing === undefined) return assertSandboxName(name, host);
  assertHostnameFits(name);
}

function readEntryConfig(name: string, command: string): AgroConfig | undefined {
  if (!ENTRY_NAME.test(name)) return undefined;
  const root = entryRoot(name);
  return existsSync(agroConfigPath(root)) ? readSandboxEntry(root, command) : undefined;
}

function assignSetting(target: AgroConfig, path: string, value: unknown): void {
  const segments = path.split(".");
  let cursor = target as unknown as Record<string, unknown>;
  for (const segment of segments.slice(0, -1)) {
    const section = cursor[segment];
    if (!section || typeof section !== "object" || Array.isArray(section)) cursor[segment] = {};
    cursor = cursor[segment] as Record<string, unknown>;
  }
  cursor[segments[segments.length - 1]] = value;
}

function overlaySettings(target: AgroConfig, source: AgroConfig | undefined): AgroConfig {
  if (source === undefined) return target;
  for (const field of AGRO_CONFIG_FIELDS) {
    const value = getAgroConfigValue(source, field.path);
    if (value !== undefined) assignSetting(target, field.path, value);
  }
  return target;
}

function mergeSettings(...sources: (AgroConfig | undefined)[]): AgroConfig | undefined {
  const present = sources.filter((source): source is AgroConfig => source !== undefined);
  if (present.length === 0) return undefined;
  const merged: AgroConfig = { version: 1 };
  for (const source of present) overlaySettings(merged, source);
  return merged;
}

function seedConfig(
  name: string,
  checkout: string | undefined,
  seed: AgroConfig | undefined,
  run: LifecycleRunner,
): AgroConfig {
  const config = overlaySettings(defaultAgroConfig(name), seed);
  config.name = name;
  if (checkout !== undefined) config.checkout = checkout;
  config.timezone = nonEmpty(seed?.timezone) ?? hostTimezone();
  config.git = {
    userName: nonEmpty(seed?.git?.userName) ?? gitIdentity(run, "user.name"),
    userEmail: nonEmpty(seed?.git?.userEmail) ?? gitIdentity(run, "user.email"),
  };
  config.image = {
    ...config.image,
    mode: seed?.image?.mode ?? (isBuildCapable(configCheckout(config)) ? "build" : "image"),
  };
  return config;
}

async function runWizard(config: AgroConfig, io: SandboxIO, host: string, command: string): Promise<void> {
  const ask = io.ask ?? prompt.ask;
  const { askDefaulted, askYesNo } = prompt;

  config.name = await askDefaulted(ask, "Sandbox name", config.name ?? "");
  assertInstallName(config.name, host, readEntryConfig(config.name, command));
  config.timezone = await askDefaulted(ask, "Timezone", config.timezone ?? "UTC");
  config.git = {
    userName: await askDefaulted(ask, "Git user name", config.git?.userName ?? ""),
    userEmail: await askDefaulted(ask, "Git user email", config.git?.userEmail ?? ""),
  };

  const ssh = await askYesNo(
    ask,
    "Enable sshd for direct container SSH?",
    config.access?.ssh === true,
  );
  const access = { ...config.access, ssh };
  if (ssh) {
    const port = Number(
      await askDefaulted(ask, "SSH host port", String(config.access?.sshPort ?? 2222)),
    );
    if (Number.isInteger(port) && port >= 1 && port <= 65535) access.sshPort = port;
  }
  config.access = access;

  const homePath = await askDefaulted(
    ask,
    "Host path for /home/sandbox (blank keeps the Docker-managed volume)",
    config.storage?.homePath ?? "",
  );
  if (homePath !== "") config.storage = { ...config.storage, homePath: resolve(homePath) };
}

export async function runSandboxInstall(
  opts: SandboxInstallOptions,
  io: SandboxIO,
): Promise<number> {
  const { runtime, ...createOpts } = opts;
  if (runtime !== SANDBOX_RUNTIME) {
    io.stderr(
      `${opts.bin} sandbox install: unknown runtime "${runtime}" — the only runtime is ${SANDBOX_RUNTIME}\n`,
    );
    return 1;
  }
  io.stderr(
    `\`${opts.bin} sandbox install docker\` is an alias of \`${opts.bin} sandbox create\`. The alias goes away in the next release.\n`,
  );
  return await runSandboxCreate(createOpts, io);
}

async function confirmDockerSocket(opts: SandboxCreateOptions, io: SandboxIO): Promise<boolean> {
  io.stderr(
    `${opts.bin} sandbox create: warning: --docker-socket mounts the host Docker socket. The socket gives the sandbox root access on the host.\n`,
  );
  if (opts.yes === true) return true;
  if (process.stdin.isTTY !== true && io.ask === undefined) {
    io.stderr(`${opts.bin} sandbox create: --docker-socket needs --yes when no terminal is attached\n`);
    return false;
  }
  if (await prompt.askYesNo(io.ask ?? prompt.ask, "Mount the host Docker socket?", false)) return true;
  io.stderr(`${opts.bin} sandbox create: --docker-socket not confirmed. No entry is written.\n`);
  return false;
}

export async function runSandboxCreate(
  opts: SandboxCreateOptions,
  io: SandboxIO,
): Promise<number> {
  const run = opts.run ?? spawnRunner;
  if (opts.dockerSocket === true && !(await confirmDockerSocket(opts, io))) return 1;

  const checkout = opts.checkout === undefined ? undefined : resolve(opts.checkout);
  if (checkout !== undefined && !existsSync(checkout)) {
    io.stderr(`${opts.bin} sandbox create: --checkout directory does not exist: ${checkout}\n`);
    return 1;
  }

  const repoSeed = readSeedConfig(checkout);
  const name = opts.name ?? repoSeed?.name ?? nextDefaultName(run);
  const host = opts.hostname ?? hostname();
  const command = `${opts.bin} sandbox create`;
  const existing = readEntryConfig(name, command);
  try {
    if (existing === undefined) assertSandboxName(name, host);
  } catch (error) {
    io.stderr(`${command}: ${messageOf(error)}\n`);
    return 1;
  }

  const config = seedConfig(name, checkout, mergeSettings(existing, repoSeed), run);

  const buildRequested =
    config.image?.mode === "build" &&
    opts.noBuild !== true &&
    opts.image !== true &&
    opts.imageRef === undefined;
  if (buildRequested && !isBuildCapable(configCheckout(config))) {
    const target = configCheckout(config) ?? resolve(opts.checkout ?? ".");
    io.stderr(
      `${opts.bin} sandbox create: image.mode is "build" but ${join(target, ".devcontainer", "Dockerfile")} ` +
        "does not exist — point --checkout <dir> at a harness checkout that has .devcontainer/Dockerfile, " +
        'or set image.mode to "image" to run the prebuilt image\n',
    );
    return 1;
  }

  if (opts.homeMount !== undefined) {
    try {
      config.storage = { ...config.storage, homePath: prepareHomeMount(opts.homeMount) };
    } catch (error) {
      io.stderr(`${opts.bin} sandbox create: ${messageOf(error)}\n`);
      return 1;
    }
  }

  const interactive =
    opts.yes !== true && (process.stdin.isTTY === true || io.ask !== undefined);
  const homePathBeforeWizard = config.storage?.homePath;
  if (interactive) {
    prompt.header("Configure the sandbox  (press Enter to accept the shown default)");
    await runWizard(config, io, host, command);
    const chosen = config.storage?.homePath;
    if (chosen !== undefined && chosen !== homePathBeforeWizard) {
      try {
        config.storage = { ...config.storage, homePath: prepareHomeMount(chosen) };
      } catch (error) {
        io.stderr(
          `${opts.bin} sandbox create: ${messageOf(error)}\n`,
        );
        return 1;
      }
    }
  }

  if (opts.dockerSocket === true) config.access = { ...config.access, dockerSocket: true };

  if (opts.imageRef !== undefined) {
    config.image = { ...config.image, ref: opts.imageRef, mode: "image" };
  }

  const useNoBuild =
    opts.noBuild === true || !(configCheckout(config) !== undefined && config.image?.mode === "build");
  const sandboxOpts = {
    bin: opts.bin,
    run,
    ...(opts.image === true ? { image: true } : {}),
    ...(opts.imageRef !== undefined ? { imageRef: opts.imageRef } : {}),
    ...(useNoBuild ? { noBuild: true } : {}),
  };

  const root = entryRoot(config.name as string);
  const entry = readEntryConfig(config.name as string, command);
  const target = entry === undefined || opts.printArgv === true
    ? entry
    : ensureNodeIdentity(root, entry, composeProjectName(entry));
  try {
    assertInstallName(config.name as string, host, target);
  } catch (error) {
    io.stderr(`${command}: ${messageOf(error)}\n`);
    return 1;
  }
  const identified = withNodeIdentity(
    { ...config, nodeId: target?.nodeId, storage: { ...config.storage, homeVolume: target?.storage?.homeVolume } },
    target === undefined ? undefined : composeProjectName(target),
  );

  if (opts.printArgv === true) {
    const preview = mkdtempSync(join(tmpdir(), "oh-sandbox-preview-"));
    try {
      writeAgroConfig(preview, identified);
      materialize(preview, materializeOptions(config));
      return await runSandbox({ ...sandboxOpts, cwd: preview, printArgv: true }, io);
    } finally {
      rmSync(preview, { recursive: true, force: true });
    }
  }

  mkdirSync(root, { recursive: true });
  writeAgroConfig(root, identified);
  materialize(root, materializeOptions(config));

  const code = await runSandbox({ ...sandboxOpts, cwd: root }, io);
  if (code === 0) {
    io.stdout(`next: ${opts.bin} shell ${config.name}\n`);
  }
  return code;
}

export { runSandboxList } from "./sandbox-list.js";
export type { SandboxListOptions } from "./sandbox-list.js";
