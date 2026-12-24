import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import * as fs from "node:fs";

vi.mock("node:fs", async (importOriginal) => ({
  ...await importOriginal<typeof import("node:fs")>(),
}));
import { tmpdir } from "node:os";

vi.mock("node:os", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:os")>();
  return { ...actual, userInfo: () => ({ ...actual.userInfo(), username: "sandbox", uid: 1000 }) };
});
import { dirname, join } from "node:path";
import * as lifecycle from "../commands/lifecycle.js";

vi.mock("../commands/lifecycle.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../commands/lifecycle.js")>();
  return {
    ...actual,
    runShellCommand: vi.fn(actual.runShellCommand),
    runDestroy: vi.fn(actual.runDestroy),
    runDestroyCommand: vi.fn(actual.runDestroyCommand),
  };
});
import {
  composeVerbs,
  destroyConfirmationPhrase,
  resolveSandboxTarget,
  runComposeConfig,
  runComposeVerb,
  runDestroy,
  runEscalate,
  runGateway,
  runShell,
  configuredContainerName,
  DEFAULT_CONTAINER_NAME,
  type LifecycleIO,
  type LifecycleRunner,
  type RunResult,
} from "../commands/lifecycle.js";
import { agroConfigPath } from "../lib/agro-config.js";
import { NODE_USER_FORMAT } from "../lib/hands/docker-provider.js";
import * as hands from "../commands/hands.js";
import { NODE_VERBS } from "../command-table.js";

vi.mock("../commands/hands.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../commands/hands.js")>();
  return { ...actual, runHands: vi.fn(actual.runHands), dockerHandProvider: vi.fn(actual.dockerHandProvider) };
});

vi.mock("../cli.js", async (importOriginal) => {
  const original = process.exit;
  process.exit = (() => {}) as never;
  const mod = await importOriginal<typeof import("../cli.js")>();
  await new Promise((r) => setTimeout(r, 0));
  process.exit = original;
  return mod;
});

const {
  parseGatewayArgs,
  parseShellArgs,
  runCli,
} = await import("../cli.js");


const cleanups: string[] = [];

