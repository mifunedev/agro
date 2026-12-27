import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DockerComposeExecutionTarget,
  ExecutionSpawnError,
  resolveExecutionTarget,
  type LifecycleRunner,
  type RunResult,
} from "../lib/execution/index.js";
import { requireLifecycleScript } from "../lib/execution/runner.js";
import {
  DOCKERENV_FILE,
  MIFUNETU_CONTRACT_FILE,
  runningInsideSandbox,
  SANDBOX_MARKER_FILE,
  sandboxFallbackWarning,
} from "../lib/execution/detect.js";


const cleanups: string[] = [];

afterEach(() => {
  while (cleanups.length > 0) {
    rmSync(cleanups.pop()!, { recursive: true, force: true });
  }
});

function makeRepo(): string {
  const d = mkdtempSync(join(tmpdir(), "agro-exec-target-"));
  cleanups.push(d);
  mkdirSync(join(d, ".agro", "scripts"), { recursive: true });
  return d;
}

function addScript(root: string, name: string): string {
  const p = join(root, ".agro", "scripts", name);
  writeFileSync(p, "#!/usr/bin/env bash\n");
  return p;
}

interface RecordedCall {
  cmd: string;
  args: string[];
  opts: { stdio: "inherit" | "capture"; env?: NodeJS.ProcessEnv; timeoutMs?: number };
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

function printArgvDump(root: string, opts: { socket: boolean }): string {
  const dc = join(root, ".devcontainer");
  const lines = ["docker", "compose", "-f", join(dc, "docker-compose.yml")];
  if (opts.socket) lines.push("-f", join(dc, "docker-compose.docker-sock.yml"));
  lines.push("config");
  return `${lines.join("\n")}\n`;
}


describe("DockerComposeExecutionTarget.attach", () => {
  it("hands over the terminal with the EXACT argv, synchronously", () => {
    const root = makeRepo();
    const { calls, run } = makeRunner([{ status: 0 }]);
    const target = resolveExecutionTarget({ projectRoot: root, container: "my-box", run });

    const code = target.attach({ argv: ["zsh"], user: "sandbox" });

    expect(typeof code).toBe("number");
    expect(code).toBe(0);
    expect(calls).toEqual([
      {
        cmd: "docker",
        args: ["exec", "-it", "-u", "sandbox", "my-box", "zsh"],
        opts: { stdio: "inherit" },
      },
    ]);
  });

  it("returns a non-zero exit code as DATA, never as a throw", () => {
    const root = makeRepo();
    const { run } = makeRunner([{ status: 126 }]);
    const target = resolveExecutionTarget({ projectRoot: root, container: "my-box", run });

    expect(target.attach({ argv: ["zsh"], user: "sandbox" })).toBe(126);
  });

  it("throws ExecutionSpawnError (code ENOENT) when the engine binary never ran", () => {
    const root = makeRepo();
    const { run } = makeRunner([{ status: null, error: { code: "ENOENT" } }]);
    const target = resolveExecutionTarget({ projectRoot: root, container: "my-box", run });

    let caught: unknown;
    try {
      target.attach({ argv: ["zsh"], user: "sandbox" });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ExecutionSpawnError);
    expect((caught as ExecutionSpawnError).code).toBe("ENOENT");
  });
});


describe("DockerComposeExecutionTarget.capabilities", () => {
  it('includes "docker" when the socket overlay is ON, and asks the script rather than reimplementing truthy()', async () => {
    const root = makeRepo();
    const script = addScript(root, "docker-compose.sh");
    const { calls, run } = makeRunner([
      { status: 0, stdout: printArgvDump(root, { socket: true }) },
    ]);

    const caps = await resolveExecutionTarget({ projectRoot: root, run }).capabilities();

    expect(calls).toEqual([
      {
        cmd: "bash",
        args: [script, "--repo-dir", root, "--print-argv", "config"],
        opts: { stdio: "capture" },
      },
    ]);
    expect([...caps].sort()).toEqual(["docker", "exec", "pty"]);
  });

  it('omits "docker" when the socket overlay is OFF, and still advertises exec/pty', async () => {
    const root = makeRepo();
    addScript(root, "docker-compose.sh");
    const { run } = makeRunner([{ status: 0, stdout: printArgvDump(root, { socket: false }) }]);

    const caps = await resolveExecutionTarget({ projectRoot: root, run }).capabilities();

    expect(caps.has("docker")).toBe(false);
    expect(caps.has("exec")).toBe(true);
    expect(caps.has("pty")).toBe(true);
  });

  it('does not claim "files" or "ports" — the contract declares no method for either', async () => {
    const root = makeRepo();
    addScript(root, "docker-compose.sh");
    const { run } = makeRunner([{ status: 0, stdout: printArgvDump(root, { socket: true }) }]);

    const caps = await resolveExecutionTarget({ projectRoot: root, run }).capabilities();

    expect(caps.has("files")).toBe(false);
    expect(caps.has("ports")).toBe(false);
    expect(caps.has("snapshot")).toBe(false);
  });
});


describe("DockerComposeExecutionTarget.exec", () => {
  it("resolves { exitCode, stdout, stderr } from the runner — stderr is plumbed, not stubbed", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner([{ status: 0, stdout: "hi", stderr: "warn" }]);
    const target = resolveExecutionTarget({ projectRoot: root, container: "my-box", run });

    const result = await target.exec({ argv: ["ls", "-la"] });

    expect(result).toEqual({ exitCode: 0, stdout: "hi", stderr: "warn" });
    expect(calls).toEqual([
      {
        cmd: "docker",
        args: ["exec", "my-box", "ls", "-la"],
        opts: { stdio: "capture" },
      },
    ]);
  });

  it("maps cwd/env/user/timeoutMs onto the request without a shell string anywhere", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner([{ status: 3, stdout: "", stderr: "boom" }]);
    const target = resolveExecutionTarget({ projectRoot: root, container: "my-box", run });

    const result = await target.exec({
      argv: ["sh", "-c", "echo hi"],
      cwd: "/workspace",
      env: { FOO: "bar" },
      user: "sandbox",
      timeoutMs: 5_000,
    });

    expect(result).toEqual({ exitCode: 3, stdout: "", stderr: "boom" });
    expect(calls[0].args).toEqual([
      "exec",
      "-u",
      "sandbox",
      "-w",
      "/workspace",
      "-e",
      "FOO=bar",
      "my-box",
      "sh",
      "-c",
      "echo hi",
    ]);
    expect(calls[0].opts.timeoutMs).toBe(5_000);
  });
});


