import { randomBytes } from "node:crypto";
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, hostname, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { agroConfigPath, InvalidSandboxEntryError, readAgroConfig, type AgroConfig, type RunSettings } from "../lib/agro-config.js";
import { EGRESS_PROXY_IMAGE, EGRESS_SQUID_CONF, egressAllowHosts } from "../lib/egress-policy.js";
import {
  defaultImage,
  EphemeralExecutionTarget,
  HostOnlyError,
  MicrovmExecutionTarget,
  MsbVmExecutionTarget,
  microvmImageRef,
  nonEmpty,
  resolveExecutionTarget,
  runningInsideSandbox,
  type LifecycleRunner,
} from "../lib/execution/index.js";
import {
  assertSpawned,
  exitCodeOf,
  fromSyncRunner,
  messageOf,
  signalExitCode,
  spawnAsyncRunner,
  spawnRunner,
  type AsyncLifecycleRunner,
  type SpawnedChild,
} from "../lib/execution/runner.js";
import { msbNotFound } from "../lib/execution/microvm-target.js";
import { AGRO_VERSION } from "../lib/version.js";
import { resolveSandboxTarget } from "./lifecycle.js";

export interface RunIO {
  stdout: (s: string) => void;
  stderr: (s: string) => void;
}

export type RunIsolation = "container" | "microvm";

export const RUN_ISOLATIONS: readonly RunIsolation[] = ["container", "microvm"];

export interface RunOptions {
  bin: string;
  command: string[];
  image?: string;
  isolation?: RunIsolation;
  sandbox?: string;
  access?: (path: string, mode: number) => void;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  run?: LifecycleRunner;
  runAsync?: AsyncLifecycleRunner;
  signals?: SignalSource;
  graceMs?: number;
  teardownCallTimeoutMs?: number;
  pid?: number;
  hostname?: string;
  runId?: () => string;
  readyIntervalMs?: number;
  readyTimeoutMs?: number;
  sleep?: (ms: number) => Promise<unknown>;
  tempRoot?: string;
  now?: () => number;
  usageLogPath?: string;
  appendUsage?: (path: string, line: string) => void;
  writeRecord?: (path: string, contents: string) => void;
  pidAlive?: (pid: number) => boolean;
  bootTimeMs?: number | null;
  prune?: boolean;
  version?: string;
}

interface RunNetwork {
  network: string;
  networkCreated: boolean;
  containers: string[];
  egress?: EgressProxy;
}

interface EgressProxy {
  network: string;
  networkCreated: boolean;
  container: string;
  started: boolean;
  configDir?: string;
}

const RUN_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
type RunSignal = (typeof RUN_SIGNALS)[number];

export interface SignalSource {
  on(signal: RunSignal, listener: () => void): void;
  off(signal: RunSignal, listener: () => void): void;
}

class RunAborted extends Error {}

interface RunContext {
  id: string;
  opts: RunOptions;
  io: RunIO;
  runAsync: AsyncLifecycleRunner;
  tracked: AsyncLifecycleRunner;
  abort: AbortController;
  firstSignal?: RunSignal;
  escalated: boolean;
  child?: SpawnedChild;
  teardown?: Promise<void>;
  docker?: {
    name: string;
    labels: Record<string, string>;
    commandAttempted: boolean;
    createSpawned: boolean;
    commandRemoval?: Promise<void>;
    net?: RunNetwork;
  };
  vm?: { target: MicrovmExecutionTarget; record?: string; removal?: Promise<void> };
}

async function withRunSignals(ctx: RunContext, body: () => Promise<number>): Promise<number> {
  const signals = ctx.opts.signals ?? process;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let escalation: Promise<void> | undefined;
  function escalate() {
    if (ctx.escalated) return;
    ctx.escalated = true;
    clearTimeout(timer);
    const child = ctx.child;
    if (!child) return;
    if (ctx.docker?.commandAttempted) escalation = removeCommand(ctx, ctx.docker);
    child.kill("SIGKILL");
  }
  const listeners = RUN_SIGNALS.map((sig) => {
    const listener = () => {
      if (ctx.firstSignal) {
        escalate();
        return;
      }
      ctx.firstSignal = sig;
      ctx.abort.abort(new RunAborted());
      if (sig !== "SIGINT" || !process.stdin.isTTY) ctx.child?.kill(sig);
      timer = setTimeout(escalate, ctx.opts.graceMs ?? 10_000);
    };
    signals.on(sig, listener);
    return { sig, listener };
  });
  let code: number;
  try {
    try {
      code = await body();
    } catch (err) {
      if (!ctx.firstSignal) {
        if (err instanceof InvalidSandboxEntryError) throw err;
        ctx.io.stderr(`${ctx.opts.bin} run: ${messageOf(err)}\n`);
      }
      code = 1;
    } finally {
      await teardown(ctx);
      await escalation;
    }
  } finally {
    clearTimeout(timer);
    for (const { sig, listener } of listeners) signals.off(sig, listener);
  }
  return ctx.firstSignal ? signalExitCode(ctx.firstSignal) : code;
}

