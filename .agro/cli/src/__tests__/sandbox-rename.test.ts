import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renameLockPath, runSandboxRename } from "../commands/sandbox-rename.js";
import { runSandboxCreate } from "../commands/sandbox.js";
import { runDestroy } from "../commands/lifecycle.js";
import { parseSandboxArgs } from "../controllers/sandbox.js";
import { entryRoot, materialize, registryRoot } from "../lib/registry.js";
import type { LifecycleRunner, RunResult } from "../lib/execution/runner.js";
import type { LifecycleIO } from "../commands/lifecycle.js";

const NODE_ID = "0a1b2c3d4e5f";
const cleanups: string[] = [];

afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

function registry(): void {
  const home = mkdtempSync(join(tmpdir(), "oh-sandbox-rename-"));
  cleanups.push(home);
  vi.stubEnv("AGRO_HOME", home);
  vi.stubEnv("SANDBOX_NAME", "");
  vi.stubEnv("TZ", "UTC");
}

function seed(name: string, identity: Record<string, unknown> = { nodeId: NODE_ID, storage: { homeVolume: `agro-home-${NODE_ID}` } }): string {
  const root = entryRoot(name);
  mkdirSync(root, { recursive: true });
  writeFileSync(
    join(root, "agro.json"),
    `${JSON.stringify({ version: 1, name, runtime: "docker", image: { mode: "image", ref: "ghcr.io/mifunedev/agro:0.42.0" }, ...identity })}\n`,
  );
  materialize(root);
  return root;
}

interface Call {
  cmd: string;
  args: string[];
  project?: string;
  nodeId?: string;
  homeVolume?: string;
}

interface FakeDocker {
  calls: Call[];
  run: LifecycleRunner;
  compose: () => string[];
}

function envValue(args: string[], key: string): string | undefined {
  const at = args.indexOf("--extra-env-file");
  if (at === -1) return undefined;
  return readFileSync(args[at + 1], "utf8").match(new RegExp(`^${key}=(.*)$`, "m"))?.[1];
}

function fakeDocker(
  opts: {
    taken?: string[];
    failUpFor?: string;
    label?: string;
    networks?: string[];
    failNetworkRm?: string;
    oldRunning?: boolean;
  } = {},
): FakeDocker {
  const calls: Call[] = [];
  const containers = new Map<string, { running: boolean; id: string }>([
    ["old", { running: opts.oldRunning ?? true, id: NODE_ID }],
  ]);
  const run: LifecycleRunner = (cmd, args): RunResult => {
    const call: Call = { cmd, args: [...args] };
    calls.push(call);
    if (cmd === "bash") {
      call.project = envValue(args, "SANDBOX_NAME");
      call.nodeId = envValue(args, "AGRO_NODE_ID");
      call.homeVolume = envValue(args, "AGRO_HOME_VOLUME");
      const project = call.project ?? "";
      if (args.includes("up")) {
        const running = !args.includes("--no-start");
        if (project === opts.failUpFor) {
          containers.set(project, { running, id: call.nodeId ?? "" });
          return { status: 1 };
        }
        containers.set(project, { running, id: opts.label ?? call.nodeId ?? "" });
      }
      if (args.includes("rm")) containers.delete(project);
      return { status: 0 };
    }
    if (cmd === "docker" && args[0] === "container" && args[1] === "inspect") {
      const name = args[args.length - 1];
      const container = containers.get(name);
      if (args.includes("-f")) {
        return container === undefined
          ? { status: 1, stderr: "No such container" }
          : { status: 0, stdout: `${container.running} ${container.id}\n` };
      }
      return (opts.taken ?? []).includes(name) || container !== undefined ? { status: 0, stdout: "[]" } : { status: 1, stderr: "No such container" };
    }
    if (cmd === "docker" && args[0] === "network" && args[1] === "ls") {
      return { status: 0, stdout: (opts.networks ?? []).map((name) => `${name}\n`).join("") };
    }
    if (cmd === "docker" && args[0] === "network" && args[1] === "rm" && args[2] === opts.failNetworkRm) {
      return { status: 1, stderr: "network has active endpoints" };
    }
    return { status: 0, stdout: "" };
  };
  const compose = (): string[] =>
    calls
      .filter((c) => c.cmd === "bash")
      .map((c) => `${c.project} ${c.args.slice(c.args.indexOf("--extra-env-file") + 2).join(" ")}`);
  return { calls, run, compose };
}

