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

function makeRunner(
  result: RunResult = { status: 0 },
  docker: (args: string[]) => RunResult = () => ({ status: 0, stdout: "" }),
): {
  calls: RecordedCall[];
  composeCalls: () => RecordedCall[];
  run: LifecycleRunner;
} {
  const calls: RecordedCall[] = [];
  const run: LifecycleRunner = (cmd, args) => {
    calls.push({ cmd, args: [...args] });
    return cmd === "docker" ? docker(args) : result;
  };
  return { calls, composeCalls: () => calls.filter((call) => call.cmd === "bash"), run };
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
  it("prefers agro.json over an inherited SANDBOX_NAME", () => {
    vi.stubEnv("SANDBOX_NAME", "from-env");
    expect(destroyConfirmationPhrase(makeRepo("from-file"))).toBe("from-file");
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

  it("names the recorded home volume instead of the project-derived name", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    vi.stubEnv("AGRO_HOME_VOLUME", "");
    const root = makeRepo("acme");
    writeFileSync(
      join(root, "agro.json"),
      `${JSON.stringify({ version: 1, name: "acme", nodeId: "0a1b2c3d4e5f", storage: { homeVolume: "agro-home-0a1b2c3d4e5f" } })}\n`,
    );
    const { run } = makeRunner();
    const { out, io } = makeIo(["acme"]);

    expect(await runDestroy({ bin: "agro", ...entry, run }, io)).toBe(0);
    const text = out.join("");
    expect(text).toContain("agro-home-0a1b2c3d4e5f");
    expect(text).not.toContain("acme_workspace");
  });

  it("aborts and touches nothing on a bare Enter", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { composeCalls, run } = makeRunner();
    const { err, io } = makeIo([""]);

    expect(await runDestroy({ bin: "agro", ...entry, run }, io)).toBe(1);
    expect(composeCalls()).toHaveLength(0);
    expect(err.join("")).toContain("aborted — nothing was removed");
  });

  it.each(["ACME", "yes", "y", "agro", "acme acme"])(
    "aborts and touches nothing on the wrong answer %j",
    async (answer) => {
      vi.stubEnv("SANDBOX_NAME", "");
      const root = makeRepo("acme");
      const { composeCalls, run } = makeRunner();
      const { err, io } = makeIo([answer]);

      expect(await runDestroy({ bin: "agro", ...entry, run }, io)).toBe(1);
      expect(composeCalls()).toHaveLength(0);
      expect(err.join("")).toContain("aborted");
    },
  );

  it("runs `down -v` through the vendored script once the name matches", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { composeCalls, run } = makeRunner();
    const { io } = makeIo(["acme"]);

    expect(await runDestroy({ bin: "agro", ...entry, run }, io)).toBe(0);
    expect(composeCalls()).toHaveLength(1);
    expect(composeCalls()[0].cmd).toBe("bash");
    expect(composeCalls()[0].args[0]).toBe(join(root, ".agro", "scripts", "docker-compose.sh"));
    expect(composeCalls()[0].args[1]).toBe("--extra-env-file");
    expect(composeCalls()[0].args.slice(3)).toEqual(["down", "-v"]);
  });

  it("skips the prompt entirely under --yes", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { composeCalls, run } = makeRunner();
    const { out, asked, io } = makeIo();

    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true }, io)).toBe(0);
    expect(asked).toHaveLength(0);
    expect(out.join("")).toBe(`removed the sandbox entry ${root}\n`);
    expect(composeCalls()[0].args.slice(3)).toEqual(["down", "-v"]);
  });

  it("propagates the child's exit code", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    const { run } = makeRunner({ status: 7 });
    const { io } = makeIo();
    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true }, io)).toBe(7);
  });
});

