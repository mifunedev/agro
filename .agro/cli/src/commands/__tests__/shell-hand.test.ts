import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HAND_LOGIN_SHELL, runDestroyCommand, runShellCommand, type LifecycleIO, type LifecycleRunner, type RunResult } from "../lifecycle.js";
import { runHands, sshOptions, type HandSource } from "../hands.js";
import { agroConfigPath } from "../../lib/agro-config.js";
import type { Hand } from "../../lib/hands/provider.js";
import { INSPECT_FORMAT, type BrainNode, type DockerHandProvider } from "../../lib/hands/docker-provider.js";
import type { HandProviderId } from "../../lib/host-config.js";

vi.mock("../hands.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../hands.js")>();
  return { ...actual, runHands: vi.fn(actual.runHands) };
});

const cleanups: string[] = [];

beforeEach(() => {
  vi.mocked(runHands).mockClear();
});

afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

function registry(...names: string[]): void {
  const home = mkdtempSync(join(tmpdir(), "agro-shell-hand-"));
  cleanups.push(home);
  vi.stubEnv("AGRO_HOME", home);
  vi.stubEnv("SANDBOX_NAME", "");
  vi.stubEnv("AGRO_EXECUTION_TARGET", "docker-compose");
  for (const name of names) {
    const root = join(home, "sandboxes", name);
    mkdirSync(join(root, ".agro", "scripts"), { recursive: true });
    writeFileSync(join(root, ".agro", "scripts", "docker-compose.sh"), "#!/usr/bin/env bash\n");
    writeFileSync(agroConfigPath(root),`${JSON.stringify({ version: 1, name })}\n`);
  }
}

function hand(name: string, sshDest: string | null = `sandbox@${name}.example.test`): Hand {
  return {
    id: `id-${name}`,
    label: name,
    index: null,
    alias: name,
    name,
    profile: "sandbox",
    status: sshDest === null ? "stopped" : "running",
    spec: null,
    sshHost: sshDest === null ? null : sshDest.slice("sandbox@".length),
    sshDest,
    sshPort: 2222,
    hostKeyAlias: `${name}.alias`,
    remoteName: null,
  };
}

function source(provider: HandProviderId, hands: Hand[] | string): HandSource {
  return {
    provider,
    preflight: async () => ({ ok: true, value: undefined }),
    list: async () => (typeof hands === "string" ? { ok: false, error: hands } : { ok: true, value: hands }),
  };
}

function recorder(result: RunResult = { status: 0 }): { calls: Array<{ cmd: string; args: string[]; stdio: string }>; run: LifecycleRunner } {
  const calls: Array<{ cmd: string; args: string[]; stdio: string }> = [];
  return {
    calls,
    run: (cmd, args, opts) => {
      calls.push({ cmd, args: [...args], stdio: opts.stdio });
      return result;
    },
  };
}

function stubDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "agro-shell-stub-"));
  cleanups.push(dir);
  return dir;
}

function stub(path: string, marker: string, status: number): void {
  writeFileSync(path, `#!/bin/sh\necho "${marker} $*"\nexit ${status}\n`);
  chmodSync(path, 0o755);
}

