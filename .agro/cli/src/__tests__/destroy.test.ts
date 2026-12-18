import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  destroyConfirmationPhrase,
  namedVolumes,
  runComposeConfig,
  runDestroy,
  type LifecycleIO,
} from "../commands/lifecycle.js";
import type { LifecycleRunner, RunResult } from "../lib/execution/runner.js";
import { createDockerProvider, INSPECT_FORMAT, MOUNTS_FORMAT } from "../lib/hands/docker-provider.js";

vi.mock("../cli.js", async (importOriginal) => {
  const original = process.exit;
  process.exit = (() => {}) as never;
  const mod = await importOriginal<typeof import("../cli.js")>();
  await new Promise((r) => setTimeout(r, 0));
  process.exit = original;
  return mod;
});

const { parseComposeArgs, parseDestroyArgs, printComposeHelp, printDestroyHelp } =
  await import("../cli.js");

const HERE = dirname(fileURLToPath(import.meta.url));

const cleanups: string[] = [];

afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const COMPOSE_YML = `name: \${SANDBOX_NAME:-agro}

services:
  sandbox:
    volumes:
      - claude-auth:/home/sandbox/.claude
      - not-a-top-level-volume:/tmp

volumes:
  claude-auth:
  codex-auth:
  ssh-config:
`;

const ENTRY_NAME = "oh-destroy-box";
const entry = { name: ENTRY_NAME };

function makeRepo(sandboxName?: string): string {
  const home = mkdtempSync(join(tmpdir(), "oh-destroy-"));
  cleanups.push(home);
  vi.stubEnv("AGRO_HOME", home);
  const d = join(home, "sandboxes", ENTRY_NAME);
  mkdirSync(d, { recursive: true });
  mkdirSync(join(d, ".agro", "scripts"), { recursive: true });
  writeFileSync(join(d, ".agro", "scripts", "docker-compose.sh"), "#!/usr/bin/env bash\n");
  mkdirSync(join(d, ".devcontainer"), { recursive: true });
  writeFileSync(join(d, ".devcontainer", "docker-compose.yml"), COMPOSE_YML);
  if (sandboxName !== undefined) {
    writeFileSync(join(d, "agro.json"), `${JSON.stringify({ version: 1, name: sandboxName })}\n`);
  }
  return d;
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
    return result;
  };
  return { calls, run };
}

function makeIo(answers?: string[]): {
  out: string[];
  err: string[];
  asked: string[];
  io: LifecycleIO;
} {
  const out: string[] = [];
  const err: string[] = [];
  const asked: string[] = [];
  const io: LifecycleIO = {
    stdout: (s) => out.push(s),
    stderr: (s) => err.push(s),
  };
  if (answers !== undefined) {
    const queue = [...answers];
    io.ask = async (q: string): Promise<string> => {
      asked.push(q);
      return queue.shift() ?? "";
    };
  }
  return { out, err, asked, io };
}

describe("named volumes — what destroy is about to delete", () => {
  it("enumerates the top-level volumes from the compose file, not the service mounts", () => {
    const root = makeRepo();
    expect(namedVolumes(root)).toEqual(["claude-auth", "codex-auth", "ssh-config"]);
  });

  it("returns nothing rather than throwing when the compose file is absent", () => {
    const d = mkdtempSync(join(tmpdir(), "oh-destroy-bare-"));
    cleanups.push(d);
    expect(namedVolumes(d)).toEqual([]);
  });

  it("reads the real repository's volumes so the prompt cannot drift from compose", () => {
    const root = join(HERE, "..", "..", "..", "..");
    expect(namedVolumes(root)).toContain("workspace");
  });
});