afterEach(() => {
  while (cleanups.length > 0) {
    rmSync(cleanups.pop()!, { recursive: true, force: true });
  }
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const ENTRY_NAME = "oh-lifecycle-box";

function makeRepo(): string {
  const home = mkdtempSync(join(tmpdir(), "oh-lifecycle-"));
  cleanups.push(home);
  vi.stubEnv("AGRO_HOME", home);
  const d = join(home, "sandboxes", ENTRY_NAME);
  mkdirSync(join(d, ".agro", "scripts"), { recursive: true });
  return d;
}

const entry = { name: ENTRY_NAME };

function writeOhJson(root: string, body: Record<string, unknown>): void {
  writeFileSync(agroConfigPath(root), `${JSON.stringify({ version: 1, ...body })}\n`);
}

function addScript(root: string, name: string): string {
  const p = join(root, ".agro", "scripts", name);
  writeFileSync(p, "#!/usr/bin/env bash\n");
  return p;
}

interface RecordedCall {
  cmd: string;
  args: string[];
  opts: { stdio: "inherit" | "capture"; env?: NodeJS.ProcessEnv };
}

function makeRunner(results: RunResult[] = [{ status: 0 }]): {
  calls: RecordedCall[];
  run: LifecycleRunner;
} {
  const calls: RecordedCall[] = [];
  const run: LifecycleRunner = (cmd, args, opts) => {
    calls.push({ cmd, args: [...args], opts });
    return results[Math.min(calls.length - 1, results.length - 1)];
  };
  return { calls, run };
}

function makeIo(): { out: string[]; err: string[]; io: LifecycleIO } {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, io: { stdout: (s) => out.push(s), stderr: (s) => err.push(s) } };
}

describe("configuredContainerName", () => {
  it("returns the agro.json name when SANDBOX_NAME is unset", () => {
    vi.stubEnv("SANDBOX_NAME", undefined);
    const root = makeRepo();
    writeOhJson(root, { name: "from-json" });

    expect(configuredContainerName(root)).toBe("from-json");
  });
});

describe("runShell", () => {
  it("resolves the entry by name and execs into its container", () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo();
    writeOhJson(root, { name: "configured" });
    const { calls, run } = makeRunner([{ status: 0 }]);

    expect(runShell({ bin: "agro", ...entry, run }, makeIo().io)).toBe(0);
    expect(calls).toEqual([
      {
        cmd: "docker",
        args: ["container", "inspect", "--format", NODE_USER_FORMAT, "configured"],
        opts: { stdio: "capture" },
      },
      {
        cmd: "docker",
        args: ["exec", "-it", "-u", "sandbox", "configured", "zsh"],
        opts: { stdio: "inherit" },
      },
    ]);
  });

  it.each([
    ["an unlabeled", { status: 0, stdout: "\n" }, "sandbox"],
    ["a labeled", { status: 0, stdout: "mifune\n" }, "mifune"],
  ] as const)("logs in to %s registry sandbox as its node user", (_kind, label, user) => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo();
    writeOhJson(root, { name: "configured" });
    const { calls, run } = makeRunner([label, { status: 0 }]);

    expect(runShell({ bin: "agro", ...entry, run }, makeIo().io)).toBe(0);
    expect(calls.at(-1)?.args).toEqual(["exec", "-it", "-u", user, "configured", "zsh"]);
  });

  it("resolves the only registered sandbox when no name is given", () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo();
    writeOhJson(root, { name: "my-sandbox" });
    const { calls, run } = makeRunner([{ status: 0 }]);

    expect(runShell({ bin: "agro", run }, makeIo().io)).toBe(0);
    expect(calls).toHaveLength(2);
    expect(calls[1].cmd).toBe("docker");
    expect(calls[1].args).toEqual(["exec", "-it", "-u", "sandbox", "my-sandbox", "zsh"]);
  });

  it("resolves the entry whose repo contains the cwd", () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo();
    const checkout = mkdtempSync(join(tmpdir(), "oh-lifecycle-repo-"));
    cleanups.push(checkout);
    writeOhJson(root, { name: "repo-box", repo: checkout });
    mkdirSync(join(root, "..", "oh-lifecycle-other"), { recursive: true });
    writeFileSync(
      join(root, "..", "oh-lifecycle-other", "agro.json"),
      `${JSON.stringify({ version: 1, name: "other" })}\n`,
    );
    const { calls, run } = makeRunner([{ status: 0 }]);

    expect(runShell({ bin: "agro", cwd: join(checkout, "src"), run }, makeIo().io)).toBe(0);
    expect(calls.at(-1)?.args[4]).toBe("repo-box");
  });

  it(`falls back to "${DEFAULT_CONTAINER_NAME}" when agro.json carries no name`, () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo();
    writeOhJson(root, { git: { userName: "someone" } });
    const { calls, run } = makeRunner([{ status: 0 }]);

    expect(runShell({ bin: "agro", ...entry, run }, makeIo().io)).toBe(0);
    expect(calls.at(-1)?.args[4]).toBe(DEFAULT_CONTAINER_NAME);
  });

  it("an ambient SANDBOX_NAME beats agro.json, matching what compose interpolates", () => {
    vi.stubEnv("SANDBOX_NAME", "from-env");
    const root = makeRepo();
    writeOhJson(root, { name: "from-json" });
    const { calls, run } = makeRunner([{ status: 0 }]);

    expect(runShell({ bin: "agro", ...entry, run }, makeIo().io)).toBe(0);
    expect(calls.at(-1)?.args[4]).toBe("from-env");
  });

  it(`uses "${DEFAULT_CONTAINER_NAME}" when agro.json is absent`, () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo();
    const { calls, run } = makeRunner([{ status: 0 }]);

    expect(runShell({ bin: "agro", ...entry, run }, makeIo().io)).toBe(0);
    expect(calls).toHaveLength(2);
    expect(calls.every((c) => c.cmd === "docker")).toBe(true);
    expect(calls.at(-1)?.args[4]).toBe(DEFAULT_CONTAINER_NAME);
  });

  it("prints the start hint with the docker message and attaches nothing when the container is missing", () => {
    vi.stubEnv("SANDBOX_NAME", "");
    makeRepo();
    const { calls, run } = makeRunner([{ status: 1, stdout: "", stderr: `Error: No such container: ${DEFAULT_CONTAINER_NAME}\n` }]);
    const { err, io } = makeIo();

    expect(runShell({ bin: "agro", ...entry, run }, io)).toBe(1);
    expect(calls).toHaveLength(1);
    expect(calls[0].args.slice(0, 2)).toEqual(["container", "inspect"]);
    const stderr = err.join("");
    expect(stderr).toContain(`No such container: ${DEFAULT_CONTAINER_NAME}`);
    expect(stderr).toContain(
      `container \`${DEFAULT_CONTAINER_NAME}\` not running? start it with \`agro restart ${DEFAULT_CONTAINER_NAME}\`\n`,
    );
  });

  it("prints the install hint (after docker's own error) and propagates a non-zero exit", () => {
    vi.stubEnv("SANDBOX_NAME", "");
    makeRepo();
    const { run } = makeRunner([{ status: 0, stdout: "\n" }, { status: 126 }]);
    const { err, io } = makeIo();

    expect(runShell({ bin: "agro", ...entry, run }, io)).toBe(126);
    expect(err).toEqual([
      `container \`${DEFAULT_CONTAINER_NAME}\` not running? start it with \`agro restart ${DEFAULT_CONTAINER_NAME}\`\n`,
    ]);
  });

  it("no hint on a clean exit", () => {
    makeRepo();
    const { err, io } = makeIo();
    expect(runShell({ bin: "agro", ...entry, run: makeRunner([{ status: 0 }]).run }, io)).toBe(0);
    expect(err).toEqual([]);
  });

  it("throws a clean error when docker is not on PATH (ENOENT)", () => {
    makeRepo();
    const { run } = makeRunner([{ status: null, error: { code: "ENOENT" } }]);
    expect(() => runShell({ bin: "agro", ...entry, run }, makeIo().io)).toThrow(
      "docker is required for `agro node shell` but was not found on PATH",
    );
  });

  it("names the binary of the local target when it is not on PATH (ENOENT)", () => {
    vi.stubEnv("AGRO_EXECUTION_TARGET", "local");
    makeRepo();
    const { calls, run } = makeRunner([{ status: null, error: { code: "ENOENT" } }]);
    expect(() => runShell({ bin: "agro", ...entry, run }, makeIo().io)).toThrow(
      "zsh is required for `agro node shell` but was not found on PATH",
    );
    expect(calls[0].cmd).toBe("zsh");
  });

  it("errors listing the registered names when no sandbox matches", () => {
    const root = makeRepo();
    writeOhJson(root, { name: "one" });
    mkdirSync(join(root, "..", "oh-lifecycle-two"), { recursive: true });
    writeFileSync(
      join(root, "..", "oh-lifecycle-two", "agro.json"),
      `${JSON.stringify({ version: 1, name: "two" })}\n`,
    );
    const bare = mkdtempSync(join(tmpdir(), "oh-lifecycle-bare-"));
    cleanups.push(bare);

    expect(() => runShell({ bin: "agro", cwd: bare, run: makeRunner().run }, makeIo().io)).toThrow(
      /several sandboxes are registered .*oh-lifecycle-box, oh-lifecycle-two/,
    );
  });

  it("errors naming the missing sandbox when a name does not resolve", () => {
    makeRepo();
    expect(() => runShell({ bin: "agro", name: "absent", run: makeRunner().run }, makeIo().io)).toThrow(
      "no sandbox named `absent`",
    );
  });
});


