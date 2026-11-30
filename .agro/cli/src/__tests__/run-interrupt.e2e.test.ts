import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { accessSync, constants, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { constants as os, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { afterAll, describe, expect, it } from "vitest";

const enabled = process.env.AGRO_E2E_DOCKER === "1";
const dockerAvailable = enabled && spawnSync("docker", ["version"], { timeout: 5000, stdio: "ignore" }).status === 0;
const agro = resolve(__dirname, "../../dist/agro.js");

function list(...args: string[]): string[] {
  const r = spawnSync("docker", args, { encoding: "utf8", timeout: 5000 });
  if (r.status !== 0) throw new Error(`docker ${args.join(" ")}: ${r.stderr || r.error}`);
  return r.stdout.trim().split("\n").filter(Boolean);
}

async function until<T>(read: () => T | undefined, what: string): Promise<T> {
  const end = Date.now() + 15_000;
  do {
    const value = read();
    if (value !== undefined) return value;
    await delay(100);
  } while (Date.now() < end);
  throw new Error(`timed out waiting for ${what}`);
}

function launch(dir: string, args: string[], env: NodeJS.ProcessEnv = {}) {
  const child = spawn(process.execPath, [agro, "run", ...args, "--", "sleep", "60"], {
    cwd: dir,
    env: { ...process.env, AGRO_EXECUTION_TARGET: "docker-compose", TMPDIR: dir, ...env },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  const closed = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) => {
    child.once("exit", (code, signal) => {
      child.stderr.destroy();
      resolve({ code, signal });
    });
  });
  return { child, closed, stderr: () => stderr };
}

function running(child: ChildProcess): boolean {
  return child.exitCode === null && child.signalCode === null;
}

function serviceNames(suffix: string, ...filters: string[]): string[] {
  return list("ps", "-a", "--format", "{{.Names}}", ...filters)
    .filter((name) => new RegExp(`^agro-run-[0-9a-f]{12}-${suffix}$`).test(name));
}

function removeDocker(args: string[]): void {
  const r = spawnSync("docker", args, { encoding: "utf8", timeout: 5000 });
  if (r.status !== 0 && !/no such|not found/i.test(r.stderr)) throw new Error(`docker ${args.join(" ")}: ${r.stderr || r.error}`);
}

describe.skipIf(!dockerAvailable || !enabled)("agro run interrupted in Docker", () => {
  const runs: { dir: string; suffix: string; filter: string; network?: string }[] = [];
  afterAll(() => {
    for (const { dir, suffix, filter, network } of runs) {
      const services = serviceNames(suffix);
      const networks = new Set(services.map((name) => name.slice(0, -(suffix.length + 1))));
      if (network) networks.add(network);
      const containers = new Set([...list("ps", "-a", "--format", "{{.Names}}", "--filter", filter), ...services]);
      for (const name of networks) {
        for (const container of list("ps", "-a", "--format", "{{.Names}}", "--filter", `network=${name}`)) {
          const mounts = list("inspect", "--format", "{{range .Mounts}}{{println .Source}}{{end}}", container);
          if (mounts.includes(dir)) containers.add(container);
        }
      }
      if (containers.size > 0) removeDocker(["rm", "-fv", ...containers]);
      for (const name of list("network", "ls", "--format", "{{.Name}}", "--filter", filter)) networks.add(name);
      for (const name of networks) removeDocker(["network", "rm", name]);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each([
    ["SIGINT", false], ["SIGTERM", false], ["SIGHUP", false], ["SIGTERM", true],
  ] as const)("cleans up after %s (second signal: %s)", async (signal, twice) => {
    const suffix = `svc${randomBytes(6).toString("hex")}`;
    const dir = join(tmpdir(), `agro-e2e-${suffix}`);
    mkdirSync(dir);
    writeFileSync(join(dir, "agro.json"), JSON.stringify({
      version: 1, image: { ref: "alpine:3.20" }, run: { services: { [suffix]: { image: "redis:7-alpine" } } },
    }));
    const run = launch(dir, []);
    const filter = `label=agro.run.pid=${run.child.pid}`;
    const owned: (typeof runs)[number] = { dir, suffix, filter };
    runs.push(owned);
    try {
      const network = await until(() => {
        if (!running(run.child)) throw new Error(`agro exited during setup: ${run.stderr()}`);
        const service = serviceNames(suffix, "--filter", filter)[0] ?? serviceNames(suffix)[0];
        return service?.slice(0, -(suffix.length + 1));
      }, "the test service");
      owned.network = network;
      await until(() => list("ps", "-q", "--filter", `network=${network}`).length >= 2 ? true : undefined, "the command container");
      expect(run.child.kill(signal)).toBe(true);
      let secondSent = false;
      if (twice) {
        await delay(200);
        secondSent = running(run.child) && run.child.kill("SIGINT");
      }
      const exit = await until(() => !running(run.child) ? run.closed : undefined, "agro to exit");
      const remaining = {
        containers: list("ps", "-aq", "--filter", filter),
        networks: list("network", "ls", "-q", "--filter", filter),
        service: serviceNames(suffix),
        network: list("network", "ls", "--format", "{{.Name}}", "--filter", `name=^${network}$`),
      };
      expect({ exit, remaining, secondSent }, run.stderr()).toEqual({
        exit: { code: 128 + os.signals[signal], signal: null },
        remaining: { containers: [], networks: [], service: [], network: [] },
        secondSent: twice,
      });
    } finally {
      if (running(run.child)) run.child.kill("SIGKILL");
      await run.closed;
    }
  }, 40_000);
});

function hasMsb(): boolean {
  if (!enabled || spawnSync("msb", ["--version"], { timeout: 5000, stdio: "ignore" }).status !== 0) return false;
  try {
    accessSync("/dev/kvm", constants.R_OK | constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

const msbAvailable = hasMsb();
describe.skipIf(!msbAvailable)("agro run interrupted in a microVM", () => {
  it("removes its VM and run record after SIGTERM", async () => {
    const dir = join(tmpdir(), `agro-e2e-msb-${randomBytes(6).toString("hex")}`);
    mkdirSync(dir);
    const home = join(dir, "home");
    const records = join(home, "runs");
    const run = launch(dir, ["--isolation", "microvm", "--image", "ghcr.io/mifunedev/mifunetu:0.41.1"], { AGRO_HOME: home });
    let vm: { pid: number; name: string } | undefined;
    try {
      const record = await until(() => existsSync(records) ? readdirSync(records).find((f) => f.endsWith(".json")) : undefined, "a run record");
      vm = JSON.parse(readFileSync(join(records, record), "utf8"));
      expect(vm?.pid).toBe(run.child.pid);
      const name = vm!.name;
      const inspect = () => spawnSync("msb", ["inspect", name], { encoding: "utf8", timeout: 5000 });
      await until(() => /^Status:\s*running/m.test(inspect().stdout ?? "") ? true : undefined, "the VM");
      run.child.kill("SIGTERM");
      expect(await until(() => !running(run.child) ? run.closed : undefined, "agro to exit"), run.stderr()).toEqual({ code: 143, signal: null });
      expect(inspect().status).not.toBe(0);
      expect(existsSync(join(records, record))).toBe(false);
    } finally {
      if (running(run.child)) run.child.kill("SIGKILL");
      await run.closed;
      if (vm?.pid === run.child.pid && vm && /^agro-run-[0-9a-f]{12}$/.test(vm.name)) {
        spawnSync("msb", ["rm", "--force", vm.name], { timeout: 5000, stdio: "ignore" });
      }
      rmSync(dir, { recursive: true, force: true });
    }
  }, 50_000);
});