const PROXY_URL = "http://proxy:3128";

function runRoot(cwd: string, run: LifecycleRunner): string {
  const r = run("git", ["rev-parse", "--show-toplevel"], { stdio: "capture", cwd });
  const top = r.error === undefined && r.status === 0 ? (r.stdout ?? "").trim() : "";
  return top === "" ? cwd : top;
}

async function captured(run: AsyncLifecycleRunner, args: string[], timeoutMs?: number) {
  try {
    const r = await run("docker", args, { stdio: "capture", ...(timeoutMs !== undefined ? { timeoutMs } : {}) });
    if (r.error !== undefined) return { ok: false, detail: r.error.message ?? r.error.code ?? "spawn failed" };
    return { ok: r.status === 0, detail: (r.stderr ?? "").trim(), stdout: r.stdout ?? "" };
  } catch (err) {
    return { ok: false, detail: messageOf(err) };
  }
}

function failure(what: string, detail: string): Error {
  return new Error(detail === "" ? what : `${what}: ${detail}`);
}

function labelFlags(labels: Record<string, string>): string[] {
  return Object.entries(labels).flatMap(([k, v]) => ["--label", `${k}=${v}`]);
}

async function createNetwork(ctx: RunContext, name: string, flags: string[]): Promise<void> {
  const created = await captured(ctx.tracked, ["network", "create", ...flags, ...labelFlags(ctx.docker!.labels), name]);
  if (!created.ok) throw failure(`could not create network ${name}`, created.detail);
}

async function waitReady(ctx: RunContext, args: string[], what: string): Promise<void> {
  const { opts, abort } = ctx;
  const interval = opts.readyIntervalMs ?? 1000;
  const attempts = Math.max(1, Math.ceil((opts.readyTimeoutMs ?? 60_000) / interval));
  for (let attempt = 1; attempt <= attempts; attempt++) {
    if ((await captured(ctx.tracked, args, 10_000)).ok) return;
    abort.signal.throwIfAborted();
    if (attempt < attempts) {
      if (opts.sleep) await opts.sleep(interval);
      else await delay(interval, undefined, { signal: abort.signal });
    }
  }
  throw new Error(`${what} was not ready after ${(attempts * interval) / 1000} s`);
}

function writeProxyConfig(tempRoot: string, hosts: string[]): string {
  const dir = mkdtempSync(join(tempRoot, "agro-run-egress-"));
  try {
    writeFileSync(join(dir, "squid.conf"), EGRESS_SQUID_CONF, { mode: 0o644 });
    writeFileSync(join(dir, "egress-allow.txt"), hosts.map((h) => `${h}\n`).join(""), { mode: 0o644 });
  } catch (err) {
    rmSync(dir, { recursive: true, force: true });
    throw err;
  }
  return dir;
}

async function startProxy(ctx: RunContext, net: RunNetwork, proxy: EgressProxy, config: AgroConfig): Promise<void> {
  proxy.networkCreated = true;
  await createNetwork(ctx, proxy.network, []);
  ctx.abort.signal.throwIfAborted();
  const dir = writeProxyConfig(ctx.opts.tempRoot ?? tmpdir(), egressAllowHosts(config));
  proxy.configDir = dir;
  proxy.started = true;
  const started = await captured(ctx.tracked, [
    "run",
    "-d",
    "--rm",
    "--name",
    proxy.container,
    ...labelFlags(ctx.docker!.labels),
    "--network",
    proxy.network,
    "-v",
    `${join(dir, "squid.conf")}:/etc/squid/squid.conf:ro`,
    "-v",
    `${join(dir, "egress-allow.txt")}:/etc/squid/egress-allow.txt:ro`,
    EGRESS_PROXY_IMAGE,
  ]);
  if (!started.ok) throw failure(`could not start proxy ${proxy.container}`, started.detail);
  const connected = await captured(ctx.tracked, ["network", "connect", "--alias", "proxy", net.network, proxy.container]);
  if (!connected.ok) throw failure(`could not connect proxy ${proxy.container} to ${net.network}`, connected.detail);
}

