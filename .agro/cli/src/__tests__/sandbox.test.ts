import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runSandboxCreate, runSandboxInstall, runSandboxList, type SandboxIO } from "../commands/sandbox.js";
import { parseSandboxArgs, runSandboxCommand } from "../controllers/sandbox.js";
import { entryRoot, materialize } from "../lib/registry.js";
import type { LifecycleRunner, RunResult } from "../lib/execution/runner.js";
import { agroConfigPath, readAgroConfig } from "../lib/agro-config.js";
import { renderComposeVars } from "../lib/config-render.js";
import { AGRO_VERSION, officialImageRef } from "../lib/version.js";
import { runSandboxUpgrade } from "../services/sandbox-upgrade.js";
import { parse } from "yaml";
import egressPolicy from "agro-asset:.devcontainer/egress-policy.yaml";
import composeRepo from "agro-asset:.devcontainer/docker-compose.yml";

const cleanups: string[] = [];

afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

function registry(): string {
  const home = mkdtempSync(join(tmpdir(), "oh-sandbox-cmd-"));
  cleanups.push(home);
  vi.stubEnv("AGRO_HOME", home);
  vi.stubEnv("TZ", "UTC");
  vi.stubEnv("SANDBOX_NAME", "");
  return join(home, "sandboxes");
}

interface RecordedCall {
  cmd: string;
  args: string[];
}

function makeRunner(result: RunResult = { status: 0 }): {
  calls: RecordedCall[];
  run: LifecycleRunner;
} {
  const calls: RecordedCall[] = [];
  const run: LifecycleRunner = (cmd, args) => {
    calls.push({ cmd, args: [...args] });
    if (cmd === "git") return { status: 0, stdout: "Ada Lovelace\n" };
    if (cmd === "docker") return { status: 0, stdout: "" };
    return result;
  };
  return { calls, run };
}

function makeIo(answers?: string[]): {
  out: string[];
  err: string[];
  asked: string[];
  io: SandboxIO;
} {
  const out: string[] = [];
  const err: string[] = [];
  const asked: string[] = [];
  const io: SandboxIO = { stdout: (s) => out.push(s), stderr: (s) => err.push(s) };
  if (answers !== undefined) {
    const queue = [...answers];
    io.ask = async (q: string): Promise<string> => {
      asked.push(q);
      return queue.shift() ?? "";
    };
  }
  return { out, err, asked, io };
}

const readJson = (path: string): Record<string, unknown> =>
  JSON.parse(readFileSync(path, "utf8"));

const renderedIdentity = (args: string[]) => {
  const env = readFileSync(args[args.indexOf("--extra-env-file") + 1], "utf8");
  return { nodeId: env.match(/^AGRO_NODE_ID=(.*)$/m)?.[1], homeVolume: env.match(/^AGRO_HOME_VOLUME=(.*)$/m)?.[1] };
};

function tempDir(prefix = "oh-sandbox-repo-"): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  cleanups.push(dir);
  return dir;
}

function harnessCheckout(): string {
  const dir = tempDir();
  mkdirSync(join(dir, ".devcontainer"), { recursive: true });
  writeFileSync(join(dir, ".devcontainer", "Dockerfile"), "FROM scratch\n");
  return dir;
}

