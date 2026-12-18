import { afterEach, describe, expect, it, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HAND_LOGIN_SHELL, runDestroyCommand, runShellCommand, type LifecycleIO, type LifecycleRunner, type RunResult } from "../lifecycle.js";
import { sshOptions, type HandSource } from "../hands.js";
import { agroConfigPath } from "../../lib/agro-config.js";
import type { Hand } from "../../lib/hands/provider.js";
import type { BrainNode, DockerHandProvider } from "../../lib/hands/docker-provider.js";
import type { HandProviderId } from "../../lib/host-config.js";

const cleanups: string[] = [];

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

describe("agro node destroy <name> across sandboxes and hands", () => {
  it("destroys a registry sandbox under --keep-volume when no hand has the name", async () => {
    registry("box");
    const { calls, run } = recorder();
    const handSources = vi.fn(() => [source("console", [hand("other")]), source("docker", [])]);
    const destroyHand = vi.fn(async () => 0);

    expect(
      await runDestroyCommand({ bin: "agro", name: "box", yes: true, keepVolume: true, run, handSources, destroyHand }, capture().io),
    ).toBe(0);
    expect(destroyHand).not.toHaveBeenCalled();
    expect(calls).toHaveLength(1);
    expect(calls[0].args.slice(-1)).toEqual(["down"]);
  });

  it("destroys the one docker hand with that name through the hand destroy", async () => {
    registry("box");
    const { calls, run } = recorder();
    const destroyHand = vi.fn(async () => 0);
    const sources = [source("console", []), source("docker", [hand("h1")])];

    expect(
      await runDestroyCommand(
        { bin: "agro", name: "h1", yes: true, run, handSources: () => sources, dockerHands: docker().provider, destroyHand },
        capture().io,
      ),
    ).toBe(0);
    expect(destroyHand).toHaveBeenCalledWith("docker", "h1", true);
    expect(calls).toEqual([]);
  });

  it("refuses --keep-volume for a hand with an agro node destroy error", async () => {
    registry();
    const destroyHand = vi.fn(async () => 0);
    const out = capture();

    expect(
      await runDestroyCommand(
        {
          bin: "agro",
          name: "h1",
          keepVolume: true,
          handSources: () => [source("exedev", [hand("h1")])],
          dockerHands: docker().provider,
          destroyHand,
        },
        out.io,
      ),
    ).toBe(1);
    expect(out.err()).toContain("agro node destroy: --keep-volume");
    expect(destroyHand).not.toHaveBeenCalled();
  });

  it("refuses a name that matches hands of two providers and names the --provider route of each", async () => {
    registry();
    const destroyHand = vi.fn(async () => 0);
    const out = capture();
    const sources = [source("console", [hand("twin")]), source("docker", [hand("twin")])];

    expect(
      await runDestroyCommand(
        { bin: "agro", name: "twin", yes: true, handSources: () => sources, dockerHands: docker().provider, destroyHand },
        out.io,
      ),
    ).toBe(1);
    expect(out.err()).toContain("ambiguous");
    expect(out.err()).toContain("agro node destroy twin --provider console");
    expect(out.err()).toContain("agro node destroy twin --provider docker");
    expect(destroyHand).not.toHaveBeenCalled();
  });

  it("settles a docker brain before the hand listing and asks for its typed name", async () => {
    registry();
    const node = docker(BRAIN);
    const handSources = vi.fn(() => [source("console", [hand("brain")]), source("docker", [hand("brain")])]);
    const destroyHand = vi.fn(async () => 0);
    const out = capture(["brain"]);

    expect(await runDestroyCommand({ bin: "agro", name: "brain", handSources, dockerHands: node.provider, destroyHand }, out.io)).toBe(0);
    expect(handSources).not.toHaveBeenCalled();
    expect(out.asked).toEqual(["Type the brain name `brain` to destroy it:"]);
    expect(node.destroyBrain).toHaveBeenCalledWith(BRAIN, false);
    expect(destroyHand).not.toHaveBeenCalled();
    expect(out.err()).not.toContain("ambiguous");
  });

  it("skips the brain prompt under --yes", async () => {
    registry();
    const node = docker(BRAIN);
    const out = capture(["unused"]);

    expect(await runDestroyCommand({ bin: "agro", name: "brain", yes: true, dockerHands: node.provider }, out.io)).toBe(0);
    expect(out.asked).toEqual([]);
    expect(node.destroyBrain).toHaveBeenCalledWith(BRAIN, false);
  });

  it("refuses a brain without a terminal and without --yes", async () => {
    registry();
    const node = docker(BRAIN);
    const out = capture();

    expect(await runDestroyCommand({ bin: "agro", name: "brain", dockerHands: node.provider }, out.io)).toBe(1);
    expect(out.err()).toContain("refusing to destroy `brain` without a terminal");
    expect(node.destroyBrain).not.toHaveBeenCalled();
  });

  it("refuses a name that matches a registered sandbox and a hand and names a working route for each", async () => {
    registry("box");
    const { calls, run } = recorder();
    const destroyHand = vi.fn(async () => 0);
    const out = capture();

    expect(
      await runDestroyCommand(
        { bin: "agro", name: "box", yes: true, run, handSources: () => [source("exedev", [hand("box")])], destroyHand },
        out.io,
      ),
    ).toBe(1);
    expect(out.err()).toContain("`box` is ambiguous: it names a registered sandbox and a hand on exedev");
    expect(out.err()).toContain("agro node destroy box --provider exedev");
    expect(out.err()).toContain("registered sandbox");
    expect(destroyHand).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it("exits 1 with the listing error when a provider listing fails and no hand matches", async () => {
    registry("alpha");
    const destroyHand = vi.fn(async () => 0);
    const out = capture();
    const sources = [source("console", "no console token"), source("docker", [])];

    expect(
      await runDestroyCommand(
        { bin: "agro", name: "nope", yes: true, handSources: () => sources, dockerHands: docker().provider, destroyHand },
        out.io,
      ),
    ).toBe(1);
    expect(out.err()).toContain("console: no console token");
    expect(out.err()).not.toContain("no sandbox named");
    expect(destroyHand).not.toHaveBeenCalled();
  });

  it("still destroys a registered sandbox when a provider listing fails and no hand matches", async () => {
    registry("box");
    const { calls, run } = recorder();
    const sources = [source("console", "no console token"), source("docker", [])];

    expect(await runDestroyCommand({ bin: "agro", name: "box", yes: true, run, handSources: () => sources }, capture().io)).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0].args.slice(-2)).toEqual(["down", "-v"]);
  });

  it("keeps the registry error when every provider answers and no sandbox or hand matches", async () => {
    registry("alpha");
    const destroyHand = vi.fn(async () => 0);

    await expect(
      runDestroyCommand(
        { bin: "agro", name: "nope", yes: true, handSources: () => [source("docker", [])], dockerHands: docker().provider, destroyHand },
        capture().io,
      ),
    ).rejects.toThrow("no sandbox named `nope`");
    expect(destroyHand).not.toHaveBeenCalled();
  });
});