function serviceContainer(net: RunNetwork, name: string): string {
  return `${net.network}-${name === "cmd" || name === "proxy" ? `svc.${name}` : name}`;
}

async function startServices(ctx: RunContext, settings: RunSettings, net: RunNetwork): Promise<void> {
  for (const [name, service] of Object.entries(settings.services ?? {})) {
    ctx.abort.signal.throwIfAborted();
    const container = serviceContainer(net, name);
    const env = Object.entries(service.env ?? {}).flatMap(([k, v]) => ["-e", `${k}=${v}`]);
    net.containers.push(container);
    const started = await captured(ctx.tracked, [
      "run",
      "-d",
      "--rm",
      "--name",
      container,
      ...labelFlags(ctx.docker!.labels),
      "--network",
      net.network,
      "--network-alias",
      name,
      ...env,
      service.image,
    ]);
    if (!started.ok) throw failure(`could not start service ${name}`, started.detail);
  }
}

async function startNetwork(ctx: RunContext, config: AgroConfig, settings: RunSettings, net: RunNetwork): Promise<void> {
  net.networkCreated = true;
  await createNetwork(ctx, net.network, net.egress === undefined ? [] : ["--internal"]);
  ctx.abort.signal.throwIfAborted();
  if (net.egress !== undefined) await startProxy(ctx, net, net.egress, config);
  await startServices(ctx, settings, net);
  if (net.egress !== undefined) {
    const probe = ["exec", net.egress.container, "bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/3128"];
    await waitReady(ctx, probe, `proxy ${net.egress.container}`);
  }
  for (const [name, service] of Object.entries(settings.services ?? {})) {
    if (service.ready === undefined) continue;
    await waitReady(ctx, ["exec", serviceContainer(net, name), "sh", "-c", service.ready], `service ${name}`);
  }
}

function proxyEnv(settings: RunSettings): Record<string, string> {
  const noProxy = ["localhost", "127.0.0.1", ...Object.keys(settings.services ?? {})].join(",");
  return {
    HTTPS_PROXY: PROXY_URL,
    HTTP_PROXY: PROXY_URL,
    https_proxy: PROXY_URL,
    http_proxy: PROXY_URL,
    NO_PROXY: noProxy,
    no_proxy: noProxy,
    NODE_USE_ENV_PROXY: "1",
  };
}

function reportCleanup(ctx: RunContext, what: string, detail: string): void {
  ctx.io.stderr(`${ctx.opts.bin} run: ${failure(`could not remove ${what}`, detail).message}\n`);
}

function cleanupDocker(ctx: RunContext, args: string[], runner: AsyncLifecycleRunner = ctx.runAsync) {
  return captured(runner, args, ctx.opts.teardownCallTimeoutMs ?? 30_000);
}

async function removeDocker(ctx: RunContext, name: string, network = false, runner: AsyncLifecycleRunner = ctx.runAsync): Promise<boolean> {
  const args = network ? ["network", "rm", name] : ["rm", "-f", name];
  let r = await cleanupDocker(ctx, args, runner);
  if (network && !r.ok && /active endpoints/i.test(r.detail)) {
    await delay(1000);
    r = await cleanupDocker(ctx, args, runner);
  }
  if (!r.ok && !/no such (container|network)|network\s+\S+\s+not found/i.test(r.detail)) {
    reportCleanup(ctx, network ? `network ${name}` : name, r.detail);
    return false;
  }
  return true;
}

function removeCommand(ctx: RunContext, docker: NonNullable<RunContext["docker"]>): Promise<void> {
  return docker.commandRemoval ??= removeDocker(ctx, docker.name).then(() => undefined);
}

function removeMicrovm(ctx: RunContext, vm: NonNullable<RunContext["vm"]>): Promise<void> {
  return vm.removal ??= (async () => {
    try {
      await vm.target.destroy();
    } catch (err) {
      ctx.io.stderr(`${ctx.opts.bin} run: warning: ${messageOf(err)}\n`);
      return;
    }
    if (vm.record === undefined) return;
    try {
      rmSync(vm.record, { force: true });
    } catch (err) {
      reportCleanup(ctx, vm.record, messageOf(err));
    }
  })();
}