describe("runGateway", () => {
  it("passes args through VERBATIM with AGRO_PROJECT_ROOT set and inherited stdio", () => {
    const root = makeRepo();
    const script = addScript(root, "gateway.sh");
    const { calls, run } = makeRunner([{ status: 0 }]);

    expect(runGateway(["pi", "--attach"], { bin: "agro", cwd: root, run })).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0].cmd).toBe("bash");
    expect(calls[0].args).toEqual([script, "pi", "--attach"]);
    expect(calls[0].opts.stdio).toBe("inherit");
    expect(calls[0].opts.env?.AGRO_PROJECT_ROOT).toBe(root);
  });

  it("a NON-leading --help is NOT intercepted — it flows through to the script", () => {
    const root = makeRepo();
    const script = addScript(root, "gateway.sh");
    const { calls, run } = makeRunner();

    const parsed = parseGatewayArgs(["pi", "--help"]);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.args.help).toBe(false);
      expect(runGateway(parsed.args.passthrough, { bin: "agro", cwd: root, run })).toBe(0);
    }
    expect(calls[0].args).toEqual([script, "pi", "--help"]);
  });

  it("passes slack and --headless through verbatim to gateway.sh", () => {
    const root = makeRepo();
    const script = addScript(root, "gateway.sh");
    const { calls, run } = makeRunner([{ status: 0 }]);

    const parsed = parseGatewayArgs(["slack", "--headless"]);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.args.help).toBe(false);
      expect(runGateway(parsed.args.passthrough, { bin: "agro", cwd: root, run })).toBe(0);
    }
    expect(calls[0].args).toEqual([script, "slack", "--headless"]);
  });

  it.each([
    ["pi"],
    ["pi", "--session", "abc"],
    ["pi", "--session=abc"],
    ["pi", "--resume", "abc"],
    ["pi", "--resume=abc"],
    ["pi", "-r"],
    ["pi", "--continue"],
    ["pi", "-c"],
    ["pi", "--headless", "--restart", "--session", "abc"],
    ["msg-bridge"],
    ["msg-bridge", "--headless"],
    ["slack", "--headless", "--stop"],
    ["status"],
  ])("passes gateway args %j through verbatim to gateway.sh", (...args) => {
    const root = makeRepo();
    const script = addScript(root, "gateway.sh");
    const { calls, run } = makeRunner([{ status: 0 }]);

    const parsed = parseGatewayArgs(args);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.args.help).toBe(false);
      expect(runGateway(parsed.args.passthrough, { bin: "agro", cwd: root, run })).toBe(0);
    }
    expect(calls[0].args).toEqual([script, ...args]);
  });

  it("propagates the script's exit code", () => {
    const root = makeRepo();
    addScript(root, "gateway.sh");
    expect(runGateway(["status"], { bin: "agro", cwd: root, run: makeRunner([{ status: 3 }]).run })).toBe(3);
    expect(runGateway(["foo"], { bin: "agro", cwd: root, run: makeRunner([{ status: 2 }]).run })).toBe(2);
  });

  it("errors naming the missing gateway.sh path without spawning", () => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    expect(() => runGateway(["pi"], { bin: "agro", cwd: root, run })).toThrow(
      join(root, ".agro", "scripts", "gateway.sh"),
    );
    expect(calls).toEqual([]);
  });

  it("errors when not inside an equipped repo", () => {
    const bare = mkdtempSync(join(tmpdir(), "oh-lifecycle-bare-"));
    cleanups.push(bare);
    const ancestorMarkers = new Set<string>();
    for (let dir = dirname(bare); ; dir = dirname(dir)) {
      ancestorMarkers.add(join(dir, ".agro"));
      if (dirname(dir) === dir) break;
    }
    const realStatSync = fs.statSync;
    const stat = vi.spyOn(fs, "statSync").mockImplementation(((path, options) =>
      ancestorMarkers.has(String(path)) ? undefined : realStatSync(path, options)
    ) as typeof fs.statSync);
    const { calls, run } = makeRunner();
    expect(() => runGateway(["pi"], { bin: "agro", cwd: bare, run })).toThrow(
      "not an AGRO-equipped repo",
    );
    expect(stat).toHaveBeenCalledWith(join(bare, ".agro"), { throwIfNoEntry: false });
    expect(stat).toHaveBeenCalledWith(join(dirname(bare), ".agro"), { throwIfNoEntry: false });
    expect(stat).toHaveBeenCalledWith("/.agro", { throwIfNoEntry: false });
    expect(calls).toEqual([]);
  });
});

