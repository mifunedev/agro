import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const guard = vi.hoisted(() => {
  const spawned: unknown[][] = [];
  const prompted: unknown[][] = [];
  const childProcess = (actual: Record<string, unknown>): Record<string, unknown> => {
    const refuse = (name: string) => (...args: unknown[]): never => {
      spawned.push([name, ...args]);
      throw new Error(`retired-verbs.test: unstubbed child_process.${name}`);
    };
    const stubs = {
      spawn: refuse("spawn"),
      spawnSync: refuse("spawnSync"),
      exec: refuse("exec"),
      execSync: refuse("execSync"),
      execFile: refuse("execFile"),
      execFileSync: refuse("execFileSync"),
      fork: refuse("fork"),
    };
    return { ...actual, ...stubs, default: { ...actual, ...stubs } };
  };
  return { spawned, prompted, childProcess };
});

vi.mock("node:child_process", async (importOriginal) =>
  guard.childProcess(await importOriginal<Record<string, unknown>>()),
);
vi.mock("child_process", async (importOriginal) =>
  guard.childProcess(await importOriginal<Record<string, unknown>>()),
);

vi.mock("node:readline", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:readline")>();
  const createInterface = (...args: unknown[]): never => {
    guard.prompted.push(["readline.createInterface", ...args]);
    throw new Error("retired-verbs.test: unstubbed readline prompt");
  };
  return { ...actual, createInterface, default: { ...actual, createInterface } };
});

vi.mock("../lib/prompt.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/prompt.js")>();
  const refuse = (name: string) => async (...args: unknown[]): Promise<never> => {
    guard.prompted.push([name, ...args]);
    throw new Error(`retired-verbs.test: unstubbed prompt ${name}`);
  };
  return {
    ...actual,
    ask: refuse("ask"),
    askSecret: refuse("askSecret"),
    askChoice: refuse("askChoice"),
    confirm: refuse("confirm"),
  };
});

vi.mock("../commands/lifecycle.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../commands/lifecycle.js")>();
  return {
    ...actual,
    runComposeVerb: vi.fn(() => 0),
    runComposeConfig: vi.fn(() => 0),
    runDestroy: vi.fn(async () => 0),
    runDestroyCommand: vi.fn(async () => 0),
    runShellCommand: vi.fn(async () => 0),
    runShell: vi.fn(() => 0),
    runGateway: vi.fn(() => 0),
  };
});

vi.mock("../commands/hands.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../commands/hands.js")>();
  return { ...actual, runHands: vi.fn(async () => 0) };
});

vi.mock("../cli.js", async (importOriginal) => {
  const exit = process.exit;
  const argv = process.argv;
  process.exit = (() => {}) as never;
  process.argv = [argv[0], "agro", "--version"];
  const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  try {
    const mod = await importOriginal<typeof import("../cli.js")>();
    await new Promise((r) => setTimeout(r, 0));
    return mod;
  } finally {
    stdout.mockRestore();
    process.argv = argv;
    process.exit = exit;
  }
});

const lifecycle = await import("../commands/lifecycle.js");
const hands = await import("../commands/hands.js");
const { AGRO_COMMANDS } = await import("../command-table.js");
const cli = await import("../cli.js");
const { runCli } = cli;

const RETIRED = ["sandbox", "stop", "logs", "ps", "hands", "shell", "destroy"] as const;
const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");
const G1 = "[name] is a registry entry under ~/.agro/sandboxes/ or a node from `agro node list`";

const SANDBOX_DOORS =
  "agro sandbox: removed. Use the node lifecycle doors:\n" +
  "  create a brain        agro node create --provider docker --profile brain (on the host)\n" +
  "  list nodes            agro node list\n" +
  "  get a new image       replace the node: " +
  "https://github.com/mifunedev/agro/blob/main/docs/lifecycle-commands.md#needs-image-a-release-that-needs-a-new-image\n";
const INSTALL_DOOR =
  "agro sandbox install: removed. Create a brain on the host with " +
  "`agro node create --provider docker --profile brain`.\n";