function loginShell(env: Record<string, string>): { status: number | null; stdout: string; stderr: string } {
  const r = spawnSync("/bin/sh", ["-c", HAND_LOGIN_SHELL], { env, encoding: "utf8" });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

function io():{ err: () => string; io: LifecycleIO } {
  const err: string[] = [];
  return { err: () => err.join(""), io: { stdout: () => {}, stderr: (s) => err.push(s) } };
}

describe("agro shell <name> across sandboxes and hands", () => {
  it("execs into a sandbox that matches no hand with the unchanged docker argv", async () => {
    registry("box");
    const { calls, run } = recorder();
    const sources = [source("console", [hand("other")]), source("docker", [])];

    expect(await runShellCommand({ bin: "agro", name: "box", run, handSources: () => sources }, io().io)).toBe(0);
    expect(calls).toEqual([{ cmd: "docker", args: ["exec", "-it", "-u", "sandbox", "box", "zsh"], stdio: "inherit" }]);
  });

  it("runs ssh -t to the sshDest of the one matching hand as sandbox with a login zsh", async () => {
    registry("box");
    const { calls, run } = recorder({ status: 7 });
    const vfy = hand("vfy", "sandbox@127.0.0.1");

    expect(
      await runShellCommand({ bin: "agro", name: "vfy", run, handSources: () => [source("console", []), source("docker", [vfy])] }, io().io),
    ).toBe(7);
    expect(calls).toEqual([
      { cmd: "ssh", args: ["-t", ...sshOptions(vfy), "--", "sandbox@127.0.0.1", HAND_LOGIN_SHELL], stdio: "inherit" },
    ]);
  });

  it("runs the stub zsh with -l when zsh is on PATH", () => {
    const bin = stubDir();
    stub(join(bin, "zsh"), "stub-zsh", 0);

    const r = loginShell({ PATH: bin });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe("stub-zsh -l\n");
  });

  it("falls back to SHELL with -l and its exit status when zsh is not on PATH", () => {
    const bin = stubDir();
    const shell = join(stubDir(), "login-shell");
    stub(shell, "stub-login-shell", 7);

    const r = loginShell({ PATH: bin, SHELL: shell });
    expect(r.stdout).toBe("stub-login-shell -l\n");
    expect(r.status).toBe(7);
    expect(r.stderr).not.toContain("command not found");
  });

  it("refuses a name that matches a sandbox and a hand as ambiguous", async () => {
    registry("box");
    const { calls, run } = recorder();
    const out = io();

    expect(await runShellCommand({ bin: "agro", name: "box", run, handSources: () => [source("docker", [hand("box")])] }, out.io)).toBe(1);
    expect(out.err()).toContain("ambiguous");
    expect(out.err()).toContain("docker");
    expect(calls).toEqual([]);
  });

  it("refuses a name that matches hands of two providers and names each provider", async () => {
    registry();
    const { calls, run } = recorder();
    const out = io();
    const sources = [source("console", [hand("twin")]), source("exedev", []), source("docker", [hand("twin")])];

    expect(await runShellCommand({ bin: "agro", name: "twin", run, handSources: () => sources }, out.io)).toBe(1);
    expect(out.err()).toContain("ambiguous");
    expect(out.err()).toContain("console");
    expect(out.err()).toContain("docker");
    expect(calls).toEqual([]);
  });

  it("lists the registered sandboxes and the hand names when nothing matches", async () => {
    registry("alpha", "beta");
    const { calls, run } = recorder();
    const out = io();
    const sources = [source("console", [hand("h1")]), source("docker", [hand("h2")])];

    expect(await runShellCommand({ bin: "agro", name: "nope", run, handSources: () => sources }, out.io)).toBe(1);
    for (const name of ["nope", "alpha", "beta", "h1", "h2"]) expect(out.err()).toContain(name);
    expect(calls).toEqual([]);
  });

  it("skips a failed provider, keeps looking up, and still finds the hand", async () => {
    registry();
    const { calls, run } = recorder();
    const out = io();
    const sources = [source("console", "no console token"), source("docker", [hand("vfy")])];

    expect(await runShellCommand({ bin: "agro", name: "vfy", run, handSources: () => sources }, out.io)).toBe(0);
    expect(out.err()).toContain("skipped console: no console token\n");
    expect(calls.map((call) => call.cmd)).toEqual(["ssh"]);
  });

  it("names the failed provider in the no-match error", async () => {
    registry("alpha");
    const { run } = recorder();
    const out = io();
    const sources = [source("console", []), source("exedev", "exe.dev unreachable"), source("docker", [])];

    expect(await runShellCommand({ bin: "agro", name: "nope", run, handSources: () => sources }, out.io)).toBe(1);
    const lines = out.err().split("\n");
    expect(lines[0]).toBe("skipped exedev: exe.dev unreachable");
    expect(lines.slice(1).join("\n")).toContain("exedev");
  });

  it("refuses a hand without an ssh destination and names agro node resume", async () => {
    registry();
    const { calls, run } = recorder();
    const out = io();

    expect(await runShellCommand({ bin: "agro", name: "zz", run, handSources: () => [source("docker", [hand("zz", null)])] }, out.io)).toBe(1);
    expect(out.err()).toContain("agro node resume zz");
    expect(calls).toEqual([]);
  });

  it("restricts the lookup to the --provider hand source", async () => {
    registry();
    const { calls, run } = recorder();
    const out = io();
    const sources = [source("console", [hand("twin")]), source("exedev", "exe.dev unreachable"), source("docker", [hand("twin", "sandbox@10.0.0.9")])];

    expect(await runShellCommand({ bin: "agro", name: "twin", provider: "docker", run, handSources: () => sources }, out.io)).toBe(0);
    expect(out.err()).toBe("");
    expect(calls.map((call) => call.args.slice(-2))).toEqual([["sandbox@10.0.0.9", HAND_LOGIN_SHELL]]);
  });

  it("skips a registered sandbox of the same name under --provider", async () => {
    registry("box");
    const { calls, run } = recorder();

    expect(await runShellCommand({ bin: "agro", name: "box", provider: "docker", run, handSources: () => [source("docker", [hand("box")])] }, io().io)).toBe(0);
    expect(calls.map((call) => call.cmd)).toEqual(["ssh"]);
  });

  it("gives the hand sources operator authority under --operator", async () => {
    registry();
    const { run } = recorder();
    const handSources = vi.fn((_operator: boolean) => [source("console", [hand("op")])]);

    expect(await runShellCommand({ bin: "agro", name: "op", operator: true, run, handSources }, io().io)).toBe(0);
    expect(handSources).toHaveBeenCalledWith(true);
  });

  it("looks up without operator authority by default", async () => {
    registry();
    const { run } = recorder();
    const handSources = vi.fn((_operator: boolean) => [source("console", [hand("op")])]);

    expect(await runShellCommand({ bin: "agro", name: "op", run, handSources }, io().io)).toBe(0);
    expect(handSources).toHaveBeenCalledWith(false);
  });

  it.each([
    [{ provider: "nimbus" }, "agro node shell: --provider must be one of"],
    [{ provider: "docker", operator: true }, "agro node shell: --operator applies only to console hands"],
    [{ provider: "docker", name: undefined }, "agro node shell: --provider applies to a hand"],
    [{ operator: true, name: undefined }, "agro node shell: --operator applies to a hand"],
  ])("refuses %j with a message that names the flag", async (flags, message) => {
    registry("solo");
    const { calls, run } = recorder();
    const handSources = vi.fn(() => [] as HandSource[]);
    const out = io();

    expect(await runShellCommand({ bin: "agro", name: "box", run, handSources, ...flags }, out.io)).toBe(1);
    expect(out.err()).toContain(message);
    expect(handSources).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it("keeps the sandbox-only path without a name and without a hand lookup", async () => {
    registry("solo");
    const { calls, run } = recorder();
    const handSources = vi.fn(() => [] as HandSource[]);

    expect(await runShellCommand({ bin: "agro", run, handSources }, io().io)).toBe(0);
    expect(handSources).not.toHaveBeenCalled();
    expect(calls).toEqual([{ cmd: "docker", args: ["exec", "-it", "-u", "sandbox", "solo", "zsh"], stdio: "inherit" }]);
  });
});

function docker(brain?: BrainNode): { provider: () => DockerHandProvider; destroyBrain: ReturnType<typeof vi.fn> } {
  const destroyBrain = vi.fn(async () => ({ ok: true as const, value: undefined }));
  const provider = {
    brain: async (ref: string) => ({ ok: true as const, value: brain !== undefined && brain.name === ref ? brain : undefined }),
    destroyBrain,
  } as unknown as DockerHandProvider;
  return { provider: () => provider, destroyBrain };
}

function capture(answers?: string[]): { out: () => string; err: () => string; asked: string[]; io: LifecycleIO } {
  const out: string[] = [];
  const err: string[] = [];
  const asked: string[] = [];
  const io: LifecycleIO = { stdout: (s) => out.push(s), stderr: (s) => err.push(s) };
  if (answers !== undefined) {
    const queue = [...answers];
    io.ask = async (q) => {
      asked.push(q);
      return queue.shift() ?? "";
    };
  }
  return { out: () => out.join(""), err: () => err.join(""), asked, io };
}

const BRAIN: BrainNode = { name: "brain", id: "b1", container: "agro-hand-brain", volume: "agro-hand-brain" };

function dockerHost(script: Record<string, RunResult>): { run: LifecycleRunner; calls: string[] } {
  const calls: string[] = [];
  const run: LifecycleRunner = (cmd, args) => {
    const line = [cmd, ...args].join(" ");
    calls.push(line);
    return script[line] ?? { status: 1, stdout: "", stderr: `unscripted: ${line}\n` };
  };
  return { run, calls };
}

function dockerKey(...args: string[]): string {
  return ["docker", ...args].join(" ");
}

function insideSandbox(): void {
  vi.stubEnv("AGRO_EXECUTION_TARGET", "local");
}

function defaultProvider(provider: HandProviderId): void {
  writeFileSync(join(process.env.AGRO_HOME!, "config.json"), `${JSON.stringify({ hands: { provider } })}\n`);
}

describe("agro node destroy <name> without a cross-provider lookup", () => {
  it("destroys a registered sandbox without a hand or brain lookup even when a hand has the same name", async () => {
    registry("box");
    const { calls, run } = recorder();
    const dockerHands = vi.fn(docker().provider);

    expect(await runDestroyCommand({ bin: "agro", name: "box", yes: true, keepVolume: true, run, dockerHands }, capture().io)).toBe(0);
    expect(dockerHands).not.toHaveBeenCalled();
    expect(vi.mocked(runHands)).not.toHaveBeenCalled();
    expect(calls).toHaveLength(1);
    expect(calls[0].args.slice(-1)).toEqual(["down"]);
  });

  it("removes the leftover volume of a docker hand without a container through the hand destroy", async () => {
    registry();
    const home = process.env.AGRO_HOME!;
    writeFileSync(join(home, "config.json"), `${JSON.stringify({ hands: { provider: "docker" } })}\n`);
    const volume = "agro-hand-alpha";
    const host = dockerHost({
      [dockerKey("version", "--format", "{{.Server.Version}}")]: { status: 0, stdout: "27.0.0\n", stderr: "" },
      [dockerKey("context", "inspect", "--format", "{{.Endpoints.docker.Host}}")]: { status: 0, stdout: "", stderr: "" },
      [dockerKey("container", "inspect", "--format", INSPECT_FORMAT, volume)]: {
        status: 1,
        stdout: "",
        stderr: `Error: No such container: ${volume}\n`,
      },
      [dockerKey("volume", "inspect", "--format", '{{index .Labels "agro.hand"}}\t{{index .Labels "agro.hand.name"}}', volume)]: {
        status: 0,
        stdout: "1\talpha\n",
        stderr: "",
      },
      [dockerKey("volume", "inspect", "--format", "{{.CreatedAt}}", volume)]: { status: 0, stdout: "2020-01-01T00:00:00Z\n", stderr: "" },
      [dockerKey("ps", "-a", "-q", "--filter", `volume=${volume}`)]: { status: 0, stdout: "", stderr: "" },
      [dockerKey("image", "ls", "--format", "{{.Tag}}", volume)]: { status: 0, stdout: "", stderr: "" },
      [dockerKey("volume", "rm", volume)]: { status: 0, stdout: "", stderr: "" },
    });
    const out = capture();

    expect(
      await runDestroyCommand(
        {
          bin: "agro",
          name: "alpha",
          yes: true,
          handsDeps: { run: host.run, env: { AGRO_HOME: home, PATH: "/usr/bin" }, homeDir: () => home, userHome: () => home, exists: () => false },
        },
        out.io,
      ),
    ).toBe(0);
    expect(vi.mocked(runHands).mock.calls[0][0]).toEqual(["destroy", "alpha", "--yes"]);
    expect(host.calls).toContain(dockerKey("volume", "rm", volume));
    expect(out.out()).toContain("destroyed alpha");
  });

  it("passes a console hand id to the hand destroy unchanged", async () => {
    registry();
    vi.mocked(runHands).mockResolvedValueOnce(0);

    expect(
      await runDestroyCommand({ bin: "agro", name: "4", yes: true, provider: "console", dockerHands: docker().provider }, capture().io),
    ).toBe(0);
    expect(vi.mocked(runHands).mock.calls[0][0]).toEqual(["destroy", "4", "--provider", "console", "--yes"]);
  });

  it.each([
    [{ provider: "console" }, ["destroy", "acme", "--provider", "console", "--yes"]],
    [{ operator: true }, ["destroy", "acme", "--operator", "--yes"]],
  ])("sends a registered name with %j straight to the hand destroy", async (flags, expected) => {
    registry("acme");
    const { calls, run } = recorder();
    const dockerHands = vi.fn(docker(BRAIN).provider);
    vi.mocked(runHands).mockResolvedValueOnce(0);

    expect(await runDestroyCommand({ bin: "agro", name: "acme", yes: true, run, dockerHands, ...flags }, capture().io)).toBe(0);
    expect(vi.mocked(runHands).mock.calls[0][0]).toEqual(expected);
    expect(dockerHands).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it("fails closed when the brain check fails under the docker default provider", async () => {
    registry();
    defaultProvider("docker");
    const failing = { brain: async () => ({ ok: false as const, error: "docker is not reachable: no daemon" }) } as unknown as DockerHandProvider;
    const out = capture();

    expect(await runDestroyCommand({ bin: "agro", name: "h1", yes: true, dockerHands: () => failing }, out.io)).toBe(1);
    expect(out.err()).toBe("agro node destroy: docker is not reachable: no daemon\n");
    expect(vi.mocked(runHands)).not.toHaveBeenCalled();
  });

  it.each<[string, HandProviderId | undefined]>([
    ["the console default provider", "console"],
    ["the exedev default provider", "exedev"],
    ["no configured provider", undefined],
  ])("skips the brain check with Docker unreachable under %s and destroys the hand", async (_label, provider) => {
    registry();
    if (provider !== undefined) defaultProvider(provider);
    const brain = vi.fn(async () => ({ ok: false as const, error: "docker is not reachable: no daemon" }));
    const dockerHands = vi.fn(() => ({ brain }) as unknown as DockerHandProvider);
    vi.mocked(runHands).mockResolvedValueOnce(0);

    expect(await runDestroyCommand({ bin: "agro", name: "h1", yes: true, dockerHands }, capture().io)).toBe(0);
    expect(brain).not.toHaveBeenCalled();
    expect(dockerHands).not.toHaveBeenCalled();
    expect(vi.mocked(runHands).mock.calls[0][0]).toEqual(["destroy", "h1", "--yes"]);
  });

  it("reports a malformed default provider and stops before the hand destroy", async () => {
    registry();
    writeFileSync(join(process.env.AGRO_HOME!, "config.json"), `${JSON.stringify({ hands: { provider: "nimbus" } })}\n`);
    const dockerHands = vi.fn(docker(BRAIN).provider);
    const out = capture();

    expect(await runDestroyCommand({ bin: "agro", name: "h1", yes: true, dockerHands }, out.io)).toBe(1);
    expect(out.err()).toMatch(/^agro node destroy: /);
    expect(dockerHands).not.toHaveBeenCalled();
    expect(vi.mocked(runHands)).not.toHaveBeenCalled();
  });

  it("refuses --keep-volume on the hand destroy with an agro node destroy error", async () => {
    registry();
    const out = capture();

    expect(await runDestroyCommand({ bin: "agro", name: "h1", keepVolume: true, dockerHands: docker().provider }, out.io)).toBe(1);
    expect(out.err()).toContain("agro node destroy: --keep-volume");
    expect(vi.mocked(runHands)).not.toHaveBeenCalled();
  });

  it("asks for the typed brain name and removes the brain on the right answer", async () => {
    registry();
    defaultProvider("docker");
    const node = docker(BRAIN);
    const out = capture(["brain"]);

    expect(await runDestroyCommand({ bin: "agro", name: "brain", dockerHands: node.provider }, out.io)).toBe(0);
    expect(out.asked).toEqual(["Type the brain name `brain` to destroy it:"]);
    expect(node.destroyBrain).toHaveBeenCalledWith(BRAIN, false);
    expect(vi.mocked(runHands)).not.toHaveBeenCalled();
  });

  it("skips the brain prompt under --yes", async () => {
    registry();
    defaultProvider("docker");
    const node = docker(BRAIN);
    const out = capture(["unused"]);

    expect(await runDestroyCommand({ bin: "agro", name: "brain", yes: true, dockerHands: node.provider }, out.io)).toBe(0);
    expect(out.asked).toEqual([]);
    expect(node.destroyBrain).toHaveBeenCalledWith(BRAIN, false);
  });

  it("refuses a brain without a terminal and without --yes", async () => {
    registry();
    defaultProvider("docker");
    const node = docker(BRAIN);
    const out = capture();

    expect(await runDestroyCommand({ bin: "agro", name: "brain", dockerHands: node.provider }, out.io)).toBe(1);
    expect(out.err()).toContain("refusing to destroy `brain` without a terminal");
    expect(node.destroyBrain).not.toHaveBeenCalled();
  });

  it("skips the brain check for another --provider", async () => {
    registry();
    const dockerHands = vi.fn(docker(BRAIN).provider);
    vi.mocked(runHands).mockResolvedValueOnce(0);

    expect(await runDestroyCommand({ bin: "agro", name: "brain", yes: true, provider: "exedev", dockerHands }, capture().io)).toBe(0);
    expect(dockerHands).not.toHaveBeenCalled();
    expect(vi.mocked(runHands).mock.calls[0][0]).toEqual(["destroy", "brain", "--provider", "exedev", "--yes"]);
  });

  it("refuses a registered sandbox inside a sandbox before any provider call or file generation", async () => {
    registry("box");
    insideSandbox();
    const root = join(process.env.AGRO_HOME!, "sandboxes", "box");
    const before = readdirSync(root).sort();
    const { calls, run } = recorder();
    const dockerHands = vi.fn(docker().provider);
    const out = capture();

    expect(await runDestroyCommand({ bin: "agro", name: "box", yes: true, run, dockerHands }, out.io)).toBe(1);
    expect(out.err()).toContain("agro destroy");
    expect(dockerHands).not.toHaveBeenCalled();
    expect(vi.mocked(runHands)).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
    expect(readdirSync(root).sort()).toEqual(before);
  });

  it("keeps the hand destroy inside a sandbox and skips the host-only brain check", async () => {
    registry();
    insideSandbox();
    const dockerHands = vi.fn(docker(BRAIN).provider);
    vi.mocked(runHands).mockResolvedValueOnce(0);

    expect(await runDestroyCommand({ bin: "agro", name: "h1", yes: true, dockerHands }, capture().io)).toBe(0);
    expect(dockerHands).not.toHaveBeenCalled();
    expect(vi.mocked(runHands).mock.calls[0][0]).toEqual(["destroy", "h1", "--yes"]);
  });
});