describe("runEscalate", () => {
  function addEscalateScript(root: string): string {
    const dir = join(root, ".agro", "skills", "escalate", "scripts");
    mkdirSync(dir, { recursive: true });
    const p = join(dir, "escalate.sh");
    writeFileSync(p, "#!/usr/bin/env bash\n");
    return p;
  }

  it("passes args through verbatim with AGRO_PROJECT_ROOT set and inherited stdio", () => {
    const root = makeRepo();
    const script = addEscalateScript(root);
    const { calls, run } = makeRunner([{ status: 0 }]);

    expect(
      runEscalate(
        ["--summary", "Disk full", "--needs", "Expand volume", "--severity", "critical", "--dry-run"],
        { bin: "agro", cwd: root, run },
      ),
    ).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0].cmd).toBe("bash");
    expect(calls[0].args).toEqual([
      script,
      "--summary",
      "Disk full",
      "--needs",
      "Expand volume",
      "--severity",
      "critical",
      "--dry-run",
    ]);
    expect(calls[0].opts.stdio).toBe("inherit");
    expect(calls[0].opts.env?.AGRO_PROJECT_ROOT).toBe(root);
  });

  it("forwards --help, --clear-key, and exit codes verbatim", () => {
    const root = makeRepo();
    const script = addEscalateScript(root);
    const { calls, run } = makeRunner([{ status: 0 }, { status: 64 }, { status: 75 }]);

    expect(runEscalate(["--help"], { bin: "agro", cwd: root, run })).toBe(0);
    expect(runEscalate(["--clear-key", "disk-full"], { bin: "agro", cwd: root, run })).toBe(64);
    expect(runEscalate(["--key", "disk-full"], { bin: "agro", cwd: root, run })).toBe(75);
    expect(calls.map((c) => c.args)).toEqual([
      [script, "--help"],
      [script, "--clear-key", "disk-full"],
      [script, "--key", "disk-full"],
    ]);
  });

  it("throws a clear error when escalate.sh is missing without spawning", () => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    expect(() => runEscalate(["--help"], { bin: "agro", cwd: root, run })).toThrow(
      join(root, ".agro", "skills", "escalate", "scripts", "escalate.sh"),
    );
    expect(calls).toEqual([]);
  });
});


describe("parseShellArgs", () => {
  it("takes one optional positional sandbox name", () => {
    expect(parseShellArgs([])).toEqual({ ok: true, args: { help: false } });
    expect(parseShellArgs(["my-box"])).toEqual({
      ok: true,
      args: { help: false, name: "my-box" },
    });
  });

  it("recognizes help, rejects flags and extra positionals", () => {
    expect(parseShellArgs(["--help"])).toEqual({ ok: true, args: { help: true } });
    expect(parseShellArgs(["-h"])).toEqual({ ok: true, args: { help: true } });

    const flag = parseShellArgs(["--user"]);
    expect(flag.ok).toBe(false);
    if (!flag.ok) expect(flag.error).toBe('agro node shell: unknown flag "--user"');

    const extra = parseShellArgs(["a", "b"]);
    expect(extra.ok).toBe(false);
    if (!extra.ok) expect(extra.error).toBe('agro node shell: unexpected argument "b"');
  });
});

describe("lifecycle inside the sandbox", () => {
  it("opens a shell locally instead of exec-ing into a container", () => {
    vi.stubEnv("AGRO_EXECUTION_TARGET", "local");
    const root = makeRepo();
    const { calls, run } = makeRunner();
    expect(runShell({ bin: "agro", ...entry, run }, makeIo().io)).toBe(0);
    expect(calls[0].cmd).toBe("zsh");
  });

  const hostOnlyRefusal = (verb: string): string =>
    `\`agro ${verb}\` manages the sandbox container from the host — you are already inside the sandbox. Run it on the host, at the project root.\n`;

  function captureStderr(): { text: () => string } {
    const spy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    return { text: () => spy.mock.calls.map((c) => String(c[0])).join("") };
  }

  it("refuses to destroy a sandbox from inside a sandbox (#1531)", async () => {
    vi.stubEnv("AGRO_EXECUTION_TARGET", "local");
    const home = mkdtempSync(join(tmpdir(), "oh-lifecycle-"));
    cleanups.push(home);
    vi.stubEnv("AGRO_HOME", home);
    const root = join(home, "sandboxes", "agro-sbx-1525-capture");
    mkdirSync(join(root, ".agro", "scripts"), { recursive: true });
    addScript(root, "docker-compose.sh");
    const { calls, run } = makeRunner();
    const { io, err } = makeIo();
    const stderr = captureStderr();

    expect(await runDestroy({ bin: "agro", yes: true, name: "agro-sbx-1525-capture", run }, io)).toBe(1);
    expect(err.join("") + stderr.text()).toBe(hostOnlyRefusal("node destroy"));
    expect(calls.length).toBe(0);
  });

  it.each([
    ["restart", "restart"],
    ["destroy", "node destroy"],
  ] as const)("refuses the compose verb %s from inside a sandbox and names `agro %s`", (verb, command) => {
    vi.stubEnv("AGRO_EXECUTION_TARGET", "local");
    const root = makeRepo();
    addScript(root, "docker-compose.sh");
    const { calls, run } = makeRunner();
    const stderr = captureStderr();

    expect(runComposeVerb(verb, { bin: "agro", ...entry, run })).toBe(1);
    expect(stderr.text()).toBe(hostOnlyRefusal(command));
    expect(calls.length).toBe(0);
  });
});