describe("agro sandbox upgrade", () => {
  const target = officialImageRef("0.13.0");
  const previous = officialImageRef("0.12.0");

  function seed(
    name = "box",
    image: Record<string, unknown> = { mode: "image", ref: previous },
    identity: Record<string, unknown> = { nodeId: "0a1b2c3d4e5f", storage: { homePath: "/srv/persistent-home", homeVolume: "box_workspace" } },
  ): string {
    const root = entryRoot(name);
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, "agro.json"), `${JSON.stringify({
      version: 1, name, runtime: "docker", image,
      storage: { homePath: "/srv/persistent-home" }, ...identity, checkout: "/srv/checkout",
      access: { dockerSocket: true }, composeOverrides: ["other.yml"],
    })}\n`);
    materialize(root, { checkout: "/srv/checkout" });
    return root;
  }

  it("refuses missing and build-mode entries without provisioning or writing", async () => {
    registry();
    const { run, calls } = makeRunner();
    expect(await runSandboxUpgrade({ bin: "agro", name: "missing", version: "0.13.0", run }, makeIo().io)).toBe(1);
    const root = seed("box", { mode: "build", ref: previous });
    const before = readFileSync(join(root, "agro.json"), "utf8");
    expect(await runSandboxUpgrade({ bin: "agro", name: "box", version: "0.13.0", run }, makeIo().io)).toBe(1);
    expect(readFileSync(join(root, "agro.json"), "utf8")).toBe(before);
    expect(existsSync(join(root, ".sandbox-upgrade.lock"))).toBe(false);
    expect(calls).toEqual([]);
  });

  it("records identity only under the lock and refuses an existing 64-character entry before a compose call", async () => {
    registry();
    const name = "a".repeat(64);
    const root = seed(name, undefined, {});
    const lock = join(root, ".sandbox-upgrade.lock");
    writeFileSync(lock, "1\n");
    const before = readFileSync(join(root, "agro.json"), "utf8");
    expect(await runSandboxUpgrade({ bin: "agro", name, version: "0.13.0", run: makeRunner().run }, makeIo().io)).toBe(1);
    expect(readFileSync(join(root, "agro.json"), "utf8")).toBe(before);
    rmSync(lock);
    const { run, calls } = makeRunner();
    const { err, io } = makeIo();
    expect(await runSandboxUpgrade({ bin: "agro", name, version: "0.13.0", run }, io)).toBe(1);
    expect(err.join("")).toBe(
      `agro sandbox upgrade: sandbox name "${name}" is not a valid hostname — use 1-63 lowercase letters, digits and dashes, ` +
        "starting and ending with a letter or digit; rename it with `agro sandbox rename`\n",
    );
    const stored = readAgroConfig(join(root, "agro.json"));
    expect(stored.nodeId).toMatch(/^[0-9a-f]{12}$/);
    expect(stored.storage?.homeVolume).toBe(`${name}_workspace`);
    expect(existsSync(join(root, ".sandbox-upgrade.lock"))).toBe(false);
    expect(calls).toEqual([]);
  });

  it("rewrites a stale compose file to the current checkout asset before the compose call", async () => {
    registry();
    const root = seed("box");
    const compose = join(root, ".devcontainer", "docker-compose.yml");
    writeFileSync(compose, "services: {}\n");
    const seen: string[] = [];
    const run: LifecycleRunner = () => {
      seen.push(readFileSync(compose, "utf8"));
      return { status: 0 };
    };
    expect(await runSandboxUpgrade({ bin: "agro", name: "box", version: "0.13.0", run }, makeIo().io)).toBe(0);
    expect(seen).toEqual([composeRepo]);
  });

  it("records a missing nodeId and the legacy home volume before the compose call and renders the stored values", async () => {
    registry();
    const root = seed("box", { mode: "image", ref: previous }, {});
    const seen: Record<string, unknown>[] = [];
    const run: LifecycleRunner = (_cmd, args) => {
      const stored = readAgroConfig(join(root, "agro.json"));
      seen.push({ stored: { nodeId: stored.nodeId, homeVolume: stored.storage?.homeVolume }, rendered: renderedIdentity(args) });
      return { status: 0 };
    };
    expect(await runSandboxUpgrade({ bin: "agro", name: "box", version: "0.13.0", run }, makeIo().io)).toBe(0);
    const after = readJson(join(root, "agro.json"));
    expect(after.nodeId).toMatch(/^[0-9a-f]{12}$/);
    const identity = { nodeId: after.nodeId, homeVolume: "box_workspace" };
    expect(seen).toEqual([{ stored: identity, rendered: identity }]);
    expect(after.storage).toEqual({ homePath: "/srv/persistent-home", homeVolume: "box_workspace" });
    expect(after.image).toEqual({ mode: "image", ref: target });
  });

  it("stages the selected image before config write and preserves home, checkout, dotenv and other fields", async () => {
    registry();
    const root = seed();
    writeFileSync(join(root, ".env"), "GH_TOKEN=keep-this\n");
    const before = readJson(join(root, "agro.json"));
    const composeBefore = readFileSync(join(root, ".devcontainer", "docker-compose.yml"), "utf8");
    const envs: string[] = [];
    const argsSeen: string[][] = [];
    const run: LifecycleRunner = (cmd, args, opts) => {
      expect(cmd).toBe("bash");
      expect(readFileSync(join(root, ".sandbox-upgrade.lock"), "utf8")).toBe(`${process.pid}\n`);
      expect(readJson(join(root, "agro.json"))).toEqual(before);
      envs.push(opts.env?.AGRO_SANDBOX_IMAGE ?? "");
      argsSeen.push([...args]);
      return { status: 0 };
    };
    expect(await runSandboxUpgrade({ bin: "agro", name: "box", version: "0.13.0", run }, makeIo().io)).toBe(0);
    expect(envs).toEqual([target]);
    expect(argsSeen[0]).toContain(join(root, ".agro", "scripts", "docker-compose.sh"));
    expect(argsSeen[0].slice(-3)).toEqual(["up", "-d", "--no-build"]);
    expect(argsSeen[0]).not.toContain("down");
    expect(argsSeen[0]).not.toContain("-v");
    expect(readJson(join(root, "agro.json"))).toEqual({ ...before, image: { mode: "image", ref: target } });
    const envAfter = readFileSync(join(root, ".env"), "utf8");
    expect(envAfter).toContain("GH_TOKEN=keep-this\n");
    expect(envAfter).toMatch(/^SANDBOX_PASSWORD=[A-Za-z0-9_-]{32}$/m);
    expect(readFileSync(join(root, ".devcontainer", "docker-compose.yml"), "utf8")).toBe(composeBefore);
    expect(existsSync(join(root, ".sandbox-upgrade.lock"))).toBe(false);
  });

  it("restores the old ref after a failed provision and keeps the old config", async () => {
    registry();
    const root = seed();
    const before = readFileSync(join(root, "agro.json"), "utf8");
    const envs: string[] = [];
    const run: LifecycleRunner = (_cmd, _args, opts) => {
      envs.push(opts.env?.AGRO_SANDBOX_IMAGE ?? "");
      return { status: envs.length === 1 ? 42 : 0 };
    };
    const { err, io } = makeIo();
    expect(await runSandboxUpgrade({ bin: "agro", name: "box", version: "0.13.0", run }, io)).toBe(1);
    expect(envs).toEqual([target, previous]);
    expect(err.join("")).toContain("provisioning failed");
    expect(readFileSync(join(root, "agro.json"), "utf8")).toBe(before);
    expect(existsSync(join(root, ".sandbox-upgrade.lock"))).toBe(false);
  });

  it("restores the old image and reports both persistence and restoration failures without changing config", async () => {
    registry();
    const root = seed();
    const before = readFileSync(join(root, "agro.json"), "utf8");
    const envs: string[] = [];
    const { err, io } = makeIo();
    const writeConfig = vi.fn(() => { throw new Error("disk full"); });
    expect(await runSandboxUpgrade({ bin: "agro", name: "box", version: "0.13.0", writeConfig, run: (_cmd, _args, opts) => {
      envs.push(opts.env?.AGRO_SANDBOX_IMAGE ?? "");
      return { status: envs.length === 1 ? 0 : 17 };
    } }, io)).toBe(1);
    expect(writeConfig).toHaveBeenCalledOnce();
    expect(envs).toEqual([target, previous]);
    expect(err.join("")).toContain("config persistence failed (disk full); restoring previous image");
    expect(err.join("")).toContain("restoration failed (exit 17)");
    expect(readFileSync(join(root, "agro.json"), "utf8")).toBe(before);
    expect(existsSync(join(root, ".sandbox-upgrade.lock"))).toBe(false);
  });

  it("restores the inspected container image rather than the updated CLI image for an unpinned entry", async () => {
    registry();
    vi.stubEnv("SANDBOX_NAME", "box");
    const root = seed("box", { mode: "image", pullPolicy: "always" });
    const before = readFileSync(join(root, "agro.json"), "utf8");
    const oldImage = officialImageRef("0.12.0");
    const newImage = officialImageRef("0.16.0");
    expect(oldImage).not.toBe(officialImageRef(AGRO_VERSION));
    const calls: RecordedCall[] = [];
    const envs: string[] = [];
    const run: LifecycleRunner = (cmd, args, opts) => {
      calls.push({ cmd, args: [...args] });
      expect(readFileSync(join(root, "agro.json"), "utf8")).toBe(before);
      expect(existsSync(join(root, ".sandbox-upgrade.lock"))).toBe(true);
      if (cmd === "docker") return { status: 0, stdout: `${oldImage}\n` };
      envs.push(opts.env?.AGRO_SANDBOX_IMAGE ?? "");
      return { status: envs.length === 1 ? 42 : 0 };
    };
    const { err, io } = makeIo();
    expect(await runSandboxUpgrade({ bin: "agro", name: "box", version: "0.16.0", run }, io)).toBe(1);
    expect(calls[0]).toEqual({ cmd: "docker", args: ["inspect", "-f", "{{.Config.Image}}", "box"] });
    expect(calls.slice(1).map(({ cmd }) => cmd)).toEqual(["bash", "bash"]);
    expect(envs).toEqual([newImage, oldImage]);
    expect(err.join("")).toContain("provisioning failed");
    expect(readFileSync(join(root, "agro.json"), "utf8")).toBe(before);
    expect(existsSync(join(root, ".sandbox-upgrade.lock"))).toBe(false);
  });

  it("inspects the entry's configured container, not an inherited SANDBOX_NAME", async () => {
    registry();
    vi.stubEnv("SANDBOX_NAME", "other");
    seed("box", { mode: "image" });
    const calls: RecordedCall[] = [];
    const run: LifecycleRunner = (cmd, args) => {
      calls.push({ cmd, args: [...args] });
      return { status: 1, stdout: "" };
    };
    expect(await runSandboxUpgrade({ bin: "agro", name: "box", version: "0.16.0", run }, makeIo().io)).toBe(1);
    expect(calls).toEqual([{ cmd: "docker", args: ["inspect", "-f", "{{.Config.Image}}", "box"] }]);
  });

  it.each([
    { status: 1, stdout: "" },
    { status: 0, stdout: "  \n" },
  ])("refuses an unpinned upgrade when inspect cannot identify the prior image (%j)", async (result) => {
    registry();
    vi.stubEnv("SANDBOX_NAME", "box");
    const root = seed("box", { mode: "image" });
    const before = readFileSync(join(root, "agro.json"), "utf8");
    const calls: RecordedCall[] = [];
    const { err, io } = makeIo();
    const run: LifecycleRunner = (cmd, args) => {
      calls.push({ cmd, args: [...args] });
      return result;
    };
    expect(await runSandboxUpgrade({ bin: "agro", name: "box", version: "0.16.0", run }, io)).toBe(1);
    expect(calls).toEqual([{ cmd: "docker", args: ["inspect", "-f", "{{.Config.Image}}", "box"] }]);
    expect(err.join("")).toContain("cannot determine previous image");
    expect(readFileSync(join(root, "agro.json"), "utf8")).toBe(before);
    expect(existsSync(join(root, ".sandbox-upgrade.lock"))).toBe(false);
  });

  it("refuses concurrent same-entry upgrades but permits another entry", async () => {
    registry();
    const root = seed();
    seed("other");
    const { err, io } = makeIo();
    const envs: string[] = [];
    let competing: Promise<number> | undefined;
    let independent: Promise<number> | undefined;
    const run: LifecycleRunner = (_cmd, _args, opts) => {
      envs.push(opts.env?.AGRO_SANDBOX_IMAGE ?? "");
      if (envs.length === 1) {
        expect(existsSync(join(root, ".sandbox-upgrade.lock"))).toBe(true);
        competing = runSandboxUpgrade({ bin: "agro", name: "box", version: "0.14.0", run }, io);
        independent = runSandboxUpgrade({ bin: "agro", name: "other", version: "0.14.0", run }, io);
      }
      return { status: 0 };
    };
    expect(await runSandboxUpgrade({ bin: "agro", name: "box", version: "0.13.0", run }, io)).toBe(0);
    expect(await competing).toBe(1);
    expect(await independent).toBe(0);
    expect(err.join("")).toContain("already in progress");
    expect(existsSync(join(root, ".sandbox-upgrade.lock"))).toBe(false);
    expect(existsSync(join(entryRoot("other"), ".sandbox-upgrade.lock"))).toBe(false);
    expect(readJson(join(entryRoot("other"), "agro.json"))).toMatchObject({ image: { ref: officialImageRef("0.14.0") } });
  });

  it("rejects conflicting shell and entry dotenv image overrides without mutation", async () => {
    registry();
    const root = seed();
    const before = readFileSync(join(root, "agro.json"), "utf8");
    const { run, calls } = makeRunner();
    vi.stubEnv("AGRO_SANDBOX_IMAGE", previous);
    expect(await runSandboxUpgrade({ bin: "agro", name: "box", version: "0.13.0", run }, makeIo().io)).toBe(1);
    vi.stubEnv("AGRO_SANDBOX_IMAGE", "");
    writeFileSync(join(root, ".env"), `AGRO_SANDBOX_IMAGE=${previous}\n`);
    expect(await runSandboxUpgrade({ bin: "agro", name: "box", version: "0.13.0", run }, makeIo().io)).toBe(1);
    expect(readFileSync(join(root, "agro.json"), "utf8")).toBe(before);
    expect(existsSync(join(root, ".sandbox-upgrade.lock"))).toBe(false);
    expect(calls).toEqual([]);
  });

  it("refuses a pre-existing lock and cleans it only after its own run", async () => {
    registry();
    const root = seed();
    const lock = join(root, ".sandbox-upgrade.lock");
    writeFileSync(lock, "other process");
    const { err, io } = makeIo();
    expect(await runSandboxUpgrade({ bin: "agro", name: "box", version: "0.13.0", run: makeRunner().run }, io)).toBe(1);
    expect(err.join("")).toContain(`upgrade already in progress for box; lock: ${lock}`);
    expect(err.join("")).toContain("Confirm no upgrade process owns this entry before removing that lock and retrying");
    expect(readFileSync(lock, "utf8")).toBe("other process");
  });

  it("refuses a fallback dotenv override and a sandbox-local execution target", async () => {
    registry();
    const root = seed();
    writeFileSync(join(root, ".devcontainer", ".env"), `AGRO_SANDBOX_IMAGE=${previous}\n`);
    const { run, calls } = makeRunner();
    expect(await runSandboxUpgrade({ bin: "agro", name: "box", version: "0.13.0", run }, makeIo().io)).toBe(1);
    vi.stubEnv("AGRO_EXECUTION_TARGET", "local");
    const { err, io } = makeIo();
    expect(await runSandboxUpgrade({ bin: "agro", name: "box", version: "0.13.0", run }, io)).toBe(1);
    expect(err.join("")).toContain("host-only");
    expect(calls).toEqual([]);
  });
});

