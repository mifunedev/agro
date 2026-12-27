import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  destroyConfirmationPhrase,
  namedVolumes,
  runComposeConfig,
  runDestroyCommand,
  type LifecycleIO,
} from "../commands/lifecycle.js";
import type { LifecycleRunner, RunResult } from "../lib/execution/runner.js";

vi.mock("../cli.js", async (importOriginal) => {
  const original = process.exit;
  process.exit = (() => {}) as never;
  const mod = await importOriginal<typeof import("../cli.js")>();
  await new Promise((r) => setTimeout(r, 0));
  process.exit = original;
  return mod;
});

const { parseComposeArgs, printComposeHelp, printDestroyHelp } =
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

function nodeDestroy(run: LifecycleRunner, io: LifecycleIO, ...flags: string[]): Promise<number> {
  return runDestroyCommand({ bin: "agro", args: [ENTRY_NAME, ...flags], run }, io);
}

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

    expect(await nodeDestroy(run, io)).toBe(1);
    expect(calls).toHaveLength(0);
    expect(err.join("")).toContain("refusing to destroy `acme` without a terminal");
    expect(err.join("")).toContain("--yes");
  });

  it("names the volumes and the auth they hold before it asks", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { run } = makeRunner();
    const { out, asked, io } = makeIo(["acme"]);

    expect(await nodeDestroy(run, io)).toBe(0);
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

    expect(await nodeDestroy(run, io)).toBe(1);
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

      expect(await nodeDestroy(run, io)).toBe(1);
      expect(calls).toHaveLength(0);
      expect(err.join("")).toContain("aborted");
    },
  );

  it("runs `down -v` through the vendored script once the name matches", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { calls, run } = makeRunner();
    const { io } = makeIo(["acme"]);

    expect(await nodeDestroy(run, io)).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0].cmd).toBe("bash");
    expect(calls[0].args[0]).toBe(join(root, ".agro", "scripts", "docker-compose.sh"));
    expect(calls[0].args[1]).toBe("--extra-env-file");
    expect(calls[0].args.slice(3)).toEqual(["down", "-v"]);
  });

  it.each(["--yes", "-y"])("skips the prompt entirely under %s", async (yes) => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { calls, run } = makeRunner();
    const { out, asked, io } = makeIo();

    expect(await nodeDestroy(run, io, yes)).toBe(0);
    expect(asked).toHaveLength(0);
    expect(out.join("")).toBe(`removed the sandbox entry ${root}\n`);
    expect(calls[0].args.slice(3)).toEqual(["down", "-v"]);
  });

  it("runs `down` without -v under --keep-volume, keeps the volumes, and removes the registry entry", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { calls, run } = makeRunner();
    const { out, io } = makeIo();

    expect(await nodeDestroy(run, io, "--keep-volume", "--yes")).toBe(0);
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

    expect(await nodeDestroy(run, io, "--keep-volume")).toBe(0);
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
    expect(await nodeDestroy(run, io, "--yes")).toBe(7);
  });

  it("removes the registry entry once `down -v` succeeds after the typed name", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { run } = makeRunner();
    const { out, asked, io } = makeIo(["acme"]);

    expect(await nodeDestroy(run, io)).toBe(0);
    expect(asked).toEqual(["Type the sandbox name `acme` to destroy it:"]);
    expect(existsSync(root)).toBe(false);
    expect(out.join("")).toContain(`removed the sandbox entry ${root}\n`);
  });

  it("refuses an unknown flag for a registry sandbox and runs nothing", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { calls, run } = makeRunner();
    const { err, io } = makeIo();

    expect(await nodeDestroy(run, io, "--force")).toBe(1);
    expect(calls).toHaveLength(0);
    expect(existsSync(root)).toBe(true);
    expect(err.join("")).toContain('agro node destroy: unexpected argument "--force"');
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
    expect(text.replace(/\s+/g, " ")).toContain(
      "--profile brain --volume <volume>`. <volume> is the kept home volume: <name>_workspace, or agro-hand-<name> for a brain from an older CLI.",
    );
  });

  it("describes only agro node destroy, with --yes and -y, and names no alias", () => {
    const spy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    printDestroyHelp("agro");
    const nodeHelp = spy.mock.calls.map((c) => String(c[0])).join("");

    const flags = (text: string): string => text.slice(text.indexOf("Flags:"));
    expect(nodeHelp).toMatch(/^ {2}agro node destroy <name> \[--keep-volume\] \[--yes\|-y\]/m);
    expect(flags(nodeHelp)).toMatch(/^ {2}--yes, -y {6}Skip the prompt\./m);
    expect(nodeHelp).not.toMatch(/agro (destroy|hands)\b/);
    expect(nodeHelp).not.toContain("for one release");
    expect(nodeHelp).not.toContain("is an alias");
  });
});
