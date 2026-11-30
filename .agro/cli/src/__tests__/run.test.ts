import { EventEmitter } from "node:events";
import { afterAll, afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AGRO_COMMANDS } from "../command-table.js";
import { pidAlive, runRun } from "../commands/run.js";
import { agroConfigPath } from "../lib/agro-config.js";
import { EGRESS_PROXY_IMAGE, EGRESS_SQUID_CONF } from "../lib/egress-policy.js";
import { EphemeralExecutionTarget, HostOnlyError, MicrovmExecutionTarget } from "../lib/execution/index.js";
import type { AsyncLifecycleRunner, LifecycleRunner, RunResult } from "../lib/execution/runner.js";
import { AGRO_VERSION, officialImageRef } from "../lib/version.js";

vi.mock("../cli.js", async (importOriginal) => {
  const original = process.exit;
  process.exit = (() => {}) as never;
  const mod = await importOriginal<typeof import("../cli.js")>();
  await new Promise((r) => setTimeout(r, 0));
  process.exit = original;
  return mod;
});

const { parseRunArgs, printAgroHelp, printRunHelp } = await import("../cli.js");

const HOST_HOME = mkdtempSync(join(tmpdir(), "agro-run-home-"));
afterAll(() => rmSync(HOST_HOME, { recursive: true, force: true }));
const HOST_ENV: NodeJS.ProcessEnv = { AGRO_EXECUTION_TARGET: "docker-compose", AGRO_HOME: HOST_HOME };
const SANDBOX_ENV: NodeJS.ProcessEnv = { AGRO_EXECUTION_TARGET: "local" };

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "agro-run-"));
  cleanups.push(dir);
  return dir;
}

function sweepListing(cmd: string, args: readonly string[]): boolean {
  return cmd === "docker" && args.includes("--format") && args.some((arg) => arg.startsWith("label=agro.run.host="));
}

interface RecordedCall {
  cmd: string;
  args: string[];
  stdio: "inherit" | "capture";
  cwd?: string;
}

function fakeRunner(opts: { toplevel?: string; exitCode?: number }): {
  run: LifecycleRunner;
  calls: RecordedCall[];
} {
  const calls: RecordedCall[] = [];
  const run: LifecycleRunner = (cmd, args, o) => {
    if (sweepListing(cmd, args)) return { status: 0 };
    calls.push({ cmd, args, stdio: o.stdio, ...(o.cwd !== undefined ? { cwd: o.cwd } : {}) });
    if (cmd === "git") {
      return opts.toplevel === undefined
        ? ({ status: 128, stdout: "", stderr: "fatal: not a git repository" } satisfies RunResult)
        : { status: 0, stdout: `${opts.toplevel}\n`, stderr: "" };
    }
    return { status: opts.exitCode ?? 0 };
  };
  return { run, calls };
}

function lifecycleArgs(args: string[]): string[] {
  return args.filter((arg, i) => {
    if (arg === "--label" && args[i + 1]?.startsWith("agro.run.")) return false;
    if (args[i - 1] === "--label" && arg.startsWith("agro.run.")) return false;
    return args[0] !== "run" || args[1] !== "--rm" || (i !== 2 && i !== 3) || args[2] !== "--name";
  });
}

function lifecycleCalls(calls: RecordedCall[]): string[][] {
  return calls.filter(({ cmd, args }) => cmd === "docker" && args[0] !== "ps" && args[1] !== "ls")
    .map(({ args }) => lifecycleArgs(args));
}

function dockerCall(calls: RecordedCall[]): RecordedCall {
  const call = calls.find((c) => c.cmd === "docker");
  if (call === undefined) throw new Error("docker was not invoked");
  return call;
}

function imageOf(call: RecordedCall, command: string[]): string {
  return call.args[call.args.length - command.length - 1];
}

function io(): { stdout: string[]; stderr: string[]; io: { stdout: (s: string) => void; stderr: (s: string) => void } } {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return { stdout, stderr, io: { stdout: (s) => stdout.push(s), stderr: (s) => stderr.push(s) } };
}

describe("parseRunArgs", () => {
  it("takes the command after --", () => {
    expect(parseRunArgs(["--", "pnpm", "test", "--", "-t", "x"])).toEqual({
      ok: true,
      args: { help: false, command: ["pnpm", "test", "--", "-t", "x"] },
    });
  });

  it("reads --image in both forms", () => {
    for (const head of [["--image", "img:1"], ["--image=img:1"]]) {
      const parsed = parseRunArgs([...head, "--", "true"]);
      expect(parsed).toEqual({ ok: true, args: { help: false, image: "img:1", command: ["true"] } });
    }
  });

  it("returns help for -h and --help", () => {
    for (const flag of ["-h", "--help"]) {
      const parsed = parseRunArgs([flag]);
      expect(parsed.ok && parsed.args.help).toBe(true);
    }
  });

  it("rejects a missing -- and an empty command as usage errors", () => {
    for (const rest of [[], ["pnpm", "test"], ["--"], ["--image", "img", "--"]]) {
      const parsed = parseRunArgs(rest, "agro");
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) expect(parsed.error).toMatch(/^agro run: /);
    }
  });

  it("rejects an unknown flag and a missing image value", () => {
    expect(parseRunArgs(["--network", "host", "--", "true"])).toMatchObject({
      ok: false,
      error: 'agro run: unknown flag "--network"',
    });
    expect(parseRunArgs(["--image", "--", "true"])).toMatchObject({
      ok: false,
      error: "agro run: --image requires an image reference",
    });
    expect(parseRunArgs(["--image=", "--", "true"])).toMatchObject({ ok: false });
  });
});

describe("parseRunArgs --isolation", () => {
  it("reads microvm in both forms", () => {
    for (const head of [["--isolation", "microvm"], ["--isolation=microvm"]]) {
      expect(parseRunArgs([...head, "--", "true"])).toEqual({
        ok: true,
        args: { help: false, isolation: "microvm", command: ["true"] },
      });
    }
  });

  it("treats container and no flag as the current behaviour", () => {
    expect(parseRunArgs(["--isolation", "container", "--", "true"])).toEqual({
      ok: true,
      args: { help: false, command: ["true"] },
    });
  });

  it("combines with --image", () => {
    expect(parseRunArgs(["--image", "img:1", "--isolation", "microvm", "--", "true"])).toEqual({
      ok: true,
      args: { help: false, image: "img:1", isolation: "microvm", command: ["true"] },
    });
  });

  it("rejects an unknown or missing mode as a usage error", () => {
    for (const head of [["--isolation", "vm"], ["--isolation="], ["--isolation"]]) {
      expect(parseRunArgs([...head, "--", "true"], "agro")).toEqual({
        ok: false,
        error: "agro run: --isolation must be one of container, microvm",
      });
    }
  });
});

describe("parseRunArgs --sandbox", () => {
  it("reads --sandbox in both forms", () => {
    for (const head of [["--sandbox", "dev"], ["--sandbox=dev"]]) {
      expect(parseRunArgs([...head, "--", "true"])).toEqual({
        ok: true,
        args: { help: false, sandbox: "dev", command: ["true"] },
      });
    }
  });

  it("rejects a missing or empty sandbox name as a usage error", () => {
    for (const head of [["--sandbox"], ["--sandbox="], ["--sandbox", ""]]) {
      expect(parseRunArgs([...head, "--", "true"], "agro")).toEqual({
        ok: false,
        error: "agro run: --sandbox requires a sandbox name",
      });
    }
  });

  it("rejects --image combined with --sandbox", () => {
    for (const head of [
      ["--image", "img:1", "--sandbox", "dev"],
      ["--sandbox=dev", "--image=img:1"],
    ]) {
      expect(parseRunArgs([...head, "--", "true"], "agro")).toEqual({
        ok: false,
        error: "agro run: --image cannot be combined with --sandbox",
      });
    }
  });

  it("combines with both isolation modes", () => {
    expect(parseRunArgs(["--isolation", "container", "--sandbox", "dev", "--", "true"])).toEqual({
      ok: true,
      args: { help: false, sandbox: "dev", command: ["true"] },
    });
    expect(parseRunArgs(["--sandbox", "dev", "--isolation=microvm", "--", "true"])).toEqual({
      ok: true,
      args: { help: false, sandbox: "dev", isolation: "microvm", command: ["true"] },
    });
  });
});

describe("agro run --help", () => {
  it("documents --sandbox", () => {
    const spy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    printRunHelp("agro");
    const text = spy.mock.calls.map((c) => String(c[0])).join("");
    expect(text).toMatch(/^ {2}agro run .*\[--sandbox <name>\].* -- <command\.\.\.>$/m);
    expect(text).toMatch(/^ {2}--sandbox <name> +\S/m);
    expect(text).toMatch(/workspace of the sandbox/);
    expect(text).toMatch(/mounts no host path/);
    expect(text).toMatch(/leaves the sandbox running/);
    expect(text).toMatch(/agro shell <name>/);
    expect(text).toMatch(/--isolation microvm --sandbox <name>/);
  });
});

describe("AGRO_COMMANDS", () => {
  it("registers run as a verb without subcommands", () => {
    expect(Object.hasOwn(AGRO_COMMANDS, "run")).toBe(true);
    expect(AGRO_COMMANDS.run).toBeNull();
  });
});

describe("agro --help", () => {
  it("lists agro run", () => {
    const spy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    printAgroHelp();
    const text = spy.mock.calls.map((c) => String(c[0])).join("");
    expect(text).toMatch(/^ {2}agro run -- <command\.\.\.> +\S/m);
  });
});

