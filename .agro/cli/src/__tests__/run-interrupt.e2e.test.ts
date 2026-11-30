import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { accessSync, constants, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { constants as os, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { afterAll, describe, expect, it, vi } from "vitest";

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
    env: { ...process.env, AGRO_EXECUTION_TARGET: "docker-compose", TMPDIR: dir, AGRO_HOME: join(dir, "home"), ...env },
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

function launchSync(dir: string, args: string[], env: NodeJS.ProcessEnv = {}) {
  return spawnSync(process.execPath, [agro, "run", ...args], {
    cwd: dir,
    env: { ...process.env, AGRO_EXECUTION_TARGET: "docker-compose", TMPDIR: dir, AGRO_HOME: join(dir, "home"), ...env },
    encoding: "utf8",
    timeout: 60_000,
  });
}

function running(child: ChildProcess): boolean {
  return child.exitCode === null && child.signalCode === null;
}

function serviceNames(suffix: string, filters: string[] = [], dockerList = list): string[] {
  return dockerList("ps", "-a", "--format", "{{.Names}}", ...filters)
    .filter((name) => new RegExp(`^agro-run-[0-9a-f]{12}-${suffix}$`).test(name));
}

function removeDocker(args: string[]): void {
  const r = spawnSync("docker", args, { encoding: "utf8", timeout: 5000 });
  if (r.status !== 0 && !/no such|not found/i.test(r.stderr)) throw new Error(`docker ${args.join(" ")}: ${r.stderr || r.error}`);
}

type DockerRun = { dir: string; suffix: string; network?: string };

function cleanupDockerRuns(runs: DockerRun[], dockerList = list, dockerRemove = removeDocker): void {
  const errors: unknown[] = [];
  for (const { dir, suffix, network } of runs) {
    try {
      const services = serviceNames(suffix, [], dockerList);
      const networks = new Set(services.map((name) => name.slice(0, -(suffix.length + 1))));
      if (network) networks.add(network);
      const containers = new Set(services);
      for (const name of networks) {
        for (const container of dockerList("ps", "-a", "--format", "{{.Names}}", "--filter", `network=${name}`)) {
          if (container !== `${name}-cmd`) continue;
          try {
            const mounts = dockerList("inspect", "--type", "container", "--format", "{{range .Mounts}}{{println .Source}}{{end}}", container);
            if (mounts.includes(dir)) containers.add(container);
          } catch (error) {
            if (!(error instanceof Error) || !/no such object/i.test(error.message)) throw error;
          }
        }
      }
      if (containers.size > 0) dockerRemove(["rm", "-fv", ...containers]);
      for (const name of networks) dockerRemove(["network", "rm", name]);
    } catch (error) {
      errors.push(error);
    } finally {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch (error) {
        errors.push(error);
      }
    }
  }
  if (errors.length > 0) throw new AggregateError(errors, "agro run e2e cleanup failed");
}

it("continues Docker cleanup after a failed run and ignores disappearing containers", () => {
  const first = { dir: mkdtempSync(join(tmpdir(), "agro-e2e-first-")), suffix: "svcfirst", filter: "label=agro.run.pid=1", network: "agro-run-000000000001" };
  const second = { dir: mkdtempSync(join(tmpdir(), "agro-e2e-second-")), suffix: "svcsecond", filter: "label=agro.run.pid=2", network: "agro-run-000000000002" };
  const service = `${second.network}-${second.suffix}`;
  const command = `${second.network}-cmd`;
  const dockerList = (...args: string[]) => {
    if (args.includes(`network=${first.network}`)) throw new Error("daemon unavailable");
    if (args.includes(`network=${second.network}`)) return [command, "unrelated"];
    if (args[0] === "inspect" && args.at(-1) === command) throw new Error(`no such object: ${command}`);
    if (args[0] === "inspect") return ["/unrelated"];
    if (args.includes(second.filter)) return ["unrelated"];
    return [service];
  };
  const dockerRemove = vi.fn();
  try {
    expect(() => cleanupDockerRuns([first, second], dockerList, dockerRemove)).toThrow(AggregateError);
    expect(dockerRemove.mock.calls).toEqual([[["rm", "-fv", service]], [["network", "rm", second.network]]]);
    expect(existsSync(first.dir)).toBe(false);
    expect(existsSync(second.dir)).toBe(false);
  } finally {
    for (const { dir } of [first, second]) rmSync(dir, { recursive: true, force: true });
  }
});

describe.skipIf(!dockerAvailable || !enabled)("agro run interrupted in Docker", () => {
  const runs: DockerRun[] = [];
  afterAll(() => cleanupDockerRuns(runs));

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
    const owned: DockerRun = { dir, suffix };
    runs.push(owned);
    try {
      const network = await until(() => {
        if (!running(run.child)) throw new Error(`agro exited during setup: ${run.stderr()}`);
        const service = serviceNames(suffix, ["--filter", filter])[0] ?? serviceNames(suffix)[0];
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

  it("removes the resources of a SIGKILLed run at the next run", async () => {
    const suffix = `svc${randomBytes(6).toString("hex")}`;
    const dir = join(tmpdir(), `agro-e2e-${suffix}`);
    mkdirSync(dir);
    const config = (services: boolean) => writeFileSync(join(dir, "agro.json"), JSON.stringify({
      version: 1, image: { ref: "alpine:3.20" }, ...(services ? { run: { services: { [suffix]: { image: "redis:7-alpine" } } } } : {}),
    }));
    config(true);
    const run = launch(dir, []);
    const owned: DockerRun = { dir, suffix };
    runs.push(owned);
    try {
      const network = await until(() => {
        if (!running(run.child)) throw new Error(`agro exited during setup: ${run.stderr()}`);
        return serviceNames(suffix)[0]?.slice(0, -(suffix.length + 1));
      }, "the test service");
      owned.network = network;
      await until(() => list("ps", "-q", "--filter", `network=${network}`).length >= 2 ? true : undefined, "the command container");
      const filter = `label=agro.run.id=${network.slice("agro-run-".length)}`;
      expect(run.child.kill("SIGKILL")).toBe(true);
      expect(await run.closed).toEqual({ code: null, signal: "SIGKILL" });
      expect(list("ps", "-aq", "--filter", filter).length).toBeGreaterThan(0);
      config(false);
      const next = launchSync(dir, ["--", "true"]);
      expect({ status: next.status, containers: list("ps", "-aq", "--filter", filter), networks: list("network", "ls", "-q", "--filter", filter) }, next.stderr)
        .toEqual({ status: 0, containers: [], networks: [] });
    } finally {
      if (running(run.child)) run.child.kill("SIGKILL");
      await run.closed;
    }
  }, 120_000);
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

async function waitForMicrovmRecord(records: string) {
  return until(() => {
    try {
      const record = readdirSync(records).find((f) => f.endsWith(".json"));
      if (record === undefined) return undefined;
      const path = join(records, record);
      const vm: { pid: number; name: string } = JSON.parse(readFileSync(path, "utf8"));
      return { path, vm };
    } catch {
      return undefined;
    }
  }, "a run record");
}

it("waits for a partially written microVM record to become readable", async () => {
  const dir = mkdtempSync(join(tmpdir(), "agro-e2e-record-"));
  const path = join(dir, "test.json");
  const vm = { pid: 123, name: "agro-run-test" };
  try {
    writeFileSync(path, "{");
    const record = waitForMicrovmRecord(dir);
    queueMicrotask(() => writeFileSync(path, JSON.stringify(vm)));
    expect(await record).toEqual({ path, vm });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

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
      const record = await waitForMicrovmRecord(records);
      vm = record.vm;
      expect(vm?.pid).toBe(run.child.pid);
      const name = vm!.name;
      const inspect = () => spawnSync("msb", ["inspect", name], { encoding: "utf8", timeout: 5000 });
      await until(() => /^Status:\s*running/m.test(inspect().stdout ?? "") ? true : undefined, "the VM");
      run.child.kill("SIGTERM");
      expect(await until(() => !running(run.child) ? run.closed : undefined, "agro to exit"), run.stderr()).toEqual({ code: 143, signal: null });
      expect(inspect().status).not.toBe(0);
      expect(existsSync(record.path)).toBe(false);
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