async function removeLabeled(ctx: RunContext, filter: string, network = false): Promise<void> {
  const args = network ? ["network", "ls", "-q"] : ["ps", "-aq"];
  const listed = await cleanupDocker(ctx, [...args, "--filter", filter]);
  if (!listed.ok) {
    reportCleanup(ctx, `labeled ${network ? "networks" : "containers"} (${filter})`, listed.detail);
    return;
  }
  for (const id of new Set((listed.stdout ?? "").split(/\s+/).filter(Boolean))) await removeDocker(ctx, id, network);
}

function teardown(ctx: RunContext): Promise<void> {
  return ctx.teardown ??= (async () => {
    const docker = ctx.docker;
    if (docker) {
      const net = docker.net;
      const proxy = net?.egress;
      if (docker.createSpawned) {
        const filter = `label=agro.run.id=${docker.labels["agro.run.id"]}`;
        if (docker.commandAttempted && ctx.firstSignal) await removeCommand(ctx, docker);
        if (proxy?.started) await removeDocker(ctx, proxy.container);
        for (const container of net?.containers ?? []) await removeDocker(ctx, container);
        if (net || ctx.firstSignal) await removeLabeled(ctx, filter);
        if (proxy?.networkCreated) await removeDocker(ctx, proxy.network, true);
        if (net?.networkCreated) await removeDocker(ctx, net.network, true);
        if (net || ctx.firstSignal) await removeLabeled(ctx, filter, true);
      }
      if (proxy?.configDir !== undefined) {
        try {
          rmSync(proxy.configDir, { recursive: true, force: true });
        } catch (err) {
          reportCleanup(ctx, proxy.configDir, messageOf(err));
        }
      }
    }
    if (ctx.vm) await removeMicrovm(ctx, ctx.vm);
  })();
}

export function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

export function bootTimeMs(): number | undefined {
  try {
    const line = readFileSync("/proc/stat", "utf8").split("\n").find((l) => l.startsWith("btime "));
    const seconds = Number(line?.slice("btime ".length));
    return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : undefined;
  } catch {
    return undefined;
  }
}

interface SweepReport {
  removed: string[];
  failed: number;
}

interface LabeledResource {
  id: string;
  runId: string;
  pid: string;
  started: string;
}

const SWEEP_FORMAT = '{{.ID}}\t{{.Label "agro.run.id"}}\t{{.Label "agro.run.pid"}}\t{{.Label "agro.run.started"}}';

function warn(ctx: RunContext, message: string): void {
  ctx.io.stderr(`${ctx.opts.bin} run: warning: ${message}\n`);
}

function runIsDead(ctx: RunContext, pid: number, started: string): boolean {
  const boot = ctx.opts.bootTimeMs === undefined ? bootTimeMs() : ctx.opts.bootTimeMs ?? undefined;
  const startedMs = Date.parse(started);
  if (boot !== undefined && Number.isFinite(startedMs) && startedMs < boot) return true;
  return !(ctx.opts.pidAlive ?? pidAlive)(pid);
}

async function listLabeled(ctx: RunContext, network: boolean, host: string): Promise<LabeledResource[] | "missing" | undefined> {
  const what = network ? "networks" : "containers";
  const args = [...(network ? ["network", "ls"] : ["ps", "-a"]), "--filter", `label=agro.run.host=${host}`, "--format", SWEEP_FORMAT];
  let r;
  try {
    r = await ctx.tracked("docker", args, { stdio: "capture", timeoutMs: ctx.opts.teardownCallTimeoutMs ?? 30_000 });
  } catch (err) {
    if (ctx.abort.signal.aborted) throw err;
    warn(ctx, `could not list labeled ${what}: ${messageOf(err)}`);
    return undefined;
  }
  if (r.error?.code === "ENOENT") return "missing";
  if (r.error !== undefined || r.status !== 0) {
    ctx.abort.signal.throwIfAborted();
    warn(ctx, `could not list labeled ${what}: ${(r.stderr ?? "").trim() || (r.error?.message ?? `exit ${r.status}`)}`);
    return undefined;
  }
  return (r.stdout ?? "").split("\n").filter((line) => line.trim() !== "").map((line) => {
    const [id = "", runId = "", pid = "", started = ""] = line.split("\t");
    return { id: id.trim(), runId: runId.trim(), pid: pid.trim(), started: started.trim() };
  });
}

