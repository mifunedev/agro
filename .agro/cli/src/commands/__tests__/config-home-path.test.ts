import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runConfigSet, type ConfigIO } from "../config.js";
import type { LifecycleRunner, RunResult } from "../../lib/execution/runner.js";
import { agroConfigPath } from "../../lib/agro-config.js";

vi.mock("../../cli.js", async (importOriginal) => {
  const original = process.exit;
  process.exit = (() => {}) as never;
  const mod = await importOriginal<typeof import("../../cli.js")>();
  await new Promise((r) => setTimeout(r, 0));
  process.exit = original;
  return mod;
});

const { parseConfigArgs } = await import("../../cli.js");

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

const COMPOSE = ["services:", "  sandbox:", "    image: x", "", "volumes:", "  workspace:", ""].join(
  "\n",
);

function makeRoot(name: string): string {
  const dir = mkdtempSync(join(tmpdir(), "agro-config-home-"));
  cleanups.push(dir);
  mkdirSync(join(dir, ".agro", "scripts"), { recursive: true });
  mkdirSync(join(dir, ".devcontainer"), { recursive: true });
  writeFileSync(join(dir, ".devcontainer", "docker-compose.yml"), COMPOSE, "utf8");
  writeFileSync(agroConfigPath(dir), `${JSON.stringify({ name }, null, 2)}\n`, "utf8");
  vi.stubEnv("SANDBOX_NAME", "");
  vi.stubEnv("AGRO_HOME_VOLUME", "");
  return dir;
}

function makeIo(): { io: ConfigIO; out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  return { io: { stdout: (s) => out.push(s), stderr: (s) => err.push(s) }, out, err };
}

function runnerReturning(result: RunResult): { run: LifecycleRunner; calls: string[][] } {
  const calls: string[][] = [];
  const run: LifecycleRunner = (cmd, args) => {
    calls.push([cmd, ...args]);
    return result;
  };
  return { run, calls };
}

const VOLUME_PRESENT: RunResult = { status: 0, stdout: "[]" };
const VOLUME_ABSENT: RunResult = { status: 1, stderr: "Error: No such volume: demo_workspace" };

const readConfig = (root: string): { storage?: { homePath?: string } } =>
  JSON.parse(readFileSync(agroConfigPath(root), "utf8"));

describe("config set storage.homePath guard", () => {
  it("refuses when the sandbox's named volume already exists and names it", async () => {
    const root = makeRoot("demo");
    const { run } = runnerReturning(VOLUME_PRESENT);
    const { io, err } = makeIo();

    const code = await runConfigSet("storage.homePath", "/srv/demo-home", { bin: "agro", cwd: root, run }, io);

    expect(code).toBe(1);
    expect(err.join("")).toContain("demo_workspace");
    expect(err.join("")).toMatch(/orphaned/);
    expect(readConfig(root).storage?.homePath).toBeUndefined();
  });

  it("proceeds with --force even when the volume exists", async () => {
    const root = makeRoot("demo");
    const { run } = runnerReturning(VOLUME_PRESENT);
    const { io } = makeIo();

    const code = await runConfigSet(
      "storage.homePath",
      "/srv/demo-home",
      { bin: "agro", cwd: root, run, force: true },
      io,
    );

    expect(code).toBe(0);
    expect(readConfig(root).storage?.homePath).toBe("/srv/demo-home");
  });

  it("does not fire when no named volume exists", async () => {
    const root = makeRoot("demo");
    const { run, calls } = runnerReturning(VOLUME_ABSENT);
    const { io } = makeIo();

    const code = await runConfigSet("storage.homePath", "/srv/demo-home", { bin: "agro", cwd: root, run }, io);

    expect(code).toBe(0);
    expect(calls).toEqual([["docker", "volume", "inspect", "demo_workspace"]]);
    expect(readConfig(root).storage?.homePath).toBe("/srv/demo-home");
  });

  it("checks the recorded home volume name", async () => {
    const root = makeRoot("demo");
    writeFileSync(
      agroConfigPath(root),
      `${JSON.stringify({ name: "demo", storage: { homeVolume: "agro-home-0a1b2c3d4e5f" } }, null, 2)}\n`,
      "utf8",
    );
    const { run, calls } = runnerReturning(VOLUME_PRESENT);
    const { io, err } = makeIo();

    const code = await runConfigSet("storage.homePath", "/srv/demo-home", { bin: "agro", cwd: root, run }, io);

    expect(code).toBe(1);
    expect(calls).toEqual([["docker", "volume", "inspect", "agro-home-0a1b2c3d4e5f"]]);
    expect(err.join("")).toContain("agro-home-0a1b2c3d4e5f");
  });

  it("fails open when the docker daemon is unreachable or docker is missing", async () => {
    for (const result of [
      { status: 1, stderr: "Cannot connect to the Docker daemon" },
      { status: null, error: { code: "ENOENT", message: "spawn docker ENOENT" } },
    ] satisfies RunResult[]) {
      const root = makeRoot("demo");
      const { run } = runnerReturning(result);
      const { io } = makeIo();

      const code = await runConfigSet("storage.homePath", "/srv/demo-home", { bin: "agro", cwd: root, run }, io);

      expect(code).toBe(0);
      expect(readConfig(root).storage?.homePath).toBe("/srv/demo-home");
    }
  });

  it("does not fire when the value is already set to the same path", async () => {
    const root = makeRoot("demo");
    const { run, calls } = runnerReturning(VOLUME_PRESENT);
    const { io, out } = makeIo();

    expect(
      await runConfigSet(
        "storage.homePath",
        "/srv/demo-home",
        { bin: "agro", cwd: root, run, force: true },
        io,
      ),
    ).toBe(0);

    const code = await runConfigSet("storage.homePath", "/srv/demo-home", { bin: "agro", cwd: root, run }, io);

    expect(code).toBe(0);
    expect(calls).toEqual([]);
    expect(out.join("")).toContain("already /srv/demo-home");
    expect(readConfig(root).storage?.homePath).toBe("/srv/demo-home");
  });

  it("leaves an unrelated field unguarded", async () => {
    const root = makeRoot("demo");
    const { run, calls } = runnerReturning(VOLUME_PRESENT);
    const { io } = makeIo();

    const code = await runConfigSet("access.sshPort", "2222", { bin: "agro", cwd: root, run }, io);

    expect(code).toBe(0);
    expect(calls).toEqual([]);
  });

  it("resolves the volume from the entry --sandbox names", async () => {
    const home = mkdtempSync(join(tmpdir(), "agro-home-"));
    cleanups.push(home);
    const entry = join(home, "sandboxes", "other");
    mkdirSync(join(entry, ".agro", "scripts"), { recursive: true });
    mkdirSync(join(entry, ".devcontainer"), { recursive: true });
    writeFileSync(join(entry, ".devcontainer", "docker-compose.yml"), COMPOSE, "utf8");
    writeFileSync(agroConfigPath(entry), `${JSON.stringify({ name: "other" }, null, 2)}\n`, "utf8");
    vi.stubEnv("SANDBOX_NAME", "");
    vi.stubEnv("AGRO_HOME", home);

    const { run, calls } = runnerReturning(VOLUME_PRESENT);
    const { io, err } = makeIo();

    const code = await runConfigSet(
      "storage.homePath",
      "/srv/other-home",
      { bin: "agro", sandbox: "other", run },
      io,
    );

    expect(code).toBe(1);
    expect(calls).toEqual([["docker", "volume", "inspect", "other_workspace"]]);
    expect(err.join("")).toContain("other_workspace");
    expect(existsSync(agroConfigPath(entry))).toBe(true);
    expect(readConfig(entry).storage?.homePath).toBeUndefined();
  });
});