describe("agro destroy — attached hands", () => {
  const NODE_ID = "0a1b2c3d4e5f";
  const HAND_FILTERS = ["--filter", "label=agro.hand=1", "--filter", `label=agro.brain=${NODE_ID}`];

  function makeBrain(): string {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("acme");
    writeFileSync(join(root, "agro.json"), `${JSON.stringify({ version: 1, name: "acme", nodeId: NODE_ID })}\n`);
    return root;
  }

  function fakeDocker(overrides: Partial<Record<string, RunResult>> = {}): (args: string[]) => RunResult {
    const replies: Record<string, RunResult> = {
      ps: { status: 0, stdout: "c1\tbuilder\nc2\treviewer\n" },
      "image ls": {
        status: 0,
        stdout: "agro-hand-builder:fork-x1\nagro-hand-builder:latest\nagro-hand-reviewer:fork-x1\nagro-sbx-acme:fork-x1\n",
      },
      "volume ls": { status: 0, stdout: "agro-hand-builder\nagro-hand-reviewer\n" },
      ...overrides,
    };
    return (args) => {
      const key = args[0] === "image" || args[0] === "volume" ? `${args[0]} ${args[1]}` : args[0];
      return replies[key] ?? { status: 0, stdout: "" };
    };
  }

  it("names the attached hands and exits 1 before any prompt or compose run", async () => {
    makeBrain();
    const { calls, composeCalls, run } = makeRunner({ status: 0 }, fakeDocker());
    const { err, asked, io } = makeIo(["acme"]);

    expect(await runDestroy({ bin: "agro", ...entry, run }, io)).toBe(1);
    expect(asked).toHaveLength(0);
    expect(composeCalls()).toHaveLength(0);
    expect(calls).toHaveLength(1);
    expect(calls[0].args.slice(0, 6)).toEqual(["ps", "-a", ...HAND_FILTERS]);
    const text = err.join("");
    expect(text).toContain("builder");
    expect(text).toContain("reviewer");
    expect(text).toContain(`agro-net-${NODE_ID}`);
    expect(text).toContain("--with-hands");
  });

  it("refuses a brain without a terminal before any docker call", async () => {
    makeBrain();
    const { calls, run } = makeRunner({ status: 0 }, fakeDocker());
    const { err, io } = makeIo();

    expect(await runDestroy({ bin: "agro", ...entry, run, withHands: true }, io)).toBe(1);
    expect(calls).toHaveLength(0);
    expect(err.join("")).toContain("refusing to destroy `acme` without a terminal");
  });

  it("refuses under --yes too while hands are attached", async () => {
    makeBrain();
    const { composeCalls, run } = makeRunner({ status: 0 }, fakeDocker());
    const { io } = makeIo();
    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true }, io)).toBe(1);
    expect(composeCalls()).toHaveLength(0);
  });

  it("exits 1 with the docker error rather than proceeding blind", async () => {
    makeBrain();
    const { composeCalls, run } = makeRunner(
      { status: 0 },
      fakeDocker({ ps: { status: 1, stderr: "Cannot connect to the Docker daemon" } }),
    );
    const { err, io } = makeIo();
    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true }, io)).toBe(1);
    expect(composeCalls()).toHaveLength(0);
    expect(err.join("")).toContain("Cannot connect to the Docker daemon");
  });

  it("removes each hand with its fork images and volumes, then runs `down -v`", async () => {
    const root = makeBrain();
    const { calls, run } = makeRunner({ status: 0 }, fakeDocker());
    const { io } = makeIo();

    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true, withHands: true }, io)).toBe(0);
    expect(calls.map((call) => [call.cmd, ...call.args.slice(0, 2)])).toEqual([
      ["docker", "ps", "-a"],
      ["docker", "rm", "-f"],
      ["docker", "rm", "-f"],
      ["docker", "image", "ls"],
      ["docker", "image", "rm"],
      ["docker", "image", "rm"],
      ["docker", "volume", "ls"],
      ["docker", "volume", "rm"],
      ["docker", "volume", "rm"],
      ["bash", join(root, ".agro", "scripts", "docker-compose.sh"), "--extra-env-file"],
      ["docker", "volume", "ls"],
      ["docker", "network", "ls"],
    ]);
    expect(calls[1].args).toEqual(["rm", "-f", "c1"]);
    expect(calls[2].args).toEqual(["rm", "-f", "c2"]);
    expect(calls[3].args).toEqual(["image", "ls", "--filter", `label=agro.brain=${NODE_ID}`, "--format", "{{.Repository}}:{{.Tag}}"]);
    expect(calls[4].args).toEqual(["image", "rm", "agro-hand-builder:fork-x1"]);
    expect(calls[5].args).toEqual(["image", "rm", "agro-hand-reviewer:fork-x1"]);
    expect(calls[6].args).toEqual(["volume", "ls", "-q", ...HAND_FILTERS]);
    expect(calls[7].args).toEqual(["volume", "rm", "agro-hand-builder"]);
    expect(calls[9].args.slice(3)).toEqual(["down", "-v"]);
    expect(existsSync(root)).toBe(false);
  });

  it("sweeps this brain's leftover hand volumes and fork images under --with-hands with no hand container", async () => {
    makeBrain();
    const { calls, run } = makeRunner({ status: 0 }, fakeDocker({ ps: { status: 0, stdout: "" } }));
    const { io } = makeIo();

    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true, withHands: true }, io)).toBe(0);
    expect(calls.map((call) => call.cmd)).toEqual([
      "docker", "docker", "docker", "docker", "docker", "docker", "docker", "bash", "docker", "docker",
    ]);
    expect(calls[0].args.slice(0, 6)).toEqual(["ps", "-a", ...HAND_FILTERS]);
    expect(calls[1].args).toEqual(["image", "ls", "--filter", `label=agro.brain=${NODE_ID}`, "--format", "{{.Repository}}:{{.Tag}}"]);
    expect(calls[2].args).toEqual(["image", "rm", "agro-hand-builder:fork-x1"]);
    expect(calls[3].args).toEqual(["image", "rm", "agro-hand-reviewer:fork-x1"]);
    expect(calls[4].args).toEqual(["volume", "ls", "-q", ...HAND_FILTERS]);
    expect(calls[5].args).toEqual(["volume", "rm", "agro-hand-builder"]);
    expect(calls[6].args).toEqual(["volume", "rm", "agro-hand-reviewer"]);
    expect(calls[7].args.slice(3)).toEqual(["down", "-v"]);
    expect(calls[8].args).toEqual(["volume", "ls", "--filter", "name=^acme_workspace$", "--format", "{{.Name}}"]);
    expect(calls[9].args).toEqual(["network", "ls", "--filter", `name=^agro-net-${NODE_ID}$`, "--format", "{{.Name}}"]);
  });

  it("issues no sweep without --with-hands when no hand container exists", async () => {
    makeBrain();
    const { calls, run } = makeRunner({ status: 0 }, fakeDocker({ ps: { status: 0, stdout: "" } }));
    const { io } = makeIo();
    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true }, io)).toBe(0);
    expect(calls.map((call) => [call.cmd, call.args[0], call.args[1]])).toEqual([
      ["docker", "ps", "-a"],
      ["bash", calls[1].args[0], calls[1].args[1]],
      ["docker", "volume", "ls"],
      ["docker", "network", "ls"],
    ]);
  });

  it("names the leftover sweep in the --with-hands prompt", async () => {
    makeBrain();
    const { run } = makeRunner({ status: 0 }, fakeDocker({ ps: { status: 0, stdout: "" } }));
    const { out, io } = makeIo(["acme"]);
    expect(await runDestroy({ bin: "agro", ...entry, run, withHands: true }, io)).toBe(0);
    expect(out.join("")).toContain("--with-hands also removes leftover hand volumes and fork images of this brain");
  });

  it("omits the brain network line for an egress-allowlist brain", async () => {
    const root = makeBrain();
    writeFileSync(
      join(root, "agro.json"),
      `${JSON.stringify({ version: 1, name: "acme", nodeId: NODE_ID, access: { egress: "allowlist" } })}\n`,
    );
    const { run } = makeRunner({ status: 0 }, fakeDocker({ ps: { status: 0, stdout: "" } }));
    const { out, io } = makeIo(["acme"]);
    expect(await runDestroy({ bin: "agro", ...entry, run }, io)).toBe(0);
    expect(out.join("")).not.toContain("agro-net-");
  });

  it("removes no network of an egress-allowlist brain that has no brain network", async () => {
    const root = makeBrain();
    writeFileSync(
      join(root, "agro.json"),
      `${JSON.stringify({ version: 1, name: "acme", nodeId: NODE_ID, access: { egress: "allowlist" } })}\n`,
    );
    const { calls, run } = makeRunner({ status: 0 }, fakeDocker({ ps: { status: 0, stdout: "" } }));
    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true }, makeIo().io)).toBe(0);
    expect(calls.filter((call) => call.args[0] === "network").map((call) => call.args[1])).toEqual(["ls"]);
    expect(existsSync(root)).toBe(false);
  });

  it("names the brain network line for a default-egress brain", async () => {
    makeBrain();
    const { run } = makeRunner({ status: 0 }, fakeDocker({ ps: { status: 0, stdout: "" } }));
    const { out, io } = makeIo(["acme"]);
    expect(await runDestroy({ bin: "agro", ...entry, run }, io)).toBe(0);
    expect(out.join("")).toContain(`removes the brain network agro-net-${NODE_ID}`);
  });

  it("names the network and the hands it will remove in the prompt", async () => {
    makeBrain();
    const { composeCalls, run } = makeRunner({ status: 0 }, fakeDocker());
    const { out, io } = makeIo(["acme"]);

    expect(await runDestroy({ bin: "agro", ...entry, run, withHands: true }, io)).toBe(0);
    const text = out.join("");
    expect(text).toContain(`removes the brain network agro-net-${NODE_ID}`);
    expect(text).toContain("--with-hands first removes these hands");
    expect(text).toContain("builder");
    expect(text).toContain("reviewer");
    expect(composeCalls()[0].args.slice(3)).toEqual(["down", "-v"]);
  });

  it("aborts at the prompt without removing a hand", async () => {
    makeBrain();
    const { calls, run } = makeRunner({ status: 0 }, fakeDocker());
    const { io } = makeIo([""]);
    expect(await runDestroy({ bin: "agro", ...entry, run, withHands: true }, io)).toBe(1);
    expect(calls.map((call) => call.args[0])).toEqual(["ps"]);
  });

  it("stops before compose when a hand removal fails", async () => {
    const root = makeBrain();
    const { composeCalls, run } = makeRunner(
      { status: 0 },
      fakeDocker({ rm: { status: 1, stderr: "permission denied" } }),
    );
    const { err, io } = makeIo();

    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true, withHands: true }, io)).toBe(1);
    expect(composeCalls()).toHaveLength(0);
    expect(err.join("")).toContain("permission denied");
    expect(existsSync(root)).toBe(true);
  });

  it("runs `down -v` alone when no hand is attached", async () => {
    makeBrain();
    const { calls, run } = makeRunner({ status: 0 }, fakeDocker({ ps: { status: 0, stdout: "" } }));
    const { io } = makeIo();
    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true }, io)).toBe(0);
    expect(calls.map((call) => call.cmd)).toEqual(["docker", "bash", "docker", "docker"]);
  });

  it("skips the hand check when the entry has no nodeId", async () => {
    vi.stubEnv("SANDBOX_NAME", "");
    makeRepo();
    const { calls, run } = makeRunner({ status: 0 }, fakeDocker());
    const { io } = makeIo();
    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true }, io)).toBe(0);
    expect(calls.map((call) => call.cmd)).toEqual(["bash"]);
  });
});