describe("agro sandbox create — name rule", () => {
  it.each(["Bad_Name", "-box", "box-", "my-box-", "a".repeat(64)])("refuses %s for a new entry and writes no entry", async (name) => {
    const registryPath = registry();
    const { calls, run } = makeRunner();
    const { err, io } = makeIo();
    expect(await runSandboxCreate({ bin: "agro", name, yes: true, run }, io)).toBe(1);
    expect(err.join("")).toBe(
      `agro sandbox create: invalid sandbox name "${name}" — use 1-63 lowercase letters, digits and dashes, starting and ending with a letter or digit\n`,
    );
    expect(existsSync(registryPath)).toBe(false);
    expect(calls).toEqual([]);
  });

  it.each(["myhost", "MyHost", "myhost.example.com", "MYHOST.lan"])(
    "refuses a new entry named like the host hostname %s and writes no entry",
    async (host) => {
      const registryPath = registry();
      const { calls, run } = makeRunner();
      const { err, io } = makeIo();
      expect(await runSandboxCreate({ bin: "agro", name: "myhost", yes: true, run, hostname: host }, io)).toBe(1);
      expect(err.join("")).toBe(
        'agro sandbox create: invalid sandbox name "myhost" — it equals the host hostname, and `agro run` keys its sweeps on the hostname; choose another name\n',
      );
      expect(existsSync(registryPath)).toBe(false);
      expect(calls).toEqual([]);
    },
  );

  it("refuses the host hostname as the wizard name", async () => {
    const registryPath = registry();
    const { calls, run } = makeRunner();
    const { io } = makeIo(["myhost"]);
    await expect(runSandboxCreate({ bin: "agro", name: "box", run, hostname: "myhost" }, io)).rejects.toThrow(
      'invalid sandbox name "myhost" — it equals the host hostname',
    );
    expect(existsSync(registryPath)).toBe(false);
    expect(calls.filter((call) => call.cmd !== "git")).toEqual([]);
  });

  it("accepts a new entry whose name only shares a prefix with the host hostname", async () => {
    registry();
    const { run } = makeRunner();
    expect(await runSandboxCreate({ bin: "agro", name: "myhost-2", yes: true, run, hostname: "myhost" }, makeIo().io)).toBe(0);
  });

  it.each([["64-character", "a".repeat(64)], ["trailing-dash", "foo-"]])(
    "refuses to reinstall an existing %s entry before compose runs, after recording its identity",
    async (_label, name) => {
      const registryPath = registry();
      const root = join(registryPath, name);
      mkdirSync(root, { recursive: true });
      writeFileSync(agroConfigPath(root), `${JSON.stringify({ version: 1, name, image: { mode: "image" } })}\n`);
      const { calls, run } = makeRunner();
      const { err, io } = makeIo();
      expect(await runSandboxCreate({ bin: "agro", name, yes: true, run }, io)).toBe(1);
      expect(err.join("")).toBe(
        `agro sandbox create: sandbox name "${name}" is not a valid hostname — use 1-63 lowercase letters, digits and dashes, ` +
          "starting and ending with a letter or digit; rename it with `agro sandbox rename`\n",
      );
      const stored = readAgroConfig(agroConfigPath(root));
      expect(stored.nodeId).toMatch(/^[0-9a-f]{12}$/);
      expect(stored.storage?.homeVolume).toBe(`${name}_workspace`);
      expect(calls.filter((call) => call.cmd !== "git")).toEqual([]);
    },
  );

  it("reinstalls a legacy entry named my_box under the entry key and keeps its legacy home volume", async () => {
    const registryPath = registry();
    const root = join(registryPath, "ok-box");
    mkdirSync(root, { recursive: true });
    writeFileSync(agroConfigPath(root), `${JSON.stringify({ version: 1, name: "my_box", image: { mode: "image" } })}\n`);
    const { calls, run } = makeRunner();
    const { err, out, io } = makeIo();
    expect(await runSandboxCreate({ bin: "agro", name: "ok-box", yes: true, run }, io)).toBe(0);
    expect(err.join("")).toBe("");
    const stored = readAgroConfig(agroConfigPath(root));
    expect(stored.name).toBe("ok-box");
    expect(stored.storage?.homeVolume).toBe("my_box_workspace");
    expect(calls.some((call) => call.cmd !== "git")).toBe(true);
    expect(out.join("")).toContain("next: agro shell ok-box\n");
  });
});

describe("agro sandbox install — runtime selection", () => {
  it.each(["microsandbox", "openshell", "podman"])(
    "refuses the %s runtime and writes no entry",
    async (runtime) => {
      const registryPath = registry();
      const { err, io } = makeIo();
      expect(await runSandboxInstall({ bin: "agro", runtime, yes: true }, io)).toBe(1);
      expect(err.join("")).toBe(
        `agro sandbox install: unknown runtime "${runtime}" — the only runtime is docker\n`,
      );
      expect(existsSync(registryPath)).toBe(false);
    },
  );

  it("writes no runtime field into the entry agro.json", async () => {
    const registryPath = registry();
    expect(
      await runSandboxCreate(
        { bin: "agro", name: "plain", yes: true, run: makeRunner().run },
        makeIo().io,
      ),
    ).toBe(0);
    const raw = readJson(agroConfigPath(join(registryPath, "plain")));
    expect(raw).not.toHaveProperty("runtime");
    expect(raw.name).toBe("plain");
  });
});

describe("agro sandbox create — verb, alias, and name", () => {
  const ALIAS_NOTICE =
    "`agro sandbox install docker` is an alias of `agro sandbox create`. The alias goes away in the next release.\n";

  it("creates the entry and starts the sandbox", async () => {
    const registryPath = registry();
    const { calls, run } = makeRunner();
    const { out, err, io } = makeIo();
    expect(await runSandboxCreate({ bin: "agro", name: "box", yes: true, run }, io)).toBe(0);
    expect(existsSync(agroConfigPath(join(registryPath, "box")))).toBe(true);
    expect(calls.some((c) => c.args.includes("up"))).toBe(true);
    expect(out.join("")).toContain("next: agro shell box\n");
    expect(err.join("")).toBe("");
  });

  it("sets the same name from the positional and from --name", () => {
    const fromPositional = parseSandboxArgs(["create", "box"]);
    const fromFlag = parseSandboxArgs(["create", "--name", "box"]);
    const fromBoth = parseSandboxArgs(["create", "box", "--name", "box"]);
    expect(fromPositional).toEqual(fromFlag);
    expect(fromBoth).toEqual(fromFlag);
    expect(fromFlag.ok && fromFlag.args.name).toBe("box");
    expect(fromFlag.ok && fromFlag.args.subcommand).toBe("create");
  });

  it("exits 1 and creates nothing when the positional and --name differ", async () => {
    const registryPath = registry();
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      expect(await runSandboxCommand(["create", "one", "--name", "two", "--yes"], "agro")).toBe(1);
      expect(stderr.mock.calls.map((c) => String(c[0])).join("")).toBe(
        'agro sandbox create: the name "one" conflicts with --name "two" — pass one name\n',
      );
    } finally {
      stderr.mockRestore();
    }
    expect(existsSync(registryPath)).toBe(false);
  });

  it("runs install docker through create and prints the alias notice", async () => {
    const createRegistry = registry();
    expect(
      await runSandboxCreate({ bin: "agro", name: "box", yes: true, run: makeRunner().run }, makeIo().io),
    ).toBe(0);
    const created = readJson(agroConfigPath(join(createRegistry, "box")));

    const installRegistry = registry();
    const { err, io } = makeIo();
    expect(
      await runSandboxInstall({ bin: "agro", runtime: "docker", name: "box", yes: true, run: makeRunner().run }, io),
    ).toBe(0);
    expect(err.join("")).toBe(ALIAS_NOTICE);
    const installed = readJson(agroConfigPath(join(installRegistry, "box")));
    const withoutNodeIdentity = (config: Record<string, unknown>) => ({
      ...config,
      nodeId: undefined,
      storage: { ...(config.storage as Record<string, unknown>), homeVolume: undefined },
    });
    expect((installed.storage as Record<string, unknown>).homeVolume).toBe(`agro-home-${String(installed.nodeId)}`);
    expect(withoutNodeIdentity(installed)).toEqual(withoutNodeIdentity(created));
  });

  it("parses install docker with the create flags", () => {
    const parsed = parseSandboxArgs(["install", "docker", "--name", "box", "--docker-socket", "--yes"]);
    expect(parsed.ok && parsed.args).toMatchObject({ subcommand: "install", runtime: "docker", name: "box", dockerSocket: true, yes: true });
  });
});