const LIST_DOOR = "agro sandbox list: removed. List nodes with `agro node list`.\n";
const UPGRADE_DOOR =
  "agro sandbox upgrade: removed. `agro node recreate <name>` keeps the image of the node.\n" +
  "agro sandbox upgrade: to move a registry sandbox to a docker brain with a new image, run on the host: " +
  "agro update --version <target>, then agro node destroy <name> --keep-volume, " +
  "then agro node create --provider docker --name <name> --profile brain --volume <volume>\n" +
  "agro sandbox upgrade: to get a new image for a docker brain, run on the host: agro update --version <target>, then " +
  "copy the flags of the brain (spec, cpus, memory, and desc) from agro node list --json; " +
  "then agro node destroy <name> --provider docker --keep-volume, " +
  "then agro node create --provider docker --name <name> --profile brain --volume <volume>\n";
const STOP_DOOR =
  "agro stop: removed. Stop and start a node with `agro node pause <name>` and `agro node resume <name>`.\n" +
  "agro stop: for a registry sandbox, run `docker stop <name>` and `docker start <name>` on the host, " +
  "or `agro restart <name>`.\n";
const LOGS_DOOR =
  "agro logs: removed. No lifecycle door reads logs: Herdr panes and named tmux sessions hold the process " +
  "output, and `docker logs <name>` on the host is a recovery path.\n";
const PS_DOOR = "agro ps: removed. List nodes with `agro node list`.\n";
const HANDS_DOOR = "agro hands: removed. Manage nodes with `agro node <verb>`.\n";
const SHELL_DOOR = "agro shell: removed. Open a shell with `agro node shell [name]`.\n";
const DESTROY_DOOR =
  "agro destroy: removed. Remove a node or a registry sandbox with `agro node destroy <name>`.\n";

let home: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "p2tm-011-retired-"));
  vi.stubEnv("AGRO_HOME", home);
  vi.stubEnv("AGRO_EXECUTION_TARGET", "docker-compose");
  vi.clearAllMocks();
  guard.spawned.length = 0;
  guard.prompted.length = 0;
});

afterEach(() => {
  rmSync(home, { recursive: true, force: true });
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  expect(guard.spawned).toEqual([]);
  expect(guard.prompted).toEqual([]);
});

function capture(): { out: () => string; err: () => string } {
  const out = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  const err = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  const text = (spy: typeof out) => (): string => spy.mock.calls.map((c) => String(c[0])).join("");
  return { out: text(out), err: text(err) };
}

function expectNothingRan(): void {
  expect(vi.mocked(lifecycle.runComposeVerb)).not.toHaveBeenCalled();
  expect(vi.mocked(lifecycle.runComposeConfig)).not.toHaveBeenCalled();
  expect(vi.mocked(lifecycle.runDestroy)).not.toHaveBeenCalled();
  expect(vi.mocked(lifecycle.runDestroyCommand)).not.toHaveBeenCalled();
  expect(vi.mocked(lifecycle.runShellCommand)).not.toHaveBeenCalled();
  expect(vi.mocked(lifecycle.runShell)).not.toHaveBeenCalled();
  expect(vi.mocked(lifecycle.runGateway)).not.toHaveBeenCalled();
  expect(vi.mocked(hands.runHands)).not.toHaveBeenCalled();
  expect(guard.spawned).toEqual([]);
  expect(guard.prompted).toEqual([]);
  expect(readdirSync(home)).toEqual([]);
}