describe("parseConfigArgs --force", () => {
  it("reads --force beside --sandbox and leaves other keys unchanged", () => {
    expect(parseConfigArgs(["set", "storage.homePath", "/srv/home", "--force"])).toEqual({
      ok: true,
      args: {
        help: false,
        integrationHelp: false,
        force: true,
        verb: "set",
        key: "storage.homePath",
        value: "/srv/home",
      },
    });
    expect(parseConfigArgs(["set", "access.sshPort", "2222"])).toEqual({
      ok: true,
      args: {
        help: false,
        integrationHelp: false,
        verb: "set",
        key: "access.sshPort",
        value: "2222",
      },
    });
  });
});

describe("config set node identity", () => {
  it.each([
    ["nodeId", "0a1b2c3d4e5f"],
    ["storage.homeVolume", "shared-home"],
  ])("refuses %s as a recorded field and leaves agro.json unchanged", async (key, value) => {
    const root = makeRoot("demo");
    const before = readFileSync(agroConfigPath(root), "utf8");
    const { run, calls } = runnerReturning(VOLUME_ABSENT);
    const { io, err } = makeIo();

    expect(await runConfigSet(key, value, { bin: "agro", cwd: root, run }, io)).toBe(1);
    expect(err.join("")).toBe(`agro config set: ${key} is recorded by agro and cannot be set\n`);
    expect(readFileSync(agroConfigPath(root), "utf8")).toBe(before);
    expect(calls).toEqual([]);
  });
});

describe("config set name on an existing sandbox entry", () => {
  it.each(["old", "a".repeat(64)])("records the nodeId and the %s_workspace home before it writes the new name", async (old) => {
    const home = mkdtempSync(join(tmpdir(), "agro-config-rename-"));
    cleanups.push(home);
    vi.stubEnv("AGRO_HOME", home);
    vi.stubEnv("SANDBOX_NAME", "");
    const root = join(home, "sandboxes", old);
    mkdirSync(root, { recursive: true });
    writeFileSync(agroConfigPath(root), `${JSON.stringify({ version: 1, name: old, image: { mode: "image" } })}\n`, "utf8");
    const { run, calls } = runnerReturning(VOLUME_ABSENT);
    const { io } = makeIo();

    expect(await runConfigSet("name", "new", { bin: "agro", sandbox: old, run }, io)).toBe(0);

    const stored = JSON.parse(readFileSync(agroConfigPath(root), "utf8"));
    expect(stored.name).toBe("new");
    expect(stored.nodeId).toMatch(/^[0-9a-f]{12}$/);
    expect(stored.storage).toEqual({ homeVolume: `${old}_workspace` });
    expect(calls).toEqual([]);
  });
});