async function sweepDocker(ctx: RunContext, report: SweepReport): Promise<void> {
  const host = ctx.opts.hostname ?? hostname();
  const kinds: { network: boolean; resources: LabeledResource[] }[] = [];
  for (const network of [false, true]) {
    const listed = await listLabeled(ctx, network, host);
    if (listed === "missing") return;
    if (listed === undefined) {
      report.failed++;
      if (!network) return;
      continue;
    }
    kinds.push({ network, resources: listed });
  }
  const dead = new Map<string, boolean>();
  for (const { resources } of kinds) {
    for (const { runId, pid, started } of resources) {
      if (runId === "" || runId === ctx.id || dead.has(runId)) continue;
      if (!/^[1-9][0-9]*$/.test(pid)) {
        warn(ctx, `kept the resources of run ${runId}: label agro.run.pid is missing or not a number`);
        dead.set(runId, false);
        continue;
      }
      dead.set(runId, runIsDead(ctx, Number(pid), started));
    }
  }
  for (const { network, resources } of kinds) {
    for (const { id, runId } of resources) {
      if (!dead.get(runId)) continue;
      ctx.abort.signal.throwIfAborted();
      if (await removeDocker(ctx, id, network, ctx.tracked)) report.removed.push(`${network ? "network" : "container"} ${id} (run ${runId})`);
      else report.failed++;
    }
  }
}

interface RunRecord {
  id: string;
  pid: number;
  host: string;
  name: string;
  started: string;
}

function readRunRecord(path: string, file: string): RunRecord | undefined {
  try {
    const value: unknown = JSON.parse(readFileSync(path, "utf8"));
    if (value === null || typeof value !== "object") return undefined;
    const { id, pid, host, kind, name, started } = value as Record<string, unknown>;
    if (typeof id !== "string" || `${id}.json` !== file || !/^[A-Za-z0-9._-]+$/.test(id)) return undefined;
    if (typeof pid !== "number" || !Number.isInteger(pid) || pid <= 0) return undefined;
    if (typeof host !== "string" || host === "" || kind !== "microvm" || name !== `agro-run-${id}`) return undefined;
    return { id, pid, host, name, started: typeof started === "string" ? started : "" };
  } catch {
    return undefined;
  }
}

async function sweepRecords(ctx: RunContext, report: SweepReport): Promise<void> {
  const dir = dirname(usageLogPath(ctx.opts.env ?? process.env));
  let files: string[];
  try {
    files = readdirSync(dir).filter((file) => file.endsWith(".json")).sort();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return;
    warn(ctx, `could not read the run records in ${dir}: ${messageOf(err)}`);
    report.failed++;
    return;
  }
  const host = ctx.opts.hostname ?? hostname();
  for (const file of files) {
    if (file === `${ctx.id}.json`) continue;
    const path = join(dir, file);
    const record = readRunRecord(path, file);
    if (record === undefined) {
      warn(ctx, `kept the malformed run record ${path}; check it and delete it by hand`);
      continue;
    }
    if (record.host !== host || !runIsDead(ctx, record.pid, record.started)) continue;
    let r;
    try {
      r = await ctx.tracked("msb", ["rm", "--force", record.name], { stdio: "capture", timeoutMs: ctx.opts.teardownCallTimeoutMs ?? 30_000 });
    } catch (err) {
      if (ctx.abort.signal.aborted) throw err;
      reportCleanup(ctx, `microVM ${record.name}`, messageOf(err));
      report.failed++;
      continue;
    }
    if (r.error?.code === "ENOENT") {
      warn(ctx, `kept the run records in ${dir}: msb is not installed`);
      report.failed++;
      return;
    }
    if (r.error !== undefined || (r.status !== 0 && !msbNotFound(record.name, r.stderr ?? ""))) {
      ctx.abort.signal.throwIfAborted();
      reportCleanup(ctx, `microVM ${record.name}`, (r.stderr ?? "").trim() || (r.error?.message ?? `exit ${r.status}`));
      report.failed++;
      continue;
    }
    try {
      rmSync(path, { force: true });
      report.removed.push(`microVM ${record.name} (run ${record.id})`);
    } catch (err) {
      reportCleanup(ctx, path, messageOf(err));
      report.failed++;
    }
  }
}

