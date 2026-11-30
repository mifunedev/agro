import { accessSync, constants } from "node:fs";
import { parseReleaseVersion } from "../version.js";
import {
  assertSpawned,
  exitCodeOf,
  fromSyncRunner,
  spawnAsyncRunner,
  spawnRunner,
  type AsyncLifecycleRunner,
  type LifecycleRunner,
  type SpawnedChild,
} from "./runner.js";
import type {
  ExecRequest,
  ExecResult,
  ExecutionCapability,
  ExecutionStatus,
  ExecutionTarget,
} from "./target.js";

export const MSB_VERSION = "0.7.13";
export const MICROVM_USER = "sandbox";
export const KVM_DEVICE = "/dev/kvm";

export const MICROVM_IMAGE = "ghcr.io/mifunedev/mifunetu";

export function microvmImageRef(version: string): string {
  if (parseReleaseVersion(version) !== version) {
    throw new Error(`${MICROVM_IMAGE} has no image for CLI version ${version}; pass --image or set run.microvm.image`);
  }
  return `${MICROVM_IMAGE}:${version}`;
}

function checkMsbVersion(run: LifecycleRunner): void {
  const remedy = `install msb ${MSB_VERSION} with \`agro tool install microsandbox\` and keep it pinned at ${MSB_VERSION}`;
  const r = run("msb", ["--version"], { stdio: "capture" });
  if (r.error !== undefined || r.status !== 0) {
    throw new Error(`msb is not available; ${remedy}`);
  }
  const reported = (r.stdout ?? "").trim();
  if (!reported.split(/\s+/).some((token) => token.replace(/^v/, "") === MSB_VERSION)) {
    throw new Error(`msb reports "${reported}", not ${MSB_VERSION}; ${remedy}`);
  }
}

export interface MicrovmTargetOptions {
  worktreeRoot: string;
  image: string;
  name: string;
  run?: LifecycleRunner;
  runAsync?: AsyncLifecycleRunner;
  onSpawn?: (child: SpawnedChild) => void;
  destroyTimeoutMs?: number;
  access?: (path: string, mode: number) => void;
  env?: Record<string, string>;
}

export class MicrovmExecutionTarget implements ExecutionTarget {
  readonly kind = "microvm";
  readonly contractVersion = 1;
  readonly workspace: { hostRoot: string; targetRoot: string };

  private readonly worktreeRoot: string;
  private readonly image: string;
  private readonly name: string;
  private readonly run: LifecycleRunner;
  private readonly runAsync: AsyncLifecycleRunner;
  private readonly onSpawn: ((child: SpawnedChild) => void) | undefined;
  private readonly destroyTimeoutMs: number | undefined;
  private readonly access: (path: string, mode: number) => void;
  private readonly env: Record<string, string>;
  private destroyed: Promise<void> | undefined;

  constructor(opts: MicrovmTargetOptions) {
    this.worktreeRoot = opts.worktreeRoot;
    this.image = opts.image;
    this.name = opts.name;
    this.run = opts.run ?? spawnRunner;
    this.runAsync = opts.runAsync ?? (opts.run ? fromSyncRunner(opts.run) : spawnAsyncRunner);
    this.onSpawn = opts.onSpawn;
    this.destroyTimeoutMs = opts.destroyTimeoutMs;
    this.access = opts.access ?? accessSync;
    this.env = opts.env ?? {};
    this.workspace = { hostRoot: opts.worktreeRoot, targetRoot: opts.worktreeRoot };
  }

  async provision(): Promise<void> {
    checkMsbVersion(this.run);
    this.checkKvm();
  }

  async status(): Promise<ExecutionStatus> {
    try {
      checkMsbVersion(this.run);
      return "ready";
    } catch {
      return "absent";
    }
  }

  async capabilities(): Promise<ReadonlySet<ExecutionCapability>> {
    return new Set<ExecutionCapability>(["exec"]);
  }