function makeIo(): { out: string[]; err: string[]; io: LifecycleIO } {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, io: { stdout: (s) => out.push(s), stderr: (s) => err.push(s) } };
}

const readEntry = (name: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(entryRoot(name), "agro.json"), "utf8"));

function expectNoDestruction(calls: Call[]): void {
  for (const call of calls) {
    const line = call.args.join(" ");
    expect(line).not.toMatch(/\bdown\b/);
    expect(line).not.toMatch(/\bvolume\b/);
    expect(line).not.toContain(`agro-net-${NODE_ID}`);
  }
}

describe("agro sandbox rename — parse", () => {
  it("parses two names and rejects a missing name, an extra argument, and a flag", () => {
    expect(parseSandboxArgs(["rename", "a", "b"])).toEqual({
      ok: true,
      args: expect.objectContaining({ subcommand: "rename", name: "a", newName: "b" }),
    });
    expect(parseSandboxArgs(["rename", "a"]).ok).toBe(false);
    expect(parseSandboxArgs(["rename", "a", "b", "c"]).ok).toBe(false);
    expect(parseSandboxArgs(["rename", "a", "--yes"]).ok).toBe(false);
    expect(parseSandboxArgs(["rename", "--help"])).toEqual({
      ok: true,
      args: expect.objectContaining({ subcommand: "rename", help: true }),
    });
  });
});

