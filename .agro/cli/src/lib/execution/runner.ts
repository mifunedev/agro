import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import { consoleBrainImageRoute, dockerBrainImageRoute } from "../../commands/self-upgrade.js";
import { sourceDocsUrl } from "../docs.js";
import { resolveProjectLayout } from "../layout.js";
import { invokedFromImage } from "../install-kind.js";
import { activeBin, AGRO_PRODUCT } from "../product.js";

export interface RunResult {
  status: number | null;
  error?: { code?: string; message?: string };
  stdout?: string;
  stderr?: string;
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

export function assertSpawned(r: RunResult, what: string): void {
  if (r.error) {
    throw new ExecutionSpawnError(what, r.error);
  }
}

function recoveryRoute(): string {
  const bin = activeBin();
  if (invokedFromImage()) {
    return (
      `the sandbox image ships this CLI, so the node needs a new image; \`${bin} node recreate\` keeps the image; ` +
      `for a docker brain, on the host: ${bin} update --version <target>, then ${dockerBrainImageRoute(bin, "<name>")}; ` +
      `for a console brain: ${consoleBrainImageRoute("<name>")}; ` +
      `the routes for each kind of node are in ${sourceDocsUrl("docs/lifecycle-commands.md")}#needs-image-a-release-that-needs-a-new-image`
    );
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