describe("agro sandbox create — the Docker socket", () => {
  const WARNING =
    "agro sandbox create: warning: --docker-socket mounts the host Docker socket. The socket gives the sandbox root access on the host.\n";
  const WIZARD_DEFAULTS = ["box", "", "", "", "n", ""];

  function withStdinTTY(value: boolean): () => void {
    const before = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
    Object.defineProperty(process.stdin, "isTTY", { value, configurable: true });
    return () => {
      if (before) Object.defineProperty(process.stdin, "isTTY", before);
      else delete (process.stdin as { isTTY?: boolean }).isTTY;
    };
  }

  it("asks no Docker socket question in the wizard", async () => {
    registry();
    const { asked, io } = makeIo(WIZARD_DEFAULTS);
    expect(await runSandboxCreate({ bin: "agro", run: makeRunner().run }, io)).toBe(0);
    expect(asked.some((q) => /docker socket/i.test(q))).toBe(false);
  });

  it("sets access.dockerSocket with --docker-socket --yes and prints the warning", async () => {
    const registryPath = registry();
    const { err, asked, io } = makeIo();
    expect(
      await runSandboxCreate({ bin: "agro", name: "box", yes: true, dockerSocket: true, run: makeRunner().run }, io),
    ).toBe(0);
    expect(err.join("")).toBe(WARNING);
    expect(asked).toEqual([]);
    expect(readJson(agroConfigPath(join(registryPath, "box")))).toMatchObject({ access: { dockerSocket: true } });
  });

  it("asks on a terminal and sets access.dockerSocket on yes", async () => {
    const registryPath = registry();
    const { err, asked, io } = makeIo(["y", ...WIZARD_DEFAULTS]);
    expect(await runSandboxCreate({ bin: "agro", dockerSocket: true, run: makeRunner().run }, io)).toBe(0);
    expect(err.join("")).toBe(WARNING);
    expect(asked[0]).toBe("Mount the host Docker socket? [y/N]");
    expect(readJson(agroConfigPath(join(registryPath, "box")))).toMatchObject({ access: { dockerSocket: true } });
  });

  it.each(["n", ""])("exits 1 and writes no entry when the answer is %j", async (answer) => {
    const registryPath = registry();
    const { calls, run } = makeRunner();
    const { err, asked, io } = makeIo([answer, ...WIZARD_DEFAULTS]);
    expect(await runSandboxCreate({ bin: "agro", name: "box", dockerSocket: true, run }, io)).toBe(1);
    expect(asked).toHaveLength(1);
    expect(err.join("")).toBe(`${WARNING}agro sandbox create: --docker-socket not confirmed. No entry is written.\n`);
    expect(existsSync(registryPath)).toBe(false);
    expect(calls).toEqual([]);
  });

  it("exits 1 and writes no entry without --yes and without a terminal", async () => {
    const registryPath = registry();
    const { calls, run } = makeRunner();
    const { err, io } = makeIo();
    const restore = withStdinTTY(false);
    try {
      expect(await runSandboxCreate({ bin: "agro", name: "box", dockerSocket: true, run }, io)).toBe(1);
    } finally {
      restore();
    }
    expect(err.join("")).toBe(`${WARNING}agro sandbox create: --docker-socket needs --yes when no terminal is attached\n`);
    expect(existsSync(registryPath)).toBe(false);
    expect(calls).toEqual([]);
  });

  it("writes access.dockerSocket false for a new entry without --docker-socket", async () => {
    const registryPath = registry();
    expect(await runSandboxCreate({ bin: "agro", name: "box", yes: true, run: makeRunner().run }, makeIo().io)).toBe(0);
    expect(readJson(agroConfigPath(join(registryPath, "box")))).toMatchObject({ access: { dockerSocket: false } });
  });

  it("keeps the existing entry value without --docker-socket", async () => {
    const registryPath = registry();
    const { run } = makeRunner();
    expect(await runSandboxCreate({ bin: "agro", name: "box", yes: true, dockerSocket: true, run }, makeIo().io)).toBe(0);
    expect(await runSandboxCreate({ bin: "agro", name: "box", yes: true, run }, makeIo().io)).toBe(0);
    expect(readJson(agroConfigPath(join(registryPath, "box")))).toMatchObject({ access: { dockerSocket: true } });
  });

  it("keeps the repository seed value without --docker-socket", async () => {
    const registryPath = registry();
    const checkout = tempDir();
    writeFileSync(join(checkout, "agro.json"), `${JSON.stringify({ version: 1, access: { dockerSocket: true } })}\n`);
    expect(
      await runSandboxCreate({ bin: "agro", name: "box", checkout, yes: true, run: makeRunner().run }, makeIo().io),
    ).toBe(0);
    expect(readJson(agroConfigPath(join(registryPath, "box")))).toMatchObject({ access: { dockerSocket: true } });
  });
});