describe("destroy confirmation phrase", () => {
  it("prefers the ambient SANDBOX_NAME, matching what compose interpolates", () => {
    vi.stubEnv("SANDBOX_NAME", "from-env");
    expect(destroyConfirmationPhrase(makeRepo("from-file"))).toBe("from-env");
  });

  it("falls back to agro.json, then to the default", () => {
    vi.stubEnv("SANDBOX_NAME", "");
    expect(destroyConfirmationPhrase(makeRepo("from-file"))).toBe("from-file");
    expect(destroyConfirmationPhrase(makeRepo())).toBe("agro");
  });
});

describe("agro destroy — the confirmation policy", () => {
  it("refuses outright when stdin is not a TTY and --yes is absent", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { calls, run } = makeRunner();
    const { err, io } = makeIo();

    expect(await runDestroy({ bin: "agro", ...entry, run }, io)).toBe(1);
    expect(calls).toHaveLength(0);
    expect(err.join("")).toContain("refusing to destroy `acme` without a terminal");
    expect(err.join("")).toContain("--yes");
  });

  it("names the volumes and the auth they hold before it asks", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { run } = makeRunner();
    const { out, asked, io } = makeIo(["acme"]);

    expect(await runDestroy({ bin: "agro", ...entry, run }, io)).toBe(0);
    const text = out.join("");
    const volumes = namedVolumes(join(HERE, "..", "..", "..", ".."));
    expect(volumes.length).toBeGreaterThan(0);
    for (const volume of volumes) {
      expect(text, volume).toContain(`acme_${volume}`);
    }
    expect(text).toContain("provider authentication");
    expect(asked.join("")).toContain("acme");
  });

  it("aborts and touches nothing on a bare Enter", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { calls, run } = makeRunner();
    const { err, io } = makeIo([""]);

    expect(await runDestroy({ bin: "agro", ...entry, run }, io)).toBe(1);
    expect(calls).toHaveLength(0);
    expect(err.join("")).toContain("aborted — nothing was removed");
  });

  it.each(["ACME", "yes", "y", "agro", "acme acme"])(
    "aborts and touches nothing on the wrong answer %j",
    async (answer) => {
      vi.stubEnv("SANDBOX_NAME", "");
      const root = makeRepo("acme");
      const { calls, run } = makeRunner();
      const { err, io } = makeIo([answer]);

      expect(await runDestroy({ bin: "agro", ...entry, run }, io)).toBe(1);
      expect(calls).toHaveLength(0);
      expect(err.join("")).toContain("aborted");
    },
  );

  it("runs `down -v` through the vendored script once the name matches", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { calls, run } = makeRunner();
    const { io } = makeIo(["acme"]);

    expect(await runDestroy({ bin: "agro", ...entry, run }, io)).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0].cmd).toBe("bash");
    expect(calls[0].args[0]).toBe(join(root, ".agro", "scripts", "docker-compose.sh"));
    expect(calls[0].args[1]).toBe("--extra-env-file");
    expect(calls[0].args.slice(3)).toEqual(["down", "-v"]);
  });

  it("skips the prompt entirely under --yes", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { calls, run } = makeRunner();
    const { out, asked, io } = makeIo();

    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true }, io)).toBe(0);
    expect(asked).toHaveLength(0);
    expect(out.join("")).toBe(`removed the sandbox entry ${root}\n`);
    expect(calls[0].args.slice(3)).toEqual(["down", "-v"]);
  });

  it("runs `down` without -v under --keep-volume, keeps the volumes, and removes the registry entry", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { calls, run } = makeRunner();
    const { out, io } = makeIo();

    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true, keepVolume: true }, io)).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0].args.slice(3)).toEqual(["down"]);
    expect(existsSync(root)).toBe(false);
    expect(out.join("")).toBe(`removed the sandbox entry ${root}\n`);
  });

  it("names the kept volumes before it asks under --keep-volume", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    makeRepo("acme");
    const { calls, run } = makeRunner();
    const { out, io } = makeIo(["acme"]);

    expect(await runDestroy({ bin: "agro", ...entry, run, keepVolume: true }, io)).toBe(0);
    const text = out.join("");
    expect(text).toContain("`docker compose down` removes the containers and keeps");
    expect(text).toContain("acme_workspace");
    expect(text).not.toContain("Sign-in starts over");
    expect(calls[0].args.slice(3)).toEqual(["down"]);
  });

  it("propagates the child's exit code", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { run } = makeRunner({ status: 7 });
    const { io } = makeIo();
    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true }, io)).toBe(7);
  });
});

