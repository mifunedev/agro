import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LifecycleRunner, RunResult } from "../../lib/execution/runner.js";
import { INSPECT_FORMAT } from "../../lib/hands/docker-provider.js";
import { installAgroScript } from "../../lib/install-agro.js";
import { handsHelp, runHands, type HandsDeps } from "../hands.js";

const VERSION = "0.41.1";
const ID = "a1".repeat(32);
const ID2 = "c2".repeat(32);
const BRAIN_HOST = "agro-sbx-local";
const NODE_ID = "0a1b2c3d4e5f";
const OTHER_NODE_ID = "ffffffffffff";
const BRAIN_ID = "b".repeat(64);
const OTHER_BRAIN_ID = "e".repeat(64);
const KEY = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIBrain brain@agro";
const HOST_KEY = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIHost sandbox@agro";
const GIB = 1024 ** 3;
const PROJECT_SUFFIX = ["projects", "acme", "widget"];
const DOCKERENV = ["/.dockerenv"];
const INSIDE_ONLY = "docker hands are reachable only on the network of their brain; run this verb inside the brain";

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "agro-hand-docker-"));
  cleanups.push(dir);
  return dir;
}

interface RunCall {
  cmd: string;
  args: string[];
  gitSsh?: string;
  certPath?: string;
}

interface HandFixture {
  id: string;
  name: string;
  state?: string;
  label?: string;
  spec?: string;
  brain?: string;
  profile?: string;
}

interface FakeOptions {
  preflight?: RunResult;
  hands?: HandFixture[];
  memCaps?: number[];
  remotes?: Record<string, string>;
  brainNetworks?: string;
  brainLabel?: string;
  oldBrain?: boolean;
  hostBrains?: string;
  marks?: Record<string, string>;
  imageMissing?: boolean;
  install?: RunResult;
  guide?: RunResult;
}

const ok = (stdout = ""): RunResult => ({ status: 0, stdout, stderr: "" });
const noSuch = (what: string): RunResult => ({ status: 1, stdout: "", stderr: `Error: No such container: ${what}\n` });

function inspectLine(hand: HandFixture): RunResult {
  return ok(
    [
      hand.id,
      `/${hand.name}`,
      hand.state ?? "running",
      `ghcr.io/mifunedev/mifunetu:${VERSION}`,
      hand.label ?? "1",
      hand.name.replace(/^agro-hand-/, ""),
      hand.spec ?? "n2",
      hand.brain ?? NODE_ID,
      hand.profile ?? "",
    ].join("\t") + "\n",
  );
}