describe("agro sandbox create — node identity", () => {
  const install = (name: string, run: LifecycleRunner, checkout?: string) =>
    runSandboxCreate({ bin: "agro", name, yes: true, run, ...(checkout ? { checkout } : {}) }, makeIo().io);

  it("writes a 12-hex nodeId for a new entry before compose renders it, and keeps it on reinstall", async () => {
    const registryPath = registry();
    const rendered: ReturnType<typeof renderedIdentity>[] = [];
    const run: LifecycleRunner = (cmd, args) => {
      if (cmd === "git") return { status: 0, stdout: "" };
      if (args.includes("--extra-env-file")) rendered.push(renderedIdentity(args));
      return { status: 0 };
    };
    expect(await install("ident", run)).toBe(0);
    const stored = readJson(agroConfigPath(join(registryPath, "ident")));
    const nodeId = stored.nodeId as string;
    expect(nodeId).toMatch(/^[0-9a-f]{12}$/);
    expect(stored.storage).toEqual({ homeVolume: `agro-home-${nodeId}` });
    expect(rendered.at(-1)).toEqual({ nodeId, homeVolume: `agro-home-${nodeId}` });
    expect(await install("ident", run)).toBe(0);
    const again = readJson(agroConfigPath(join(registryPath, "ident")));
    expect(again.nodeId).toBe(nodeId);
    expect(again.storage).toEqual({ homeVolume: `agro-home-${nodeId}` });
  });

  it("records the legacy <name>_workspace volume when it reinstalls an entry created before node identity", async () => {
    const registryPath = registry();
    const root = join(registryPath, "legacy");
    mkdirSync(root, { recursive: true });
    writeFileSync(agroConfigPath(root), `${JSON.stringify({ version: 1, name: "legacy", image: { mode: "image" } })}\n`);
    expect(await install("legacy", makeRunner().run)).toBe(0);
    const stored = readJson(agroConfigPath(root));
    expect(stored.nodeId).toMatch(/^[0-9a-f]{12}$/);
    expect(stored.storage).toEqual({ homeVolume: "legacy_workspace" });
  });

  it.each([
    ["a nodeId", { nodeId: "0a1b2c3d4e5f" }],
    ["a home volume", { storage: { homeVolume: "shared-home" } }],
  ])("never copies %s from a checkout seed", async (_field, seeded) => {
    const registryPath = registry();
    const checkout = tempDir("oh-sandbox-seed-");
    writeFileSync(join(checkout, "agro.json"), `${JSON.stringify({ version: 1, ...seeded })}\n`);
    expect(await install("seeded", makeRunner().run, checkout)).toBe(0);
    const stored = readJson(agroConfigPath(join(registryPath, "seeded")));
    expect(stored.nodeId).toMatch(/^[0-9a-f]{12}$/);
    expect(stored.nodeId).not.toBe("0a1b2c3d4e5f");
    expect(stored.storage).toEqual({ homeVolume: `agro-home-${stored.nodeId}` });
  });

  it("gives two new entries two different nodeIds", async () => {
    const registryPath = registry();
    expect(await install("one", makeRunner().run)).toBe(0);
    expect(await install("two", makeRunner().run)).toBe(0);
    const one = readJson(agroConfigPath(join(registryPath, "one"))).nodeId;
    const two = readJson(agroConfigPath(join(registryPath, "two"))).nodeId;
    expect(one).not.toBe(two);
  });

  const writeEntry = (registryPath: string, name: string, body: Record<string, unknown>) => {
    mkdirSync(join(registryPath, name), { recursive: true });
    writeFileSync(agroConfigPath(join(registryPath, name)), `${JSON.stringify({ version: 1, name, image: { mode: "image" }, ...body })}\n`);
  };
  const renameInWizard = (from: string, to: string) =>
    runSandboxCreate({ bin: "agro", name: from, run: makeRunner().run }, makeIo([to]).io);

  it("gives a new nodeId to a new entry the wizard renames from an entry with identity", async () => {
    const registryPath = registry();
    const foo = { nodeId: "0a1b2c3d4e5f", storage: { homeVolume: "agro-home-0a1b2c3d4e5f" } };
    writeEntry(registryPath, "foo", foo);
    expect(await renameInWizard("foo", "bar")).toBe(0);
    const bar = readJson(agroConfigPath(join(registryPath, "bar")));
    expect(bar.nodeId).toMatch(/^[0-9a-f]{12}$/);
    expect(bar.nodeId).not.toBe("0a1b2c3d4e5f");
    expect(bar.storage).toEqual({ homeVolume: `agro-home-${bar.nodeId}` });
    expect(readJson(agroConfigPath(join(registryPath, "foo")))).toMatchObject(foo);
  });

  it("keeps the identity and legacy volume of an existing entry the wizard renames a new name to", async () => {
    const registryPath = registry();
    writeEntry(registryPath, "mybox", { nodeId: "0a1b2c3d4e5f" });
    expect(await renameInWizard("agro-sbx-1", "mybox")).toBe(0);
    const mybox = readJson(agroConfigPath(join(registryPath, "mybox")));
    expect(mybox.nodeId).toBe("0a1b2c3d4e5f");
    expect(mybox.storage).toEqual({ homeVolume: "mybox_workspace" });
  });

  it("leaves an existing entry without a nodeId byte-identical under --print-argv", async () => {
    const registryPath = registry();
    writeEntry(registryPath, "preview", {});
    const before = readFileSync(agroConfigPath(join(registryPath, "preview")), "utf8");
    const { run } = makeRunner();
    expect(await runSandboxCreate({ bin: "agro", name: "preview", yes: true, printArgv: true, run }, makeIo().io)).toBe(0);
    expect(readFileSync(agroConfigPath(join(registryPath, "preview")), "utf8")).toBe(before);
  });

  it("refuses a wizard answer naming an existing entry with an invalid key without changing that entry", async () => {
    const registryPath = registry();
    const invalid = "a".repeat(64);
    writeEntry(registryPath, invalid, {});
    const before = readFileSync(agroConfigPath(join(registryPath, invalid)), "utf8");
    await expect(renameInWizard("agro-sbx-1", invalid)).rejects.toThrow(`sandbox name "${invalid}" is not a valid hostname`);
    expect(readFileSync(agroConfigPath(join(registryPath, invalid)), "utf8")).toBe(before);
  });
});