describe("docker verb routing", () => {
  const COMPOSE_ARGS = {
    restart: ["restart"],
    destroy: ["down", "-v"],
  } as const;

  it("routes every compose verb through the entry's docker-compose.sh", () => {
    vi.stubEnv("SANDBOX_NAME", "");
    vi.stubEnv("AGRO_EXECUTION_TARGET", "docker-compose");
    const root = makeRepo();
    writeOhJson(root, { name: "configured", runtime: "docker" });
    const script = join(root, ".agro", "scripts", "docker-compose.sh");

    expect(composeVerbs().sort()).toEqual(Object.keys(COMPOSE_ARGS).sort());
    for (const verb of composeVerbs()) {
      const { calls, run } = makeRunner([{ status: 0 }]);
      expect(runComposeVerb(verb, { bin: "agro", ...entry, run }, ["--extra"])).toBe(0);
      expect(calls).toHaveLength(1);
      expect(calls[0].cmd).toBe("bash");
      expect(calls[0].args[0]).toBe(script);
      expect(calls[0].args.slice(-COMPOSE_ARGS[verb].length - 1)).toEqual([...COMPOSE_ARGS[verb], "--extra"]);
    }
  });

  it("routes compose config and shell for a docker entry", () => {
    vi.stubEnv("SANDBOX_NAME", "");
    vi.stubEnv("AGRO_EXECUTION_TARGET", "docker-compose");
    const root = makeRepo();
    writeOhJson(root, { name: "configured", runtime: "docker" });

    const config = makeRunner([{ status: 0 }]);
    expect(runComposeConfig({ bin: "agro", ...entry, run: config.run })).toBe(0);
    expect(config.calls.map((c) => [c.cmd, c.args.at(-1)])).toEqual([["bash", "config"]]);

    const shell = makeRunner([{ status: 0 }]);
    expect(runShell({ bin: "agro", ...entry, run: shell.run }, makeIo().io)).toBe(0);
    expect(shell.calls.map((c) => [c.cmd, ...c.args])).toEqual([
      ["docker", "container", "inspect", "--format", NODE_USER_FORMAT, "configured"],
      ["docker", "exec", "-it", "-u", "sandbox", "configured", "zsh"],
    ]);
  });

  it("leaves docker sandbox naming to the ambient-first docker rules", () => {
    vi.stubEnv("SANDBOX_NAME", "other");
    const root = makeRepo();
    writeOhJson(root, { name: "configured", runtime: "docker" });

    expect(resolveSandboxTarget(entry, "agro node shell").container).toBe("other");
    expect(destroyConfirmationPhrase(root)).toBe("other");

    vi.stubEnv("SANDBOX_NAME", "");
    expect(resolveSandboxTarget(entry, "agro node shell").container).toBe("configured");
    expect(destroyConfirmationPhrase(root)).toBe("configured");
  });
});