describe("agro destroy — a mifunetu brain", () => {
  const ID = "a1".repeat(32);
  const MOUNTS = key("container", "inspect", "--format", MOUNTS_FORMAT, ID);
  const HOME = { Type: "volume", Name: "agro-hand-brain", Destination: "/home/sandbox" };
  const SOCKET = { Type: "bind", Source: "/var/run/docker.sock", Destination: "/var/run/docker.sock" };

  function key(...args: string[]): string {
    return ["docker", ...args].join(" ");
  }

  function dockerNode(mounts: object[] = [HOME, SOCKET], present = true) {
    makeRepo("acme");
    const calls: string[] = [];
    const script: Record<string, RunResult> = {
      [key("context", "inspect", "--format", "{{.Endpoints.docker.Host}}")]: { status: 0, stdout: "unix:///var/run/docker.sock\n", stderr: "" },
      [key("container", "inspect", "--format", INSPECT_FORMAT, "agro-hand-brain")]: present
        ? { status: 0, stdout: [ID, "/agro-hand-brain", "running", "ghcr.io/mifunedev/mifunetu:0.50.0", "1", "brain", "n2", "host"].join("\t") + "\n", stderr: "" }
        : { status: 1, stdout: "", stderr: "Error: No such container: agro-hand-brain\n" },
      [MOUNTS]: { status: 0, stdout: `${JSON.stringify(mounts)}\n`, stderr: "" },
      [key("rm", "-f", ID)]: { status: 0, stdout: "", stderr: "" },
      [key("volume", "rm", "agro-hand-brain")]: { status: 0, stdout: "", stderr: "" },
      [key("volume", "rm", "agro-sbx-old_workspace")]: { status: 0, stdout: "", stderr: "" },
    };
    const run: LifecycleRunner = (cmd, args) => {
      const line = [cmd, ...args].join(" ");
      calls.push(line);
      return script[line] ?? { status: 1, stdout: "", stderr: `unscripted: ${line}\n` };
    };
    const provider = createDockerProvider({
      run,
      env: {},
      hostname: () => "host",
      inContainer: () => false,
      version: "0.50.0",
      publicKey: () => undefined,
      makeTempDir: () => "/tmp/unused",
      removeTempDir: () => {},
      randomHex: () => "c0ffee",
      home: () => "/home/operator",
    });
    const removals = () => calls.filter((line) => line.startsWith("docker rm ") || line.startsWith("docker volume rm "));
    return { calls, removals, dockerHands: () => provider };
  }

  it("removes the brain container and its home volume under --yes", async () => {
    const node = dockerNode();
    const { out, io } = makeIo();
    expect(await runDestroy({ bin: "agro", name: "brain", yes: true, dockerHands: node.dockerHands }, io)).toBe(0);
    expect(node.removals()).toEqual([`docker rm -f ${ID}`, "docker volume rm agro-hand-brain"]);
    expect(out.join("")).toBe("destroyed the brain brain: removed the container agro-hand-brain and the volume agro-hand-brain\n");
  });

  it("removes the brain container and keeps its home volume under --keep-volume", async () => {
    const node = dockerNode([SOCKET, { ...HOME, Name: "agro-sbx-old_workspace" }]);
    const { out, io } = makeIo();
    expect(await runDestroy({ bin: "agro", name: "brain", yes: true, keepVolume: true, dockerHands: node.dockerHands }, io)).toBe(0);
    expect(node.removals()).toEqual([`docker rm -f ${ID}`]);
    expect(out.join("")).toBe(
      "destroyed the brain brain: removed the container agro-hand-brain and kept the volume agro-sbx-old_workspace\n",
    );
  });

  it("names the container and the volume, asks for the name, and removes both on the right answer", async () => {
    const node = dockerNode([SOCKET, { ...HOME, Name: "agro-sbx-old_workspace" }]);
    const { out, asked, io } = makeIo(["brain"]);
    expect(await runDestroy({ bin: "agro", name: "brain", dockerHands: node.dockerHands }, io)).toBe(0);
    const text = out.join("");
    expect(text).toContain("agro-hand-brain");
    expect(text).toContain("agro-sbx-old_workspace");
    expect(text).toContain("provider authentication");
    expect(asked).toEqual(["Type the brain name `brain` to destroy it:"]);
    expect(node.removals()).toEqual([`docker rm -f ${ID}`, "docker volume rm agro-sbx-old_workspace"]);
  });

  it.each(["", "BRAIN", "yes"])("aborts and removes nothing on the answer %j", async (answer) => {
    const node = dockerNode();
    const { err, io } = makeIo([answer]);
    expect(await runDestroy({ bin: "agro", name: "brain", dockerHands: node.dockerHands }, io)).toBe(1);
    expect(err.join("")).toContain("aborted — nothing was removed");
    expect(node.removals()).toEqual([]);
  });

  it("refuses without a terminal and without --yes and removes nothing", async () => {
    const node = dockerNode();
    const { err, io } = makeIo();
    expect(await runDestroy({ bin: "agro", name: "brain", dockerHands: node.dockerHands }, io)).toBe(1);
    expect(err.join("")).toContain("refusing to destroy `brain` without a terminal");
    expect(node.removals()).toEqual([]);
  });

  it.each([
    ["a hand without the socket mount", [HOME], true],
    ["no container", [], false],
  ])("keeps the registry error for %s", async (_, mounts, present) => {
    const node = dockerNode(mounts, present);
    const { io } = makeIo();
    await expect(runDestroy({ bin: "agro", name: "brain", yes: true, dockerHands: node.dockerHands }, io)).rejects.toThrow(
      "no sandbox named `brain`",
    );
    expect(node.removals()).toEqual([]);
  });

  it("keeps the registry path for a registered sandbox and asks Docker nothing", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    makeRepo("acme");
    const { calls, run } = makeRunner();
    const dockerHands = vi.fn();
    const { io } = makeIo();
    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true, dockerHands }, io)).toBe(0);
    expect(dockerHands).not.toHaveBeenCalled();
    expect(calls[0].args.slice(3)).toEqual(["down", "-v"]);
  });
});

