import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { constants } from "node:os";
import { basename, join } from "node:path";
import { resolveProjectLayout } from "../layout.js";
import { invokedFromImage } from "../install-kind.js";
import { activeBin, AGRO_PRODUCT } from "../product.js";

export interface RunResult {
  status: number | null;
  error?: { code?: string; message?: string };
  stdout?: string;
  stderr?: string;
  signal?: NodeJS.Signals | null;
}

export type LifecycleRunner = (
  cmd: string,
  args: string[],
  opts: {
    stdio: "inherit" | "capture";
    env?: NodeJS.ProcessEnv;
    cwd?: string;
    timeoutMs?: number;
  },
) => RunResult;

export const spawnRunner: LifecycleRunner = (cmd, args, opts) => {
  const common = {
    env: opts.env,
    ...(opts.cwd !== undefined ? { cwd: opts.cwd } : {}),
    ...(opts.timeoutMs !== undefined ? { timeout: opts.timeoutMs } : {}),
  };
  const r =
    opts.stdio === "capture"
      ? spawnSync(cmd, args, { ...common, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" })
      : spawnSync(cmd, args, { ...common, stdio: "inherit" });
  const err = r.error as (Error & { code?: string }) | undefined;
  return {
    status: r.status,
    error: err ? { code: err.code, message: err.message } : undefined,
    stdout: typeof r.stdout === "string" ? r.stdout : undefined,
    stderr: typeof r.stderr === "string" ? r.stderr : undefined,
  };
};

export interface SpawnedChild {
  kill(signal?: NodeJS.Signals): boolean;
}

export type AsyncLifecycleRunner = (
  cmd: string,
  args: string[],
  opts: {
    stdio: "inherit" | "capture";
    env?: NodeJS.ProcessEnv;
    cwd?: string;
    timeoutMs?: number;
    onSpawn?: (child: SpawnedChild) => void;
  },
) => Promise<RunResult>;

export const spawnAsyncRunner: AsyncLifecycleRunner = (cmd, args, opts) =>
  new Promise((resolve) => {
    const capture = opts.stdio === "capture";
    const child = spawn(cmd, args, {
      env: opts.env,
      ...(opts.cwd !== undefined ? { cwd: opts.cwd } : {}),
      stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    });
    let stdout = "";
    let stderr = "";
    let error: { code?: string; message?: string } | undefined;
    const timer =
      opts.timeoutMs === undefined
        ? undefined
        : setTimeout(() => {
            error = { code: "ETIMEDOUT", message: `${cmd} timed out after ${opts.timeoutMs} ms` };
            child.kill("SIGKILL");
            child.stdout?.destroy();
            child.stderr?.destroy();
          }, opts.timeoutMs);
    child.stdout?.setEncoding("utf8").on("data", (chunk: string) => (stdout += chunk));
    child.stderr?.setEncoding("utf8").on("data", (chunk: string) => (stderr += chunk));
    child.on("error", (err: Error & { code?: string }) => {
      error ??= { code: err.code, message: err.message };
    });
    child.once("close", (status, signal) => {
      clearTimeout(timer);
      resolve({
        status: error === undefined ? status : null,
        error,
        signal,
        ...(capture ? { stdout, stderr } : {}),
      });
    });
    opts.onSpawn?.(child);
  });

export function fromSyncRunner(run: LifecycleRunner): AsyncLifecycleRunner {
  return async (cmd, args, { onSpawn: _onSpawn, ...opts }) => run(cmd, args, opts);
}

export function signalExitCode(signal: NodeJS.Signals): number {
  return 128 + constants.signals[signal];
}

export function exitCodeOf(r: RunResult): number {
  if (r.status !== null) return r.status;
  return r.signal ? signalExitCode(r.signal) : 1;
}

export class ExecutionSpawnError extends Error {
  readonly code?: string;
  readonly binary: string;

  constructor(what: string, error?: { code?: string; message?: string }) {
    super(`failed to run ${what}${error?.message ? ` (${error.message})` : ""}`);
    this.name = "ExecutionSpawnError";
    this.code = error?.code;
    this.binary = what.split(" ", 1)[0];
  }
}

export class ExecutionExitError extends Error {
  readonly exitCode: number;

  constructor(what: string, exitCode: number) {
    super(`${what} exited ${exitCode}`);
    this.name = "ExecutionExitError";
    this.exitCode = exitCode;
  }
}

export function assertSpawned(r: RunResult, what: string): void {
  if (r.error) {
    throw new ExecutionSpawnError(what, r.error);
  }
}

function recoveryRoute(): string {
  const bin = activeBin();
  if (invokedFromImage()) {
    return `the sandbox image ships this CLI; pull a newer image on the host (${bin} stop, then ${bin} sandbox install docker --name <name>)`;
  }
  return `run \`${AGRO_PRODUCT.bin} vendor\` to re-vendor the control-plane payload`;
}

export function requireLifecycleScript(root: string, rel: string): string {
  const { controlDir } = resolveProjectLayout(root);
  const script = join(controlDir, "scripts", rel);
  if (!existsSync(script)) {
    throw new Error(
      `missing lifecycle script ${script} — the vendored ${basename(controlDir)}/ payload looks incomplete; ${recoveryRoute()}`,
    );
  }
  return script;
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