describe("node command", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("routes agro node list to the node verbs instead of the unknown-command path", async () => {
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);

    expect(await runCli(["node", "list", "--help"])).toBe(0);
    expect(stderr.mock.calls.map((c) => String(c[0])).join("")).not.toContain('unknown command "node"');
    expect(stdout.mock.calls.map((c) => String(c[0])).join("")).toContain("agro node list");
  });

  it("routes agro node shell through the shell parser", async () => {
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    expect(await runCli(["node", "shell", "--help"])).toBe(0);
    expect(stdout.mock.calls.map((c) => String(c[0])).join("")).toContain("agro node shell [name]");
  });

  function capturedStreams() {
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    return {
      out: () => stdout.mock.calls.map((c) => String(c[0])).join(""),
      err: () => stderr.mock.calls.map((c) => String(c[0])).join(""),
    };
  }

  it("runs agro node shell <name> through runShellCommand without an alias line", async () => {
    const shell = vi.mocked(lifecycle.runShellCommand).mockResolvedValueOnce(7);
    const streams = capturedStreams();

    expect(await runCli(["node", "shell", "box"])).toBe(7);
    expect(shell).toHaveBeenCalledTimes(1);
    expect(shell.mock.calls[0][0]).toEqual({ bin: "agro", name: "box" });
    expect(streams.err()).toBe("");
    expect(streams.out()).toBe("");
  });

  it("refuses agro shell <name>, names agro node shell [name], and opens no shell", async () => {
    const shell = vi.mocked(lifecycle.runShellCommand);
    const streams = capturedStreams();

    expect(await runCli(["shell", "box"])).toBe(1);
    expect(shell).not.toHaveBeenCalled();
    expect(streams.err()).toBe("agro shell: removed. Open a shell with `agro node shell [name]`.\n");
    expect(streams.out()).toBe("");
  });

  it.each([
    [["node", "--operator", "shell", "box"], { bin: "agro", name: "box", operator: true }],
    [["node", "--provider", "docker", "shell", "box"], { bin: "agro", name: "box", provider: "docker" }],
    [["node", "--provider=docker", "shell", "box"], { bin: "agro", name: "box", provider: "docker" }],
    [["node", "--provider", "console", "--operator", "shell", "box"], { bin: "agro", name: "box", provider: "console", operator: true }],
  ])("routes %j to the shell path with the global flags", async (argv, expected) => {
    const shell = vi.mocked(lifecycle.runShellCommand).mockResolvedValueOnce(0);
    const runHands = vi.mocked(hands.runHands);
    runHands.mockClear();
    const streams = capturedStreams();

    expect(await runCli(argv)).toBe(0);
    expect(shell).toHaveBeenCalledTimes(1);
    expect(shell.mock.calls[0][0]).toEqual(expected);
    expect(runHands).not.toHaveBeenCalled();
    expect(streams.err()).not.toContain("unknown subcommand");
  });

  it("names agro node shell in a shell parser error reached through agro node shell", async () => {
    const shell = vi.mocked(lifecycle.runShellCommand);
    const streams = capturedStreams();

    expect(await runCli(["node", "shell", "--bogus"])).toBe(1);
    expect(streams.err()).toContain('agro node shell: unknown flag "--bogus"');
    expect(shell).not.toHaveBeenCalled();
  });

  it("runs agro node destroy <name> --keep-volume --yes through runDestroyCommand without an alias line", async () => {
    const destroy = vi.mocked(lifecycle.runDestroyCommand).mockResolvedValueOnce(0);
    const streams = capturedStreams();

    expect(await runCli(["node", "destroy", "box", "--keep-volume", "--yes"])).toBe(0);
    expect(destroy.mock.calls[0][0]).toEqual({ bin: "agro", args: ["box", "--keep-volume", "--yes"] });
    expect(streams.err()).toBe("");
  });

  it("lists --yes and -y in the agro node destroy --help flags", async () => {
    const streams = capturedStreams();

    expect(await runCli(["node", "destroy", "--help"])).toBe(0);
    expect(streams.out()).toContain("--yes, -y      Skip the prompt.");
  });

  it.each([
    [["destroy", "box"]],
    [["destroy", "box", "--keep-volume", "--yes"]],
    [["destroy"]],
    [["destroy", "--yes"]],
  ])("refuses agro %j, names agro node destroy <name>, and destroys nothing", async (argv) => {
    const streams = capturedStreams();

    expect(await runCli(argv)).toBe(1);
    expect(streams.err()).toBe(
      "agro destroy: removed. Remove a node or a registry sandbox with `agro node destroy <name>`.\n",
    );
    expect(lifecycle.runDestroy).not.toHaveBeenCalled();
    expect(lifecycle.runDestroyCommand).not.toHaveBeenCalled();
    expect(hands.runHands).not.toHaveBeenCalled();
  });

  it("sends agro node destroy without a name to the hand destroy, which reports the missing name", async () => {
    const runHands = vi.mocked(hands.runHands);
    runHands.mockReset().mockResolvedValueOnce(1);
    capturedStreams();

    expect(await runCli(["node", "destroy", "--yes"])).toBe(1);
    expect(runHands.mock.calls.map((c) => c[0])).toEqual([["destroy", "--yes"]]);
    expect(lifecycle.runDestroy).not.toHaveBeenCalled();
  });

  it("accepts -y as --yes on agro node destroy", async () => {
    const destroy = vi.mocked(lifecycle.runDestroyCommand).mockResolvedValueOnce(0);
    capturedStreams();

    expect(await runCli(["node", "destroy", "box", "-y"])).toBe(0);
    expect(destroy.mock.calls[0][0]).toEqual({ bin: "agro", args: ["box", "-y"] });
  });

  it("shows agro node destroy usage in the node help", async () => {
    const streams = capturedStreams();

    expect(await runCli(["node", "--help"])).toBe(0);
    expect(streams.out()).toContain("agro node destroy <name> [--yes] [--keep-volume]");
    expect(await runCli(["node", "destroy", "--help"])).toBe(0);
    expect(streams.out()).toContain("agro node destroy <name> [--keep-volume] [--yes|-y] [--provider <provider>] [--operator]");
    expect(streams.out()).toContain(
      "asks for the typed name of a docker brain and takes --keep-volume for a docker\nbrain only.",
    );
    expect(streams.out()).not.toContain("refuses a brain and refuses --keep-volume");
  });

  it.each([
    [["node", "destroy", "4", "--provider", "console", "--operator"]],
    [["node", "destroy", "4", "--provider=console", "--operator"]],
    [["node", "--provider", "console", "--operator", "destroy", "4"]],
  ])("passes --provider and --operator of %j to runDestroyCommand", async (argv) => {
    const destroy = vi.mocked(lifecycle.runDestroyCommand).mockResolvedValueOnce(0);
    capturedStreams();

    expect(await runCli(argv)).toBe(0);
    expect(destroy.mock.calls[0][0]).toEqual({ bin: "agro", args: ["4"], provider: "console", operator: true });
  });
});