describe("agro sandbox create — build mode inference and the home mount", () => {
  it("keeps image mode for a --checkout directory without .devcontainer/Dockerfile", async () => {
    const registryPath = registry();
    const plain = tempDir("oh-sandbox-plain-");
    const rendered: string[] = [];
    const run: LifecycleRunner = (cmd, args) => {
      if (cmd === "git") return { status: 0, stdout: "" };
      const i = args.indexOf("--extra-env-file");
      if (i !== -1) rendered.push(readFileSync(args[i + 1], "utf8"));
      return { status: 0 };
    };

    expect(
      await runSandboxCreate(
        { bin: "agro", name: "box", checkout: plain, yes: true, run },
        makeIo().io,
      ),
    ).toBe(0);
    expect(readJson(join(registryPath, "box", "agro.json"))).toMatchObject({
      checkout: plain,
      image: { mode: "image" },
    });
    expect(rendered.join("")).toContain(`AGRO_REPO_DIR=${plain}`);
  });

  it("stores no image.ref for a --checkout directory that is not a checkout and renders the CLI-version default", async () => {
    const registryPath = registry();
    const plain = tempDir("oh-sandbox-plain-");
    const rendered: string[] = [];
    const run: LifecycleRunner = (cmd, args) => {
      if (cmd === "git") return { status: 0, stdout: "" };
      const i = args.indexOf("--extra-env-file");
      if (i !== -1) rendered.push(readFileSync(args[i + 1], "utf8"));
      return { status: 0 };
    };

    expect(
      await runSandboxCreate(
        { bin: "agro", name: "box", checkout: plain, yes: true, run },
        makeIo().io,
      ),
    ).toBe(0);
    const config = readJson(join(registryPath, "box", "agro.json"));
    expect(config).toMatchObject({ checkout: plain, image: { mode: "image" } });
    expect((config.image as Record<string, unknown>).ref).toBeUndefined();
    const env = rendered.join("");
    expect(env).toContain(`AGRO_SANDBOX_IMAGE=${officialImageRef(AGRO_VERSION)}\n`);
    expect(env).toContain(`AGRO_REPO_DIR=${plain}`);
  });

  it("keeps a seeded image.ref instead of the published default", async () => {
    const registryPath = registry();
    const plain = tempDir("oh-sandbox-plain-");
    writeFileSync(
      join(plain, "agro.json"),
      `${JSON.stringify({ version: 1, image: { ref: "example.test/img:1" } })}\n`,
    );
    const { run } = makeRunner();

    expect(
      await runSandboxCreate(
        { bin: "agro", name: "box", checkout: plain, yes: true, run },
        makeIo().io,
      ),
    ).toBe(0);
    expect(readJson(join(registryPath, "box", "agro.json"))).toMatchObject({
      image: { mode: "image", ref: "example.test/img:1" },
    });
  });

  it("writes no image.ref for a --checkout checkout that builds locally", async () => {
    const registryPath = registry();
    const checkout = harnessCheckout();
    const { run } = makeRunner();

    expect(
      await runSandboxCreate(
        { bin: "agro", name: "box", checkout: checkout, yes: true, run },
        makeIo().io,
      ),
    ).toBe(0);
    const config = readJson(join(registryPath, "box", "agro.json"));
    expect(config).toMatchObject({ image: { mode: "build" } });
    expect((config.image as Record<string, unknown>).ref).toBeUndefined();
  });

  it("leaves the no-checkout image-only path without an image.ref", async () => {
    const registryPath = registry();
    const { run } = makeRunner();

    expect(
      await runSandboxCreate({ bin: "agro", name: "box", yes: true, run }, makeIo().io),
    ).toBe(0);
    const config = readJson(join(registryPath, "box", "agro.json"));
    expect(config).toMatchObject({ image: { mode: "image" } });
    expect((config.image as Record<string, unknown>).ref).toBeUndefined();
  });

  it("--print-argv shows no --build for a --checkout directory that is not a checkout", async () => {
    registry();
    const plain = tempDir("oh-sandbox-plain-");
    const { calls, run } = makeRunner();

    expect(
      await runSandboxCreate(
        { bin: "agro", name: "box", checkout: plain, yes: true, printArgv: true, run },
        makeIo().io,
      ),
    ).toBe(0);
    const wrapper = calls.find((c) => c.cmd === "bash");
    expect(wrapper?.args).not.toContain("--build");
    expect(wrapper?.args).toContain("--no-build");
  });

  it("--print-argv writes no SANDBOX_PASSWORD dotenv value", async () => {
    const registryPath = registry();
    const { run } = makeRunner();

    expect(
      await runSandboxCreate(
        { bin: "agro", name: "box", yes: true, printArgv: true, run },
        makeIo().io,
      ),
    ).toBe(0);
    expect(existsSync(join(registryPath, "box"))).toBe(false);
    expect(existsSync(join(entryRoot("box"), ".env"))).toBe(false);
  });

  it("lets an explicit image.mode in the seed outrank the inference", async () => {
    const registryPath = registry();
    const checkout = harnessCheckout();
    writeFileSync(
      join(checkout, "agro.json"),
      `${JSON.stringify({ version: 1, image: { mode: "image" } })}\n`,
    );
    const { run } = makeRunner();

    expect(
      await runSandboxCreate(
        { bin: "agro", name: "box", checkout: checkout, yes: true, run },
        makeIo().io,
      ),
    ).toBe(0);
    expect(readJson(join(registryPath, "box", "agro.json"))).toMatchObject({
      image: { mode: "image" },
    });
  });

  it.each(["agro", "agro"])(
    "fails before the wizard under %s when image.mode is build and no Dockerfile exists",
    async (bin) => {
      registry();
      const plain = tempDir("oh-sandbox-plain-");
      writeFileSync(
        join(plain, "agro.json"),
        `${JSON.stringify({ version: 1, image: { mode: "build" } })}\n`,
      );
      const { run } = makeRunner();
      const { asked, err, io } = makeIo(["never-read"]);

      expect(
        await runSandboxCreate({ bin, name: "box", checkout: plain, run }, io),
      ).not.toBe(0);
      expect(asked).toEqual([]);
      const message = err.join("");
      expect(message).toContain(`${bin} sandbox create:`);
      expect(message).toContain("--checkout");
      expect(message).toContain(join(plain, ".devcontainer", "Dockerfile"));
    },
  );

  it("writes no registry entry when the build preflight fails", async () => {
    const registryPath = registry();
    const plain = tempDir("oh-sandbox-plain-");
    writeFileSync(
      join(plain, "agro.json"),
      `${JSON.stringify({ version: 1, name: "box", image: { mode: "build" } })}\n`,
    );
    const { calls, run } = makeRunner();

    expect(
      await runSandboxCreate({ bin: "agro", checkout: plain, yes: true, run }, makeIo().io),
    ).not.toBe(0);
    expect(existsSync(registryPath)).toBe(false);
    expect(calls.some((c) => c.cmd === "bash")).toBe(false);
  });

  it("creates no --home-mount directory when the build preflight fails", async () => {
    const registryPath = registry();
    const plain = tempDir("oh-sandbox-plain-");
    writeFileSync(
      join(plain, "agro.json"),
      `${JSON.stringify({ version: 1, image: { mode: "build" } })}\n`,
    );
    const home = join(tempDir("oh-sandbox-home-"), "never-created");
    const { run } = makeRunner();

    expect(
      await runSandboxCreate(
        { bin: "agro", name: "box", checkout: plain, homeMount: home, yes: true, run },
        makeIo().io,
      ),
    ).not.toBe(0);
    expect(existsSync(home)).toBe(false);
    expect(existsSync(registryPath)).toBe(false);
  });

  it("--home-mount alone renders AGRO_HOME_MOUNT and keeps the image-only base", async () => {
    const registryPath = registry();
    const home = tempDir("oh-sandbox-home-");
    const rendered: string[] = [];
    const run: LifecycleRunner = (cmd, args) => {
      if (cmd === "git") return { status: 0, stdout: "" };
      const i = args.indexOf("--extra-env-file");
      if (i !== -1) rendered.push(readFileSync(args[i + 1], "utf8"));
      return { status: 0 };
    };

    expect(
      await runSandboxCreate(
        { bin: "agro", name: "box", homeMount: home, yes: true, run },
        makeIo().io,
      ),
    ).toBe(0);
    const root = join(registryPath, "box");
    expect(readJson(join(root, "agro.json"))).toMatchObject({
      storage: { homePath: home },
      image: { mode: "image" },
    });
    expect(rendered.join("")).toContain(`AGRO_HOME_MOUNT=${home}`);
    const base = readFileSync(join(root, ".devcontainer", "docker-compose.yml"), "utf8");
    expect(base).not.toContain(":/home/sandbox/harness");
  });

  it("--home-mount with a --checkout checkout renders both keys and selects the build base", async () => {
    const registryPath = registry();
    const home = tempDir("oh-sandbox-home-");
    const checkout = harnessCheckout();
    const rendered: string[] = [];
    const run: LifecycleRunner = (cmd, args) => {
      if (cmd === "git") return { status: 0, stdout: "" };
      const i = args.indexOf("--extra-env-file");
      if (i !== -1) rendered.push(readFileSync(args[i + 1], "utf8"));
      return { status: 0 };
    };

    expect(
      await runSandboxCreate(
        { bin: "agro", name: "box", checkout: checkout, homeMount: home, yes: true, run },
        makeIo().io,
      ),
    ).toBe(0);
    const root = join(registryPath, "box");
    expect(readJson(join(root, "agro.json"))).toMatchObject({
      storage: { homePath: home },
      checkout: checkout,
      image: { mode: "build" },
    });
    const env = rendered.join("");
    expect(env).toContain(`AGRO_HOME_MOUNT=${home}`);
    expect(env).toContain(`AGRO_REPO_DIR=${checkout}`);
    const base = readFileSync(join(root, ".devcontainer", "docker-compose.yml"), "utf8");
    expect(base).toContain("${AGRO_REPO_DIR:-..}:/home/sandbox/harness");
  });

  it("resolves a relative --home-mount and creates the directory", async () => {
    const registryPath = registry();
    const parent = tempDir("oh-sandbox-home-");
    const cwd = process.cwd();
    process.chdir(parent);
    try {
      const { run } = makeRunner();
      expect(
        await runSandboxCreate(
          { bin: "agro", name: "box", homeMount: join("state", "home"), yes: true, run },
          makeIo().io,
        ),
      ).toBe(0);
      const saved = readJson(join(registryPath, "box", "agro.json"));
      const homePath = (saved.storage as Record<string, unknown>).homePath as string;
      expect(homePath.startsWith("/")).toBe(true);
      expect(homePath.endsWith(join("state", "home"))).toBe(true);
      expect(existsSync(homePath)).toBe(true);
    } finally {
      process.chdir(cwd);
    }
  });

  it("accepts a non-empty --home-mount directory and refuses a file", async () => {
    const registryPath = registry();
    const home = tempDir("oh-sandbox-home-");
    writeFileSync(join(home, "already-here"), "x\n");
    const { run } = makeRunner();

    expect(
      await runSandboxCreate(
        { bin: "agro", name: "box", homeMount: home, yes: true, run },
        makeIo().io,
      ),
    ).toBe(0);
    expect(readJson(join(registryPath, "box", "agro.json"))).toMatchObject({
      storage: { homePath: home },
    });

    const { err, io } = makeIo();
    expect(
      await runSandboxCreate(
        { bin: "agro", name: "other", homeMount: join(home, "already-here"), yes: true, run },
        io,
      ),
    ).not.toBe(0);
    expect(err.join("")).toContain("--home-mount path exists and is not a directory");
  });

  it("writes no storage.homePath when the wizard default is accepted", async () => {
    const registryPath = registry();
    const { run } = makeRunner();
    const { io } = makeIo(["box", "", "", "", "n", ""]);

    expect(await runSandboxCreate({ bin: "agro", run }, io)).toBe(0);
    const saved = readJson(join(registryPath, "box", "agro.json"));
    expect((saved.storage as Record<string, unknown> | undefined)?.homePath).toBeUndefined();
  });

  it("offers an explicit --home-mount as the wizard default", async () => {
    const registryPath = registry();
    const home = tempDir("oh-sandbox-home-");
    const { run } = makeRunner();
    const { asked, io } = makeIo(["box", "", "", "", "n", ""]);

    expect(await runSandboxCreate({ bin: "agro", homeMount: home, run }, io)).toBe(0);
    expect(asked[5]).toContain(`[${home}]`);
    expect(readJson(join(registryPath, "box", "agro.json"))).toMatchObject({
      storage: { homePath: home },
    });
  });
});