describe("stdio: inherit streaming", () => {
  it('exec({ stdio: "inherit" }) streams to the terminal and captures nothing', async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner([{ status: 0, stdout: undefined, stderr: undefined }]);
    const target = resolveExecutionTarget({ projectRoot: root, container: "my-box", run });

    const result = await target.exec({ argv: ["make", "build"], stdio: "inherit" });

    expect(calls[0].opts.stdio).toBe("inherit");
    expect(result).toEqual({ exitCode: 0, stdout: "", stderr: "" });
  });

  it("attach() always inherits — interactive shells", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner([{ status: 0 }]);
    const target = resolveExecutionTarget({ projectRoot: root, container: "my-box", run });

    target.attach({ argv: ["zsh"], user: "sandbox", stdio: "capture" });

    expect(calls.map((c) => c.opts.stdio)).toEqual(["inherit"]);
  });
});


describe("DockerComposeExecutionTarget.status", () => {
  it.each([
    ["running", "ready"],
    ["created", "starting"],
    ["restarting", "starting"],
    ["paused", "stopped"],
    ["exited", "stopped"],
    ["dead", "failed"],
  ])("maps %s → %s", async (reported, expected) => {
    const root = makeRepo();
    const { calls, run } = makeRunner([{ status: 0, stdout: `${reported}\n` }]);
    const target = resolveExecutionTarget({ projectRoot: root, container: "my-box", run });

    expect(await target.status()).toBe(expected);
    expect(calls[0].opts.stdio).toBe("capture");
  });

  it('reports "absent" when the environment does not exist (non-zero inspect, not an error)', async () => {
    const root = makeRepo();
    const { run } = makeRunner([{ status: 1, stdout: "" }]);
    const target = resolveExecutionTarget({ projectRoot: root, container: "my-box", run });

    expect(await target.status()).toBe("absent");
  });
});

describe("DockerComposeExecutionTarget.nodeUser", () => {
  it.each([
    ["an unlabeled", { status: 0, stdout: "\n" }, "sandbox"],
    ["a labeled", { status: 0, stdout: "mifune\n" }, "mifune"],
  ] as const)("reads %s container label once", (_kind, label, user) => {
    const { calls, run } = makeRunner([label]);
    const target = new DockerComposeExecutionTarget({ projectRoot: makeRepo(), container: "my-box", run });

    expect(target.nodeUser()).toBe(user);
    expect(target.nodeUser()).toBe(user);
    expect(calls).toEqual([
      {
        cmd: "docker",
        args: ["container", "inspect", "--format", '{{ index .Config.Labels "agro.node.user" }}', "my-box"],
        opts: { stdio: "capture" },
      },
    ]);
  });

  it("throws the docker error of a failed label read, caches nothing, and reads the label user on the next call", () => {
    const { calls, run } = makeRunner([
      { status: 1, stdout: "", stderr: "Error response from daemon: i/o timeout\n" },
      { status: 0, stdout: "mifune\n" },
    ]);
    const target = new DockerComposeExecutionTarget({ projectRoot: makeRepo(), container: "my-box", run });

    expect(() => target.nodeUser()).toThrow(
      "could not read the agro.node.user label of container my-box: docker container inspect failed with status 1: Error response from daemon: i/o timeout",
    );
    expect(target.nodeUser()).toBe("mifune");
    expect(target.nodeUser()).toBe("mifune");
    expect(calls).toHaveLength(2);
  });
});