async function sweep(ctx: RunContext): Promise<SweepReport> {
  const report: SweepReport = { removed: [], failed: 0 };
  await sweepDocker(ctx, report);
  await sweepRecords(ctx, report);
  return report;
}

function newRunId(opts: RunOptions): string {
  return (opts.runId ?? (() => randomBytes(6).toString("hex")))();
}

interface MicrovmUsage {
  time: string;
  image: string;
  digest: string | null;
  bootToExitMs: number;
  exitCode: number;
}

function usageLogPath(env: NodeJS.ProcessEnv): string {
  return join(nonEmpty(env.AGRO_HOME) ?? join(homedir(), ".agro"), "runs", "microvm.jsonl");
}

function appendUsageLine(path: string, line: string): void {
  mkdirSync(dirname(path), { recursive: true });
  appendFileSync(path, line);
}

async function imageDigest(run: AsyncLifecycleRunner, image: string): Promise<string | null> {
  const r = await run("msb", ["image", "inspect", "--format", "json", image], { stdio: "capture" });
  if (r.error !== undefined || r.status !== 0) return null;
  try {
    const digest: unknown = JSON.parse(r.stdout ?? "").digest;
    return typeof digest === "string" && digest !== "" ? digest : null;
  } catch {
    return null;
  }
}

async function runMicrovm(
  ctx: RunContext,
  run: LifecycleRunner,
  root: string,
  cwd: string,
  config: AgroConfig,
): Promise<number> {
  const { opts, io } = ctx;
  const settings = config.run ?? {};
  if (Object.keys(settings.services ?? {}).length > 0 || config.access?.egress === "allowlist") {
    throw new Error("--isolation microvm with run.services or access.egress \"allowlist\" is not supported yet");
  }
  const image = opts.image ?? nonEmpty(settings.microvm?.image) ?? microvmImageRef(opts.version ?? AGRO_VERSION);
  const id = ctx.id;
  const name = `agro-run-${id}`;
  const target = new MicrovmExecutionTarget({
    worktreeRoot: root,
    image,
    name,
    run,
    runAsync: (cmd, args, options) => args[0] === "run"
      ? ctx.tracked(cmd, args, options) : ctx.runAsync(cmd, args, options),
    destroyTimeoutMs: opts.teardownCallTimeoutMs ?? 30_000,
    ...(opts.access ? { access: opts.access } : {}),
  });
  await target.provision();
  ctx.abort.signal.throwIfAborted();
  const now = opts.now ?? Date.now;
  const started = now();
  const time = new Date(started).toISOString();
  const defaultLog = usageLogPath(opts.env ?? process.env);
  const record = join(dirname(defaultLog), `${id}.json`);
  ctx.vm = { target };
  try {
    mkdirSync(dirname(record), { recursive: true });
    const contents = JSON.stringify({
      id, pid: opts.pid ?? process.pid, host: opts.hostname ?? hostname(), kind: "microvm", name, started: time,
    });
    if (opts.writeRecord) opts.writeRecord(record, contents);
    else writeFileSync(record, contents, { flag: "wx", mode: 0o600 });
    ctx.vm.record = record;
  } catch (err) {
    io.stderr(`${opts.bin} run: warning: could not write the run record: ${messageOf(err)}\n`);
  }
  const { exitCode } = await target.exec({ argv: opts.command, cwd, stdio: "inherit" });
  ctx.abort.signal.throwIfAborted();
  const bootToExitMs = now() - started;
  const digest = await imageDigest(ctx.tracked, image);
  ctx.abort.signal.throwIfAborted();
  const usage: MicrovmUsage = { time, image, digest, bootToExitMs, exitCode };
  try {
    (opts.appendUsage ?? appendUsageLine)(opts.usageLogPath ?? defaultLog, `${JSON.stringify(usage)}\n`);
  } catch (err) {
    io.stderr(`${opts.bin} run: warning: could not write the usage log: ${messageOf(err)}\n`);
  }
  return exitCode;
}