describe("retired verbs exit 1 and print their door before anything runs", () => {
  it.each([
    [["sandbox"], SANDBOX_DOORS],
    [["sandbox", "--help"], SANDBOX_DOORS],
    [["sandbox", "up"], SANDBOX_DOORS],
    [["sandbox", "install"], INSTALL_DOOR],
    [["sandbox", "install", "docker", "--name", "p2tm-011-box", "--yes"], INSTALL_DOOR],
    [["sandbox", "install", "--help"], INSTALL_DOOR],
    [["sandbox", "list"], LIST_DOOR],
    [["sandbox", "list", "--json"], LIST_DOOR],
    [["sandbox", "upgrade"], UPGRADE_DOOR],
    [["sandbox", "upgrade", "p2tm-011-box", "--version", "1.2.3"], UPGRADE_DOOR],
    [["stop"], STOP_DOOR],
    [["stop", "p2tm-011-box"], STOP_DOOR],
    [["stop", "--help"], STOP_DOOR],
    [["logs"], LOGS_DOOR],
    [["logs", "p2tm-011-box", "--", "--tail", "5"], LOGS_DOOR],
    [["ps"], PS_DOOR],
    [["ps", "p2tm-011-box"], PS_DOOR],
  ] as const)("agro %j", async (argv, door) => {
    const io = capture();

    expect(await runCli([...argv])).toBe(1);

    expect(io.err()).toBe(door);
    expect(io.out()).toBe("");
    expectNothingRan();
  });

  it("refuses inside a sandbox with the same door", async () => {
    vi.stubEnv("AGRO_EXECUTION_TARGET", "local");
    const io = capture();

    expect(await runCli(["stop", "p2tm-011-box"])).toBe(1);

    expect(io.err()).toBe(STOP_DOOR);
    expectNothingRan();
  });
});

describe("the removed node aliases exit 1 and name the agro node replacement", () => {
  it.each([
    [["hands"], HANDS_DOOR],
    [["hands", "list"], HANDS_DOOR],
    [["hands", "--help"], HANDS_DOOR],
    [["hands", "destroy", "p2tm-011-box", "--yes"], HANDS_DOOR],
    [["hands", "--provider", "docker", "shell", "p2tm-011-box"], HANDS_DOOR],
    [["shell"], SHELL_DOOR],
    [["shell", "p2tm-011-box"], SHELL_DOOR],
    [["shell", "--help"], SHELL_DOOR],
    [["destroy"], DESTROY_DOOR],
    [["destroy", "p2tm-011-box", "--keep-volume", "--yes"], DESTROY_DOOR],
    [["destroy", "--help"], DESTROY_DOOR],
  ] as const)("agro %j", async (argv, door) => {
    const io = capture();

    expect(await runCli([...argv])).toBe(1);

    expect(io.err()).toBe(door);
    expect(io.out()).toBe("");
    expectNothingRan();
  });

  it("refuses agro destroy inside a sandbox with the same door", async () => {
    vi.stubEnv("AGRO_EXECUTION_TARGET", "local");
    const io = capture();

    expect(await runCli(["destroy", "p2tm-011-box", "--yes"])).toBe(1);

    expect(io.err()).toBe(DESTROY_DOOR);
    expectNothingRan();
  });
});

describe("the command table", () => {
  it.each(RETIRED)("holds no `%s`, so docs-reference.test.ts still flags stale doc callers", (verb) => {
    expect(Object.hasOwn(AGRO_COMMANDS, verb)).toBe(false);
  });

  it.each(["node", "restart", "compose"])("keeps `%s`", (verb) => {
    expect(Object.hasOwn(AGRO_COMMANDS, verb)).toBe(true);
  });
});

describe("agro --help", () => {
  it("lists no retired verb and keeps node, restart, and compose config", async () => {
    const io = capture();

    expect(await runCli(["--help"])).toBe(0);

    const text = io.out();
    expect(text).not.toMatch(/^ {2}agro (sandbox|stop|logs|ps|hands|shell|destroy)\b/m);
    expect(text).not.toContain("for one release");
    expect(text).toMatch(/^ {2}agro node <args\.\.\.>/m);
    expect(text).toMatch(/^ {2}agro restart \[name\]/m);
    expect(text).toMatch(/^ {2}agro compose config/m);
    expectNothingRan();
  });
});