describe("agro sandbox rename", () => {
  it("recreates the container as the new name and keeps the node id, the home volume, and the network", async () => {
    registry();
    seed("old");
    const docker = fakeDocker({ networks: ["old_default", `agro-net-${NODE_ID}`, "old_egress-internal"] });
    const { io, out } = makeIo();
    expect(await runSandboxRename({ bin: "agro", from: "old", to: "new", run: docker.run }, io)).toBe(0);

    expect(docker.compose()).toEqual(["old rm --stop --force", "new up -d --no-build"]);
    for (const call of docker.calls.filter((c) => c.cmd === "bash")) {
      expect(call.nodeId).toBe(NODE_ID);
      expect(call.homeVolume).toBe(`agro-home-${NODE_ID}`);
    }
    expect(docker.calls.map((c) => (c.cmd === "bash" ? `compose ${c.project}` : c.args.join(" ")))).toEqual([
      "container inspect new",
      'container inspect -f {{.State.Running}} {{index .Config.Labels "agro.node.id"}} old',
      "compose old",
      "network ls --filter label=com.docker.compose.project=old --format {{.Name}}",
      "network rm old_default",
      "network rm old_egress-internal",
      "compose new",
      'container inspect -f {{.State.Running}} {{index .Config.Labels "agro.node.id"}} new',
    ]);
    expectNoDestruction(docker.calls);
    expect(existsSync(entryRoot("old"))).toBe(false);
    expect(readEntry("new")).toMatchObject({ name: "new", nodeId: NODE_ID, storage: { homeVolume: `agro-home-${NODE_ID}` } });
    expect(existsSync(join(entryRoot("new"), ".devcontainer", "docker-compose.yml"))).toBe(true);
    expect(existsSync(renameLockPath("old"))).toBe(false);
    expect(existsSync(renameLockPath("new"))).toBe(false);
    expect(out.join("")).toContain("next: agro shell new");
  });

  it("keeps a stopped brain stopped: creates the new container without starting it", async () => {
    registry();
    seed("old");
    const docker = fakeDocker({ oldRunning: false });
    const { io, out } = makeIo();
    expect(await runSandboxRename({ bin: "agro", from: "old", to: "new", run: docker.run }, io)).toBe(0);

    expect(docker.compose()).toEqual(["old rm --stop --force", "new up --no-start --no-build"]);
    for (const call of docker.calls.filter((c) => c.cmd === "bash")) expect(call.nodeId).toBe(NODE_ID);
    const labelCheck = 'container inspect -f {{.State.Running}} {{index .Config.Labels "agro.node.id"}} new';
    expect(docker.calls.map((c) => c.args.join(" "))).toContain(labelCheck);
    expect(readEntry("new")).toMatchObject({ name: "new", nodeId: NODE_ID });
    expect(out.join("")).toContain("renamed old to new");
  });

  it("restores a stopped brain stopped when the recreate fails", async () => {
    registry();
    seed("old");
    const docker = fakeDocker({ oldRunning: false, failUpFor: "new" });
    const { io, err } = makeIo();
    expect(await runSandboxRename({ bin: "agro", from: "old", to: "new", run: docker.run }, io)).toBe(1);

    expect(docker.compose()).toEqual([
      "old rm --stop --force",
      "new up --no-start --no-build",
      "new rm --stop --force",
      "old up --no-start --no-build",
    ]);
    expect(docker.compose().some((line) => line.includes("up -d"))).toBe(false);
    expect(err.join("")).toContain("could not create new (exit 1). Restoring old.");
    expect(err.join("")).toContain("restored old. The rename did not happen.");
    expect(readEntry("old").name).toBe("old");
  });

  it("rolls back a stopped brain when the created container carries another node id", async () => {
    registry();
    seed("old");
    const docker = fakeDocker({ oldRunning: false, label: "ffffffffffff" });
    const { io, err } = makeIo();
    expect(await runSandboxRename({ bin: "agro", from: "old", to: "new", run: docker.run }, io)).toBe(1);
    expect(docker.compose()).toEqual([
      "old rm --stop --force",
      "new up --no-start --no-build",
      "new rm --stop --force",
      "old up --no-start --no-build",
    ]);
    expect(err.join("")).toContain(`new does not exist stopped with agro.node.id=${NODE_ID}`);
  });

  it("warns and goes on when an old project network cannot be removed", async () => {
    registry();
    seed("old");
    const docker = fakeDocker({ networks: ["old_default"], failNetworkRm: "old_default" });
    const { io, err } = makeIo();
    expect(await runSandboxRename({ bin: "agro", from: "old", to: "new", run: docker.run }, io)).toBe(0);
    expect(docker.compose()).toEqual(["old rm --stop --force", "new up -d --no-build"]);
    expect(err.join("")).toContain("warning: could not remove the network old_default");
    expect(readEntry("new").name).toBe("new");
  });

  it("pins a legacy entry to its old home volume before the recreate", async () => {
    registry();
    seed("old", {});
    const docker = fakeDocker();
    expect(await runSandboxRename({ bin: "agro", from: "old", to: "new", run: docker.run }, makeIo().io)).toBe(0);
    const entry = readEntry("new");
    expect(entry.nodeId).toMatch(/^[0-9a-f]{12}$/);
    expect(entry.storage).toEqual({ homeVolume: "old_workspace" });
    for (const call of docker.calls.filter((c) => c.cmd === "bash")) {
      expect(call.homeVolume).toBe("old_workspace");
      expect(call.nodeId).toBe(entry.nodeId);
    }
  });

  it("refuses while a rename lock exists for the entry", async () => {
    registry();
    seed("old");
    mkdirSync(registryRoot(), { recursive: true });
    writeFileSync(renameLockPath("old"), "1\n");
    const docker = fakeDocker();
    const { io, err } = makeIo();
    expect(await runSandboxRename({ bin: "agro", from: "old", to: "new", run: docker.run }, io)).toBe(1);
    expect(err.join("")).toContain("a rename of old is in progress");
    expect(docker.calls).toEqual([]);
    expect(existsSync(renameLockPath("old"))).toBe(true);
    expect(readEntry("old").name).toBe("old");
  });

  it("refuses an invalid new name, a taken entry, a taken container, and a run inside the old node", async () => {
    registry();
    seed("old");
    seed("other");
    const cases: [string, Record<string, string>, string[], string][] = [
      ["Bad_Name", {}, [], "invalid sandbox name"],
      ["myhost", {}, [], "it equals the host hostname"],
      ["other", {}, [], "already uses other"],
      ["busy", {}, ["busy"], "a docker container already uses the name busy"],
      ["new", { SANDBOX_NAME: "old" }, [], "runs inside old"],
      ["new", { AGRO_EXECUTION_TARGET: "local" }, [], "you are already inside the sandbox"],
      ["old", {}, [], "the new name is the old name"],
    ];
    for (const [to, env, taken, message] of cases) {
      for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
      const docker = fakeDocker({ taken });
      const { io, err } = makeIo();
      expect(await runSandboxRename({ bin: "agro", from: "old", to, run: docker.run, hostname: "myhost" }, io)).toBe(1);
      expect(err.join("")).toContain(message);
      expect(docker.calls.filter((c) => c.cmd === "bash")).toEqual([]);
      expect(readEntry("old").name).toBe("old");
      expect(existsSync(renameLockPath("old"))).toBe(false);
      vi.stubEnv("SANDBOX_NAME", "");
      vi.stubEnv("AGRO_EXECUTION_TARGET", "docker-compose");
    }
  });

  it("removes the partial container, restores the old entry, and starts the old node when the recreate fails", async () => {
    registry();
    seed("old");
    const docker = fakeDocker({ failUpFor: "new" });
    const { io, err } = makeIo();
    expect(await runSandboxRename({ bin: "agro", from: "old", to: "new", run: docker.run }, io)).toBe(1);

    expect(docker.compose()).toEqual([
      "old rm --stop --force",
      "new up -d --no-build",
      "new rm --stop --force",
      "old up -d --no-build",
    ]);
    expectNoDestruction(docker.calls);
    expect(existsSync(entryRoot("new"))).toBe(false);
    expect(readEntry("old")).toMatchObject({ name: "old", nodeId: NODE_ID, storage: { homeVolume: `agro-home-${NODE_ID}` } });
    expect(err.join("")).toContain("could not start new (exit 1). Restoring old.");
    expect(err.join("")).toContain("restored old. The rename did not happen.");
    expect(existsSync(renameLockPath("old"))).toBe(false);
  });

  it("rolls back when the new container runs with another node id", async () => {
    registry();
    seed("old");
    const docker = fakeDocker({ label: "ffffffffffff" });
    const { io, err } = makeIo();
    expect(await runSandboxRename({ bin: "agro", from: "old", to: "new", run: docker.run }, io)).toBe(1);
    expect(docker.compose()).toEqual([
      "old rm --stop --force",
      "new up -d --no-build",
      "new rm --stop --force",
      "old up -d --no-build",
    ]);
    expect(err.join("")).toContain(`new does not run with agro.node.id=${NODE_ID}`);
    expect(readEntry("old").name).toBe("old");
  });

  it("prints the recovery commands when the restore fails", async () => {
    registry();
    seed("old");
    const base = fakeDocker({ failUpFor: "new" });
    const run: LifecycleRunner = (cmd, args, options) => {
      const result = base.run(cmd, args, options);
      return cmd === "bash" && args.includes("up") ? { status: 1 } : result;
    };
    const { io, err } = makeIo();
    expect(await runSandboxRename({ bin: "agro", from: "old", to: "new", run }, io)).toBe(1);
    const text = err.join("");
    expect(text).toContain("the restore failed: could not start old (exit 1)");
    expect(text).toContain("  docker rm -f new\n");
    expect(text).toContain("  agro sandbox create old --yes\n");
    expect(readEntry("old").name).toBe("old");
  });
});