describe("resolveExecutionTarget runtime dispatch", () => {
  const hostEnv = { AGRO_EXECUTION_TARGET: "docker-compose" };

  function entryWith(config: Record<string, unknown>): string {
    const root = makeRepo();
    writeFileSync(join(root, "agro.json"), `${JSON.stringify({ version: 1, ...config })}\n`);
    return root;
  }

  it.each([
    ["runtime docker", { runtime: "docker" }],
    ["no runtime field", {}],
  ])("keeps DockerComposeExecutionTarget for %s", (_label, config) => {
    const root = entryWith(config);
    const { run } = makeRunner();

    expect(resolveExecutionTarget({ projectRoot: root, run, env: hostEnv }).kind).toBe("docker-compose");
  });

  it("keeps DockerComposeExecutionTarget when agro.json is absent or malformed", () => {
    const bare = makeRepo();
    const malformed = makeRepo();
    writeFileSync(join(malformed, "agro.json"), "{not json");
    const { run } = makeRunner();

    expect(resolveExecutionTarget({ projectRoot: bare, run, env: hostEnv }).kind).toBe("docker-compose");
    expect(resolveExecutionTarget({ projectRoot: malformed, run, env: hostEnv }).kind).toBe("docker-compose");
  });

  it("returns LocalExecutionTarget inside the sandbox for a docker entry", () => {
    const root = entryWith({ runtime: "docker" });
    const { run } = makeRunner();

    expect(resolveExecutionTarget({ projectRoot: root, run, env: { AGRO_EXECUTION_TARGET: "local" } }).kind).toBe(
      "local",
    );
  });
});

function diagnose(argv1: string, root: string): string {
  const previous = process.argv[1];
  process.argv[1] = argv1;
  try {
    requireLifecycleScript(root, "gateway.sh");
    return "";
  } catch (err) {
    return (err as Error).message;
  } finally {
    process.argv[1] = previous;
  }
}

function bareRoot(): string {
  const d = mkdtempSync(join(tmpdir(), "oh-lifecycle-script-"));
  cleanups.push(d);
  return d;
}

describe("requireLifecycleScript diagnostics", () => {
  it("names the brain replace routes inline and sends the other kinds of node to the NEEDS-IMAGE docs", () => {
    const message = diagnose("/opt/agro/dist/agro.js", makeRepo());

    expect(message).toContain("missing lifecycle script");
    expect(message).toContain(
      "the sandbox image ships this CLI, so the node needs a new image; `agro node recreate` keeps the image; " +
        "for a docker brain, on the host: agro update --version <target>, then copy the flags of the brain (spec, cpus, memory, and desc) from agro node list --json; " +
        "then agro node destroy <name> --provider docker --keep-volume, " +
        "then agro node create --provider docker --name <name> --profile brain --volume <volume>; " +
        "for a console brain: <name> is a console brain and keeps its image; " +
        "a new image means moving the work off the brain and replacing the brain, with operator approval; " +
        "the routes for each kind of node are in " +
        "https://github.com/mifunedev/agro/blob/main/docs/lifecycle-commands.md#needs-image-a-release-that-needs-a-new-image",
    );
    expect(message.trimEnd()).toMatch(/#needs-image-a-release-that-needs-a-new-image$/);
    expect(message).not.toContain("update` prints");
    expect(message.match(/agro update/g)).toEqual(["agro update"]);
    expect(message.indexOf("agro update --version <target>")).toBeLessThan(message.indexOf("node destroy"));
    expect(message).not.toContain("node recreate <name>");
    expect(message).not.toMatch(/agro (sandbox|stop)\b/);
    expect(message).not.toContain("agro vendor");
  });

  it("routes a non-image installation to the payload vendoring verb", () => {
    const message = diagnose("/usr/lib/node_modules/@mifune/agro/dist/agro.js", makeRepo());

    expect(message).toContain("`agro vendor`");
    expect(message).not.toContain("hands create");
  });

  it("keeps the incomplete-payload diagnosis when neither control dir is present", () => {
    const message = diagnose("/usr/lib/node_modules/@mifune/agro/dist/agro.js", bareRoot());

    expect(message).toContain("incomplete");
  });
});

describe("mifunetu node detection", () => {
  const files = (...paths: string[]) => (p: string): boolean => paths.includes(p);
  const node = files(MIFUNETU_CONTRACT_FILE, DOCKERENV_FILE);

  it("names /etc/mifunetu-contract as the node marker", () => {
    expect(MIFUNETU_CONTRACT_FILE).toBe("/etc/mifunetu-contract");
  });

  it("detects a mifunetu node from the contract file", () => {
    expect(runningInsideSandbox({ SANDBOX_NAME: "alpha" }, node)).toBe(true);
    expect(runningInsideSandbox({}, files(MIFUNETU_CONTRACT_FILE))).toBe(true);
  });

  it("prints no missing-marker warning on a mifunetu node", () => {
    expect(sandboxFallbackWarning({ SANDBOX_NAME: "alpha" }, node)).toBeUndefined();
  });

  it("still warns on a container with neither marker", () => {
    expect(sandboxFallbackWarning({ SANDBOX_NAME: "alpha" }, files(DOCKERENV_FILE))).toContain(SANDBOX_MARKER_FILE);
  });
});