describe("parseDestroyArgs", () => {
  it("defaults to prompting", () => {
    const parsed = parseDestroyArgs([]);
    expect(parsed).toEqual({ ok: true, args: { help: false, yes: false } });
  });

  it("accepts --yes", () => {
    expect(parseDestroyArgs(["--yes"])).toEqual({
      ok: true,
      args: { help: false, yes: true },
    });
  });

  it("takes one optional positional sandbox name", () => {
    expect(parseDestroyArgs(["acme"])).toEqual({
      ok: true,
      args: { help: false, yes: false, name: "acme" },
    });
    expect(parseDestroyArgs(["acme", "--yes"])).toEqual({
      ok: true,
      args: { help: false, yes: true, name: "acme" },
    });
  });

  it("accepts --keep-volume", () => {
    expect(parseDestroyArgs(["agro-sbx-old", "--keep-volume", "--yes"])).toEqual({
      ok: true,
      args: { help: false, yes: true, keepVolume: true, name: "agro-sbx-old" },
    });
  });

  it.each([["-y"], ["--provider"], ["--operator"], ["--force"], ["-f"]])("rejects the flag %j on agro destroy — only --yes confirms", (token) => {
    const parsed = parseDestroyArgs([token]);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toContain("--yes");
  });

  it("rejects a second positional", () => {
    const parsed = parseDestroyArgs(["a", "b"]);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toContain('unexpected argument "b"');
  });

  it.each([["--help"], ["-h"], ["help"]])("treats %j as help", (token) => {
    expect(parseDestroyArgs([token])).toEqual({ ok: true, args: { help: true, yes: false } });
  });
});