describe("compose identity under an inherited SANDBOX_NAME", () => {
  interface EnvCall {
    cmd: string;
    args: string[];
    env?: NodeJS.ProcessEnv;
  }

  function recorder(initiallyRunning: string[] = []): { calls: EnvCall[]; run: LifecycleRunner } {
    const calls: EnvCall[] = [];
    const running = new Set<string>(initiallyRunning);
    const run: LifecycleRunner = (cmd, args, options) => {
      calls.push({ cmd, args: [...args], ...(options.env ? { env: { ...options.env } } : {}) });
      if (cmd === "bash") {
        const project = options.env?.SANDBOX_NAME ?? "";
        if (args.includes("up")) running.add(project);
        if (args.includes("rm") || args.includes("down")) running.delete(project);
        return { status: 0 };
      }
      if (cmd === "docker" && args[0] === "container" && args[1] === "inspect") {
        const name = args[args.length - 1];
        if (!running.has(name)) return { status: 1, stderr: "No such container" };
        const id = JSON.parse(readFileSync(join(entryRoot(name), "agro.json"), "utf8")).nodeId as string;
        return { status: 0, stdout: `true ${id}\n` };
      }
      if (cmd === "git") return { status: 0, stdout: "Ada\n" };
      return { status: 0, stdout: "" };
    };
    return { calls, run };
  }

  function expectEntryIdentity(calls: EnvCall[], projects: string[]): void {
    const compose = calls.filter((c) => c.cmd === "bash");
    expect(compose.map((c) => c.env?.SANDBOX_NAME)).toEqual(projects);
    const entry = JSON.parse(readFileSync(join(entryRoot(projects[projects.length - 1]), "agro.json"), "utf8")) as {
      nodeId: string;
      storage: { homeVolume: string };
    };
    for (const call of compose) {
      expect(call.env?.AGRO_NODE_ID).toBe(entry.nodeId);
      expect(call.env?.AGRO_HOME_VOLUME).toBe(entry.storage.homeVolume);
    }
    for (const call of calls) {
      expect(call.args).not.toContain("other");
      expect(Object.values(call.env ?? {})).not.toContain("other");
    }
  }

  function inherit(): void {
    registry();
    vi.stubEnv("SANDBOX_NAME", "other");
    vi.stubEnv("AGRO_NODE_ID", "other");
    vi.stubEnv("AGRO_HOME_VOLUME", "other");
  }

  it("create gives compose the entry identity", async () => {
    inherit();
    const { calls, run } = recorder();
    expect(await runSandboxCreate({ bin: "agro", name: "agrotest-x", yes: true, run }, makeIo().io)).toBe(0);
    expectEntryIdentity(calls, ["agrotest-x"]);
  });

  it("rename gives compose the identity of each entry", async () => {
    inherit();
    seed("agrotest-x");
    const { calls, run } = recorder(["agrotest-x"]);
    expect(await runSandboxRename({ bin: "agro", from: "agrotest-x", to: "agrotest-y", run }, makeIo().io)).toBe(0);
    expectEntryIdentity(calls, ["agrotest-x", "agrotest-y"]);
  });

  it("destroy gives compose the entry identity", async () => {
    inherit();
    seed("agrotest-x");
    const { calls, run } = recorder();
    const identity = JSON.parse(readFileSync(join(entryRoot("agrotest-x"), "agro.json"), "utf8"));
    const restore = (): void => {
      mkdirSync(entryRoot("agrotest-x"), { recursive: true });
      writeFileSync(join(entryRoot("agrotest-x"), "agro.json"), `${JSON.stringify(identity)}\n`);
    };
    expect(await runDestroy({ bin: "agro", name: "agrotest-x", yes: true, run }, makeIo().io)).toBe(0);
    expect(calls.filter((c) => c.cmd === "bash").map((c) => c.args.slice(-2))).toEqual([["down", "-v"]]);
    restore();
    expectEntryIdentity(calls, ["agrotest-x"]);
  });
});