function filtered(args: string[], prefix: string): string | undefined {
  return args.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

function fakeDocker(options: FakeOptions = {}) {
  const calls: RunCall[] = [];
  const hands = options.hands ?? [];
  const docker = (args: string[]): RunResult => {
    const [first, second] = args;
    if (first === "version") return options.preflight ?? ok("27.3.1\n");
    if (first === "info") return ok(`${25 * GIB} 32\n`);
    if (first === "image" && second === "inspect" && options.imageMissing) return { status: 1, stderr: "Error: No such image\n" };
    if (first === "context" && second === "inspect") return ok("unix:///var/run/docker.sock\n");
    if (first === "ps" && args.includes("label=agro.role=brain")) {
      const networks = options.brainNetworks ?? `agro-sbx-local_default,agro-net-${NODE_ID}`;
      if (args.includes('{{.ID}}\t{{.Networks}}\t{{.Label "agro.node.id"}}')) {
        const found = args.includes(`label=agro.node.id=${NODE_ID}`) || args.includes(`name=^/${BRAIN_HOST}$`);
        return found && !options.oldBrain ? ok(`${BRAIN_ID}\t${networks}\t${options.brainLabel ?? NODE_ID}\n`) : ok("");
      }
      return ok(options.hostBrains ?? `${BRAIN_ID}\tagro\t${NODE_ID}\t${networks}\n`);
    }
    if (first === "ps" && args.includes("-q")) return ok(hands.map((hand) => hand.id).join("\n"));
    if (first === "ps") {
      const brain = filtered(args, "label=agro.brain=");
      return ok(
        hands
          .filter((hand) => (hand.label ?? "1") === "1" && (hand.brain ?? NODE_ID) === brain)
          .map((hand) => [hand.id, hand.name, hand.state ?? "running", hand.name.replace(/^agro-hand-/, ""), hand.spec ?? "n2", hand.profile ?? ""].join("\t"))
          .join("\n") + "\n",
      );
    }
    if (first === "container" && second === "inspect") {
      const target = args[args.length - 1];
      const index = hands.findIndex((hand) => hand.name === target || hand.id === target);
      const found = hands[index];
      if (found === undefined) return noSuch(target);
      if (args[3] === INSPECT_FORMAT) return inspectLine(found);
      if (args[3] === "{{.HostConfig.Memory}}") return ok(`${options.memCaps?.[index] ?? 2 * GIB}\n`);
      return ok(`${found.id}\n`);
    }
    if (first === "run" && second === "-d") return ok(`${ID2}\n`);
    if (first === "exec" && args.includes("cat")) return ok(`${HOST_KEY}\n`);
    if (first === "exec" && args[2] === "sandbox" && args[4] === "sh") return options.guide ?? ok("");
    if (first === "exec" && args.includes("bash")) return options.install ?? ok(`agro ${VERSION} installed\n`);
    if (first === "exec") return ok("");
    if (first === "volume" && second === "inspect" && args[3] === "{{.Name}}") {
      const target = args[args.length - 1];
      return { status: 1, stdout: "", stderr: `Error response from daemon: get ${target}: no such volume\n` };
    }
    if (first === "volume" && second === "inspect" && args[3] === '{{index .Labels "agro.hand.owner"}}') return ok("c0ffee\n");
    if (first === "volume" && second === "inspect") {
      const target = args[args.length - 1];
      const hand = hands.find((candidate) => candidate.name === target);
      return ok(`1\t${target.replace(/^agro-hand-/, "")}\t${hand?.brain ?? NODE_ID}\n`);
    }
    if (first === "network" && second === "inspect" && args[3] === "{{.Internal}}") return ok("false\n");
    return ok("");
  };
  const remotes = { ...options.remotes };
  const remote = ([action, name, url]: string[]): RunResult => {
    const known = Object.hasOwn(remotes, name);
    if (action === "get-url") return known ? ok(`${remotes[name]}\n`) : { status: 2, stderr: `error: No such remote '${name}'\n` };
    if (action === "add" && known) return { status: 3, stderr: `error: remote ${name} already exists.\n` };
    if (action === "set-url" && !known) return { status: 2, stderr: `error: No such remote '${name}'\n` };
    remotes[name] = url;
    return ok("");
  };
  const marks = { ...options.marks };
  const config = (args: string[]): RunResult => {
    const get = args[0] === "--get";
    const [key, value] = get ? args.slice(1) : args;
    const name = /^remote\.(.+)\.agroHand$/.exec(key)?.[1];
    if (name === undefined) return { status: 1 };
    if (get) return Object.hasOwn(marks, name) ? ok(`${marks[name]}\n`) : { status: 1, stdout: "" };
    marks[name] = value;
    return ok("");
  };
  const run: LifecycleRunner = (cmd, args, opts) => {
    calls.push({ cmd, args, gitSsh: opts.env?.GIT_SSH_COMMAND, certPath: opts.env?.DOCKER_CERT_PATH });
    if (cmd === "git" && args[2] === "config") return config(args.slice(3));
    if (cmd === "docker") return docker(args);
    if (cmd === "git" && args.includes("symbolic-ref")) return ok("main\n");
    if (cmd === "git" && args[2] === "remote") return remote(args.slice(3));
    return { status: 0 };
  };
  return { calls, run, remotes, marks };
}

function dockerCalls(calls: RunCall[]): string[][] {
  return calls.filter((c) => c.cmd === "docker").map((c) => c.args);
}

function writes(calls: RunCall[]): string[][] {
  return dockerCalls(calls).filter(
    (args) => ["run", "rm", "stop", "start", "commit", "unpause"].includes(args[0]) || (["volume", "image"].includes(args[0]) && !["inspect", "ls"].includes(args[1])),
  );
}

function harness(run: LifecycleRunner, overrides: Partial<HandsDeps> = {}, markers: string[] = DOCKERENV) {
  const home = tempDir();
  const root = join(home, ".agro", "workspaces", "harness");
  mkdirSync(join(root, ...PROJECT_SUFFIX, ".git"), { recursive: true });
  writeFileSync(join(home, ".agro", "config.json"), `${JSON.stringify({ version: 1, hands: { provider: "docker" } })}\n`, "utf8");
  const out: string[] = [];
  const err: string[] = [];
  const temps: string[] = [];
  const keyPath = join(home, ".ssh", "id_ed25519.pub");
  const deps: Partial<HandsDeps> = {
    env: { AGRO_NODE_ID: NODE_ID },
    userHome: () => home,
    homeDir: () => "/home/sandbox",
    readFile: (path) => (path === keyPath ? `${KEY}\n` : undefined),
    exists: (path) => path === keyPath || markers.includes(path) || path.endsWith(join(...PROJECT_SUFFIX, ".git")),
    readCredentials: () => undefined,
    fetch: (async () => {
      throw new Error("docker hands never call the console");
    }) as typeof fetch,
    run,
    hostname: () => BRAIN_HOST,
    inContainer: () => false,
    confirm: async () => true,
    version: VERSION,
    makeTempDir: () => {
      temps.push("made");
      return "/tmp/agro-docker-config-test";
    },
    removeTempDir: () => {
      temps.push("removed");
    },
    randomHex: () => "c0ffee",
    ...overrides,
  };
  const io = { stdout: (s: string) => out.push(s), stderr: (s: string) => err.push(s) };
  return { home, io, deps, temps, stdout: () => out.join(""), stderr: () => err.join("") };
}

const ALPHA: HandFixture = { id: ID, name: "agro-hand-alpha" };
const SSH_HOST_OPTIONS = ["-o", "StrictHostKeyChecking=accept-new", "-o", `HostKeyAlias=${ID}`];
const TWO_BRAINS = `${BRAIN_ID}\tagro\t${NODE_ID}\tagro-net-${NODE_ID}\n${OTHER_BRAIN_ID}\twork\t${OTHER_NODE_ID}\tagro-net-${OTHER_NODE_ID}\n`;

describe("agro hands with hands.provider docker", () => {
  it("exits 2 when docker version fails and runs nothing else", async () => {
    const r = fakeDocker({ preflight: { status: 1, stderr: "Cannot connect to the Docker daemon\n" } });
    const h = harness(r.run);
    expect(await runHands(["list"], h.io, h.deps)).toBe(2);
    expect(h.stderr()).toBe(
      "agro hands: docker is not reachable: Cannot connect to the Docker daemon; start Docker or mount the Docker socket into this brain\n",
    );
    expect(dockerCalls(r.calls)).toEqual([["version", "--format", "{{.Server.Version}}"]]);
  });

  it("selects docker with --provider docker and needs no console token", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run);
    writeFileSync(join(h.home, ".agro", "config.json"), "{}\n", "utf8");
    expect(await runHands(["list", "--provider", "docker"], h.io, h.deps)).toBe(0);
    expect(h.stderr()).toBe("");
  });

  it("lists the hand name, status, spec, and SSH host", async () => {
    const r = fakeDocker({ hands: [ALPHA, { id: ID2, name: "agro-hand-beta", state: "exited", spec: "n4" }] });
    const h = harness(r.run);
    expect(await runHands(["list"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe(
      "NAME   STATUS   SPEC  SSH HOST\n" + "alpha  running  n2    agro-hand-alpha\n" + "beta   exited   n4    -\n",
    );
  });

  it("lists rows as parseable JSON", async () => {
    const h = harness(fakeDocker({ hands: [{ ...ALPHA, profile: "agro" }, { id: ID2, name: "agro-hand-beta" }] }).run);
    expect(await runHands(["list", "--json"], h.io, h.deps)).toBe(0);
    expect(JSON.parse(h.stdout())).toEqual([
      { name: "alpha", profile: "agro", status: "running", spec: "n2", sshHost: "agro-hand-alpha" },
      { name: "beta", profile: null, status: "running", spec: "n2", sshHost: "agro-hand-beta" },
    ]);
  });

  it("prints no hands when no container carries the label", async () => {
    const h = harness(fakeDocker({ hands: [{ id: ID, name: "agro-hand-alpha", label: "" }] }).run);
    expect(await runHands(["list"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("no hands\n");
  });

  it("lists only the hands of this brain", async () => {
    const r = fakeDocker({ hands: [ALPHA, { id: ID2, name: "agro-hand-beta", brain: OTHER_NODE_ID }] });
    const h = harness(r.run);
    expect(await runHands(["list"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("NAME   STATUS   SPEC  SSH HOST\n" + "alpha  running  n2    agro-hand-alpha\n");
    expect(dockerCalls(r.calls)).toContainEqual(expect.arrayContaining([`label=agro.brain=${NODE_ID}`]));
  });

  it("creates a capped hand on the brain network and prints its name, status, spec, and SSH host", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--name", "dev", "--spec", "n4"], h.io, h.deps)).toBe(0);
    const run = dockerCalls(r.calls).find((args) => args[0] === "run" && args[1] === "-d")!;
    expect(run).toEqual(expect.arrayContaining(["--name", "agro-hand-dev", "--memory", "8g", "--cpus", "4"]));
    expect(run.slice(2, 6)).toEqual(["--name", "agro-hand-dev", "--hostname", "agro-hand-dev"]);
    expect(run).toContain(`AGRO_HAND_PUBKEY=${KEY}`);
    expect(run[run.indexOf("--network") + 1]).toBe(`agro-net-${NODE_ID}`);
    expect(run).toContain(`agro.brain=${NODE_ID}`);
    expect(run).not.toContain("-p");
    const volume = dockerCalls(r.calls).find((args) => args[0] === "volume" && args[1] === "create")!;
    expect(volume).toContain(`agro.brain=${NODE_ID}`);
    expect(dockerCalls(r.calls).some((args) => args[0] === "network" && args[1] !== "inspect")).toBe(false);
    expect(run).toContain("agro.hand.profile=sandbox");
    expect(dockerCalls(r.calls).some((args) => args[0] === "exec" && args.includes("bash"))).toBe(false);
    expect(h.stdout()).toBe("name: dev\nstatus: running\nspec: n4\nssh host: agro-hand-dev\n");
  });

  it.each([[["--profile", "agro"]], [["--profile=agro"]]])("creates an agro hand and runs installAgro with %j", async (flag) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--name", "dev", ...flag], h.io, h.deps)).toBe(0);
    const run = dockerCalls(r.calls).find((args) => args[0] === "run" && args[1] === "-d")!;
    expect(run).toContain("agro.hand.profile=agro");
    expect(dockerCalls(r.calls)).toContainEqual(["exec", "--user", "sandbox", "agro-hand-dev", "bash", "-lc", installAgroScript(VERSION)]);
  });

  it("refuses an app flag on a docker hand", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--profile", "agro", "--t3"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro hands create: --t3 applies only to console hands\n");
    expect(r.calls).toEqual([]);
  });

  it("exits 1 with the install error and removes the hand container and volume when the agro install fails", async () => {
    const r = fakeDocker({ install: { status: 1, stdout: "", stderr: `agro --version did not report ${VERSION}\n` } });
    const h = harness(r.run);
    expect(await runHands(["create", "--name", "dev", "--profile", "agro"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro hands create: agro install on hand dev failed: docker exec failed with status 1: agro --version did not report ${VERSION}\n`);
    expect(writes(r.calls).slice(-2)).toEqual([
      ["rm", "-f", ID2],
      ["volume", "rm", "agro-hand-dev"],
    ]);
    expect(h.stdout()).toBe("");
  });

  it("writes ~/projects/AGENTS.md on the hand as the sandbox user with the file text as an argument", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--name", "dev"], h.io, h.deps)).toBe(0);
    const write = dockerCalls(r.calls).find((args) => args[0] === "exec" && args[2] === "sandbox" && args[4] === "sh")!;
    expect(write.slice(0, 6)).toEqual(["exec", "--user", "sandbox", "agro-hand-dev", "sh", "-c"]);
    expect(write[6]).not.toContain("projects/<owner>");
    expect(write[7]).toBe("sh");
    expect(write[8]).toContain("# `projects/`");
  });

  it("exits 1 with the write error and removes the hand container and volume when ~/projects/AGENTS.md cannot be written", async () => {
    const r = fakeDocker({ guide: { status: 1, stdout: "", stderr: "sh: permission denied\n" } });
    const h = harness(r.run);
    expect(await runHands(["create", "--name", "dev"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(
      "agro hands create: writing ~/projects/AGENTS.md on hand dev failed: docker exec failed with status 1: sh: permission denied\n",
    );
    expect(writes(r.calls).slice(-2)).toEqual([
      ["rm", "-f", ID2],
      ["volume", "rm", "agro-hand-dev"],
    ]);
    expect(h.stdout()).toBe("");
  });

  it("refuses to create from a brain that is not attached to its network and creates nothing", async () => {
    const r = fakeDocker({ brainNetworks: "agro-sbx-local_default" });
    const h = harness(r.run);
    expect(await runHands(["create", "--name", "dev"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(
      `agro hands create: the brain is not attached to its network agro-net-${NODE_ID}; recreate the brain with the current agro: run agro sandbox install docker --name <name> on the host\n`,
    );
    expect(writes(r.calls)).toEqual([]);
  });

  it.each(["Bad_Name", "-dev", "dev-", "a".repeat(54)])("refuses the hand name %s and creates nothing", async (name) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", name], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("--name must make agro-hand-<name> 1-63 lowercase letters, digits and dashes");
    expect(dockerCalls(r.calls).filter((args) => ["run", "create", "volume", "network"].includes(args[0]))).toEqual([]);
  });

  it("creates a hand with --project and pushes by container name", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--name", "dev", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    const ssh = r.calls.find((c) => c.cmd === "ssh")!;
    expect(ssh.args.slice(0, 6)).toEqual(["-o", "StrictHostKeyChecking=accept-new", "-o", `HostKeyAlias=${ID2}`, "--", "sandbox@agro-hand-dev"]);
    const remote = r.calls.find((c) => c.cmd === "git" && c.args.includes("add"))!;
    expect(remote.args.slice(-3)).toEqual(["add", "hand-dev", "sandbox@agro-hand-dev:projects/acme/widget"]);
    const push = r.calls.find((c) => c.cmd === "git" && c.args.includes("push"))!;
    expect(push.gitSsh).toBe(`ssh -o StrictHostKeyChecking=accept-new -o HostKeyAlias=${ID2}`);
    expect(h.stdout()).toContain("remote: hand-dev\n");
    const addAt = r.calls.findIndex((c) => c.cmd === "git" && c.args.includes("add"));
    const markAt = r.calls.findIndex((c) => c.cmd === "git" && c.args[2] === "config");
    const pushAt = r.calls.findIndex((c) => c.cmd === "git" && c.args.includes("push"));
    expect(r.calls[markAt].args.slice(2)).toEqual(["config", "remote.hand-dev.agroHand", "docker"]);
    expect(addAt).toBeLessThan(markAt);
    expect(markAt).toBeLessThan(pushAt);
    expect(r.marks["hand-dev"]).toBe("docker");
  });

  it("repoints a marked docker remote at the container name and reports it", async () => {
    const r = fakeDocker({
      remotes: { "hand-w": "sandbox@127.0.0.1:projects/acme/widget" },
      marks: { "hand-w": "docker" },
    });
    const h = harness(r.run);
    expect(await runHands(["create", "--name", "w", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    const remoteCalls = r.calls.filter((c) => c.cmd === "git" && c.args[2] === "remote").map((c) => c.args.slice(3));
    expect(remoteCalls).toEqual([
      ["add", "hand-w", "sandbox@agro-hand-w:projects/acme/widget"],
      ["get-url", "hand-w"],
      ["set-url", "hand-w", "sandbox@agro-hand-w:projects/acme/widget"],
    ]);
    expect(r.remotes["hand-w"]).toBe("sandbox@agro-hand-w:projects/acme/widget");
    expect(r.marks["hand-w"]).toBe("docker");
    expect(r.calls.some((c) => c.cmd === "git" && c.args.includes("push"))).toBe(true);
    expect(h.stdout()).toContain("remote: hand-w\n");
    expect(h.stderr()).toBe(
      "agro hands create: remote hand-w pointed sandbox@127.0.0.1:projects/acme/widget -> sandbox@agro-hand-w:projects/acme/widget\n",
    );
  });

  it.each([
    ["x", "sandbox@agro-hand-x:projects/acme/widget"],
    ["dev", "sandbox@127.0.0.1:projects/other/repo"],
    ["foo", "foo.exe.xyz:projects/acme/widget"],
    ["w", "sandbox@127.0.0.1:projects/acme/widget"],
  ])("refuses to retarget the unmarked remote hand-%s at %s", async (name, url) => {
    const remote = `hand-${name}`;
    const r = fakeDocker({ remotes: { [remote]: url } });
    const h = harness(r.run);
    expect(await runHands(["create", "--name", name, "--project", "acme/widget"], h.io, h.deps)).toBe(3);
    const remoteCalls = r.calls.filter((c) => c.cmd === "git" && c.args[2] === "remote").map((c) => c.args.slice(3));
    expect(remoteCalls.some(([action]) => action === "set-url")).toBe(false);
    expect(r.remotes[remote]).toBe(url);
    expect(r.marks[remote]).toBeUndefined();
    expect(r.calls.some((c) => c.cmd === "git" && c.args.includes("push"))).toBe(false);
    expect(h.stderr()).toBe(`agro hands create: git remote add ${remote} failed: error: remote ${remote} already exists.\n`);
  });

  it("keeps a marked docker hand remote with the same URL without set-url or a notice", async () => {
    const r = fakeDocker({ remotes: { "hand-w": "sandbox@agro-hand-w:projects/acme/widget" }, marks: { "hand-w": "docker" } });
    const h = harness(r.run);
    expect(await runHands(["create", "--name", "w", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    const remoteCalls = r.calls.filter((c) => c.cmd === "git" && c.args[2] === "remote").map((c) => c.args.slice(3));
    expect(remoteCalls).toEqual([
      ["add", "hand-w", "sandbox@agro-hand-w:projects/acme/widget"],
      ["get-url", "hand-w"],
    ]);
    const markAt = r.calls.findIndex((c) => c.cmd === "git" && c.args[2] === "config" && c.args[3] !== "--get");
    const pushAt = r.calls.findIndex((c) => c.cmd === "git" && c.args.includes("push"));
    expect(r.calls[markAt].args.slice(2)).toEqual(["config", "remote.hand-w.agroHand", "docker"]);
    expect(markAt).toBeLessThan(pushAt);
    expect(r.marks["hand-w"]).toBe("docker");
    expect(h.stderr()).toBe("");
  });

  it("fails a console create --project when the hand remote already exists", async () => {
    const r = fakeDocker({ remotes: { "hand-7": "sandbox@old.example:projects/acme/widget" } });
    const replies = [
      { status: 202, body: { id: "3f1c2d4e-0000-4000-8000-000000000007", status: "queued" } },
      {
        status: 200,
        body: { id: "3f1c2d4e-0000-4000-8000-000000000007", status: "running", orgIndex: 7, alias: "calm-lynx", sshHost: "hand-7.example" },
      },
    ];
    const h = harness(r.run, {
      env: { AGRO_CONSOLE_TOKEN: "brn_docker_test_token", AGRO_CONSOLE_URL: "https://c.example" },
      fetch: (async () => {
        const reply = replies.length > 1 ? replies.shift()! : replies[0];
        return new Response(JSON.stringify(reply.body), { status: reply.status });
      }) as typeof fetch,
      sleep: async () => {},
      now: () => 0,
      timeoutMs: 60_000,
    });
    expect(await runHands(["create", "--provider", "console", "--project", "acme/widget"], h.io, h.deps)).toBe(3);
    const remoteCalls = r.calls.filter((c) => c.cmd === "git" && c.args[2] === "remote").map((c) => c.args.slice(3));
    expect(remoteCalls).toEqual([["add", "hand-7", "sandbox@hand-7.example:projects/acme/widget"]]);
    expect(r.remotes["hand-7"]).toBe("sandbox@old.example:projects/acme/widget");
    expect(r.calls.some((c) => c.cmd === "git" && c.args.includes("push"))).toBe(false);
    expect(h.stderr()).toContain("agro hands create: git remote add hand-7 failed: error: remote hand-7 already exists.\n");
  });

  it.each([
    ["--count", "2"],
    ["--json"],
    ["--disposable"],
    ["--desktop"],
    ["--docker"],
    ["--ssh-key", "k"],
  ])("refuses the console-only create flag %s", async (...flagArgs) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", ...flagArgs], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro hands create: ${flagArgs[0]} applies only to console hands\n`);
    expect(r.calls).toEqual([]);
  });

  it.each([[["--profile", "agro", "--disposable"]], [["--disposable", "--profile=agro"]]])(
    "refuses %j with the console-only line, not the sandbox-profile line",
    async (flags) => {
      const r = fakeDocker();
      const h = harness(r.run);
      expect(await runHands(["create", ...flags], h.io, h.deps)).toBe(1);
      expect(h.stderr()).toBe("agro hands create: --disposable applies only to console hands\n");
      expect(r.calls).toEqual([]);
    },
  );

  it("refuses --operator and check", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["list", "--operator"], h.io, h.deps)).toBe(1);
    expect(await runHands(["check"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(
      "agro hands list: --operator applies only to console hands\nagro hands check: check applies only to console hands\n",
    );
    expect(r.calls).toEqual([]);
  });

  it.each(["/.dockerenv", "/run/.containerenv"])("execs over SSH by container name in a brain with %s", async (marker) => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run, {}, [marker]);
    expect(await runHands(["exec", "alpha", "--project", "acme/widget", "--", "agro", "--version"], h.io, h.deps)).toBe(0);
    const ssh = r.calls.filter((c) => c.cmd === "ssh");
    expect(ssh.map((c) => c.args)).toEqual([
      [...SSH_HOST_OPTIONS, "--", "sandbox@agro-hand-alpha", "bash -lc 'cd projects/acme/widget && agro --version'"],
    ]);
    expect(dockerCalls(r.calls).some((args) => args[0] === "ps" && args.includes("label=agro.role=brain"))).toBe(true);
  });

  const BRAIN_FORMAT = '{{.ID}}\t{{.Networks}}\t{{.Label "agro.node.id"}}';

  function brainLookups(calls: RunCall[]): string[][] {
    return dockerCalls(calls).filter((args) => args[0] === "ps" && args.includes("label=agro.role=brain"));
  }

  it("finds the brain by the AGRO_NODE_ID label when the environment carries it", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run);
    expect(await runHands(["exec", "alpha", "--", "true"], h.io, h.deps)).toBe(0);
    expect(brainLookups(r.calls)).toEqual([
      ["ps", "--no-trunc", "--filter", `label=agro.node.id=${NODE_ID}`, "--filter", "label=agro.role=brain", "--format", BRAIN_FORMAT],
    ]);
  });

  it.each([
    ["without AGRO_NODE_ID", {}],
    ["with a malformed AGRO_NODE_ID", { AGRO_NODE_ID: "not-a-node-id" }],
  ])("finds the brain by the container named like the hostname %s", async (_case, env) => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run, { env });
    expect(await runHands(["exec", "alpha", "--", "true"], h.io, h.deps)).toBe(0);
    expect(brainLookups(r.calls)).toEqual([
      ["ps", "--no-trunc", "--filter", `name=^/${BRAIN_HOST}$`, "--filter", "label=agro.role=brain", "--format", BRAIN_FORMAT],
    ]);
    const ssh = r.calls.filter((c) => c.cmd === "ssh");
    expect(ssh.map((c) => c.args)).toEqual([[...SSH_HOST_OPTIONS, "--", "sandbox@agro-hand-alpha", "bash -lc true"]]);
  });

  it.each([
    ["an old brain without labels", { oldBrain: true }, {}, `this brain runs in a container without AGRO_NODE_ID and no single running brain container is named ${BRAIN_HOST}`],
    ["a brain whose node label is not a node id", { brainLabel: "not-a-node-id" }, {}, `the brain container ${BRAIN_HOST} carries no valid agro.node.id label`],
    ["a brain without a node label", { brainLabel: "" }, {}, `the brain container ${BRAIN_HOST} carries no valid agro.node.id label`],
    ["a hostname that is not a valid name", {}, { hostname: () => "Bad_Host" }, "this brain runs in a container without AGRO_NODE_ID and its hostname is not a valid name"],
  ])("refuses the hostname fallback for %s", async (_case, options, overrides, reason) => {
    const r = fakeDocker({ hands: [ALPHA], ...options });
    const h = harness(r.run, { env: {}, ...overrides });
    expect(await runHands(["list"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(
      `agro hands list: ${reason}; recreate the brain with the current agro: run agro sandbox install docker --name <name> on the host\n`,
    );
    expect(dockerCalls(r.calls).some((args) => args[0] === "network")).toBe(false);
  });

  it.each([
    ["whose node label no container carries", { AGRO_NODE_ID: "ffffffffffff" }, "no running container carries the label agro.node.id=ffffffffffff"],
  ])("exits 1 and names the remedy in a brain container %s", async (_case, env, reason) => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run, { env });
    expect(await runHands(["list"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(
      `agro hands list: ${reason}; recreate the brain with the current agro: run agro sandbox install docker --name <name> on the host\n`,
    );
    expect(dockerCalls(r.calls).some((args) => args[0] === "network")).toBe(false);
  });

  it.each([
    ["exec", ["exec", "alpha", "--", "true"]],
    ["pause", ["pause", "alpha"]],
    ["resume", ["resume", "alpha"]],
    ["fork", ["fork", "alpha", "--name", "copy"]],
    ["destroy", ["destroy", "alpha", "--yes"]],
    ["fetch", ["fetch", "alpha", "--project", "acme/widget"]],
  ])("%s treats a hand of another brain as absent and changes nothing", async (verb, args) => {
    const r = fakeDocker({ hands: [{ ...ALPHA, state: "exited", brain: OTHER_NODE_ID }] });
    const h = harness(r.run);
    expect(await runHands(args, h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro hands ${verb}: no docker hand named alpha\n`);
    expect(writes(r.calls)).toEqual([]);
    expect(r.calls.some((c) => c.cmd === "ssh" || c.cmd === "git")).toBe(false);
  });

  it.each([
    ["exec", ["exec", "alpha", "--", "true"]],
    ["pause", ["pause", "alpha"]],
    ["resume", ["resume", "alpha"]],
    ["fork", ["fork", "alpha", "--name", "copy"]],
    ["destroy", ["destroy", "alpha", "--yes"]],
    ["fetch", ["fetch", "alpha", "--project", "acme/widget"]],
  ])("%s names the cleanup for a hand from before brain networks and changes nothing", async (verb, args) => {
    const r = fakeDocker({ hands: [{ ...ALPHA, state: "exited", brain: "" }] });
    const h = harness(r.run);
    expect(await runHands(args, h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(
      `agro hands ${verb}: agro-hand-alpha has no agro.brain label: hands from before brain networks must be recreated; remove it with docker rm -f agro-hand-alpha, docker volume rm agro-hand-alpha, and docker image rm for each agro-hand-alpha:fork-* image that docker image ls agro-hand-alpha lists, then run agro hands create\n`,
    );
    expect(writes(r.calls)).toEqual([]);
    expect(r.calls.some((c) => c.cmd === "ssh" || c.cmd === "git")).toBe(false);
  });

  it.each([
    ["exec", ["exec", "alpha", "--", "true"]],
    ["fetch", ["fetch", "alpha", "--project", "acme/widget"]],
  ])("%s refuses a brain that is not attached to its network and makes no ssh call", async (verb, args) => {
    const r = fakeDocker({ hands: [ALPHA], brainNetworks: "agro-sbx-local_default" });
    const h = harness(r.run);
    expect(await runHands(args, h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(
      `agro hands ${verb}: the brain is not attached to its network agro-net-${NODE_ID}; recreate the brain with the current agro: run agro sandbox install docker --name <name> on the host\n`,
    );
    expect(writes(r.calls)).toEqual([]);
    expect(r.calls.some((c) => c.cmd === "ssh" || c.cmd === "git")).toBe(false);
  });

  it("points the TLS pull at the docker folder under the brain home", async () => {
    const r = fakeDocker({ imageMissing: true });
    const h = harness(r.run, { env: { AGRO_NODE_ID: NODE_ID, DOCKER_HOST: "tcp://docker.internal:2376", DOCKER_TLS_VERIFY: "1" } });
    expect(await runHands(["create", "--name", "dev"], h.io, h.deps)).toBe(0);
    const pull = r.calls.find((c) => c.cmd === "docker" && c.args[0] === "pull")!;
    expect(pull.certPath).toBe(join(h.home, ".docker"));
  });

  it.each([
    ["exec", ["exec", "alpha", "--", "true"]],
    ["fetch", ["fetch", "alpha", "--project", "acme/widget"]],
  ])("tells the operator to run %s inside the brain on the host", async (verb, args) => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run, { inContainer: () => true }, ["/etc/agro/sandbox"]);
    expect(await runHands(args, h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro hands ${verb}: ${INSIDE_ONLY}\n`);
    expect(r.calls.some((c) => c.cmd === "ssh" || c.cmd === "git")).toBe(false);
  });

  it.each([
    ["--project", "acme/widget"],
    ["--clone", "acme/widget"],
  ])("refuses a host create with %s before it creates anything", async (...flag) => {
    const r = fakeDocker();
    const h = harness(r.run, {}, []);
    expect(await runHands(["create", "--name", "dev", ...flag], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro hands create: ${INSIDE_ONLY}\n`);
    expect(writes(r.calls)).toEqual([]);
    expect(dockerCalls(r.calls).some((args) => args[0] === "volume" || args[0] === "run")).toBe(false);
    expect(r.calls.some((c) => c.cmd === "ssh" || (c.cmd === "git" && (c.args.includes("remote") || c.args.includes("push"))))).toBe(false);
  });

  it.each([
    ["--project", "o/r"],
    ["--clone", "o/r"],
  ])("refuses a host create with %s before any brain project lookup", async (...flag) => {
    const r = fakeDocker();
    const h = harness(r.run, {}, []);
    expect(await runHands(["create", "--provider", "docker", ...flag], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro hands create: ${INSIDE_ONLY}\n`);
    expect(writes(r.calls)).toEqual([]);
    expect(r.calls.some((c) => c.cmd === "git" || c.cmd === "ssh")).toBe(false);
  });

  it("creates a hand on the host with the public key of the only brain and prints no SSH host", async () => {
    const r = fakeDocker();
    const h = harness(r.run, {}, []);
    expect(await runHands(["create", "--name", "dev"], h.io, h.deps)).toBe(0);
    expect(dockerCalls(r.calls)).toContainEqual(["exec", "--user", "sandbox", BRAIN_ID, "cat", "/home/sandbox/.ssh/id_ed25519.pub"]);
    const run = dockerCalls(r.calls).find((args) => args[0] === "run" && args[1] === "-d")!;
    expect(run).toContain(`AGRO_HAND_PUBKEY=${HOST_KEY}`);
    expect(run).not.toContain(`AGRO_HAND_PUBKEY=${KEY}`);
    expect(run[run.indexOf("--network") + 1]).toBe(`agro-net-${NODE_ID}`);
    expect(h.stdout()).toBe("name: dev\nstatus: running\nspec: n2\nssh host: -\n");
  });

  it.each([
    ["--brain", "work"],
    ["--brain=work"],
  ])("selects the brain named by %s on the host", async (...flag) => {
    const r = fakeDocker({ hostBrains: TWO_BRAINS, hands: [ALPHA, { id: ID2, name: "agro-hand-beta", brain: OTHER_NODE_ID }] });
    const h = harness(r.run, {}, []);
    expect(await runHands(["list", ...flag], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("NAME  STATUS   SPEC  SSH HOST\n" + "beta  running  n2    -\n");
  });

  it("lists the brain names and exits 1 when more than one brain runs on the host without --brain", async () => {
    const r = fakeDocker({ hostBrains: TWO_BRAINS, hands: [ALPHA] });
    const h = harness(r.run, {}, []);
    expect(await runHands(["destroy", "alpha", "--yes"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro hands destroy: 2 brains run on this host; select one with --brain <name>; brains: agro, work\n");
    expect(writes(r.calls)).toEqual([]);
  });

  it("exits 1 when no brain runs on the host", async () => {
    const r = fakeDocker({ hostBrains: "", hands: [ALPHA] });
    const h = harness(r.run, {}, []);
    expect(await runHands(["pause", "alpha"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro hands pause: no running brain container carries the label agro.role=brain; start a brain first\n");
    expect(writes(r.calls)).toEqual([]);
  });

  it("refuses --brain inside a brain container", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run);
    expect(await runHands(["list", "--brain", "agro"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(
      "agro hands list: --brain applies only on the host; inside a brain, agro hands uses the AGRO_NODE_ID of the brain\n",
    );
  });

  it.each(["console", "exedev"])("refuses --brain for %s hands", async (provider) => {
    const r = fakeDocker();
    const h = harness(r.run, { env: { AGRO_CONSOLE_TOKEN: "brn_docker_test_token" } });
    expect(await runHands(["list", "--provider", provider, "--brain", "agro"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro hands list: --brain applies only to docker hands\n");
    expect(r.calls).toEqual([]);
  });

  it("refuses --brain without a value", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["list", "--brain"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro hands: --brain requires a value\n");
    expect(r.calls).toEqual([]);
  });

  it("fetches the hand remote by container name", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run);
    expect(await runHands(["fetch", "alpha", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    const fetch = r.calls.find((c) => c.cmd === "git")!;
    expect(fetch.args.slice(-2)).toEqual(["fetch", "hand-alpha"]);
    expect(fetch.gitSsh).toBe(`ssh -o StrictHostKeyChecking=accept-new -o HostKeyAlias=${ID}`);
  });

  it("pauses and resumes with docker stop and docker start", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run);
    expect(await runHands(["pause", "alpha"], h.io, h.deps)).toBe(0);
    expect(await runHands(["resume", "alpha"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("paused alpha\nresumed alpha\n");
    const changes = dockerCalls(r.calls).filter((args) => ["stop", "start"].includes(args[0]));
    expect(changes).toEqual([
      ["stop", ID],
      ["start", ID],
    ]);
  });

  it("forks with --name and --spec and prints the fork", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, state: "exited" }], memCaps: [4 * GIB] });
    const h = harness(r.run);
    expect(await runHands(["fork", "alpha", "--name", "copy", "--spec", "n4"], h.io, h.deps)).toBe(0);
    const calls = dockerCalls(r.calls);
    const image = "agro-hand-copy:fork-c0ffee";
    const commitAt = calls.findIndex((args) => args[0] === "commit");
    const volumeAt = calls.findIndex((args) => args[0] === "volume" && args[1] === "create");
    const copyAt = calls.findIndex((args) => args[0] === "run" && args[1] === "--rm");
    const runAt = calls.findIndex((args) => args[0] === "run" && args[1] === "-d");
    expect(calls[commitAt]).toEqual(["commit", ID, image]);
    expect(commitAt).toBeLessThan(volumeAt);
    expect(volumeAt).toBeLessThan(copyAt);
    expect(copyAt).toBeLessThan(runAt);
    expect(calls[copyAt]).toEqual(expect.arrayContaining(["--network", "none", image]));
    expect(calls[runAt]).toContain(image);
    expect(calls[runAt]).toContain(`agro.brain=${NODE_ID}`);
    expect(calls.some((args) => args[0] === "pause" || args[0] === "unpause")).toBe(false);
    expect(h.stdout()).toBe("name: copy\nstatus: running\nspec: n4\nssh host: agro-hand-copy\n");
  });

  it("destroys the container and its labeled volume", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run);
    expect(await runHands(["destroy", "alpha", "--yes"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("destroyed alpha\n");
    expect(writes(r.calls)).toEqual([
      ["rm", "-f", ID],
      ["volume", "rm", "agro-hand-alpha"],
    ]);
  });

  it("refuses to destroy a container without the hand label", async () => {
    const r = fakeDocker({ hands: [{ id: ID, name: "agro-hand-alpha", label: "" }] });
    const h = harness(r.run);
    expect(await runHands(["destroy", "alpha", "--yes"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro hands destroy: refusing to destroy agro-hand-alpha: it is not labeled agro.hand=1\n");
    expect(dockerCalls(r.calls).some((args) => args[0] === "rm")).toBe(false);
  });
});

describe("agro hands help for docker", () => {
  it("lists docker among the providers and documents the docker section", () => {
    const help = handsHelp("agro");
    expect(help).toContain("--provider console|exedev|docker");
    expect(help).toContain("`--brain <name>` selects the brain of docker hands on the host.");
    expect(help).toContain("`--brain` applies only to docker hands.");
    expect(help).toContain("A sandbox hand is bare");
    expect(help).toContain("An agro hand also has agro@<version of this\n  CLI>. Console and docker hands accept `--profile`.");
    expect(help).toContain("agro.hand.profile=<profile>. `create` and `fork` write the clone rules of\nthis CLI to ~/projects/AGENTS.md in the hand when the file is missing.");
    expect(help).toContain("`--profile agro`, `create` then installs agro@<version of this CLI>");
    expect(help).toContain("`list --json` prints name, profile, status,");
    expect(help).not.toMatch(/--profile,[\s\S]{0,80}apply only[\s\S]{0,10}to `create` for console hands/);
    expect(help).toContain("docker hands:");
    expect(help).toContain("agro-hand-<name>");
    expect(help).toContain("agro.hand=1 and agro.brain=<brain id>");
    expect(help).toContain("2N GiB");
    expect(help).toContain("75%");
    expect(help).toContain("docker version");
    expect(help).toContain("Brain filter: `list` shows only the hands with the label\nagro.brain=<brain id>.");
    expect(help).toContain("`no docker hand named <hand>`");
    expect(help).toContain("each hand joins only the network agro-net-<brain id> of its brain");
    expect(help).toContain("every brain network is internal");
    expect(help).toContain("not attached to agro-net-<brain id>");
    expect(help).toContain("On the host,\n`create` reads the public key of the selected brain over `docker exec`.");
    expect(help).toContain("`exec`, `fetch`, and `create` with\n`--project` or `--clone` exit 1 and tell the operator to run the verb\ninside the brain.");
    expect(help).toContain("`fork` needs a stopped source; run `agro hands pause`\nfirst.");
    expect(help).toContain("/etc/ssh/agro_authorized_keys/sandbox");
    expect(help).not.toContain("custom host name");
    expect(help).not.toContain("127.0.0.1");
    expect(help).not.toContain("host mode");
    expect(help).not.toContain("published port");
    expect(help).not.toContain("sshPort");
  });
});