describe("runRun", () => {
  it("refuses inside a sandbox with the HostOnlyError message", async () => {
    const { run, calls } = fakeRunner({});
    const out = io();
    const code = await runRun({ bin: "agro", command: ["true"], env: SANDBOX_ENV, run }, out.io);
    expect(code).toBe(1);
    expect(out.stderr.join("")).toBe(`${new HostOnlyError("agro run").message}\n`);
    expect(calls).toEqual([]);
  });

  it("passes the exit code of the command through", async () => {
    const dir = tempDir();
    for (const exitCode of [0, 3, 42]) {
      const { run } = fakeRunner({ exitCode });
      const code = await runRun({ bin: "agro", command: ["false"], cwd: dir, env: HOST_ENV, run }, io().io);
      expect(code).toBe(exitCode);
    }
  });

  it("mounts the git toplevel, runs in the current directory, and inherits stdio", async () => {
    const top = tempDir();
    const sub = join(top, "pkg");
    mkdirSync(sub);
    const { run, calls } = fakeRunner({ toplevel: top });
    await runRun({ bin: "agro", command: ["ls"], image: "img:1", cwd: sub, env: HOST_ENV, run }, io().io);
    expect(calls[0]).toMatchObject({ cmd: "git", args: ["rev-parse", "--show-toplevel"], cwd: sub });
    const docker = dockerCall(calls);
    expect(docker.stdio).toBe("inherit");
    expect(docker.args).toContain(`${top}:${top}`);
    expect(docker.args[docker.args.indexOf("-w") + 1]).toBe(sub);
    expect(docker.args.slice(-2)).toEqual(["img:1", "ls"]);
  });

  it("mounts the current directory outside a git repository", async () => {
    const dir = tempDir();
    const { run, calls } = fakeRunner({});
    await runRun({ bin: "agro", command: ["ls"], image: "img:1", cwd: dir, env: HOST_ENV, run }, io().io);
    expect(dockerCall(calls).args).toContain(`${dir}:${dir}`);
  });

  describe("image order", () => {
    function withConfiguredImage(ref: string): string {
      const dir = tempDir();
      writeFileSync(agroConfigPath(dir), JSON.stringify({ version: 1, name: "p", image: { ref } }));
      return dir;
    }

    it("prefers --image over agro.json", async () => {
      const dir = withConfiguredImage("configured:1");
      const { run, calls } = fakeRunner({ toplevel: dir });
      await runRun({ bin: "agro", command: ["true"], image: "flag:1", cwd: dir, env: HOST_ENV, run }, io().io);
      expect(imageOf(dockerCall(calls), ["true"])).toBe("flag:1");
    });

    it("uses image.ref in agro.json at the root when --image is absent", async () => {
      const dir = withConfiguredImage("configured:1");
      const { run, calls } = fakeRunner({ toplevel: dir });
      await runRun({ bin: "agro", command: ["true"], cwd: dir, env: HOST_ENV, run }, io().io);
      expect(imageOf(dockerCall(calls), ["true"])).toBe("configured:1");
    });

    it("falls back to the official image for the CLI version", async () => {
      const dir = tempDir();
      const { run, calls } = fakeRunner({ toplevel: dir });
      await runRun({ bin: "agro", command: ["true"], cwd: dir, env: HOST_ENV, run }, io().io);
      expect(imageOf(dockerCall(calls), ["true"])).toBe(officialImageRef(AGRO_VERSION));
    });

    it("falls back to the official image when image.ref is empty", async () => {
      const dir = withConfiguredImage("");
      const { run, calls } = fakeRunner({ toplevel: dir });
      await runRun({ bin: "agro", command: ["true"], cwd: dir, env: HOST_ENV, run }, io().io);
      expect(imageOf(dockerCall(calls), ["true"])).toBe(officialImageRef(AGRO_VERSION));
    });
  });

  it.each([false, true])("reports only the spawn error when Docker is missing (services: %s)", async (services) => {
    const dir = tempDir();
    if (services) writeFileSync(agroConfigPath(dir), JSON.stringify({ version: 1, run: { services: { cache: { image: "redis:7" } } } }));
    const docker = vi.fn(() => ({ status: null, error: { code: "ENOENT", message: "spawn docker ENOENT" } }));
    const run: LifecycleRunner = (cmd, args) => cmd === "git" ? { status: 128 } : docker();
    const out = io();
    const code = await runRun({ bin: "agro", command: ["true"], image: "img:1", runId: () => "missing", cwd: dir, env: HOST_ENV, run }, out.io);
    expect(code).toBe(1);
    expect(out.stderr).toEqual([services
      ? "agro run: could not create network agro-run-missing: spawn docker ENOENT\n"
      : "agro run: failed to run docker run img:1 (spawn docker ENOENT)\n"]);
    expect(docker).toHaveBeenCalledTimes(2);
  });

  describe("services", () => {
    const ID = "abc123";
    const NET = `agro-run-${ID}`;
    const PG = `${NET}-postgres`;
    const CACHE = `${NET}-cache`;

    function withServices(): string {
      const dir = tempDir();
      writeFileSync(
        agroConfigPath(dir),
        JSON.stringify({
          version: 1,
          name: "p",
          run: {
            services: {
              postgres: { image: "postgres:16", env: { POSTGRES_PASSWORD: "pw", POSTGRES_DB: "app" }, ready: "pg_isready" },
              cache: { image: "redis:7" },
            },
            env: { DATABASE_URL: "postgres://postgres:pw@postgres/app" },
          },
        }),
      );
      return dir;
    }

    function serviceRunner(
      reply: (args: string[]) => RunResult | undefined = () => undefined,
    ): { run: LifecycleRunner; calls: RecordedCall[] } {
      const calls: RecordedCall[] = [];
      const run: LifecycleRunner = (cmd, args, o) => {
        if (sweepListing(cmd, args)) return { status: 0 };
        calls.push({ cmd, args: [...args], stdio: o.stdio });
        if (cmd === "git") return { status: 128 };
        return reply(args) ?? { status: 0, stdout: "", stderr: "" };
      };
      return { run, calls };
    }

    function dockerArgs(calls: RecordedCall[]): string[][] {
      return lifecycleCalls(calls);
    }

    const startArgv = [
      ["network", "create", NET],
      [
        "run",
        "-d",
        "--rm",
        "--name",
        PG,
        "--network",
        NET,
        "--network-alias",
        "postgres",
        "-e",
        "POSTGRES_PASSWORD=pw",
        "-e",
        "POSTGRES_DB=app",
        "postgres:16",
      ],
      ["run", "-d", "--rm", "--name", CACHE, "--network", NET, "--network-alias", "cache", "redis:7"],
    ];
    const readyArgv = ["exec", PG, "sh", "-c", "pg_isready"];
    const cleanupArgv = [
      ["rm", "-f", PG],
      ["rm", "-f", CACHE],
      ["network", "rm", NET],
    ];

    function commandArgv(dir: string, command: string[]): unknown[] {
      return [
        "run",
        "--rm",
        "--network",
        NET,
        "-v",
        `${dir}:${dir}`,
        "-v",
        expect.stringMatching(/agro-run-[^/]+\/passwd:\/etc\/passwd:ro$/),
        "-v",
        expect.stringMatching(/agro-run-[^/]+\/group:\/etc\/group:ro$/),
        "-w",
        dir,
        "--user",
        expect.stringMatching(/^\d+:\d+$/),
        "-e",
        "HOME=/tmp",
        "-e",
        "DATABASE_URL=postgres://postgres:pw@postgres/app",
        "img:1",
        ...command,
      ];
    }

    function options(dir: string, run: LifecycleRunner, sleeps: number[] = []) {
      return {
        bin: "agro",
        command: ["pnpm", "test"],
        image: "img:1",
        cwd: dir,
        env: HOST_ENV,
        run,
        runId: () => ID,
        readyIntervalMs: 1000,
        readyTimeoutMs: 3000,
        sleep: async (ms: number) => {
          sleeps.push(ms);
        },
      };
    }

    it("starts the services on a private network, runs the command on it, then removes services and network", async () => {
      const dir = withServices();
      let readyTries = 0;
      const { run, calls } = serviceRunner((args) => {
        if (args[0] === "exec") return { status: ++readyTries < 2 ? 1 : 0 };
        if (args[0] === "run" && args[1] === "--rm") return { status: 7 };
        return undefined;
      });
      const sleeps: number[] = [];
      const code = await runRun(options(dir, run, sleeps), io().io);
      expect(code).toBe(7);
      expect(sleeps).toEqual([1000]);
      expect(dockerArgs(calls)).toEqual([
        ...startArgv,
        readyArgv,
        readyArgv,
        commandArgv(dir, ["pnpm", "test"]),
        ...cleanupArgv,
      ]);
      const command = calls.find((c) => c.cmd === "docker" && c.args[1] === "--rm")!;
      expect(command.stdio).toBe("inherit");
      expect(command.args.join(" ")).not.toContain("docker.sock");
    });

    it("exits 1 naming the service after the ready timeout, and still removes services and network", async () => {
      const dir = withServices();
      const { run, calls } = serviceRunner((args) => (args[0] === "exec" ? { status: 1 } : undefined));
      const sleeps: number[] = [];
      const out = io();
      const code = await runRun(options(dir, run, sleeps), out.io);
      expect(code).toBe(1);
      expect(out.stderr.join("")).toBe("agro run: service postgres was not ready after 3 s\n");
      expect(sleeps).toEqual([1000, 1000]);
      expect(dockerArgs(calls)).toEqual([...startArgv, readyArgv, readyArgv, readyArgv, ...cleanupArgv]);
    });

    it("waits 60 one-second attempts by default", async () => {
      const dir = withServices();
      const { run, calls } = serviceRunner((args) => (args[0] === "exec" ? { status: 1 } : undefined));
      const sleeps: number[] = [];
      const out = io();
      const { readyIntervalMs: _i, readyTimeoutMs: _t, ...defaults } = options(dir, run, sleeps);
      expect(await runRun(defaults, out.io)).toBe(1);
      expect(out.stderr.join("")).toBe("agro run: service postgres was not ready after 60 s\n");
      expect(dockerArgs(calls).filter((a) => a[0] === "exec")).toHaveLength(60);
      expect(sleeps).toEqual(Array(59).fill(1000));
    });

    it("removes the services already started when a service fails to start", async () => {
      const dir = withServices();
      const { run, calls } = serviceRunner((args) =>
        args.includes(CACHE) && args[0] === "run" ? { status: 125, stderr: "pull access denied\n" } : undefined,
      );
      const out = io();
      const code = await runRun(options(dir, run), out.io);
      expect(code).toBe(1);
      expect(out.stderr.join("")).toBe("agro run: could not start service cache: pull access denied\n");
      expect(dockerArgs(calls)).toEqual([...startArgv, ...cleanupArgv]);
    });

    it("reports the create error and attempts to remove the intended network", async () => {
      const dir = withServices();
      const { run, calls } = serviceRunner((args) => {
        if (args[1] === "create") return { status: 1, stderr: "boom" };
        if (args[1] === "rm") return { status: 1, stderr: "No such network" };
        return undefined;
      });
      const out = io();
      expect(await runRun(options(dir, run), out.io)).toBe(1);
      expect(out.stderr.join("")).toBe(`agro run: could not create network ${NET}: boom\n`);
      expect(dockerArgs(calls)).toEqual([["network", "create", NET], ["network", "rm", NET]]);
    });

    it("removes services and network when the command cannot spawn", async () => {
      const dir = withServices();
      const { run, calls } = serviceRunner((args) =>
        args[0] === "run" && args[1] === "--rm" ? { status: null, error: { code: "ENOENT", message: "gone" } } : undefined,
      );
      const out = io();
      expect(await runRun(options(dir, run), out.io)).toBe(1);
      expect(out.stderr.join("")).toMatch(/^agro run: failed to run docker run img:1/);
      expect(dockerArgs(calls).slice(-3)).toEqual(cleanupArgv);
    });

    it("uses a fresh network id per invocation by default", async () => {
      const dir = withServices();
      const networks: string[] = [];
      for (let i = 0; i < 2; i++) {
        const { run, calls } = serviceRunner();
        const { runId: _r, ...rest } = options(dir, run);
        await runRun(rest, io().io);
        networks.push(dockerArgs(calls)[0][2]);
      }
      expect(networks[0]).toMatch(/^agro-run-[0-9a-f]{12}$/);
      expect(networks[1]).not.toBe(networks[0]);
    });

    it("does not configure a network when run.services is empty or absent", async () => {
      for (const runSection of [undefined, {}, { services: {} }, { services: {}, env: { A: "1" } }]) {
        const dir = tempDir();
        writeFileSync(agroConfigPath(dir), JSON.stringify({ version: 1, name: "p", run: runSection }));
        const { run, calls } = serviceRunner();
        await runRun({ bin: "agro", command: ["true"], image: "img:1", cwd: dir, env: HOST_ENV, run }, io().io);
        expect(dockerArgs(calls)).toEqual([
          [
            "run",
            "--rm",
            "-v",
            `${dir}:${dir}`,
            "-v",
            expect.stringMatching(/passwd:\/etc\/passwd:ro$/),
            "-v",
            expect.stringMatching(/group:\/etc\/group:ro$/),
            "-w",
            dir,
            "--user",
            expect.stringMatching(/^\d+:\d+$/),
            "-e",
            "HOME=/tmp",
            "img:1",
            "true",
          ],
        ]);
      }
    });
  });

  describe("egress allowlist", () => {
    const ID = "e9";
    const NET = `agro-run-${ID}`;
    const OUT = `${NET}-out`;
    const PROXY = `${NET}-proxy`;
    const PG = `${NET}-postgres`;
    const PROBE = ["exec", PROXY, "bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/3128"];

    function withAllowlist(run?: unknown): string {
      const dir = tempDir();
      writeFileSync(
        agroConfigPath(dir),
        JSON.stringify({
          version: 1,
          name: "p",
          access: { egress: "allowlist", egressAllow: ["example.org"] },
          ...(run === undefined ? {} : { run }),
        }),
      );
      return dir;
    }

    function recorder(reply: (args: string[]) => RunResult | undefined = () => undefined, seen?: (args: string[]) => void) {
      const calls: RecordedCall[] = [];
      const run: LifecycleRunner = (cmd, args, o) => {
        if (sweepListing(cmd, args)) return { status: 0 };
        calls.push({ cmd, args: [...args], stdio: o.stdio });
        if (cmd === "git") return { status: 128 };
        seen?.(lifecycleArgs(args));
        return reply(lifecycleArgs(args)) ?? { status: 0, stdout: "", stderr: "" };
      };
      return { run, calls, docker: () => lifecycleCalls(calls) };
    }

    function options(dir: string, run: LifecycleRunner, tempRoot: string, sleeps: number[] = []) {
      return {
        bin: "agro",
        command: ["curl", "https://example.org"],
        image: "img:1",
        cwd: dir,
        env: HOST_ENV,
        run,
        runId: () => ID,
        readyIntervalMs: 1000,
        readyTimeoutMs: 3000,
        tempRoot,
        sleep: async (ms: number) => {
          sleeps.push(ms);
        },
      };
    }

    const confMount = expect.stringMatching(/\/agro-run-egress-[^/]+\/squid\.conf:\/etc\/squid\/squid\.conf:ro$/);
    const allowMount = expect.stringMatching(
      /\/agro-run-egress-[^/]+\/egress-allow\.txt:\/etc\/squid\/egress-allow\.txt:ro$/,
    );
    const proxyStart = [
      "run",
      "-d",
      "--rm",
      "--name",
      PROXY,
      "--network",
      OUT,
      "-v",
      confMount,
      "-v",
      allowMount,
      EGRESS_PROXY_IMAGE,
    ];
    const connect = ["network", "connect", "--alias", "proxy", NET, PROXY];

    function commandArgv(dir: string, env: string[]): unknown[] {
      return [
        "run",
        "--rm",
        "--network",
        NET,
        "-v",
        `${dir}:${dir}`,
        "-v",
        expect.stringMatching(/passwd:\/etc\/passwd:ro$/),
        "-v",
        expect.stringMatching(/group:\/etc\/group:ro$/),
        "-w",
        dir,
        "--user",
        expect.stringMatching(/^\d+:\d+$/),
        "-e",
        "HOME=/tmp",
        ...env.flatMap((e) => ["-e", e]),
        "img:1",
        "curl",
        "https://example.org",
      ];
    }

    function proxyEnv(noProxy: string): string[] {
      return [
        "HTTPS_PROXY=http://proxy:3128",
        "HTTP_PROXY=http://proxy:3128",
        "https_proxy=http://proxy:3128",
        "http_proxy=http://proxy:3128",
        `NO_PROXY=${noProxy}`,
        `no_proxy=${noProxy}`,
        "NODE_USE_ENV_PROXY=1",
      ];
    }

    it("runs the command on an internal network behind the proxy, then removes proxy, networks, and config", async () => {
      const dir = withAllowlist();
      const tempRoot = tempDir();
      let probes = 0;
      let mounted: { conf: string; allow: string } | undefined;
      const { run, docker } = recorder(
        (args) => {
          if (args[0] === "exec") return { status: ++probes < 2 ? 1 : 0 };
          if (args[0] === "run" && args[1] === "--rm") return { status: 5 };
          return undefined;
        },
        (args) => {
          if (!args.includes(EGRESS_PROXY_IMAGE)) return;
          const source = (i: number) => args[i].split(":")[0];
          mounted = { conf: readFileSync(source(8), "utf8"), allow: readFileSync(source(10), "utf8") };
        },
      );
      const sleeps: number[] = [];
      const code = await runRun(options(dir, run, tempRoot, sleeps), io().io);
      expect(code).toBe(5);
      expect(sleeps).toEqual([1000]);
      expect(docker()).toEqual([
        ["network", "create", "--internal", NET],
        ["network", "create", OUT],
        proxyStart,
        connect,
        PROBE,
        PROBE,
        commandArgv(dir, proxyEnv("localhost,127.0.0.1")),
        ["rm", "-f", PROXY],
        ["network", "rm", OUT],
        ["network", "rm", NET],
      ]);
      expect(mounted?.conf).toBe(EGRESS_SQUID_CONF);
      expect(mounted?.allow.split("\n")).toContain("example.org");
      expect(mounted?.allow.endsWith("\n")).toBe(true);
      expect(readdirSync(tempRoot)).toEqual([]);
    });

    it("keeps services on the internal network only and reachable without the proxy", async () => {
      const dir = withAllowlist({
        services: { postgres: { image: "postgres:16", ready: "pg_isready" } },
        env: { DATABASE_URL: "postgres://postgres/app" },
      });
      const { run, docker } = recorder();
      await runRun(options(dir, run, tempDir()), io().io);
      expect(docker()).toEqual([
        ["network", "create", "--internal", NET],
        ["network", "create", OUT],
        proxyStart,
        connect,
        ["run", "-d", "--rm", "--name", PG, "--network", NET, "--network-alias", "postgres", "postgres:16"],
        PROBE,
        ["exec", PG, "sh", "-c", "pg_isready"],
        commandArgv(dir, ["DATABASE_URL=postgres://postgres/app", ...proxyEnv("localhost,127.0.0.1,postgres")]),
        ["rm", "-f", PROXY],
        ["rm", "-f", PG],
        ["network", "rm", OUT],
        ["network", "rm", NET],
      ]);
    });

    it("exits 1 naming the proxy when it fails to start, and removes both networks and the config", async () => {
      const dir = withAllowlist();
      const tempRoot = tempDir();
      const { run, docker } = recorder((args) =>
        args.includes(EGRESS_PROXY_IMAGE) ? { status: 125, stderr: "pull access denied\n" } : undefined,
      );
      const out = io();
      expect(await runRun(options(dir, run, tempRoot), out.io)).toBe(1);
      expect(out.stderr.join("")).toBe(`agro run: could not start proxy ${PROXY}: pull access denied\n`);
      expect(docker()).toEqual([
        ["network", "create", "--internal", NET],
        ["network", "create", OUT],
        proxyStart,
        ["rm", "-f", PROXY],
        ["network", "rm", OUT],
        ["network", "rm", NET],
      ]);
      expect(readdirSync(tempRoot)).toEqual([]);
    });

    it("exits 1 naming the proxy after the readiness timeout, and removes everything", async () => {
      const dir = withAllowlist({ services: { postgres: { image: "postgres:16" } } });
      const tempRoot = tempDir();
      const { run, docker } = recorder((args) => (args[0] === "exec" ? { status: 1 } : undefined));
      const sleeps: number[] = [];
      const out = io();
      expect(await runRun(options(dir, run, tempRoot, sleeps), out.io)).toBe(1);
      expect(out.stderr.join("")).toBe(`agro run: proxy ${PROXY} was not ready after 3 s\n`);
      expect(sleeps).toEqual([1000, 1000]);
      expect(docker()).toEqual([
        ["network", "create", "--internal", NET],
        ["network", "create", OUT],
        proxyStart,
        connect,
        ["run", "-d", "--rm", "--name", PG, "--network", NET, "--network-alias", "postgres", "postgres:16"],
        PROBE,
        PROBE,
        PROBE,
        ["rm", "-f", PROXY],
        ["rm", "-f", PG],
        ["network", "rm", OUT],
        ["network", "rm", NET],
      ]);
      expect(readdirSync(tempRoot)).toEqual([]);
    });

    it("attempts to remove both networks when the egress network cannot be created", async () => {
      const dir = withAllowlist();
      const tempRoot = tempDir();
      const { run, docker } = recorder((args) =>
        args[1] === "create" && args[2] === OUT ? { status: 1, stderr: "boom" } : undefined,
      );
      const out = io();
      expect(await runRun(options(dir, run, tempRoot), out.io)).toBe(1);
      expect(out.stderr.join("")).toBe(`agro run: could not create network ${OUT}: boom\n`);
      expect(docker()).toEqual([
        ["network", "create", "--internal", NET],
        ["network", "create", OUT],
        ["network", "rm", OUT],
        ["network", "rm", NET],
      ]);
      expect(existsSync(tempRoot) && readdirSync(tempRoot)).toEqual([]);
    });

    it("does not configure a proxy when access.egress is open or absent", async () => {
      for (const access of [undefined, { egress: "open" }, { egress: "open", egressAllow: ["example.org"] }]) {
        const dir = tempDir();
        writeFileSync(agroConfigPath(dir), JSON.stringify({ version: 1, name: "p", ...(access ? { access } : {}) }));
        const { run, docker } = recorder();
        await runRun({ bin: "agro", command: ["true"], image: "img:1", cwd: dir, env: HOST_ENV, run }, io().io);
        expect(docker()).toEqual([
          [
            "run",
            "--rm",
            "-v",
            `${dir}:${dir}`,
            "-v",
            expect.stringMatching(/passwd:\/etc\/passwd:ro$/),
            "-v",
            expect.stringMatching(/group:\/etc\/group:ro$/),
            "-w",
            dir,
            "--user",
            expect.stringMatching(/^\d+:\d+$/),
            "-e",
            "HOME=/tmp",
            "img:1",
            "true",
          ],
        ]);
      }
    });
  });

  describe("--isolation microvm", () => {
    const ID = "abc123";
    const NAME = `agro-run-${ID}`;

    function msbRunner(opts: {
      toplevel?: string;
      version?: string;
      exitCode?: number;
      runError?: boolean;
      rmStatus?: number;
      inspect?: RunResult;
    }): { run: LifecycleRunner; calls: RecordedCall[] } {
      const calls: RecordedCall[] = [];
      const run: LifecycleRunner = (cmd, args, o) => {
        if (sweepListing(cmd, args)) return { status: 0 };
        calls.push({ cmd, args, stdio: o.stdio });
        if (cmd === "git") {
          return opts.toplevel === undefined ? { status: 128 } : { status: 0, stdout: `${opts.toplevel}\n` };
        }
        if (args[0] === "--version") return { status: 0, stdout: `msb ${opts.version ?? "0.7.13"}\n` };
        if (args[0] === "run") {
          return opts.runError
            ? { status: null, error: { code: "ENOENT", message: "spawn msb ENOENT" } }
            : { status: opts.exitCode ?? 0 };
        }
        if (args[0] === "rm") return { status: opts.rmStatus ?? 0, stderr: opts.rmStatus ? "busy\n" : "" };
        if (args[0] === "image") return opts.inspect ?? { status: 1 };
        return { status: 0 };
      };
      return { run, calls };
    }

    const allowKvm = () => {};

    function microvm(dir: string, run: LifecycleRunner, extra: Partial<Parameters<typeof runRun>[0]> = {}) {
      const out = io();
      const done = runRun(
        { bin: "agro", command: ["sh", "-c", "exit 7"], isolation: "microvm", cwd: dir, env: { ...HOST_ENV, AGRO_HOME: dir }, run, runId: () => ID, access: allowKvm, usageLogPath: join(dir, "usage.jsonl"), version: "1.2.3", ...extra },
        out.io,
      );
      return { out, done };
    }

    function msbArgs(calls: RecordedCall[]): string[][] {
      return calls.filter((c) => c.cmd === "msb").map((c) => c.args);
    }

    it("checks msb, runs the command in the microVM, passes the exit code through, and removes the sandbox", async () => {
      const dir = tempDir();
      const { run, calls } = msbRunner({ toplevel: dir, exitCode: 7 });
      const { out, done } = microvm(dir, run, { image: "img:1" });
      expect(await done).toBe(7);
      expect(msbArgs(calls)).toEqual([
        ["--version"],
        ["run", "-q", "-n", NAME, "-u", "sandbox", "-v", `${dir}:${dir}`, "-w", dir, "img:1", "--", "sh", "-c", "exit 7"],
        ["image", "inspect", "--format", "json", "img:1"],
        ["rm", "--force", NAME],
      ]);
      expect(calls.find((c) => c.args[0] === "run")?.stdio).toBe("inherit");
      expect(calls.some((c) => c.cmd === "docker")).toBe(false);
      expect(out.stderr).toEqual([]);
    });

    describe("usage log", () => {
      const DIGEST = "sha256:0f49f331d9212aff11b932863be4eb01cdf962969aa86dab7d1ee21ac6f5f52b";

      function clock(...times: number[]): () => number {
        return () => times.shift()!;
      }

      it("appends one JSON line with the time, image, digest, boot-to-exit milliseconds, and exit code", async () => {
        const dir = tempDir();
        const path = join(dir, "home", "runs", "microvm.jsonl");
        const { run, calls } = msbRunner({ toplevel: dir, exitCode: 7, inspect: { status: 0, stdout: JSON.stringify({ digest: DIGEST }) } });
        const started = Date.parse("2026-11-08T12:00:00.000Z");
        const first = microvm(dir, run, { image: "img:1", usageLogPath: path, now: clock(started, started + 1234) });
        expect(await first.done).toBe(7);
        const second = microvm(dir, run, { image: "img:1", usageLogPath: path, now: clock(started, started + 5) });
        expect(await second.done).toBe(7);
        expect(msbArgs(calls)).toContainEqual(["image", "inspect", "--format", "json", "img:1"]);
        const line = { time: "2026-11-08T12:00:00.000Z", image: "img:1", digest: DIGEST, bootToExitMs: 1234, exitCode: 7 };
        expect(readFileSync(path, "utf8")).toBe(`${JSON.stringify(line)}\n${JSON.stringify({ ...line, bootToExitMs: 5 })}\n`);
        expect(first.out.stderr).toEqual([]);
      });

      it("defaults to AGRO_HOME/runs/microvm.jsonl and records a null digest when inspect fails", async () => {
        const dir = tempDir();
        const home = join(dir, "agro-home");
        const { run } = msbRunner({ toplevel: dir, inspect: { status: 1, stderr: "not found\n" } });
        const { done } = microvm(dir, run, { image: "img:1", usageLogPath: undefined, env: { ...HOST_ENV, AGRO_HOME: home }, now: clock(0, 9) });
        expect(await done).toBe(0);
        const [line] = readFileSync(join(home, "runs", "microvm.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
        expect(line).toEqual({ time: "1970-01-01T00:00:00.000Z", image: "img:1", digest: null, bootToExitMs: 9, exitCode: 0 });
      });

      it("warns once on a write failure and keeps the exit code", async () => {
        const dir = tempDir();
        const { run } = msbRunner({ toplevel: dir, exitCode: 7 });
        const failing = () => {
          throw new Error("EACCES: permission denied");
        };
        const { out, done } = microvm(dir, run, { appendUsage: failing });
        expect(await done).toBe(7);
        expect(out.stderr).toEqual(["agro run: warning: could not write the usage log: EACCES: permission denied\n"]);
      });

      it("writes no line when the command does not run", async () => {
        const dir = tempDir();
        const path = join(dir, "microvm.jsonl");
        const { run } = msbRunner({ toplevel: dir, runError: true });
        expect(await microvm(dir, run, { usageLogPath: path }).done).toBe(1);
        expect(existsSync(path)).toBe(false);
      });
    });

    describe("image order", () => {
      function withMicrovmImage(ref: string | undefined): string {
        const dir = tempDir();
        const run = ref === undefined ? {} : { microvm: { image: ref } };
        writeFileSync(agroConfigPath(dir), JSON.stringify({ version: 1, name: "p", image: { ref: "container:1" }, run }));
        return dir;
      }

      async function imageFor(dir: string, image?: string): Promise<string> {
        const { run, calls } = msbRunner({ toplevel: dir });
        await microvm(dir, run, image === undefined ? {} : { image }).done;
        const args = msbArgs(calls)[1];
        return args[args.indexOf("--") - 1];
      }

      it("prefers --image, then run.microvm.image, then the mifunetu image for the CLI version", async () => {
        expect(await imageFor(withMicrovmImage("configured:1"), "flag:1")).toBe("flag:1");
        expect(await imageFor(withMicrovmImage("configured:1"))).toBe("configured:1");
        expect(await imageFor(withMicrovmImage(undefined))).toBe("ghcr.io/mifunedev/mifunetu:1.2.3");
      });

      it("exits 1 with the --image remedy and runs no msb command for a CLI version without a release tag", async () => {
        const dir = withMicrovmImage(undefined);
        const { run, calls } = msbRunner({ toplevel: dir });
        const { out, done } = microvm(dir, run, { version: "0.0.0-dev" });
        expect(await done).toBe(1);
        expect(out.stderr.join("")).toBe(
          "agro run: ghcr.io/mifunedev/mifunetu has no image for CLI version 0.0.0-dev; pass --image or set run.microvm.image\n",
        );
        expect(msbArgs(calls)).toEqual([]);
      });
    });

    it("exits 1 with the remedy and runs nothing when msb is not 0.7.13", async () => {
      const dir = tempDir();
      const { run, calls } = msbRunner({ toplevel: dir, version: "0.7.12" });
      const { out, done } = microvm(dir, run);
      expect(await done).toBe(1);
      expect(out.stderr.join("")).toMatch(/^agro run: msb reports "msb 0\.7\.12", not 0\.7\.13; install msb 0\.7\.13 with `agro tool install microsandbox`/);
      expect(msbArgs(calls)).toEqual([["--version"]]);
    });

    it("exits 1 with the kvm group remedy and runs nothing when /dev/kvm is denied", async () => {
      const dir = tempDir();
      const { run, calls } = msbRunner({ toplevel: dir });
      const denied = () => {
        throw new Error("EACCES");
      };
      const { out, done } = microvm(dir, run, { access: denied });
      expect(await done).toBe(1);
      expect(out.stderr.join("")).toMatch(/^agro run: \/dev\/kvm does not open for read and write; add the user to the kvm group/);
      expect(msbArgs(calls)).toEqual([["--version"]]);
    });

    it("removes the sandbox after a spawn failure and exits 1", async () => {
      const dir = tempDir();
      const { run, calls } = msbRunner({ toplevel: dir, runError: true });
      const { out, done } = microvm(dir, run);
      expect(await done).toBe(1);
      expect(out.stderr.join("")).toMatch(/^agro run: failed to run msb run /);
      expect(msbArgs(calls).at(-1)).toEqual(["rm", "--force", NAME]);
    });

    it("warns on a removal failure and keeps the exit code", async () => {
      const dir = tempDir();
      const { run } = msbRunner({ toplevel: dir, exitCode: 7, rmStatus: 1 });
      const { out, done } = microvm(dir, run);
      expect(await done).toBe(7);
      expect(out.stderr.join("")).toBe(`agro run: warning: could not remove microVM ${NAME}: busy\n`);
    });

    it.each([
      [{ run: { services: { cache: { image: "redis:7" } } } }],
      [{ access: { egress: "allowlist", egressAllow: ["example.org"] } }],
    ])("refuses %j with not supported yet and runs nothing", async (extra) => {
      const dir = tempDir();
      writeFileSync(agroConfigPath(dir), JSON.stringify({ version: 1, name: "p", ...extra }));
      const { run, calls } = msbRunner({ toplevel: dir });
      const { out, done } = microvm(dir, run);
      expect(await done).toBe(1);
      expect(out.stderr.join("")).toBe(
        'agro run: --isolation microvm with run.services or access.egress "allowlist" is not supported yet\n',
      );
      expect(calls.filter((c) => c.cmd !== "git")).toEqual([]);
    });
  });
});

describe("runRun --sandbox", () => {
  function registry(name: string, config: Record<string, unknown>): string {
    const home = tempDir();
    vi.stubEnv("AGRO_HOME", home);
    vi.stubEnv("SANDBOX_NAME", "");
    const root = join(home, "sandboxes", name);
    mkdirSync(root, { recursive: true });
    writeFileSync(agroConfigPath(root), `${JSON.stringify({ version: 1, ...config })}\n`);
    return root;
  }

  function sandboxRunner(state: string, exitCode = 0): { run: LifecycleRunner; calls: RecordedCall[] } {
    const calls: RecordedCall[] = [];
    const run: LifecycleRunner = (cmd, args, o) => {
      if (sweepListing(cmd, args)) return { status: 0 };
      calls.push({ cmd, args, stdio: o.stdio, ...(o.cwd !== undefined ? { cwd: o.cwd } : {}) });
      if (cmd === "docker" && args[0] === "inspect") return { status: 0, stdout: `${state}\n`, stderr: "" };
      return { status: exitCode };
    };
    return { run, calls };
  }

  it("execs the command as sandbox in the registered container with inherited stdio and no host cwd", async () => {
    registry("dev", { name: "dev-box" });
    const { run, calls } = sandboxRunner("running");
    const code = await runRun(
      { bin: "agro", command: ["pnpm", "test"], sandbox: "dev", cwd: tempDir(), env: HOST_ENV, run },
      io().io,
    );
    expect(code).toBe(0);
    expect(calls).toEqual([
      { cmd: "docker", args: ["inspect", "-f", "{{.State.Status}}", "dev-box"], stdio: "capture" },
      { cmd: "docker", args: ["exec", "-u", "sandbox", "dev-box", "pnpm", "test"], stdio: "inherit" },
    ]);
  });

  it("passes the exit code of the command through", async () => {
    registry("dev", { name: "dev-box" });
    for (const exitCode of [0, 3, 42]) {
      const { run } = sandboxRunner("running", exitCode);
      expect(await runRun({ bin: "agro", command: ["false"], sandbox: "dev", env: HOST_ENV, run }, io().io)).toBe(exitCode);
    }
  });

  it("exits 1 and runs no command when the sandbox is not running", async () => {
    registry("dev", { name: "dev-box" });
    for (const state of ["exited", "created", "paused"]) {
      const { run, calls } = sandboxRunner(state);
      const out = io();
      expect(await runRun({ bin: "agro", command: ["true"], sandbox: "dev", env: HOST_ENV, run }, out.io)).toBe(1);
      expect(out.stderr.join("")).toBe("agro run: sandbox dev is not running — start it with `agro restart dev`\n");
      expect(calls.filter((c) => c.args[0] === "exec")).toEqual([]);
    }
  });

  it("exits 1 with the registry error when no sandbox has the name", async () => {
    registry("dev", { name: "dev-box" });
    const { run, calls } = sandboxRunner("running");
    const out = io();
    expect(await runRun({ bin: "agro", command: ["true"], sandbox: "missing", env: HOST_ENV, run }, out.io)).toBe(1);
    expect(out.stderr.join("")).toMatch(/^agro run: no sandbox named `missing` in .*sandboxes — create one with /);
    expect(calls).toEqual([]);
  });

  it("ignores run.services, run.env and access.egress, and starts no network, service or proxy", async () => {
    const cwd = tempDir();
    writeFileSync(
      agroConfigPath(cwd),
      `${JSON.stringify({
        version: 1,
        access: { egress: "allowlist" },
        run: { env: { A: "1" }, services: { db: { image: "postgres:16" } } },
      })}\n`,
    );
    registry("dev", { name: "dev-box", access: { egress: "allowlist" }, run: { env: { A: "1" }, services: { db: { image: "postgres:16" } } } });
    const { run, calls } = sandboxRunner("running");
    expect(await runRun({ bin: "agro", command: ["true"], sandbox: "dev", cwd, env: HOST_ENV, run }, io().io)).toBe(0);
    expect(calls.map((c) => [c.cmd, ...c.args])).toEqual([
      ["docker", "inspect", "-f", "{{.State.Status}}", "dev-box"],
      ["docker", "exec", "-u", "sandbox", "dev-box", "true"],
    ]);
  });

  it("refuses inside a sandbox with the HostOnlyError message", async () => {
    registry("dev", { name: "dev-box" });
    const { run, calls } = sandboxRunner("running");
    const out = io();
    expect(await runRun({ bin: "agro", command: ["true"], sandbox: "dev", env: SANDBOX_ENV, run }, out.io)).toBe(1);
    expect(out.stderr.join("")).toBe(`${new HostOnlyError("agro run").message}\n`);
    expect(calls).toEqual([]);
  });
});

describe("runRun signal cleanup", () => {
  const id = "sigtest";
  const net = `agro-run-${id}`;
  const command = `${net}-cmd`;
  const service = `${net}-cache`;
  const cleanup = [["rm", "-f", command], ["rm", "-f", service], ["network", "rm", net]];

  function fixture(reply?: AsyncLifecycleRunner, services: Record<string, { image: string }> = { cache: { image: "redis:7" } }) {
    const dir = tempDir();
    writeFileSync(agroConfigPath(dir), JSON.stringify({ version: 1, run: { services } }));
    const signals = new EventEmitter();
    const calls: string[][] = [];
    const runAsync: AsyncLifecycleRunner = async (cmd, args, opts) => {
      if (sweepListing("docker", args)) return { status: 0 };
      calls.push(args);
      return reply?.(cmd, args, opts) ?? { status: 0 };
    };
    const run: LifecycleRunner = (cmd) => cmd === "msb" ? { status: 0, stdout: "msb 0.7.13" } : { status: 128 };
    const options = {
      bin: "agro", command: ["sleep", "60"], cwd: dir, image: "img:1", run, runAsync, signals,
      runId: () => id, graceMs: 10, teardownCallTimeoutMs: 150, env: { ...HOST_ENV, AGRO_HOME: dir },
      pid: 123, hostname: "test-host", now: () => 0,
    };
    const removals = () => calls.filter((a) => a[0] === "rm" || a[1] === "rm");
    return { options, signals, calls, removals, dir };
  }

  it("keeps onSpawn out of the execution target constructor options", () => {
    expectTypeOf<Extract<"onSpawn", keyof ConstructorParameters<typeof EphemeralExecutionTarget>[0]>>().toBeNever();
    expectTypeOf<Extract<"onSpawn", keyof ConstructorParameters<typeof MicrovmExecutionTarget>[0]>>().toBeNever();
  });

  it.each([
    ["SIGTERM", false, true, 143], ["SIGINT", false, true, 130], ["SIGINT", true, false, 130], ["SIGHUP", false, true, 129],
  ] as const)("handles %s (TTY: %s)", async (sig, tty, forwarded, code) => {
    const kill = vi.fn(() => true);
    const f = fixture(async (_cmd, args, opts) => {
      if (args.includes(command) && args[0] === "run") {
        opts.onSpawn?.({ kill });
        f.signals.emit(sig);
      }
      return { status: 0 };
    });
    const original = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
    Object.defineProperty(process.stdin, "isTTY", { configurable: true, value: tty });
    try {
      expect(await runRun(f.options, io().io)).toBe(code);
    } finally {
      if (original) Object.defineProperty(process.stdin, "isTTY", original);
      else Reflect.deleteProperty(process.stdin, "isTTY");
    }
    expect(kill.mock.calls).toEqual(forwarded ? [[sig]] : []);
    expect(f.removals()).toEqual(cleanup);
    expect(f.signals.eventNames()).toEqual([]);
  });

  it.each([true, false])("escalates once (second signal: %s)", async (twice) => {
    let finish: (r: RunResult) => void = () => {};
    const kill = vi.fn((signal) => {
      if (signal === "SIGKILL") finish({ status: null, signal });
      return true;
    });
    const f = fixture(async (_cmd, args, opts) => {
      if (args.includes(command) && args[0] === "run") {
        return new Promise((resolve) => {
          finish = resolve;
          opts.onSpawn?.({ kill });
          f.signals.emit("SIGTERM");
          if (twice) {
            f.signals.emit("SIGHUP");
            f.signals.emit("SIGHUP");
          }
        });
      }
      if (args[0] === "rm") expect(opts.timeoutMs).toBe(150);
      return { status: 0 };
    });
    expect(await runRun({ ...f.options, graceMs: twice ? 60_000 : 10 }, io().io)).toBe(143);
    expect(f.removals()).toEqual(cleanup);
    expect(kill.mock.calls).toEqual([["SIGTERM"], ["SIGKILL"]]);
  });

  it("kills the command on the second signal while its removal is still pending", async () => {
    let commandReady!: () => void;
    const ready = new Promise<void>((resolve) => { commandReady = resolve; });
    let finish!: (r: RunResult) => void;
    let release!: (r: RunResult) => void;
    const removal = new Promise<RunResult>((resolve) => { release = resolve; });
    const kill = vi.fn((signal) => {
      if (signal === "SIGKILL") finish({ status: null, signal });
      return true;
    });
    const f = fixture(async (_cmd, args, opts) => {
      if (args[0] === "run" && args.includes(command)) {
        return new Promise((resolve) => {
          finish = resolve;
          opts.onSpawn?.({ kill });
          commandReady();
        });
      }
      if (args[0] === "rm" && args.includes(command)) return removal;
      return { status: 0 };
    });
    const done = runRun({ ...f.options, graceMs: 60_000 }, io().io);
    await ready;
    try {
      f.signals.emit("SIGTERM");
      f.signals.emit("SIGHUP");
      f.signals.emit("SIGINT");
      expect(kill.mock.calls).toEqual([["SIGTERM"], ["SIGKILL"]]);
      expect(f.removals()).toEqual([cleanup[0]]);
    } finally {
      release({ status: 0 });
      await done;
    }
    expect(await done).toBe(143);
    expect(f.removals()).toEqual(cleanup);
  });

  it("skips label sweeps after a successful plain run", async () => {
    const f = fixture(undefined, {});
    expect(await runRun(f.options, io().io)).toBe(0);
    expect(f.calls.map((args) => args[0])).toEqual(["run"]);
  });

  it("sweeps labeled containers and networks after SIGTERM interrupts a plain run", async () => {
    const filter = `label=agro.run.id=${id}`;
    const f = fixture(async (_cmd, args) => {
      if (args[0] === "run") f.signals.emit("SIGTERM");
      if (args[0] === "ps") return { status: 0, stdout: "leftover-container\n" };
      if (args[0] === "network" && args[1] === "ls") return { status: 0, stdout: "leftover-network\n" };
      return { status: 0 };
    }, {});
    expect(await runRun(f.options, io().io)).toBe(143);
    expect(f.calls.slice(1)).toEqual([
      ["rm", "-f", command],
      ["ps", "-aq", "--filter", filter], ["rm", "-f", "leftover-container"],
      ["network", "ls", "-q", "--filter", filter], ["network", "rm", "leftover-network"],
    ]);
  });

  it.each([false, true])("aborts setup before the next service (label fallback: %s)", async (fallback) => {
    const orphan = "unrecorded-container-id";
    const f = fixture(async (_cmd, args) => {
      if (args[0] === "run" && args.includes(service)) {
        queueMicrotask(() => f.signals.emit("SIGTERM"));
        if (fallback) return { status: 125 };
      }
      if (args[0] === "ps" && args.includes(`label=agro.run.id=${id}`) && fallback) return { status: 0, stdout: `${orphan}\n` };
      return { status: 0 };
    }, { cache: { image: "redis:7" }, next: { image: "redis:7" } });
    expect(await runRun(f.options, io().io)).toBe(143);
    expect(f.calls.filter((args) => args[0] === "run")).toHaveLength(1);
    expect(f.removals()).toEqual([
      ["rm", "-f", service], ...(fallback ? [["rm", "-f", orphan]] : []), ["network", "rm", net],
    ]);
  });

  it("labels the command, service, proxy and both networks", async () => {
    const f = fixture();
    writeFileSync(agroConfigPath(f.dir), JSON.stringify({ version: 1, access: { egress: "allowlist" }, run: { services: { cache: { image: "redis:7" } } } }));
    expect(await runRun(f.options, io().io)).toBe(0);
    const creates = f.calls.filter((a) => a[0] === "run" || a[1] === "create");
    expect(creates).toHaveLength(5);
    for (const args of creates) {
      expect(args.flatMap((arg, i) => arg === "--label" ? [args[i + 1]] : [])).toEqual([
        `agro.run.id=${id}`, "agro.run.pid=123", "agro.run.host=test-host", "agro.run.started=1970-01-01T00:00:00.000Z",
      ]);
    }
    expect(creates.at(-1)?.slice(2, 4)).toEqual(["--name", command]);
  });

  it("keeps the cmd service alias without taking the command's container name", async () => {
    const f = fixture(undefined, { cmd: { image: "redis:7" } });
    expect(await runRun(f.options, io().io)).toBe(0);
    const [svc, cmd] = f.calls.filter((a) => a[0] === "run");
    expect(svc[svc.indexOf("--name") + 1]).toBe(`${net}-svc.cmd`);
    expect(svc[svc.indexOf("--network-alias") + 1]).toBe("cmd");
    expect(cmd[cmd.indexOf("--name") + 1]).toBe(command);
  });

  it("keeps the proxy service alias without taking the allowlist proxy's container name", async () => {
    const f = fixture();
    writeFileSync(agroConfigPath(f.dir), JSON.stringify({ version: 1, access: { egress: "allowlist" }, run: { services: { proxy: { image: "redis:7" } } } }));
    expect(await runRun(f.options, io().io)).toBe(0);
    const [proxy, svc] = f.calls.filter((a) => a[0] === "run" && a[1] === "-d");
    expect(proxy[proxy.indexOf("--name") + 1]).toBe(`${net}-proxy`);
    expect(svc[svc.indexOf("--name") + 1]).toBe(`${net}-svc.proxy`);
    expect(svc[svc.indexOf("--network-alias") + 1]).toBe("proxy");
  });

  it("runs and destroys a microVM even when the run record cannot be written", async () => {
    const f = fixture(async (cmd, args) => ({ status: cmd === "msb" && args[0] === "run" ? 7 : 0 }), {});
    const out = io();
    const runs = join(f.dir, "runs");
    mkdirSync(runs);
    const record = join(runs, `${id}.json`);
    writeFileSync(record, "existing record");
    const writeRecord = vi.fn(() => { throw new Error("cannot write record"); });
    const code = await runRun({ ...f.options, bin: "custom", isolation: "microvm", access: () => {}, writeRecord }, out.io);
    expect(code).toBe(7);
    expect(writeRecord).toHaveBeenCalledWith(record, expect.any(String));
    expect(out.stderr).toEqual(["custom run: warning: could not write the run record: cannot write record\n"]);
    expect(f.calls.some((args) => args[0] === "run")).toBe(true);
    expect(f.removals()).toEqual([["rm", "--force", net]]);
    expect(readFileSync(record, "utf8")).toBe("existing record");
  });

  it("destroys a microVM once even when destroy overlaps", async () => {
    const runAsync = vi.fn(async () => ({ status: 1, stderr: `error: sandbox not found: ${net}` }));
    const target = new MicrovmExecutionTarget({ name: net, image: "img:1", worktreeRoot: "/", runAsync });
    const first = target.destroy();
    expect(target.destroy()).toBe(first);
    await first;
    expect(runAsync).toHaveBeenCalledTimes(1);
  });

  it("kills the msb child on the second signal and destroys the VM after the child closes", async () => {
    const events: string[] = [];
    const kill = vi.fn((signal) => {
      events.push(signal);
      if (signal === "SIGKILL") queueMicrotask(() => finish({ status: null, signal }));
      return true;
    });
    let finish: (r: RunResult) => void = () => {};
    let record = "";
    const f = fixture(async (cmd, args, opts) => {
      expect(cmd).toBe("msb");
      if (args[0] === "run") {
        expect(JSON.parse(readFileSync(record, "utf8"))).toEqual({
          id, pid: 123, host: "test-host", kind: "microvm", name: net, started: "1970-01-01T00:00:00.000Z",
        });
        const result = await new Promise<RunResult>((resolve) => {
          finish = resolve;
          opts.onSpawn?.({ kill });
          f.signals.emit("SIGTERM");
          f.signals.emit("SIGHUP");
        });
        events.push("msb run closed");
        return result;
      }
      events.push(`msb ${args[0]}`);
      expect(existsSync(record)).toBe(true);
      expect(opts.timeoutMs).toBe(150);
      return { status: 0 };
    }, {});
    record = join(f.dir, "runs", `${id}.json`);
    const appendUsage = vi.fn();
    expect(await runRun({ ...f.options, isolation: "microvm", access: () => {}, appendUsage }, io().io)).toBe(143);
    expect(f.removals()).toEqual([["rm", "--force", net]]);
    expect(events).toEqual(["SIGTERM", "SIGKILL", "msb run closed", "msb rm"]);
    expect(existsSync(record)).toBe(false);
    expect(appendUsage).not.toHaveBeenCalled();
  });
});

describe("runRun --isolation microvm --sandbox", () => {
  function vmRunner(opts: { state?: string; inspectStatus?: number; exitCode?: number }): { run: LifecycleRunner; calls: RecordedCall[] } {
    const calls: RecordedCall[] = [];
    const run: LifecycleRunner = (cmd, args, o) => {
      if (sweepListing(cmd, args)) return { status: 0 };
      calls.push({ cmd, args, stdio: o.stdio, ...(o.cwd !== undefined ? { cwd: o.cwd } : {}) });
      if (cmd === "msb" && args[0] === "--version") return { status: 0, stdout: "msb 0.7.13\n" };
      if (cmd === "msb" && args[0] === "inspect") {
        return { status: opts.inspectStatus ?? 0, stdout: `Name:                 vm1\nStatus:               ${opts.state ?? "running"}\n` };
      }
      return { status: opts.exitCode ?? 0 };
    };
    return { run, calls };
  }

  function vmRun(run: LifecycleRunner, extra: Partial<Parameters<typeof runRun>[0]> = {}) {
    const out = io();
    const dir = tempDir();
    const appendUsage = vi.fn();
    const done = runRun(
      { bin: "agro", command: ["sh", "-c", "exit 7"], isolation: "microvm", sandbox: "vm1", cwd: dir, env: HOST_ENV, run, appendUsage, ...extra },
      out.io,
    );
    return { out, done, dir, appendUsage };
  }

  it("checks msb, execs in the running microVM with inherited stdio, and passes the exit code through", async () => {
    const { run, calls } = vmRunner({ exitCode: 7 });
    const { done, appendUsage } = vmRun(run);
    expect(await done).toBe(7);
    expect(calls).toEqual([
      { cmd: "msb", args: ["--version"], stdio: "capture" },
      { cmd: "msb", args: ["inspect", "vm1"], stdio: "capture" },
      { cmd: "msb", args: ["exec", "-u", "sandbox", "vm1", "--", "sh", "-c", "exit 7"], stdio: "inherit" },
    ]);
    expect(appendUsage).not.toHaveBeenCalled();
  });

  it("exits 1 and runs no command when the microVM is not running or absent", async () => {
    for (const opts of [{ state: "stopped" }, { inspectStatus: 1 }]) {
      const { run, calls } = vmRunner(opts);
      const { out, done } = vmRun(run);
      expect(await done).toBe(1);
      expect(out.stderr.join("")).toBe("agro run: microVM vm1 is not running — start it with `msb start vm1`\n");
      expect(calls.filter((c) => c.args[0] === "exec" || c.args[0] === "rm")).toEqual([]);
    }
  });

  it("runs no msb rm, writes no usage line, and ignores run.services and access.egress", async () => {
    const { run, calls } = vmRunner({});
    const out = io();
    const dir = tempDir();
    writeFileSync(
      agroConfigPath(dir),
      `${JSON.stringify({ version: 1, access: { egress: "allowlist" }, run: { services: { db: { image: "postgres:16" } } } })}\n`,
    );
    const usageLogPath = join(dir, "usage.jsonl");
    const code = await runRun(
      { bin: "agro", command: ["true"], isolation: "microvm", sandbox: "vm1", cwd: dir, env: HOST_ENV, run, usageLogPath },
      out.io,
    );
    expect(code).toBe(0);
    expect(out.stderr).toEqual([]);
    expect(existsSync(usageLogPath)).toBe(false);
    expect(calls.map((c) => [c.cmd, ...c.args])).toEqual([
      ["msb", "--version"],
      ["msb", "inspect", "vm1"],
      ["msb", "exec", "-u", "sandbox", "vm1", "--", "true"],
    ]);
  });

  it("exits 1 with the remedy when msb is the wrong version", async () => {
    const calls: RecordedCall[] = [];
    const run: LifecycleRunner = (cmd, args, o) => {
      if (sweepListing(cmd, args)) return { status: 0 };
      calls.push({ cmd, args, stdio: o.stdio });
      return args[0] === "--version" ? { status: 0, stdout: "msb 0.8.0\n" } : { status: 0 };
    };
    const { out, done } = vmRun(run);
    expect(await done).toBe(1);
    expect(out.stderr.join("")).toMatch(/^agro run: msb reports "msb 0\.8\.0", not 0\.7\.13; install msb/);
    expect(calls.map((c) => c.args[0])).toEqual(["--version"]);
  });
});

describe("runRun startup sweep", () => {
  const id = "sweepself";
  const format = '{{.ID}}\t{{.Label "agro.run.id"}}\t{{.Label "agro.run.pid"}}\t{{.Label "agro.run.started"}}';

  function fixture(reply: AsyncLifecycleRunner, alive: (pid: number) => boolean = () => false, bootTimeMs: number | null = null) {
    const dir = tempDir();
    writeFileSync(agroConfigPath(dir), JSON.stringify({ version: 1 }));
    const signals = new EventEmitter();
    const calls: string[][] = [];
    const runAsync: AsyncLifecycleRunner = async (cmd, args, opts) => {
      calls.push([cmd, ...args]);
      return (await reply(cmd, args, opts)) ?? { status: 0 };
    };
    const run: LifecycleRunner = () => ({ status: 128 });
    const out = io();
    const options = {
      bin: "agro", command: ["true"], cwd: dir, image: "img:1", run, runAsync, signals,
      runId: () => id, env: { ...HOST_ENV, AGRO_HOME: dir }, pid: 4242, hostname: "test-host", now: () => 0, pidAlive: alive, bootTimeMs,
    };
    return { options, calls, out, dir, signals };
  }

  const listing = (network: boolean) => [...(network ? ["network", "ls"] : ["ps", "-a"]), "--filter", "label=agro.run.host=test-host", "--format", format];

  it("removes the containers, then the networks, of dead runs on this host before the command", async () => {
    const f = fixture(async (_cmd, args) => {
      if (args[0] === "ps") return { status: 0, stdout: "c-dead\tdeadrun\t100\nc-live\tliverun\t200\nc-self\tsweepself\t100\nc-perm\tpermrun\t300\n" };
      if (args[0] === "network" && args[1] === "ls") return { status: 0, stdout: "n-dead\tdeadrun\t100\nn-live\tliverun\t200\n" };
      return { status: 0 };
    }, (pid) => pid !== 100);
    expect(await runRun(f.options, f.out.io)).toBe(0);
    expect(f.calls.slice(0, 4)).toEqual([
      ["docker", ...listing(false)], ["docker", ...listing(true)],
      ["docker", "rm", "-f", "c-dead"], ["docker", "network", "rm", "n-dead"],
    ]);
    expect(f.calls[4]?.[1]).toBe("run");
    expect(f.calls).toHaveLength(5);
    expect(f.out.stderr).toEqual([]);
  });

  it("keeps a resource whose pid label is missing or not a number and warns once per run", async () => {
    const f = fixture(async (_cmd, args) => {
      if (args[0] === "ps") return { status: 0, stdout: "c-bad\tbadrun\tabc\nc-bad2\tbadrun\tabc\nc-none\tnonerun\t\n" };
      if (args[0] === "network" && args[1] === "ls") return { status: 0, stdout: "n-bad\tbadrun\tabc\n" };
      return { status: 0 };
    });
    expect(await runRun(f.options, f.out.io)).toBe(0);
    expect(f.calls.filter((c) => c[1] === "rm" || c[2] === "rm")).toEqual([]);
    expect(f.out.stderr).toEqual([
      "agro run: warning: kept the resources of run badrun: label agro.run.pid is missing or not a number\n",
      "agro run: warning: kept the resources of run nonerun: label agro.run.pid is missing or not a number\n",
    ]);
  });

  it("treats a run that started before the current boot as dead even when its pid is in use", async () => {
    const f = fixture(async (_cmd, args) => {
      if (args[0] === "ps") return { status: 0, stdout: "c-old\toldrun\t100\t1970-01-01T00:00:00.000Z\nc-new\tnewrun\t100\t1970-01-01T00:00:05.000Z\n" };
      return { status: 0 };
    }, () => true, 2000);
    expect(await runRun(f.options, f.out.io)).toBe(0);
    expect(f.calls.filter((c) => c[1] === "rm")).toEqual([["docker", "rm", "-f", "c-old"]]);
  });

  it("stops the sweep and runs no command on a signal during the sweep", async () => {
    const f = fixture(async (_cmd, args) => {
      if (args[0] === "ps") {
        f.signals.emit("SIGTERM");
        return { status: 0, stdout: "c-dead\tdeadrun\t100\n" };
      }
      return { status: 0 };
    });
    expect(await runRun(f.options, f.out.io)).toBe(143);
    expect(f.calls).toEqual([["docker", ...listing(false)]]);
  });

  it("warns once and skips the network listing when the container listing fails", async () => {
    const f = fixture(async (_cmd, args) => args[0] === "ps" ? { status: 1, stderr: "Cannot connect to the Docker daemon\n" } : { status: 0 });
    expect(await runRun(f.options, f.out.io)).toBe(0);
    expect(f.out.stderr).toEqual(["agro run: warning: could not list labeled containers: Cannot connect to the Docker daemon\n"]);
    expect(f.calls.filter((c) => c[1] === "network")).toEqual([]);
  });

  it("warns on a failed listing or removal and keeps the exit code of the command", async () => {
    const f = fixture(async (_cmd, args) => {
      if (args[0] === "ps") return { status: 0, stdout: "c-dead\tdeadrun\t100\n" };
      if (args[0] === "network" && args[1] === "ls") return { status: 1, stderr: "Cannot connect to the Docker daemon\n" };
      if (args[0] === "rm") return { status: 1, stderr: "permission denied\n" };
      if (args[0] === "run") return { status: 7 };
      return { status: 0 };
    });
    expect(await runRun(f.options, f.out.io)).toBe(7);
    expect(f.out.stderr).toEqual([
      "agro run: warning: could not list labeled networks: Cannot connect to the Docker daemon\n",
      "agro run: could not remove c-dead: permission denied\n",
    ]);
  });

  it("prints no sweep warning when the docker binary is missing", async () => {
    const f = fixture(async () => ({ status: null, error: { code: "ENOENT", message: "spawn docker ENOENT" } }));
    expect(await runRun(f.options, f.out.io)).toBe(1);
    expect(f.out.stderr.filter((line) => /warning|list labeled/.test(line))).toEqual([]);
    expect(f.calls.filter((c) => c[1] === "network")).toEqual([]);
  });

  it("sweeps before an agro run --sandbox command too", async () => {
    const home = tempDir();
    vi.stubEnv("AGRO_HOME", home);
    vi.stubEnv("SANDBOX_NAME", "");
    const root = join(home, "sandboxes", "dev");
    mkdirSync(root, { recursive: true });
    writeFileSync(agroConfigPath(root), `${JSON.stringify({ version: 1, name: "dev-box" })}\n`);
    const f = fixture(async (_cmd, args) => {
      if (args[0] === "ps") return { status: 0, stdout: "c-dead\tdeadrun\t100\n" };
      return { status: 0 };
    });
    const run: LifecycleRunner = (cmd, args) => cmd === "docker" && args[0] === "inspect" ? { status: 0, stdout: "running\n" } : { status: 0 };
    expect(await runRun({ ...f.options, run, sandbox: "dev", env: { ...HOST_ENV, AGRO_HOME: home } }, f.out.io)).toBe(0);
    expect(f.calls.slice(0, 3)).toEqual([["docker", ...listing(false)], ["docker", ...listing(true)], ["docker", "rm", "-f", "c-dead"]]);
    expect(f.calls[3]?.slice(0, 2)).toEqual(["docker", "exec"]);
  });
});

describe("pidAlive", () => {
  it("treats ESRCH as dead and success or EPERM as alive", () => {
    const kill = vi.spyOn(process, "kill");
    kill.mockImplementationOnce(() => true);
    expect(pidAlive(1)).toBe(true);
    kill.mockImplementationOnce(() => { throw Object.assign(new Error("EPERM"), { code: "EPERM" }); });
    expect(pidAlive(1)).toBe(true);
    kill.mockImplementationOnce(() => { throw Object.assign(new Error("ESRCH"), { code: "ESRCH" }); });
    expect(pidAlive(1)).toBe(false);
  });
});

describe("runRun startup sweep of microVM run records", () => {
  const id = "recself";

  function fixture(reply: AsyncLifecycleRunner = async () => ({ status: 0 }), alive: (pid: number) => boolean = () => false) {
    const dir = tempDir();
    writeFileSync(agroConfigPath(dir), JSON.stringify({ version: 1 }));
    const records = join(dir, "runs");
    mkdirSync(records, { recursive: true });
    const calls: string[][] = [];
    const runAsync: AsyncLifecycleRunner = async (cmd, args, opts) => {
      if (sweepListing(cmd, args)) return { status: 0 };
      calls.push([cmd, ...args]);
      return (await reply(cmd, args, opts)) ?? { status: 0 };
    };
    const out = io();
    const options = {
      bin: "agro", command: ["true"], cwd: dir, image: "img:1", run: (() => ({ status: 128 })) as LifecycleRunner, runAsync,
      signals: new EventEmitter(), runId: () => id, env: { ...HOST_ENV, AGRO_HOME: dir }, pid: 4242, hostname: "test-host",
      now: () => 0, pidAlive: alive, bootTimeMs: null,
    };
    const record = (runId: string, extra: Record<string, unknown> = {}) => {
      const path = join(records, `${runId}.json`);
      writeFileSync(path, JSON.stringify({ id: runId, pid: 100, host: "test-host", kind: "microvm", name: `agro-run-${runId}`, started: "1970-01-01T00:00:00.000Z", ...extra }));
      return path;
    };
    return { options, calls, out, records, record };
  }

  const msbCalls = (calls: string[][]) => calls.filter((c) => c[0] === "msb");

  it("removes the microVM of a dead run on this host, then deletes its record", async () => {
    const f = fixture();
    const dead = f.record("deadvm");
    expect(await runRun(f.options, f.out.io)).toBe(0);
    expect(msbCalls(f.calls)).toEqual([["msb", "rm", "--force", "agro-run-deadvm"]]);
    expect(existsSync(dead)).toBe(false);
    expect(f.out.stderr).toEqual([]);
  });

  it("keeps a record with a live pid, another host, or the current run id", async () => {
    const f = fixture(undefined, (pid) => pid === 200);
    const paths = [f.record("livevm", { pid: 200 }), f.record("othervm", { host: "other-host" }), f.record(id)];
    expect(await runRun(f.options, f.out.io)).toBe(0);
    expect(msbCalls(f.calls)).toEqual([]);
    for (const path of paths) expect(existsSync(path)).toBe(true);
  });

  it("keeps a malformed record and warns once with its path", async () => {
    const f = fixture();
    const bad = join(f.records, "badvm.json");
    writeFileSync(bad, "{");
    const wrongName = f.record("namevm", { name: "postgres" });
    expect(await runRun(f.options, f.out.io)).toBe(0);
    expect(msbCalls(f.calls)).toEqual([]);
    expect(existsSync(bad) && existsSync(wrongName)).toBe(true);
    expect(f.out.stderr).toEqual([
      `agro run: warning: kept the malformed run record ${bad}; check it and delete it by hand\n`,
      `agro run: warning: kept the malformed run record ${wrongName}; check it and delete it by hand\n`,
    ]);
  });

  it("keeps every record and warns once when msb is missing", async () => {
    const f = fixture(async (cmd) => cmd === "msb" ? { status: null, error: { code: "ENOENT", message: "spawn msb ENOENT" } } : { status: 0 });
    const paths = [f.record("avm"), f.record("bvm")];
    expect(await runRun(f.options, f.out.io)).toBe(0);
    for (const path of paths) expect(existsSync(path)).toBe(true);
    expect(f.out.stderr).toEqual([`agro run: warning: kept the run records in ${f.records}: msb is not installed\n`]);
  });

  it("deletes the record on the exact msb not-found message and keeps it on any other failure", async () => {
    const f = fixture(async (cmd, args) => {
      if (cmd !== "msb") return { status: 0 };
      return args[2] === "agro-run-gonevm"
        ? { status: 1, stderr: "error: sandbox not found: agro-run-gonevm\n" }
        : { status: 1, stderr: "error: sandbox lookup not found in cache\n" };
    });
    const gone = f.record("gonevm");
    const busy = f.record("busyvm");
    expect(await runRun(f.options, f.out.io)).toBe(0);
    expect(existsSync(gone)).toBe(false);
    expect(existsSync(busy)).toBe(true);
    expect(f.out.stderr).toEqual(["agro run: could not remove microVM agro-run-busyvm: error: sandbox lookup not found in cache\n"]);
  });
});

describe("MicrovmExecutionTarget destroy", () => {
  it("accepts only the exact msb 0.7.13 not-found message", async () => {
    const gone = new MicrovmExecutionTarget({ name: "agro-run-x", image: "img:1", worktreeRoot: "/", runAsync: async () => ({ status: 1, stderr: "error: sandbox not found: agro-run-x\n" }) });
    await expect(gone.destroy()).resolves.toBeUndefined();
    const other = new MicrovmExecutionTarget({ name: "agro-run-x", image: "img:1", worktreeRoot: "/", runAsync: async () => ({ status: 1, stderr: "error: image not found\n" }) });
    await expect(other.destroy()).rejects.toThrow("could not remove microVM agro-run-x: error: image not found");
  });
});

describe("agro run --prune", () => {
  it("parses --prune without a command and rejects it with a command or another flag", () => {
    expect(parseRunArgs(["--prune"])).toEqual({ ok: true, args: { help: false, prune: true, command: [] } });
    expect(parseRunArgs(["--", "git", "fetch", "--prune"])).toEqual({ ok: true, args: { help: false, command: ["git", "fetch", "--prune"] } });
    expect(parseRunArgs(["--prune", "--", "true"], "agro")).toMatchObject({ ok: false, error: "agro run: --prune takes no command and no other flag" });
    expect(parseRunArgs(["--prune", "--image", "img:1"], "agro")).toMatchObject({ ok: false, error: "agro run: --prune takes no command and no other flag" });
  });

  it("documents --prune in agro run --help", () => {
    const write = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    printRunHelp("agro");
    const text = write.mock.calls.map((c) => String(c[0])).join("");
    expect(text).toContain("agro run --prune");
    expect(text).toMatch(/--prune\s+Remove the resources of dead runs on this host/);
  });

  function prune(reply: AsyncLifecycleRunner) {
    const dir = tempDir();
    const calls: string[][] = [];
    const runAsync: AsyncLifecycleRunner = async (cmd, args, opts) => {
      calls.push([cmd, ...args]);
      return (await reply(cmd, args, opts)) ?? { status: 0 };
    };
    const out = io();
    const done = runRun({
      bin: "agro", command: [], prune: true, cwd: dir, run: () => ({ status: 128 }), runAsync, signals: new EventEmitter(),
      env: { ...HOST_ENV, AGRO_HOME: dir }, pid: 4242, hostname: "test-host", pidAlive: () => false, bootTimeMs: null,
    }, out.io);
    return { done, calls, out };
  }

  it("runs only the sweep, prints one line per removed resource, and exits 0", async () => {
    const p = prune(async (_cmd, args) => {
      if (args[0] === "ps") return { status: 0, stdout: "c-dead\tdeadrun\t100\n" };
      if (args[0] === "network" && args[1] === "ls") return { status: 0, stdout: "n-dead\tdeadrun\t100\n" };
      return { status: 0 };
    });
    expect(await p.done).toBe(0);
    expect(p.calls.map((c) => c.slice(0, 3))).toEqual([
      ["docker", "ps", "-a"], ["docker", "network", "ls"], ["docker", "rm", "-f"], ["docker", "network", "rm"],
    ]);
    expect(p.out.stdout).toEqual(["removed container c-dead (run deadrun)\n", "removed network n-dead (run deadrun)\n"]);
  });

  it("exits 1 when a removal fails", async () => {
    const p = prune(async (_cmd, args) => {
      if (args[0] === "ps") return { status: 0, stdout: "c-dead\tdeadrun\t100\n" };
      if (args[0] === "rm") return { status: 1, stderr: "permission denied\n" };
      return { status: 0 };
    });
    expect(await p.done).toBe(1);
    expect(p.out.stdout).toEqual([]);
    expect(p.out.stderr).toEqual(["agro run: could not remove c-dead: permission denied\n"]);
  });
});