describe("help that names a registry target", () => {
  const flat = (text: string): string => text.replace(/\s+/g, " ");
  const RETIRED_CALLER = /agro (sandbox|stop|logs|ps|hands|shell|destroy)\b/;

  it.each([
    [["node", "shell", "--help"]],
    [["restart", "--help"]],
    [["egress", "--help"]],
  ])("agro %j names the registry entry or a node from `agro node list`", async (argv) => {
    const io = capture();

    expect(await runCli([...argv])).toBe(0);

    expect(flat(io.out())).toContain(G1);
    expect(io.out()).not.toMatch(RETIRED_CALLER);
    expectNothingRan();
  });

  it("printRestartHelp names the registry target", () => {
    const io = capture();
    cli.printRestartHelp();
    expect(flat(io.out())).toContain(G1);
  });

  it.each([
    [["node", "shell", "--help"]],
    [["node", "destroy", "--help"]],
    [["restart", "--help"]],
    [["compose", "--help"]],
    [["egress", "--help"]],
    [["secret", "--help"]],
    [["config", "--help"]],
  ])("agro %j names no retired verb", async (argv) => {
    const io = capture();

    await runCli([...argv]);

    expect(io.out() + io.err()).not.toMatch(RETIRED_CALLER);
    expect(io.out()).not.toContain("for one release");
    expect(io.out()).not.toContain("is an alias");
    expectNothingRan();
  });

  it("agro config --help names the Decision 11 move and recreate to apply a change", async () => {
    const io = capture();

    await runCli(["config", "--help"]);

    const text = flat(io.out());
    expect(text).toContain("`agro node recreate <name>` applies the change and keeps the image of the node");
    expect(text).toContain("Move a registry sandbox first: run `agro node destroy <name> --keep-volume` on the host");
    expect(text).not.toContain("--provider docker --keep-volume");
    expect(text).toContain("`agro node create --provider docker --name <name> --profile brain --volume <volume>`");
    expectNothingRan();
  });
});

describe("kept verbs still dispatch to their implementation", () => {
  it("agro restart <name> runs the restart compose verb", async () => {
    capture();
    expect(await runCli(["restart", "p2tm-011-box"])).toBe(0);
    expect(vi.mocked(lifecycle.runComposeVerb)).toHaveBeenCalledWith("restart", { bin: "agro", name: "p2tm-011-box" }, []);
  });

  it("agro node destroy <name> --keep-volume --yes runs the destroy command with both flags", async () => {
    capture();
    expect(await runCli(["node", "destroy", "p2tm-011-box", "--keep-volume", "--yes"])).toBe(0);
    expect(vi.mocked(lifecycle.runDestroyCommand)).toHaveBeenCalledWith(
      { bin: "agro", args: ["p2tm-011-box", "--keep-volume", "--yes"] },
      expect.anything(),
    );
  });

  it("agro node destroy <name> --yes runs the destroy command without --keep-volume", async () => {
    capture();
    expect(await runCli(["node", "destroy", "p2tm-011-box", "--yes"])).toBe(0);
    expect(vi.mocked(lifecycle.runDestroyCommand)).toHaveBeenCalledWith(
      { bin: "agro", args: ["p2tm-011-box", "--yes"] },
      expect.anything(),
    );
  });

  it("agro compose config runs the compose config verb", async () => {
    capture();
    expect(await runCli(["compose", "config"])).toBe(0);
    expect(vi.mocked(lifecycle.runComposeConfig)).toHaveBeenCalledWith({ bin: "agro" }, []);
  });

  it("agro node shell <name> opens the shell", async () => {
    capture();
    expect(await runCli(["node", "shell", "p2tm-011-box"])).toBe(0);
    expect(vi.mocked(lifecycle.runShellCommand)).toHaveBeenCalledWith(
      { bin: "agro", name: "p2tm-011-box" },
      expect.anything(),
    );
  });
});

describe("CLI source names no retired verb outside the refusal", () => {
  it("has no `agro <verb>` or `${bin} <verb>` caller of a retired verb", () => {
    const pattern = /(\bagro|\$\{[^}]*\}) (sandbox|stop|logs|ps|hands|shell|destroy)\b/;
    const offenders: string[] = [];
    for (const rel of readdirSync(SRC, { recursive: true, encoding: "utf8" })) {
      if (!rel.endsWith(".ts") || rel.split("/").includes("__tests__") || rel === "retired-verbs.ts") continue;
      readFileSync(join(SRC, rel), "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (pattern.test(line)) offenders.push(`${rel}:${i + 1}: ${line.trim()}`);
        });
    }
    expect(offenders).toEqual([]);
  });
});