describe("agro compose config", () => {
  it("parses the config subcommand", () => {
    expect(parseComposeArgs(["config"])).toEqual({
      ok: true,
      args: { help: false, subcommand: "config", passthrough: [] },
    });
  });

  it("forwards extra docker compose args after --", () => {
    const parsed = parseComposeArgs(["config", "--", "--services"]);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.args.passthrough).toEqual(["--services"]);
  });

  it("rejects a bare argument rather than guessing", () => {
    const parsed = parseComposeArgs(["config", "--services"]);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toContain("after `--`");
  });

  it("rejects an unknown subcommand and offers help", () => {
    const parsed = parseComposeArgs(["down"]);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.error).toContain('unknown subcommand "down"');
      expect(parsed.showHelp).toBe(true);
    }
  });

  it("shows help with no subcommand", () => {
    const parsed = parseComposeArgs([]);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.args.help).toBe(true);
  });

  it("runs `config` through the vendored script", () => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    expect(runComposeConfig({ bin: "agro", ...entry, run })).toBe(0);
    expect(calls[0].cmd).toBe("bash");
    expect(calls[0].args).toEqual([
      join(root, ".agro", "scripts", "docker-compose.sh"),
      "config",
    ]);
  });

  it("forwards extra args to the script", () => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    runComposeConfig({ bin: "agro", ...entry, run }, ["--services"]);
    expect(calls[0].args.slice(1)).toEqual(["config", "--services"]);
  });
});

describe("`agro config <integration>` is not overloaded", () => {
  it("keeps compose config out of the integration namespace", () => {
    const spy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    printComposeHelp();
    const text = spy.mock.calls.map((c) => String(c[0])).join("");
    expect(text).toContain("agro compose config");
    expect(text).toContain("agro config <integration>");
  });

  it("dispatches compose and config down separate branches in cli.ts", async () => {
    const { readFileSync } = await import("node:fs");
    const cli = readFileSync(join(HERE, "..", "cli.ts"), "utf8");
    expect(cli).toContain('if (first === "compose") {');
    expect(cli).toContain('if (first === "config") {');
    expect(cli).toContain("const INTEGRATIONS: Record<string, Integration> = {");
  });
});

describe("destroy help", () => {
  it("states the confirmation policy and the --yes gate", () => {
    const spy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    printDestroyHelp();
    const text = spy.mock.calls.map((c) => String(c[0])).join("");
    expect(text).toContain("type the sandbox name");
    expect(text).toContain("--yes");
    expect(text).not.toMatch(/\bmake\b/);
    expect(text).toContain("--keep-volume");
    expect(text).toContain("keeps the volumes");
  });

  it("lists -y as a flag only in the agro node destroy help", () => {
    const spy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    printDestroyHelp("agro", "destroy");
    const destroyHelp = spy.mock.calls.map((c) => String(c[0])).join("");
    spy.mockClear();
    printDestroyHelp("agro", "node destroy");
    const nodeHelp = spy.mock.calls.map((c) => String(c[0])).join("");

    const flags = (text: string): string => text.slice(text.indexOf("Flags:"));
    expect(destroyHelp).not.toMatch(/(^|[\s|,])-y\b/m);
    expect(flags(destroyHelp)).toMatch(/^ {2}--yes {10}Skip the prompt\./m);
    expect(flags(nodeHelp)).toMatch(/^ {2}--yes, -y {6}Skip the prompt\./m);
  });
});