  async exec(request: ExecRequest): Promise<ExecResult> {
    const inherit = request.stdio === "inherit";
    const r = await this.runAsync("msb", this.runArgv(request), {
      stdio: inherit ? "inherit" : "capture",
      ...(request.timeoutMs !== undefined ? { timeoutMs: request.timeoutMs } : {}),
      ...(this.onSpawn !== undefined ? { onSpawn: this.onSpawn } : {}),
    });
    assertSpawned(r, `msb run ${this.image}`);
    return {
      exitCode: exitCodeOf(r),
      stdout: r.stdout ?? "",
      stderr: r.stderr ?? "",
    };
  }

  destroy(): Promise<void> {
    this.destroyed ??= this.remove();
    return this.destroyed;
  }

  private async remove(): Promise<void> {
    const r = await this.runAsync("msb", ["rm", "--force", this.name], {
      stdio: "capture",
      ...(this.destroyTimeoutMs !== undefined ? { timeoutMs: this.destroyTimeoutMs } : {}),
    });
    assertSpawned(r, `msb rm --force ${this.name}`);
    const detail = (r.stderr ?? "").trim();
    if (r.status !== 0 && !/not found|no such/i.test(detail)) {
      throw new Error(`could not remove microVM ${this.name}${detail === "" ? "" : `: ${detail}`}`);
    }
  }

  describe(): string {
    return `microVM ${this.name} from ${this.image} with ${this.worktreeRoot} mounted`;
  }

  runArgv(request: ExecRequest): string[] {
    const argv = [
      "run",
      "-q",
      "-n",
      this.name,
      "-u",
      request.user ?? MICROVM_USER,
      "-v",
      `${this.worktreeRoot}:${this.worktreeRoot}`,
      "-w",
      request.cwd ?? this.worktreeRoot,
    ];
    for (const [k, v] of Object.entries({ ...this.env, ...request.env })) argv.push("-e", `${k}=${v}`);
    argv.push(this.image, "--", ...request.argv);
    return argv;
  }

  private checkKvm(): void {
    try {
      this.access(KVM_DEVICE, constants.R_OK | constants.W_OK);
    } catch {
      throw new Error(
        `${KVM_DEVICE} does not open for read and write; add the user to the kvm group (\`sudo usermod -aG kvm $USER\`) and start a new login session`,
      );
    }
  }
}

export interface MsbVmTargetOptions {
  name: string;
  run?: LifecycleRunner;
}

export class MsbVmExecutionTarget implements ExecutionTarget {
  readonly kind = "msb-vm";
  readonly contractVersion = 1;
  readonly workspace = { hostRoot: "", targetRoot: "" };

  private readonly name: string;
  private readonly run: LifecycleRunner;

  constructor(opts: MsbVmTargetOptions) {
    this.name = opts.name;
    this.run = opts.run ?? spawnRunner;
  }

  async provision(): Promise<void> {
    checkMsbVersion(this.run);
  }

  async status(): Promise<ExecutionStatus> {
    const r = this.run("msb", ["inspect", this.name], { stdio: "capture" });
    assertSpawned(r, `msb inspect ${this.name}`);
    if (r.status !== 0) return "absent";
    const state = /^Status:\s*(\S+)/m.exec(r.stdout ?? "")?.[1];
    return state === "running" ? "ready" : "stopped";
  }

  async capabilities(): Promise<ReadonlySet<ExecutionCapability>> {
    return new Set<ExecutionCapability>(["exec"]);
  }

  async exec(request: ExecRequest): Promise<ExecResult> {
    const inherit = request.stdio === "inherit";
    const r = this.run("msb", this.execArgv(request), {
      stdio: inherit ? "inherit" : "capture",
      ...(request.timeoutMs !== undefined ? { timeoutMs: request.timeoutMs } : {}),
    });
    assertSpawned(r, `msb exec ${this.name}`);
    return {
      exitCode: r.status ?? 1,
      stdout: r.stdout ?? "",
      stderr: r.stderr ?? "",
    };
  }

  describe(): string {
    return `existing microVM ${this.name}`;
  }

  execArgv(request: ExecRequest): string[] {
    const argv = ["exec", "-u", request.user ?? MICROVM_USER];
    for (const [k, v] of Object.entries(request.env ?? {})) argv.push("-e", `${k}=${v}`);
    argv.push(this.name, "--", ...request.argv);
    return argv;
  }
}