async function runInSandbox(ctx: RunContext, sandbox: string, run: LifecycleRunner, env: NodeJS.ProcessEnv): Promise<number> {
  const { opts, io } = ctx;
  const { root, container } = resolveSandboxTarget({ name: sandbox }, `${opts.bin} run`);
  const target = resolveExecutionTarget({ projectRoot: root, container, run, env });
  if ((await target.status()) !== "ready") {
    io.stderr(`${opts.bin} run: sandbox ${sandbox} is not running — start it with \`${opts.bin} restart ${sandbox}\`\n`);
    return 1;
  }
  const result = await ctx.tracked("docker", ["exec", "-u", "sandbox", container, ...opts.command], { stdio: "inherit" });
  assertSpawned(result, `docker exec ${container}`);
  return exitCodeOf(result);
}

async function runInMicrovm(ctx: RunContext, name: string, run: LifecycleRunner): Promise<number> {
  const { opts, io } = ctx;
  const target = new MsbVmExecutionTarget({ name, run });
  await target.provision();
  if ((await target.status()) !== "ready") {
    io.stderr(`${opts.bin} run: microVM ${name} is not running — start it with \`msb start ${name}\`\n`);
    return 1;
  }
  const result = await ctx.tracked("msb", target.execArgv({ argv: opts.command }), { stdio: "inherit" });
  assertSpawned(result, `msb exec ${name}`);
  return exitCodeOf(result);
}

export async function runRun(opts: RunOptions, io: RunIO): Promise<number> {
  const env = opts.env ?? process.env;
  if (runningInsideSandbox(env)) {
    io.stderr(`${new HostOnlyError(`${opts.bin} run`).message}\n`);
    return 1;
  }
  const run = opts.run ?? spawnRunner;
  const cwd = opts.cwd ?? process.cwd();
  const runAsync = opts.runAsync ?? (opts.run ? fromSyncRunner(opts.run) : spawnAsyncRunner);
  const ctx: RunContext = {
    id: newRunId(opts), opts, io, runAsync, abort: new AbortController(), escalated: false,
    tracked: async (cmd, args, options) => {
      ctx.abort.signal.throwIfAborted();
      try {
        const result = await runAsync(cmd, args, { ...options, onSpawn: (child) => { ctx.child = child; } });
        if (ctx.docker && cmd === "docker" && result.error === undefined &&
            (args[0] === "run" || (args[0] === "network" && args[1] === "create"))) {
          ctx.docker.createSpawned = true;
        }
        return result;
      } finally {
        delete ctx.child;
      }
    },
  };
  if (opts.prune) {
    const report = await sweep(ctx);
    for (const item of report.removed) io.stdout(`removed ${item}\n`);
    return report.failed > 0 ? 1 : 0;
  }
  return withRunSignals(ctx, async () => {
    await sweep(ctx);
    ctx.abort.signal.throwIfAborted();
    if (opts.sandbox !== undefined) {
      return opts.isolation === "microvm"
        ? runInMicrovm(ctx, opts.sandbox, run)
        : runInSandbox(ctx, opts.sandbox, run, env);
    }
    const root = runRoot(cwd, run);
    const config = readAgroConfig(agroConfigPath(root));
    if (opts.isolation === "microvm") return runMicrovm(ctx, run, root, cwd, config);
    const image = opts.image ?? defaultImage(config);
    const settings = config.run ?? {};
    const allowlist = config.access?.egress === "allowlist";
    const id = ctx.id;
    const network = `agro-run-${id}`;
    const name = `${network}-cmd`;
    const labels = {
      "agro.run.id": id,
      "agro.run.pid": String(opts.pid ?? process.pid),
      "agro.run.host": opts.hostname ?? hostname(),
      "agro.run.started": new Date((opts.now ?? Date.now)()).toISOString(),
    };
    ctx.docker = { name, labels, commandAttempted: false, createSpawned: false };
    let net: RunNetwork | undefined;
    if (Object.keys(settings.services ?? {}).length > 0 || allowlist) {
      net = { network, networkCreated: false, containers: [] };
      ctx.docker.net = net;
      if (allowlist) net.egress = { network: `${network}-out`, networkCreated: false, container: `${network}-proxy`, started: false };
      await startNetwork(ctx, config, settings, net);
    }
    ctx.abort.signal.throwIfAborted();
    const target = new EphemeralExecutionTarget({
      worktreeRoot: root, image, run, runAsync: ctx.tracked, name, labels,
      ...(net ? { network, env: { ...settings.env, ...(allowlist ? proxyEnv(settings) : {}) } } : {}),
    });
    ctx.docker.commandAttempted = true;
    return (await target.exec({ argv: opts.command, cwd, stdio: "inherit" })).exitCode;
  });
}