describe("agro destroy — the entry's home volume and brain network", () => {
  const NODE_ID = "19b3516a4565";
  const VOLUME = `agro-home-${NODE_ID}`;
  const NETWORK = `agro-net-${NODE_ID}`;

  function makeRenamedBrain(storage: Record<string, string> = { homeVolume: VOLUME }): string {
    vi.stubEnv("SANDBOX_NAME", "");
    const root = makeRepo("agrotest-b");
    writeFileSync(join(root, "agro.json"), `${JSON.stringify({ version: 1, name: "agrotest-b", nodeId: NODE_ID, storage })}\n`);
    return root;
  }

  function leftovers(opts: { volume?: boolean; network?: boolean; attached?: string } = {}): (args: string[]) => RunResult {
    return (args) => {
      const verb = `${args[0]} ${args[1]}`;
      if (verb === "volume ls") return { status: 0, stdout: opts.volume === true ? `${VOLUME}\n` : "" };
      if (verb === "network ls") return { status: 0, stdout: opts.network === true ? `${NETWORK}\n` : "" };
      if (verb === "network inspect") return { status: 0, stdout: `${opts.attached ?? "0"}\n` };
      return { status: 0, stdout: "" };
    };
  }

  const dockerAfterCompose = (calls: RecordedCall[]): string[] =>
    calls.slice(calls.findIndex((call) => call.cmd === "bash") + 1).map((call) => call.args.join(" "));

  it("removes the home volume and the brain network after `down -v` when they still exist", async () => {
    const root = makeRenamedBrain();
    const { calls, run } = makeRunner({ status: 0 }, leftovers({ volume: true, network: true }));
    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true }, makeIo().io)).toBe(0);
    expect(dockerAfterCompose(calls)).toEqual([
      `volume ls --filter name=^${VOLUME}$ --format {{.Name}}`,
      `volume rm ${VOLUME}`,
      `network ls --filter name=^${NETWORK}$ --format {{.Name}}`,
      `network inspect -f {{len .Containers}} ${NETWORK}`,
      `network rm ${NETWORK}`,
    ]);
    expect(existsSync(root)).toBe(false);
  });

  it("removes nothing more when `down -v` already removed both", async () => {
    makeRenamedBrain();
    const { calls, run } = makeRunner({ status: 0 }, leftovers());
    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true }, makeIo().io)).toBe(0);
    expect(dockerAfterCompose(calls)).toEqual([
      `volume ls --filter name=^${VOLUME}$ --format {{.Name}}`,
      `network ls --filter name=^${NETWORK}$ --format {{.Name}}`,
    ]);
  });

  it("names only the entry's own volume and network in every removal", async () => {
    makeRenamedBrain();
    const run = makeRunner({ status: 0 }, (args) =>
      args[1] === "ls"
        ? { status: 0, stdout: `${VOLUME}x\nagro-home-other\n${NETWORK}x\nagro-hands\n` }
        : { status: 0, stdout: "" },
    );
    expect(await runDestroy({ bin: "agro", ...entry, run: run.run, yes: true }, makeIo().io)).toBe(0);
    expect(dockerAfterCompose(run.calls).filter((line) => / rm /.test(` ${line} `))).toEqual([]);
  });

  it("keeps the network and the entry and exits 1 while a container is attached", async () => {
    const root = makeRenamedBrain();
    const { calls, run } = makeRunner({ status: 0 }, leftovers({ network: true, attached: "1" }));
    const { err, io } = makeIo();
    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true }, io)).toBe(1);
    expect(dockerAfterCompose(calls)).not.toContain(`network rm ${NETWORK}`);
    expect(err.join("")).toContain(`the network ${NETWORK} still has 1 attached container(s)`);
    expect(existsSync(root)).toBe(true);
  });

  it("skips the volume when the home is a host bind", async () => {
    makeRenamedBrain({ homePath: "/srv/home", homeVolume: VOLUME });
    const { calls, run } = makeRunner({ status: 0 }, leftovers({ volume: true }));
    expect(await runDestroy({ bin: "agro", ...entry, run, yes: true }, makeIo().io)).toBe(0);
    expect(dockerAfterCompose(calls)).toEqual([`network ls --filter name=^${NETWORK}$ --format {{.Name}}`]);
  });

  it("names the volume and the network in the confirmation text", async () => {
    makeRenamedBrain();
    const { run } = makeRunner({ status: 0 }, leftovers());
    const { out, io } = makeIo(["agrotest-b"]);
    expect(await runDestroy({ bin: "agro", ...entry, run }, io)).toBe(0);
    const text = out.join("");
    expect(text).toContain(`  ${VOLUME}\n`);
    expect(text).toContain(`removes the brain network ${NETWORK}`);
  });
});

describe("parseDestroyArgs", () => {
  it("defaults to prompting", () => {
    const parsed = parseDestroyArgs([]);
    expect(parsed).toEqual({ ok: true, args: { help: false, yes: false, withHands: false } });
  });

  it("accepts --yes", () => {
    expect(parseDestroyArgs(["--yes"])).toEqual({
      ok: true,
      args: { help: false, yes: true, withHands: false },
    });
  });

  it("takes one optional positional sandbox name", () => {
    expect(parseDestroyArgs(["acme"])).toEqual({
      ok: true,
      args: { help: false, yes: false, withHands: false, name: "acme" },
    });
    expect(parseDestroyArgs(["acme", "--yes"])).toEqual({
      ok: true,
      args: { help: false, yes: true, withHands: false, name: "acme" },
    });
  });

  it.each([["-y"], ["--force"]])("rejects the flag %j — only --yes confirms", (token) => {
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
    expect(parseDestroyArgs([token])).toEqual({ ok: true, args: { help: true, yes: false, withHands: false } });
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
    expect(text).toContain("--with-hands");
    expect(text).toContain("agro-net-<nodeId>");
    expect(text).not.toMatch(/\bmake\b/);
  });
});