describe("agro node destroy routes a registry name to the registry teardown and every other name to the node destroy", () => {
  beforeEach(() => {
    vi.mocked(hands.runHands).mockReset().mockResolvedValue(0);
    vi.mocked(hands.dockerHandProvider).mockReset();
    vi.mocked(lifecycle.runDestroy).mockClear();
  });

  afterEach(() => {
    vi.mocked(hands.runHands).mockReset();
    vi.mocked(hands.dockerHandProvider).mockReset();
  });

  function capturedStreams() {
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    return { out: () => stdout.mock.calls.map((c) => String(c[0])).join("") };
  }

  function hostProvider(provider: string): void {
    const home = mkdtempSync(join(tmpdir(), "agro-node-destroy-"));
    cleanups.push(home);
    vi.stubEnv("AGRO_HOME", home);
    vi.stubEnv("SANDBOX_NAME", "");
    vi.stubEnv("AGRO_EXECUTION_TARGET", "docker-compose");
    writeFileSync(join(home, "config.json"), `${JSON.stringify({ hands: { provider } })}\n`);
  }

  it("never looks up a docker brain without a registry entry and gives runHands the node destroy arguments", async () => {
    hostProvider("console");
    const brain = vi.fn(async (ref: string) => ({
      ok: true as const,
      value: { name: ref, id: "b1", container: `agro-hand-${ref}`, volume: `agro-hand-${ref}` },
    }));
    vi.mocked(hands.dockerHandProvider).mockImplementation(() => ({ brain }) as never);
    capturedStreams();

    expect(await runCli(["node", "destroy", "acme", "--yes"])).toBe(0);

    const calls = vi.mocked(hands.runHands).mock.calls.map((c) => [c[0], c[3]]);
    expect(calls).toEqual([[["destroy", "acme", "--yes"], "agro"]]);
    expect(hands.dockerHandProvider).not.toHaveBeenCalled();
    expect(brain).not.toHaveBeenCalled();
    expect(lifecycle.runDestroy).not.toHaveBeenCalled();
  });

  it("describes the registry teardown and the typed-name destroy of a docker brain in the node destroy help", async () => {
    const streams = capturedStreams();

    expect(await runCli(["node", "destroy", "--help"])).toBe(0);
    const help = streams.out();
    const routing = help.slice(help.indexOf("When <name> has a registry entry"), help.indexOf("For a registry sandbox, it runs"));
    expect(routing).toContain("Every other name removes the node with that name.");
    expect(routing).toContain("typed name of a docker brain");
    expect(help).not.toContain("is an alias");
    expect(help).not.toContain("for one release");
    expect(help).not.toMatch(/agro (hands|destroy)\b/);
  });

  it.each([
    ["global", ["node", "--provider", "docker", "destroy", "box", "-y"], ["node", "destroy", "box", "--provider", "docker", "-y"]],
  ])("gives runHands the same arguments for the %s and the trailing --provider and never calls runDestroy", async (_noun, before, after) => {
    hostProvider("exedev");
    mkdirSync(join(process.env.AGRO_HOME!, "sandboxes", "box"), { recursive: true });
    capturedStreams();

    expect(await runCli(before)).toBe(0);
    expect(await runCli(after)).toBe(0);

    const calls = vi.mocked(hands.runHands).mock.calls.map((c) => [c[0], c[3]]);
    expect(calls).toEqual([
      [["--provider", "docker", "destroy", "box", "-y"], "agro"],
      [["--provider", "docker", "destroy", "box", "-y"], "agro"],
    ]);
    expect(lifecycle.runDestroy).not.toHaveBeenCalled();
  });

  it("sends a registered name with --provider to runHands", async () => {
    hostProvider("exedev");
    const root = join(process.env.AGRO_HOME!, "sandboxes", "box");
    mkdirSync(root, { recursive: true });
    capturedStreams();

    expect(await runCli(["node", "destroy", "box", "--provider", "docker", "-y"])).toBe(0);
    expect(vi.mocked(hands.runHands).mock.calls[0][0]).toEqual(["--provider", "docker", "destroy", "box", "-y"]);
    expect(lifecycle.runDestroy).not.toHaveBeenCalled();
  });

  it("sends a registered name to the sandbox destroy, which reaches the compose script of the entry", async () => {
    hostProvider("exedev");
    mkdirSync(join(process.env.AGRO_HOME!, "sandboxes", "box"), { recursive: true });
    capturedStreams();

    await expect(runCli(["node", "destroy", "box", "--keep-volume", "-y"])).rejects.toThrow(
      /sandboxes\/box\/\.agro\/scripts\/docker-compose\.sh/,
    );
    expect(hands.runHands).not.toHaveBeenCalled();
  });

  it("sends an unregistered name to runHands with the flags unchanged", async () => {
    hostProvider("exedev");
    capturedStreams();

    expect(await runCli(["node", "destroy", "h1", "--keep-volume", "-y"])).toBe(0);
    expect(vi.mocked(hands.runHands).mock.calls[0][0]).toEqual(["destroy", "h1", "--keep-volume", "-y"]);
    expect(lifecycle.runDestroy).not.toHaveBeenCalled();
  });
});