describe("agro sandbox list", () => {
  function seed(name: string, config: Record<string, unknown> = {}): void {
    const root = join(registryRootPath(), name);
    mkdirSync(root, { recursive: true });
    writeFileSync(
      join(root, "agro.json"),
      `${JSON.stringify({ version: 1, name, runtime: "docker", ...config })}\n`,
    );
  }
  function registryRootPath(): string {
    return join(process.env.AGRO_HOME as string, "sandboxes");
  }

  it("prints the exact empty-registry hint and no error", async () => {
    const root = registry();
    const { out, err, io } = makeIo();
    const calls: RecordedCall[] = [];
    const run: LifecycleRunner = (cmd, args) => {
      calls.push({ cmd, args });
      return { status: 0 };
    };

    expect(await runSandboxList({ bin: "agro", run }, io)).toBe(0);
    expect(out).toEqual([
      `no sandbox is registered in ${root} — create one with \`agro sandbox create\`\n`,
    ]);
    expect(err).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("prints an empty JSON array instead of the install hint", async () => {
    registry();
    const { out, err, io } = makeIo();
    expect(await runSandboxList({ bin: "agro", json: true, run: makeRunner().run }, io)).toBe(0);
    expect(out).toEqual(["[]\n"]);
    expect(err).toEqual([]);
  });

  it("prints exact aligned text rows and probes every entry in name order", async () => {
    registry();
    seed("alpha", { checkout: "/srv/alpha" });
    seed("longer-name", { repo: "/srv/legacy" });
    seed("zeta");
    const calls: RecordedCall[] = [];
    const run: LifecycleRunner = (cmd, args) => {
      calls.push({ cmd, args: [...args] });
      return { status: 0, stdout: args.includes("alpha") ? "running\n" : "exited\n" };
    };
    const { out, err, io } = makeIo();

    expect(await runSandboxList({ bin: "agro", run }, io)).toBe(0);
    expect(out.join("")).toBe(
      "alpha        ready    /srv/alpha\n" +
        "longer-name  stopped  /srv/legacy\n" +
        "zeta         stopped  -\n",
    );
    expect(err).toEqual([]);
    expect(calls).toEqual(["alpha", "longer-name", "zeta"].map((name) => ({
      cmd: "docker",
      args: ["inspect", "-f", "{{.State.Status}}", name],
    })));
  });

  it("prints exact ordered JSON fields, sorted rows and the legacy repo alias", async () => {
    registry();
    seed("zeta");
    seed("alpha", { checkout: "/srv/current", repo: "/srv/old" });
    seed("beta", { repo: "/srv/legacy" });
    const run: LifecycleRunner = (_cmd, args) => ({
      status: 0,
      stdout: args.includes("alpha") ? "running\n" : "exited\n",
    });
    const { out, err, io } = makeIo();

    expect(await runSandboxList({ bin: "agro", json: true, run }, io)).toBe(0);
    expect(out.join("")).toBe(`${JSON.stringify([
      { name: "alpha", checkout: "/srv/current", repo: "/srv/current", status: "ready" },
      { name: "beta", checkout: "/srv/legacy", repo: "/srv/legacy", status: "stopped" },
      { name: "zeta", checkout: "-", repo: "-", status: "stopped" },
    ], null, 2)}\n`);
    expect(err).toEqual([]);
  });

  it("maps a failed status probe to absent without failing the list or writing stderr", async () => {
    registry();
    seed("alpha");
    const calls: RecordedCall[] = [];
    const run: LifecycleRunner = (cmd, args) => {
      calls.push({ cmd, args: [...args] });
      return { status: 1, stderr: "Error: No such object: alpha\n" };
    };
    const { out, err, io } = makeIo();

    expect(await runSandboxList({ bin: "agro", run }, io)).toBe(0);
    expect(out).toEqual(["alpha  absent  -\n"]);
    expect(err).toEqual([]);
    expect(calls).toEqual([{ cmd: "docker", args: ["inspect", "-f", "{{.State.Status}}", "alpha"] }]);
  });

  it("prints one row per entry with status and checkout", async () => {
    registry();
    seed("alpha");
    seed("beta", { repo: "/srv/checkout" });
    const run: LifecycleRunner = (cmd, args) => {
      if (cmd === "docker" && args[0] === "inspect") {
        return { status: 0, stdout: args.includes("alpha") ? "running\n" : "exited\n" };
      }
      return { status: 0 };
    };
    const { out, io } = makeIo();

    expect(await runSandboxList({ bin: "agro", run }, io)).toBe(0);
    const rows = out.join("").trimEnd().split("\n");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatch(/^alpha\s+ready\s+-$/);
    expect(rows[1]).toMatch(/^beta\s+stopped\s+\/srv\/checkout$/);
  });

  it("--json emits the same rows as data", async () => {
    registry();
    seed("alpha", { repo: "/srv/checkout" });
    const run: LifecycleRunner = () => ({ status: 1 });
    const { out, io } = makeIo();

    expect(await runSandboxList({ bin: "agro", json: true, run }, io)).toBe(0);
    expect(JSON.parse(out.join(""))).toEqual([
      {
        name: "alpha",
        checkout: "/srv/checkout",
        repo: "/srv/checkout",
        status: "absent",
      },
    ]);
  });

  it("--json carries checkout and the deprecated repo alias with one identical value", async () => {
    registry();
    seed("alpha", { checkout: "/srv/checkout" });
    seed("beta", { repo: "/srv/legacy" });
    seed("gamma");
    const run: LifecycleRunner = () => ({ status: 1 });
    const { out, io } = makeIo();

    expect(await runSandboxList({ bin: "agro", json: true, run }, io)).toBe(0);
    const rows = JSON.parse(out.join("")) as { name: string; checkout: string; repo: string }[];
    expect(rows.map((row) => row.checkout)).toEqual(["/srv/checkout", "/srv/legacy", "-"]);
    for (const row of rows) expect(row.repo).toBe(row.checkout);
  });

  it("--json orders the keys name, checkout, repo, status", async () => {
    registry();
    seed("alpha", { checkout: "/srv/checkout" });
    const run: LifecycleRunner = () => ({ status: 1 });
    const { out, io } = makeIo();

    expect(await runSandboxList({ bin: "agro", json: true, run }, io)).toBe(0);
    const [row] = JSON.parse(out.join("")) as Record<string, string>[];
    expect(Object.keys(row)).toEqual(["name", "checkout", "repo", "status"]);
  });

  it("keeps the human table free of the alias — one checkout column, unchanged", async () => {
    registry();
    seed("alpha");
    seed("beta-longer-name", { repo: "/srv/checkout" });
    seed("gamma", { checkout: "/very/long/path/to/a/checkout" });
    const run: LifecycleRunner = (cmd, args) => {
      if (cmd === "docker" && args[0] === "inspect") {
        return { status: 0, stdout: args.includes("alpha") ? "running\n" : "exited\n" };
      }
      return { status: 0 };
    };
    const { out, io } = makeIo();

    expect(await runSandboxList({ bin: "agro", run }, io)).toBe(0);
    expect(out.join("")).toBe(
      "alpha             ready    -\n" +
        "beta-longer-name  stopped  /srv/checkout\n" +
        "gamma             stopped  /very/long/path/to/a/checkout\n",
    );
  });

  it.each([
    ["an openshell runtime", JSON.stringify({ version: 1, name: "old-box", runtime: "openshell", checkout: "/srv/old" }), "agro.json: runtime must be one of docker"],
    ["malformed JSON", "{ not json", "agro.json is not valid JSON"],
  ])("skips an entry with %s, warns once, and probes only healthy entries", async (_label, body, detail) => {
    registry();
    seed("alpha");
    seed("old-box");
    writeFileSync(join(registryRootPath(), "old-box", "agro.json"), body);
    const { calls, run } = makeRunner();

    const text = makeIo();
    expect(await runSandboxList({ bin: "agro", run }, text.io)).toBe(0);
    expect(text.out.join("")).toBe("alpha  failed  -\n");
    expect(text.err).toHaveLength(1);
    expect(text.err[0]).toMatch(/^agro sandbox list: skipped old-box: .*\n$/);
    expect(text.err[0]).toContain(detail);
    expect(calls.map((c) => c.args.at(-1))).toEqual(["alpha"]);

    const json = makeIo();
    expect(await runSandboxList({ bin: "agro", json: true, run }, json.io)).toBe(0);
    expect(JSON.parse(json.out.join(""))).toEqual([
      { name: "alpha", checkout: "-", repo: "-", status: "failed" },
    ]);
    expect(json.err).toEqual(text.err);
  });

  it("points at the create verb when the registry is empty", async () => {
    registry();
    const { out, io } = makeIo();
    expect(await runSandboxList({ bin: "agro", run: makeRunner().run }, io)).toBe(0);
    expect(out.join("")).toContain("`agro sandbox create`");
  });
});

describe("agro sandbox create — the --version pin", () => {
  const PINNED = "ghcr.io/mifunedev/agro:0.13.0";

  function envRunner(): { envs: Array<string | undefined>; argvs: string[][]; run: LifecycleRunner } {
    const envs: Array<string | undefined> = [];
    const argvs: string[][] = [];
    const run: LifecycleRunner = (cmd, args, opts) => {
      if (cmd === "git") return { status: 0, stdout: "Ada Lovelace\n" };
      if (cmd === "docker") return { status: 0, stdout: "" };
      if (cmd === "bash") {
        envs.push(opts.env?.AGRO_SANDBOX_IMAGE);
        argvs.push([...args]);
      }
      return { status: 0 };
    };
    return { envs, argvs, run };
  }

  it("overrides the entry image.ref, the checkout image.ref and AGRO_SANDBOX_IMAGE", async () => {
    const registryPath = registry();
    const checkout = harnessCheckout();
    writeFileSync(
      join(checkout, "agro.json"),
      JSON.stringify({ version: 1, name: "pin", image: { ref: "ghcr.io/x/y:checkout", mode: "image" } }),
    );
    expect(
      await runSandboxCreate(
        { bin: "agro", name: "pin", checkout, yes: true, imageRef: "ghcr.io/x/y:entry", run: envRunner().run },
        makeIo().io,
      ),
    ).toBe(0);
    vi.stubEnv("AGRO_SANDBOX_IMAGE", "ghcr.io/x/y:ambient");

    const { envs, argvs, run } = envRunner();
    expect(
      await runSandboxCreate(
        { bin: "agro", name: "pin", checkout, yes: true, image: true, imageRef: PINNED, run },
        makeIo().io,
      ),
    ).toBe(0);
    expect(envs.at(-1)).toBe(PINNED);
    expect(argvs.at(-1)?.slice(-3)).toEqual(["up", "-d", "--no-build"]);
    expect(readJson(join(registryPath, "pin", "agro.json"))).toMatchObject({
      image: { ref: PINNED, mode: "image" },
    });
  });

  it("stores the --version=0.13.0 pin as image.ref with image mode", async () => {
    const registryPath = registry();
    expect(
      await runSandboxCreate(
        { bin: "agro", name: "pin", yes: true, image: true, imageRef: PINNED, run: envRunner().run },
        makeIo().io,
      ),
    ).toBe(0);
    expect(readJson(join(registryPath, "pin", "agro.json"))).toMatchObject({
      image: { ref: PINNED, mode: "image" },
    });
  });

  it.each([
    ["without a checkout", (): string | undefined => undefined],
    [
      "with an image-mode checkout",
      (): string => {
        const checkout = harnessCheckout();
        writeFileSync(join(checkout, "agro.json"), JSON.stringify({ version: 1, image: { mode: "image" } }));
        return checkout;
      },
    ],
  ])("stores no image.ref without a pin %s, so each start renders the CLI-version default", async (_label, makeCheckout) => {
    const registryPath = registry();
    const checkout = makeCheckout();
    expect(
      await runSandboxCreate(
        { bin: "agro", name: "free", yes: true, run: envRunner().run, ...(checkout !== undefined ? { checkout } : {}) },
        makeIo().io,
      ),
    ).toBe(0);
    const stored = readAgroConfig(agroConfigPath(join(registryPath, "free")));
    expect(stored.image?.mode).toBe("image");
    expect(stored.image?.ref).toBeUndefined();
    expect(renderComposeVars(stored)).toContainEqual({
      key: "AGRO_SANDBOX_IMAGE",
      value: officialImageRef(AGRO_VERSION),
    });
  });

  it("replaces the stored pin when an entry is re-installed with a new --version", async () => {
    const registryPath = registry();
    const install = (imageRef: string): Promise<number> =>
      runSandboxCreate(
        { bin: "agro", name: "pin", yes: true, image: true, imageRef, run: envRunner().run },
        makeIo().io,
      );
    expect(await install("ghcr.io/mifunedev/agro:0.12.0")).toBe(0);
    expect(readJson(join(registryPath, "pin", "agro.json"))).toMatchObject({
      image: { ref: "ghcr.io/mifunedev/agro:0.12.0", mode: "image" },
    });
    expect(await install(PINNED)).toBe(0);
    expect(readJson(join(registryPath, "pin", "agro.json"))).toMatchObject({
      image: { ref: PINNED, mode: "image" },
    });
  });

  it("--print-argv selects the pinned image in the compose env", async () => {
    registry();
    const { envs, argvs, run } = envRunner();
    expect(
      await runSandboxCreate(
        { bin: "agro", name: "pin", yes: true, image: true, imageRef: PINNED, printArgv: true, run },
        makeIo().io,
      ),
    ).toBe(0);
    expect(envs).toEqual([PINNED]);
    expect(argvs[0]).toContain("--print-argv");
    expect(argvs[0].slice(-3)).toEqual(["up", "-d", "--no-build"]);
  });
});

interface PolicyRule {
  endpoints: Array<{ host: string; port: number; access?: string }>;
  binaries: Array<{ path: string }>;
}

interface EgressPolicy {
  network_policies: Record<string, PolicyRule>;
}

const NODE_BINARY = "/usr/local/bin/node";
const CLAUDE_BINARY_GLOB = "/home/sandbox/.local/lib/node_modules/@anthropic-ai/claude-code/bin/*";

describe("the canonical egress policy", () => {
  const policy = parse(egressPolicy) as EgressPolicy;
  const rules = policy.network_policies;
  const binaries = (name: string): string[] => rules[name].binaries.map((binary) => binary.path);
  const hosts = (name: string): string[] => rules[name].endpoints.map((endpoint) => endpoint.host);

  it("holds only the version and the network policies", () => {
    expect(Object.keys(policy).sort()).toEqual(["network_policies", "version"]);
  });

  it("holds exactly the github, npm and anthropic rules, each with hosts and binaries", () => {
    expect(Object.keys(rules).sort()).toEqual(["anthropic", "github", "npm"]);
    for (const name of Object.keys(rules)) {
      expect(hosts(name).length).toBeGreaterThan(0);
      expect(binaries(name).length).toBeGreaterThan(0);
    }
  });

  it("lets git, gh and curl push over HTTPS and fetch the herdr release asset", () => {
    expect(binaries("github")).toEqual(["/usr/bin/git", "/usr/bin/gh", "/usr/bin/curl"]);
    expect(hosts("github")).toEqual(["github.com", "api.github.com", "release-assets.githubusercontent.com"]);
    const gitHost = rules.github.endpoints.find((endpoint) => endpoint.host === "github.com");
    expect(gitHost?.access).toBe("read-write");
  });

  it("gives node read-only npm registry access", () => {
    expect(binaries("npm")).toEqual([NODE_BINARY]);
    expect(rules.npm.endpoints.every((endpoint) => endpoint.access === "read-only")).toBe(true);
  });

  it("gives only the Claude Code native binary Anthropic access", () => {
    expect(binaries("anthropic")).toEqual([CLAUDE_BINARY_GLOB]);
    expect(hosts("anthropic")).toContain("api.anthropic.com");
    expect(hosts("anthropic")).toContain("platform.claude.com");
  });

  it("lists node in no rule except npm", () => {
    const rulesWithNode = Object.keys(rules).filter((name) => binaries(name).includes(NODE_BINARY));
    expect(rulesWithNode).toEqual(["npm"]);
  });

  it("writes no policy into a docker entry", () => {
    registry();
    const root = entryRoot("docker-box");
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, "agro.json"), `${JSON.stringify({ version: 1, name: "docker-box", runtime: "docker" })}\n`);
    materialize(root);
    expect(existsSync(join(root, "egress-policy.yaml"))).toBe(false);
    expect(existsSync(join(root, ".devcontainer", "docker-compose.yml"))).toBe(true);
  });
});

describe("the egress allowlist", () => {
  function policyHosts(): string[] {
    const policy = parse(egressPolicy) as EgressPolicy;
    const hosts = new Set<string>();
    for (const rule of Object.values(policy.network_policies)) {
      for (const endpoint of rule.endpoints) hosts.add(endpoint.host);
    }
    return [...hosts].sort();
  }

  it("writes the union of the policy hosts and access.egressAllow, sorted and deduplicated", () => {
    registry();
    const root = entryRoot("egress-box");
    mkdirSync(root, { recursive: true });
    writeFileSync(
      join(root, "agro.json"),
      `${JSON.stringify({
        version: 1,
        name: "egress-box",
        access: { egress: "allowlist", egressAllow: ["example.com", "api.github.com", "zzz.test"] },
      })}\n`,
    );
    materialize(root);

    const written = readFileSync(join(root, "egress-allow.txt"), "utf8");
    const expected = [...new Set([...policyHosts(), "example.com", "api.github.com", "zzz.test"])].sort();
    expect(written).toBe(`${expected.join("\n")}\n`);
    const lines = written.split("\n").filter(Boolean);
    expect(lines).toEqual([...new Set(lines)]);
  });

  it("writes nothing for an open entry, and deletes nothing an operator already wrote", () => {
    registry();
    const root = entryRoot("open-box");
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, "agro.json"), `${JSON.stringify({ version: 1, name: "open-box" })}\n`);
    writeFileSync(join(root, "egress-allow.txt"), "operator.example\n");

    materialize(root);

    expect(readFileSync(join(root, "egress-allow.txt"), "utf8")).toBe("operator.example\n");
  });

  it("rewrites the existing inode in place rather than replacing it", () => {
    registry();
    const root = entryRoot("reload-box");
    mkdirSync(root, { recursive: true });
    writeFileSync(
      join(root, "agro.json"),
      `${JSON.stringify({ version: 1, name: "reload-box", access: { egress: "allowlist", egressAllow: [] } })}\n`,
    );
    materialize(root);
    const before = statSync(join(root, "egress-allow.txt")).ino;

    writeFileSync(
      join(root, "agro.json"),
      `${JSON.stringify({ version: 1, name: "reload-box", access: { egress: "allowlist", egressAllow: ["added.example"] } })}\n`,
    );
    materialize(root);

    expect(statSync(join(root, "egress-allow.txt")).ino).toBe(before);
    expect(readFileSync(join(root, "egress-allow.txt"), "utf8")).toContain("added.example\n");
  });
});