describe("the removed agro hands alias and the removed --docker-socket flag", () => {
  beforeEach(() => {
    vi.mocked(hands.runHands).mockReset();
    vi.mocked(lifecycle.runDestroyCommand).mockReset();
  });

  function capturedStreams() {
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    return {
      out: () => stdout.mock.calls.map((c) => String(c[0])).join(""),
      err: () => stderr.mock.calls.map((c) => String(c[0])).join(""),
      reset: () => {
        stdout.mockClear();
        stderr.mockClear();
      },
    };
  }

  function stubHands() {
    return vi.mocked(hands.runHands).mockImplementation(async (args, io) => {
      io.stdout(`ran ${args.join(" ")}\n`);
      return args[0] === "exec" ? 5 : 0;
    });
  }

  it.each([
    [["list", "--provider", "docker", "--json"]],
    [["exec", "box", "--", "echo", "hi"]],
    [["destroy", "box", "--provider", "docker", "--yes"]],
    [["--help"]],
    [[]],
    [["bogus"]],
  ])("refuses agro hands %j, names agro node <verb>, and runs no node verb", async (args) => {
    const run = stubHands();
    const streams = capturedStreams();

    expect(await runCli(["hands", ...args])).toBe(1);
    expect(streams.err()).toBe("agro hands: removed. Manage nodes with `agro node <verb>`.\n");
    expect(streams.out()).toBe("");
    expect(run).not.toHaveBeenCalled();
    expect(lifecycle.runDestroyCommand).not.toHaveBeenCalled();
  });

  it.each([
    [["node", "create", "--docker-socket"], "agro node create: --docker-socket: removed. Use --profile brain\n"],
    [["node", "--provider", "docker", "create", "--name", "hb", "--docker-socket"], "agro node create: --docker-socket: removed. Use --profile brain\n"],
    [
      ["node", "recreate", "box", "--docker-socket"],
      "agro node recreate: --docker-socket: removed. Graduate the hand with `agro node recreate box --profile brain`\n",
    ],
    [
      ["node", "--provider", "docker", "recreate", "box", "--docker-socket"],
      "agro node recreate: --docker-socket: removed. Graduate the hand with `agro node recreate box --profile brain`\n",
    ],
    [
      ["node", "--provider", "docker", "recreate", "box", "--profile", "hand"],
      "agro node recreate: recreate accepts only --profile brain (got --profile hand); a plain recreate keeps the profile of the node\n",
    ],
  ])("refuses agro %j with exit 1 through the real node verbs", async (argv, refusal) => {
    const streams = capturedStreams();

    expect(await runCli(argv)).toBe(1);
    expect(streams.err()).toBe(refusal);
    expect(streams.out()).toBe("");
  });

  it("passes agro node recreate <hand> --profile brain to the node verbs unchanged", async () => {
    const run = stubHands();
    capturedStreams();

    expect(await runCli(["node", "recreate", "box", "--profile", "brain"])).toBe(0);
    expect(await runCli(["node", "--provider", "docker", "recreate", "box", "--profile=brain"])).toBe(0);

    expect(run.mock.calls.map((c) => [c[0], c[3]])).toEqual([
      [["recreate", "box", "--profile", "brain"], "agro"],
      [["--provider", "docker", "recreate", "box", "--profile=brain"], "agro"],
    ]);
  });

  it("prints the agro node help for agro node --help and agro node, and names no agro hands", async () => {
    const streams = capturedStreams();

    expect(await runCli(["node", "--help"])).toBe(0);
    const nodeHelp = streams.out();
    streams.reset();
    expect(await runCli(["node"])).toBe(1);
    expect(streams.out()).toBe(nodeHelp);
    expect(nodeHelp).not.toContain("agro hands");
    expect(nodeHelp).not.toContain("for one release");
  });

  it("names agro node <verb> in usage and error lines", async () => {
    const streams = capturedStreams();

    expect(await runCli(["node", "exec", "box", "--provider", "exedev", "--discard-container-changes"])).toBe(1);
    const lines = streams.err().split("\n").filter(Boolean);
    expect(lines.at(-1)).toBe("agro node exec: --discard-container-changes applies only to docker hands");
    for (const line of lines) expect(line).not.toContain("agro hands");
    streams.reset();
    expect(await runCli(["node", "list", "--provider"])).toBe(1);
    expect(streams.err()).toBe("agro node: --provider requires a value\n");
    streams.reset();
    expect(await runCli(["node", "bogus"])).toBe(1);
    expect(streams.err()).toBe(`agro node: unknown subcommand "bogus" — expected ${NODE_VERBS.join(", ")}\n`);
  });
});
