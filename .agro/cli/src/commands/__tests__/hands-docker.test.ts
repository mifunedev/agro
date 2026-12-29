import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LifecycleRunner, RunResult } from "../../lib/execution/runner.js";
import {
  BRAIN_FORMAT,
  FOLDER_USERS_FORMAT,
  INSPECT_FORMAT,
  LIST_FORMAT,
  MOUNTS_FORMAT,
  NODE_USER_FORMAT,
} from "../../lib/hands/docker-provider.js";
import type { HandRequest } from "../../lib/hands/provider.js";
import { harnessIds } from "../../lib/harnesses/catalog.js";
import { allHandSources, handsHelp, runHands, type HandsDeps } from "../hands.js";
import { HAND_LOGIN_SHELL, runShellCommand } from "../lifecycle.js";
import * as lifecycle from "../lifecycle.js";

vi.mock("../hands.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../hands.js")>();
  return { ...actual, runHands: vi.fn(actual.runHands) };
});

vi.mock("../lifecycle.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lifecycle.js")>();
  return { ...actual, runDestroyCommand: vi.fn(actual.runDestroyCommand) };
});

const dockerRequests = vi.hoisted(() => [] as HandRequest[]);

vi.mock("../../lib/hands/docker-provider.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/hands/docker-provider.js")>();
  return {
    ...actual,
    createDockerProvider: (...args: Parameters<typeof actual.createDockerProvider>) => {
      const provider = actual.createDockerProvider(...args);
      return {
        ...provider,
        create: (request: HandRequest, onStatus: Parameters<typeof provider.create>[1]) => {
          dockerRequests.push(request);
          return provider.create(request, onStatus);
        },
      };
    },
  };
});

vi.mock("../../cli.js", async (importOriginal) => {
  const original = process.exit;
  process.exit = (() => {}) as never;
  const mod = await importOriginal<typeof import("../../cli.js")>();
  await new Promise((r) => setTimeout(r, 0));
  process.exit = original;
  return mod;
});

const { runCli } = await import("../../cli.js");
const { runHands: actualRunHands } = await vi.importActual<typeof import("../hands.js")>("../hands.js");

const VERSION = "0.41.1";
const ID = "a1".repeat(32);
const ID2 = "c2".repeat(32);
const BRAIN_HOST = "b".repeat(12);
const BRAIN_ID = BRAIN_HOST + "e".repeat(52);
const KEY = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIBrain brain@agro";
const GIB = 1024 ** 3;
const PROJECT_SUFFIX = ["projects", "acme", "widget"];
const RECREATE_SOCKET_REFUSAL =
  "agro node recreate: --docker-socket: removed. Graduate the hand with `agro node recreate alpha --profile brain`\n";
const CREATE_SOCKET_REFUSAL = "agro node create: --docker-socket: removed. Use --profile brain\n";

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "agro-hands-docker-"));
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
  mode?: string;
  handName?: string;
  socket?: boolean;
  profile?: string;
  nanoCpus?: number;
  memory?: number;
  user?: string;
  hostFolder?: string;
}

interface FakeOptions {
  preflight?: RunResult | RunResult[];
  execResult?: RunResult;
  hands?: HandFixture[];
  memCaps?: number[];
  ncpu?: number;
  remotes?: Record<string, string>;
  brainNetworks?: string;
  marks?: Record<string, string>;
  imageMissing?: boolean;
  imageUser?: string;
  userInspect?: RunResult;
  diff?: string;
  live?: boolean;
  installSet?: string;
  volumes?: string[];
  handVolumes?: string[];
  forkTags?: string;
  volumeUsers?: string;
  failingScript?: string;
}

const ok = (stdout = ""): RunResult => ({ status: 0, stdout, stderr: "" });
const noSuch = (what: string): RunResult => ({ status: 1, stdout: "", stderr: `Error: No such container: ${what}\n` });

const nodeNameOf = (hand: HandFixture): string => hand.handName ?? hand.name.replace(/^agro-hand-/, "");

const volumeOf = (hand: HandFixture): string =>
  hand.name.startsWith("agro-hand-") ? `agro-hand-${nodeNameOf(hand)}` : `${nodeNameOf(hand)}_workspace`;

const labelFields = ({ user, hostFolder }: HandFixture): string[] =>
  hostFolder === undefined ? (user === undefined ? [] : [user]) : [user ?? "", hostFolder];

function inspectLine(hand: HandFixture): RunResult {
  return ok(
    [
      hand.id,
      `/${hand.name}`,
      hand.state ?? "running",
      `ghcr.io/mifunedev/mifunetu:${VERSION}`,
      hand.label ?? "1",
      nodeNameOf(hand),
      hand.spec ?? "n2",
      hand.mode ?? "host",
      hand.profile ?? "",
      hand.socket ? "/home/sandbox,/var/run/docker.sock," : "/home/sandbox,",
      ...labelFields(hand),
    ].join("\t") + "\n",
  );
}

function mountsJson(hand: HandFixture): string {
  const home =
    hand.hostFolder === undefined
      ? { Type: "volume", Name: volumeOf(hand), Destination: "/home/sandbox" }
      : { Type: "bind", Source: "/run/desktop/mnt/host/wsl/docker-desktop-bind-mounts/0f", Destination: "/home/sandbox" };
  const socket = { Type: "bind", Source: "/var/run/docker.sock", Destination: "/var/run/docker.sock" };
  return JSON.stringify(hand.socket ? [home, socket] : [home]);
}

function fakeDocker(options: FakeOptions = {}) {
  const calls: RunCall[] = [];
  const hands = (options.hands ?? []).map((hand) => ({ ...hand }));
  const docker = (args: string[]): RunResult => {
    const [first, second] = args;
    if (first === "version") {
      const preflight = options.preflight ?? ok("27.3.1\n");
      return Array.isArray(preflight) ? (preflight.length > 1 ? preflight.shift()! : preflight[0]) : preflight;
    }
    if (first === "info") return ok(`${25 * GIB} ${options.ncpu ?? 32}\n`);
    if (first === "image" && second === "inspect" && args[3] === NODE_USER_FORMAT) return ok(`${options.imageUser ?? ""}\n`);
    if (first === "image" && second === "inspect" && options.imageMissing) return { status: 1, stderr: "Error: No such image\n" };
    if (first === "context" && second === "inspect") return ok("unix:///var/run/docker.sock\n");
    if (first === "ps" && args.some((arg) => arg.startsWith("volume="))) return ok(options.volumeUsers ?? "");
    if (first === "ps" && args.includes(FOLDER_USERS_FORMAT)) {
      return ok(hands.map((hand) => `${hand.name}\t${hand.hostFolder ?? ""}\t\n`).join(""));
    }
    if (first === "ps" && args.includes("-q")) return ok(hands.map((hand) => hand.id).join("\n"));
    if (first === "ps") {
      return ok(
        hands
          .filter((hand) => (hand.label ?? "1") === "1")
          .map((hand) =>
            [
              hand.id,
              hand.name,
              hand.state ?? "running",
              nodeNameOf(hand),
              hand.spec ?? "n2",
              hand.mode ?? "host",
              hand.profile ?? "",
              ...labelFields(hand),
            ].join("\t"),
          )
          .join("\n") + "\n",
      );
    }
    if (first === "container" && second === "inspect") {
      const target = args[args.length - 1];
      if (args[3] === BRAIN_FORMAT && target === BRAIN_HOST) {
        const networks = options.brainNetworks ?? "agro-sbx-local_default agro-hands";
        return ok(`${[BRAIN_ID, "/agro-sbx-local", BRAIN_HOST, "", "", "/var/run/docker.sock,", networks].join("\t")}\n`);
      }
      if (args[3] === LIST_FORMAT) {
        return ok(
          hands
            .filter((hand) => args.slice(4).includes(hand.id))
            .map((hand) => `${[hand.id, hand.nanoCpus ?? 2_000_000_000, hand.memory ?? 4 * GIB, mountsJson(hand)].join("\t")}\n`)
            .join(""),
        );
      }
      const index = hands.findIndex((hand) => hand.name === target || hand.id === target);
      const found = hands[index];
      if (found === undefined) return noSuch(target);
      if (args[3] === INSPECT_FORMAT) return inspectLine(found);
      if (args[3] === NODE_USER_FORMAT) {
        return options.userInspect ?? ok(`${found.user ?? ""}\n`);
      }
      if (args[3] === BRAIN_FORMAT) {
        const mounts = "/home/sandbox,/var/run/docker.sock,";
        return ok(`${[found.id, `/${found.name}`, found.name, "1", nodeNameOf(found), mounts, "agro-hands"].join("\t")}\n`);
      }
      if (args[3] === MOUNTS_FORMAT) return ok(`${mountsJson(found)}\n`);
      if (args[3] === "{{.HostConfig.Memory}}") return ok(`${options.memCaps?.[index] ?? 2 * GIB}\n`);
      if (args[3] === "{{.HostConfig.NanoCpus}} {{.HostConfig.Memory}}") {
        return ok(`${found.nanoCpus ?? 2_000_000_000} ${found.memory ?? 4 * GIB}\n`);
      }
      return ok(`/${found.name}\n`);
    }
    if (first === "diff") return ok(options.diff ?? "");
    if (first === "run" && second === "-d") {
      const mode = args.includes("agro.hand.mode=container") ? "container" : "host";
      if (options.live) hands.push({ id: ID2, name: args[args.indexOf("--name") + 1], mode });
      return ok(`${ID2}\n`);
    }
    if (options.live && first === "rename") {
      const renamed = hands.find((hand) => hand.id === second);
      if (renamed !== undefined) renamed.name = args[2];
      return ok("");
    }
    if (options.live && first === "rm") {
      const at = hands.findIndex((hand) => hand.id === args[args.length - 1]);
      if (at >= 0) hands.splice(at, 1);
      return ok("");
    }
    if (first === "exec" && /^\/home\/[a-z]+\/\.agro\/install-set\.json$/.test(args.at(-1) ?? "")) return ok(options.installSet ?? "");
    if (first === "exec" && args.includes("test")) return { status: 1, stdout: "", stderr: "" };
    if (first === "exec" && args.at(-2) === "-lc" && args.at(-3) === "sh") return options.execResult ?? ok("");
    if (first === "exec" && options.failingScript !== undefined && args.at(-1)?.includes(options.failingScript)) {
      return { status: 7, stdout: "", stderr: `${options.failingScript} broke\n` };
    }
    if (first === "exec") return ok(`added 1 package\n${VERSION}\n`);
    if (first === "port") return ok("127.0.0.1:49153\n");
    if (first === "volume" && second === "inspect" && args[3] === '{{index .Labels "agro.hand.owner"}}') return ok("c0ffee\n");
    if (first === "volume" && second === "inspect") {
      const target = args[args.length - 1];
      const labeled = options.handVolumes?.includes(target) || hands.some((hand) => volumeOf(hand) === target);
      if (!labeled && !options.volumes?.includes(target)) {
        return { status: 1, stdout: "", stderr: `Error response from daemon: get ${target}: no such volume\n` };
      }
      if (args[3] === "{{.Name}}") return ok(`${target}\n`);
      return ok(labeled ? `1\t${target.replace(/^agro-hand-|_workspace$/g, "")}\n` : "\t\n");
    }
    if (first === "image" && second === "ls") return ok(options.forkTags ?? "");
    if (first === "network" && second === "inspect" && args[3] === "{{.Internal}}") return ok("false\n");
    if (first === "network" && second === "inspect") return ok("1\n");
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

function labelValues(args: string[]): string[] {
  return args.filter((_, i) => args[i - 1] === "--label");
}

const WORKSPACE_SCRIPT = "/home/sandbox/.local/bin/agro workspace create";
const harnessScript = (id: string) => `cd /home/sandbox/.agro/workspaces/harness && /home/sandbox/.local/bin/agro harness install ${id}`;
const isSetupScript = (script: string | undefined) => /workspace create|harness install/.test(script ?? "");

function setupScripts(calls: RunCall[], container: string): string[] {
  return dockerCalls(calls)
    .filter((args) => args[0] === "exec" && isSetupScript(args.at(-1)))
    .map((args) => {
      expect(args.slice(0, -1)).toEqual(["exec", "--user", "sandbox", container, "bash", "-lc"]);
      return args.at(-1)!;
    });
}

function harness(run: LifecycleRunner, overrides: Partial<HandsDeps> = {}, markers: string[] = []) {
  const home = tempDir();
  const root = join(home, ".agro", "workspaces", "harness");
  mkdirSync(join(root, ...PROJECT_SUFFIX, ".git"), { recursive: true });
  writeFileSync(join(home, ".agro", "config.json"), `${JSON.stringify({ version: 1, hands: { provider: "docker" } })}\n`, "utf8");
  const out: string[] = [];
  const err: string[] = [];
  const temps: string[] = [];
  const keyPath = join(home, ".ssh", "id_ed25519.pub");
  const deps: Partial<HandsDeps> = {
    env: {},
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
  const homeFolder = (name: string) => join(home, ".agro", "nodes", name);
  return { home, homeFolder, io, deps, temps, stdout: () => out.join(""), stderr: () => err.join("") };
}

const nextUpdate = (name: string) =>
  `next: run agro update --version ${VERSION} in the brain ${name}, because an older agro in its home volume rejects the new host name\n`;
const ALPHA: HandFixture = { id: ID, name: "alpha" };
const SSH_HOST_OPTIONS = ["-o", "StrictHostKeyChecking=accept-new", "-o", `HostKeyAlias=${ID}`];

describe("agro hands with hands.provider docker", () => {
  it("exits 2 when docker version fails and runs nothing else", async () => {
    const r = fakeDocker({ preflight: { status: 1, stderr: "Cannot connect to the Docker daemon\n" } });
    const h = harness(r.run);
    expect(await runHands(["list", "--provider", "docker"], h.io, h.deps)).toBe(2);
    expect(h.stderr()).toBe(
      "agro node: docker is not reachable: Cannot connect to the Docker daemon; start Docker or mount the Docker socket into this brain\n",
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

  it("lists the hand name, provider, profile, size, and status, with the limits of an old n2 hand", async () => {
    const r = fakeDocker({ hands: [ALPHA, { id: ID2, name: "beta", state: "exited", spec: "n4" }] });
    const h = harness(r.run);
    expect(await runHands(["list", "--provider", "docker"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe(
      "NAME   PROVIDER  PROFILE  SIZE   STATUS\n" +
        "alpha  docker    hand     2c/4g  running\n" +
        "beta   docker    hand     n4     exited\n",
    );
  });

  it("lists the spec and SSH host of each hand as JSON", async () => {
    const r = fakeDocker({ hands: [ALPHA, { id: ID2, name: "beta", state: "exited", spec: "n4" }] });
    const h = harness(r.run);
    expect(await runHands(["list", "--provider", "docker", "--json"], h.io, h.deps)).toBe(0);
    expect(JSON.parse(h.stdout())).toEqual([
      { name: "alpha", status: "running", spec: "n2", sshHost: "127.0.0.1", sshPort: 49153, installSet: null, provider: "docker", profile: "hand", size: "2c/4g", desc: null },
      { name: "beta", status: "exited", spec: "n4", sshHost: null, sshPort: null, installSet: null, provider: "docker", profile: "hand", size: "n4", desc: null },
    ]);
  });

  it("shows the install set of each running docker hand in list --json and reads no stopped hand", async () => {
    const set = {
      version: VERSION,
      integrity: "sha512-y69yeCKIqSd5gEYGvQO5ADPgQBin+anZEkwMI3AxjYNWu5aWH12wUtAC8PInb+HJyMDffUSsJRIuymM6MUIc4A==",
      provenance: "https://slsa.dev/provenance/v1",
      previous: null,
      baselayerContract: 1,
      harnesses: { claude: "2.1.3 (Claude Code)" },
      workspaces: { "/home/sandbox/.agro/workspaces/harness": "0123456789abcdef0123456789abcdef01234567" },
    };
    const r = fakeDocker({ hands: [ALPHA, { id: ID2, name: "beta", state: "exited" }], installSet: `${JSON.stringify(set)}\n` });
    const h = harness(r.run);
    expect(await runHands(["list", "--provider", "docker", "--json"], h.io, h.deps)).toBe(0);
    expect((JSON.parse(h.stdout()) as { installSet: unknown }[]).map((row) => row.installSet)).toEqual([set, null]);
    const reads = dockerCalls(r.calls).filter((args) => args[0] === "exec");
    expect(reads).toEqual([["exec", "--user", "sandbox", ID, "cat", "/home/sandbox/.agro/install-set.json"]]);
  });

  it("reads no install set for the plain list", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run);
    expect(await runHands(["list", "--provider", "docker"], h.io, h.deps)).toBe(0);
    expect(dockerCalls(r.calls).some((args) => args[0] === "exec")).toBe(false);
  });

  it("prints no hands when no container carries the label", async () => {
    const h = harness(fakeDocker({ hands: [{ id: ID, name: "alpha", label: "" }] }).run);
    expect(await runHands(["list", "--provider", "docker"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("no hands\n");
  });

  it("creates a capped hand and prints its name, status, spec, and SSH port", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "dev", "--spec", "n8"], h.io, h.deps)).toBe(0);
    const run = dockerCalls(r.calls).find((args) => args[0] === "run" && args[1] === "-d")!;
    expect(run).toEqual(expect.arrayContaining(["--name", "dev"]));
    expect(run.slice(run.indexOf("--memory"), run.indexOf("--cpus") + 2)).toEqual(["--memory", "8g", "--memory-swap", "8g", "--cpus", "4"]);
    expect(labelValues(run)).toContain("agro.hand.spec=n8");
    expect(run).toContain(`AGRO_HAND_PUBKEY=${KEY}`);
    expect(run).toEqual(expect.arrayContaining(["-e", "SANDBOX_NAME=dev"]));
    expect(labelValues(run)).toContain('devcontainer.metadata=[{"remoteUser":"sandbox"}]');
    expect(run[run.indexOf("--user") + 1]).toBe("root");
    expect(dockerCalls(r.calls)).toContainEqual(["exec", "--user", "sandbox", "dev", "bash", "-lc", expect.stringContaining(`@mifune/agro@${VERSION}`)]);
    expect(dockerCalls(r.calls)).toContainEqual([
      "exec",
      "--user",
      "sandbox",
      "-e",
      expect.stringMatching(/^AGRO_ZSHRC=.*\$SANDBOX_NAME/s),
      "dev",
      "sh",
      "-c",
      expect.stringContaining("test -s /home/sandbox/.zshrc"),
    ]);
    expect(h.stdout()).toBe(
      `name: dev\nstatus: running\nsize: n8\nssh host: 127.0.0.1\nssh port: 49153\nhome folder: ${h.homeFolder("dev")}\n`,
    );
  });

  it("creates n4 with 2 CPUs and 4 GiB without --spec", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "dev"], h.io, h.deps)).toBe(0);
    const run = dockerCalls(r.calls).find((args) => args[0] === "run" && args[1] === "-d")!;
    expect(run.slice(run.indexOf("--memory"), run.indexOf("--cpus") + 2)).toEqual(["--memory", "4g", "--memory-swap", "4g", "--cpus", "2"]);
    expect(labelValues(run)).toContain("agro.hand.spec=n4");
    expect(h.stdout()).toContain("size: n4\n");
    expect(h.stdout()).not.toContain("spec:");
  });

  it("prints the real size of a create with --memory 640m", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "dev", "--memory", "640m"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe(
      `name: dev\nstatus: running\nsize: 2c/640m\nssh host: 127.0.0.1\nssh port: 49153\nhome folder: ${h.homeFolder("dev")}\n`,
    );
  });

  it.each(["n1", "n3", "n128"])("exits 1 on --spec %s outside the table and runs no container", async (spec) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "dev", "--spec", spec], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain(`--spec must be one of n2, n4, n8, n16, n32, n64 (got "${spec}")`);
    expect(dockerCalls(r.calls).some((args) => args[0] === "run")).toBe(false);
  });

  it("exits 1 when the table CPUs of --spec pass the host CPU count", async () => {
    const r = fakeDocker({ ncpu: 2 });
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "dev", "--spec", "n8"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("--spec n8 needs 4 CPUs, above the host CPU count of 2");
    expect(dockerCalls(r.calls).some((args) => args[0] === "run")).toBe(false);
  });

  it("creates --spec n4 --cpus 3 with 3 CPUs, 4 GiB, and the n4 label", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "dev", "--spec", "n4", "--cpus", "3"], h.io, h.deps)).toBe(0);
    const run = dockerCalls(r.calls).find((args) => args[0] === "run" && args[1] === "-d")!;
    expect(run.slice(run.indexOf("--memory"), run.indexOf("--cpus") + 2)).toEqual(["--memory", "4g", "--memory-swap", "4g", "--cpus", "3"]);
    expect(labelValues(run)).toContain("agro.hand.spec=n4");
  });

  it("creates --memory=6g with 6 GiB and the CPUs of the default spec", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "dev", "--memory=6g"], h.io, h.deps)).toBe(0);
    const run = dockerCalls(r.calls).find((args) => args[0] === "run" && args[1] === "-d")!;
    expect(run.slice(run.indexOf("--memory"), run.indexOf("--cpus") + 2)).toEqual(["--memory", "6g", "--memory-swap", "6g", "--cpus", "2"]);
    expect(labelValues(run)).toContain("agro.hand.spec=n4");
  });

  it.each(["0", "-1", "abc", "33"])("exits 1 on --cpus %s and runs no container", async (cpus) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "dev", "--cpus", cpus], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain(`--cpus must be a positive number up to the host CPU count of 32, with at most two decimals (got "${cpus}")`);
    expect(dockerCalls(r.calls).some((args) => args[0] === "run")).toBe(false);
  });

  it.each(["0g", "1.5g", "4G", "256m", "abc"])("exits 1 on --memory %s and runs no container", async (memory) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "dev", "--memory", memory], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain(`--memory must be <N>g or <N>m with a positive integer N, at least 512m (got "${memory}")`);
    expect(dockerCalls(r.calls).some((args) => args[0] === "run")).toBe(false);
  });

  it("exits 1 when the --memory value passes the 75% admission limit", async () => {
    const r = fakeDocker({ hands: [ALPHA], memCaps: [10 * GIB] });
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "dev", "--memory", "10g"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("refusing n4: hand memory caps would total 20.0 GiB, above the 75% limit of 18.8 GiB of host memory");
    expect(dockerCalls(r.calls).some((args) => args[0] === "run")).toBe(false);
  });

  it("creates a hand with --project and pushes through the published port", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--name", "dev", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    const ssh = r.calls.find((c) => c.cmd === "ssh")!;
    expect(ssh.args.slice(0, 7)).toEqual([
      "-o",
      "StrictHostKeyChecking=accept-new",
      "-o",
      `HostKeyAlias=${ID2}`,
      "-o",
      "Port=49153",
      "--",
    ]);
    expect(ssh.args[7]).toBe("sandbox@127.0.0.1");
    const remote = r.calls.find((c) => c.cmd === "git" && c.args.includes("add"))!;
    expect(remote.args.slice(-3)).toEqual(["add", "hand-dev", "sandbox@127.0.0.1:projects/acme/widget"]);
    const push = r.calls.find((c) => c.cmd === "git" && c.args.includes("push"))!;
    expect(push.gitSsh).toBe(`ssh -o StrictHostKeyChecking=accept-new -o HostKeyAlias=${ID2} -o Port=49153`);
    expect(h.stdout()).toContain("remote: hand-dev\n");
    const addAt = r.calls.findIndex((c) => c.cmd === "git" && c.args.includes("add"));
    const markAt = r.calls.findIndex((c) => c.cmd === "git" && c.args[2] === "config");
    const pushAt = r.calls.findIndex((c) => c.cmd === "git" && c.args.includes("push"));
    expect(r.calls[markAt].args.slice(2)).toEqual(["config", "remote.hand-dev.agroHand", "docker"]);
    expect(addAt).toBeLessThan(markAt);
    expect(markAt).toBeLessThan(pushAt);
    expect(r.marks["hand-dev"]).toBe("docker");
  });

  it("repoints a marked host-mode remote in a container-mode create and reports it", async () => {
    const r = fakeDocker({
      remotes: { "hand-w1": "sandbox@127.0.0.1:projects/acme/widget" },
      marks: { "hand-w1": "docker" },
    });
    const h = harness(r.run, {}, ["/.dockerenv"]);
    expect(await runHands(["create", "--name", "w1", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    const remoteCalls = r.calls.filter((c) => c.cmd === "git" && c.args[2] === "remote").map((c) => c.args.slice(3));
    expect(remoteCalls).toEqual([
      ["add", "hand-w1", "sandbox@w1.agro-hands:projects/acme/widget"],
      ["get-url", "hand-w1"],
      ["set-url", "hand-w1", "sandbox@w1.agro-hands:projects/acme/widget"],
    ]);
    expect(r.remotes["hand-w1"]).toBe("sandbox@w1.agro-hands:projects/acme/widget");
    expect(r.marks["hand-w1"]).toBe("docker");
    expect(r.calls.some((c) => c.cmd === "git" && c.args.includes("push"))).toBe(true);
    expect(h.stdout()).toContain("remote: hand-w1\n");
    expect(h.stderr()).toBe(
      "agro node create: remote hand-w1 pointed sandbox@127.0.0.1:projects/acme/widget -> sandbox@w1.agro-hands:projects/acme/widget\n",
    );
  });

  it.each([
    ["x1", "sandbox@x1.agro-hands:projects/acme/widget"],
    ["dev", "sandbox@127.0.0.1:projects/other/repo"],
    ["foo", "foo.exe.xyz:projects/acme/widget"],
    ["w1", "sandbox@127.0.0.1:projects/acme/widget"],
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
    expect(h.stderr()).toBe(`agro node create: git remote add ${remote} failed: error: remote ${remote} already exists.\n`);
  });

  it("keeps a marked docker hand remote with the same URL without set-url or a notice", async () => {
    const r = fakeDocker({ remotes: { "hand-w1": "sandbox@127.0.0.1:projects/acme/widget" }, marks: { "hand-w1": "docker" } });
    const h = harness(r.run);
    expect(await runHands(["create", "--name", "w1", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    const remoteCalls = r.calls.filter((c) => c.cmd === "git" && c.args[2] === "remote").map((c) => c.args.slice(3));
    expect(remoteCalls).toEqual([
      ["add", "hand-w1", "sandbox@127.0.0.1:projects/acme/widget"],
      ["get-url", "hand-w1"],
    ]);
    const markAt = r.calls.findIndex((c) => c.cmd === "git" && c.args[2] === "config" && c.args[3] !== "--get");
    const pushAt = r.calls.findIndex((c) => c.cmd === "git" && c.args.includes("push"));
    expect(r.calls[markAt].args.slice(2)).toEqual(["config", "remote.hand-w1.agroHand", "docker"]);
    expect(markAt).toBeLessThan(pushAt);
    expect(r.marks["hand-w1"]).toBe("docker");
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
    expect(remoteCalls).toEqual([["add", "hand-7", "sandbox@calm-lynx:projects/acme/widget"], ["get-url", "hand-7"]]);
    expect(r.remotes["hand-7"]).toBe("sandbox@old.example:projects/acme/widget");
    expect(r.calls.some((c) => c.cmd === "git" && c.args.includes("push"))).toBe(false);
    expect(h.stderr()).toContain("agro node create: git remote add hand-7 failed: error: remote hand-7 already exists.\n");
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
    expect(h.stderr()).toBe(`agro node create: ${flagArgs[0]} applies only to console hands\n`);
    expect(r.calls).toEqual([]);
  });

  it("refuses --operator and check", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["list", "--provider", "docker", "--operator"], h.io, h.deps)).toBe(1);
    expect(await runHands(["check"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(
      "agro node list: --operator applies only to console hands\nagro node check: check applies only to console hands\n",
    );
    expect(r.calls).toEqual([]);
  });

  it("execs over SSH with the published port in host mode", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run);
    expect(await runHands(["exec", "alpha", "--project", "acme/widget", "--", "agro", "--version"], h.io, h.deps)).toBe(0);
    const ssh = r.calls.filter((c) => c.cmd === "ssh");
    expect(ssh.map((c) => c.args)).toEqual([
      [...SSH_HOST_OPTIONS, "-o", "Port=49153", "--", "sandbox@127.0.0.1", "bash -lc 'cd projects/acme/widget && agro --version'"],
    ]);
  });

  it.each(["/.dockerenv", "/run/.containerenv"])("execs over SSH by container name without a port in a brain with %s", async (marker) => {
    const r = fakeDocker({ hands: [{ ...ALPHA, mode: "container" }] });
    const h = harness(r.run, {}, [marker]);
    expect(await runHands(["exec", "alpha", "--", "true"], h.io, h.deps)).toBe(0);
    const ssh = r.calls.filter((c) => c.cmd === "ssh");
    expect(ssh.map((c) => c.args)).toEqual([[...SSH_HOST_OPTIONS, "--", "sandbox@alpha.agro-hands", "bash -lc true"]]);
    expect(dockerCalls(r.calls)).toContainEqual(["container", "inspect", "--format", BRAIN_FORMAT, BRAIN_HOST]);
    expect(dockerCalls(r.calls).some((args) => args[0] === "port")).toBe(false);
  });

  it("connects a recreated brain container to agro-hands before exec", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, mode: "container" }], brainNetworks: "agro-sbx-local_default" });
    const h = harness(r.run, {}, ["/.dockerenv"]);
    expect(await runHands(["exec", "alpha", "--", "true"], h.io, h.deps)).toBe(0);
    const connectAt = r.calls.findIndex((c) => c.cmd === "docker" && c.args[0] === "network" && c.args[1] === "connect");
    const sshAt = r.calls.findIndex((c) => c.cmd === "ssh");
    expect(r.calls[connectAt].args).toEqual(["network", "connect", "agro-hands", BRAIN_HOST]);
    expect(connectAt).toBeLessThan(sshAt);
    expect(r.calls[sshAt].args).toEqual([...SSH_HOST_OPTIONS, "--", "sandbox@alpha.agro-hands", "bash -lc true"]);
  });

  it("execs on a labeled hand as its user with only the accept-new and alias options", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, mode: "container", user: "mifune" }] });
    const h = harness(r.run, {}, ["/.dockerenv"]);
    expect(await runHands(["exec", "alpha", "--", "true"], h.io, h.deps)).toBe(0);
    const ssh = r.calls.filter((c) => c.cmd === "ssh");
    expect(ssh.map((c) => c.args)).toEqual([
      ["-o", "StrictHostKeyChecking=accept-new", "-o", `HostKeyAlias=${ID}`, "--", "mifune@alpha.agro-hands", "bash -lc true"],
    ]);
  });

  it("execs on an unlabeled hand as sandbox", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, mode: "container" }] });
    const h = harness(r.run, {}, ["/.dockerenv"]);
    expect(await runHands(["exec", "alpha", "--", "true"], h.io, h.deps)).toBe(0);
    expect(r.calls.find((c) => c.cmd === "ssh")?.args).toEqual([...SSH_HOST_OPTIONS, "--", "sandbox@alpha.agro-hands", "bash -lc true"]);
  });

  it("repoints a stored sandbox@ remote to the mifune user of a new node and reports the previous URL", async () => {
    const r = fakeDocker({
      imageUser: "mifune",
      remotes: { "hand-w1": "sandbox@127.0.0.1:projects/acme/widget" },
      marks: { "hand-w1": "docker" },
    });
    const h = harness(r.run);
    expect(await runHands(["create", "--name", "w1", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    const remoteCalls = r.calls.filter((c) => c.cmd === "git" && c.args[2] === "remote").map((c) => c.args.slice(3));
    expect(remoteCalls).toEqual([
      ["add", "hand-w1", "mifune@127.0.0.1:projects/acme/widget"],
      ["get-url", "hand-w1"],
      ["set-url", "hand-w1", "mifune@127.0.0.1:projects/acme/widget"],
    ]);
    expect(r.remotes["hand-w1"]).toBe("mifune@127.0.0.1:projects/acme/widget");
    expect(r.calls.find((c) => c.cmd === "ssh")?.args.slice(6, 8)).toEqual(["--", "mifune@127.0.0.1"]);
    expect(r.calls.some((c) => c.cmd === "git" && c.args.includes("push"))).toBe(true);
    expect(h.stderr()).toBe(
      "agro node create: remote hand-w1 pointed sandbox@127.0.0.1:projects/acme/widget -> mifune@127.0.0.1:projects/acme/widget\n",
    );
    const run = dockerCalls(r.calls).find((args) => args[0] === "run" && args[1] === "-d")!;
    expect(run).toEqual(expect.arrayContaining(["--label", "agro.node.user=mifune", "--mount", `type=bind,source=${h.homeFolder("w1")},target=/home/mifune`]));
  });

  it("refuses an unmarked stored sandbox@ remote of a new mifune node and names the destroy step", async () => {
    const r = fakeDocker({ imageUser: "mifune", remotes: { "hand-w1": "sandbox@127.0.0.1:projects/acme/widget" } });
    const h = harness(r.run);
    expect(await runHands(["create", "--name", "w1", "--project", "acme/widget"], h.io, h.deps)).toBe(1);
    const path = join(h.home, ".agro", "workspaces", "harness", ...PROJECT_SUFFIX);
    expect(h.stderr()).toBe(
      `agro node create: remote hand-w1 points at sandbox@127.0.0.1:projects/acme/widget, not mifune@127.0.0.1; run: git -C ${path} remote set-url hand-w1 mifune@127.0.0.1:projects/acme/widget; the hand exists: delete it with agro node destroy w1 --provider docker\n`,
    );
    expect(r.remotes["hand-w1"]).toBe("sandbox@127.0.0.1:projects/acme/widget");
    expect(r.marks).toEqual({});
    expect(r.calls.some((c) => c.cmd === "git" && c.args.includes("push"))).toBe(false);
  });

  it("prints the set-url command when fetch finds a stored sandbox@ remote of a mifune node", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, user: "mifune" }], remotes: { "hand-alpha": "sandbox@127.0.0.1:projects/acme/widget" } });
    const h = harness(r.run);
    expect(await runHands(["fetch", "alpha", "--project", "acme/widget"], h.io, h.deps)).toBe(1);
    const path = join(h.home, ".agro", "workspaces", "harness", ...PROJECT_SUFFIX);
    expect(h.stderr()).toBe(
      `agro node fetch: remote hand-alpha points at sandbox@127.0.0.1:projects/acme/widget, not mifune@127.0.0.1; run: git -C ${path} remote set-url hand-alpha mifune@127.0.0.1:projects/acme/widget\n`,
    );
    expect(r.calls.some((c) => c.cmd === "git" && c.args.includes("fetch"))).toBe(false);
  });

  it("refuses fetch from the legacy SSH host after recreate renames a container-mode hand and prints the set-url command", async () => {
    const r = fakeDocker({
      hands: [{ ...ALPHA, name: "agro-hand-alpha", mode: "container" }],
      remotes: { "hand-alpha": "sandbox@agro-hand-alpha:projects/acme/widget" },
      live: true,
    });
    const h = harness(r.run, {}, ["/.dockerenv"]);
    expect(await runHands(["fetch", "alpha", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    expect(await runHands(["recreate", "alpha"], h.io, h.deps)).toBe(0);
    const before = r.calls.length;
    expect(await runHands(["fetch", "alpha", "--project", "acme/widget"], h.io, h.deps)).toBe(1);
    const path = join(h.home, ".agro", "workspaces", "harness", ...PROJECT_SUFFIX);
    expect(h.stderr()).toBe(
      `agro node fetch: remote hand-alpha points at sandbox@agro-hand-alpha:projects/acme/widget, not sandbox@alpha.agro-hands; run: git -C ${path} remote set-url hand-alpha sandbox@alpha.agro-hands:projects/acme/widget\n`,
    );
    expect(r.calls.slice(before).some((c) => c.cmd === "git" && c.args.includes("fetch"))).toBe(false);
  });

  it("fetches through a stored remote that names the node user", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, user: "mifune" }], remotes: { "hand-alpha": "mifune@127.0.0.1:projects/acme/widget" } });
    const h = harness(r.run);
    expect(await runHands(["fetch", "alpha", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    expect(r.calls.some((c) => c.cmd === "git" && c.args.includes("fetch"))).toBe(true);
  });

  it("keeps each key and value type of list --json for a labeled and an unlabeled hand", async () => {
    const set = { version: VERSION, integrity: "sha512-AAAA", provenance: "https://slsa.dev/provenance/v1", previous: null, baselayerContract: 1 };
    const r = fakeDocker({
      hands: [{ ...ALPHA, user: "mifune" }, { id: ID2, name: "beta", state: "exited", spec: "n4" }],
      installSet: `${JSON.stringify(set)}\n`,
    });
    const h = harness(r.run);
    expect(await runHands(["list", "--provider", "docker", "--json"], h.io, h.deps)).toBe(0);
    const rows = JSON.parse(h.stdout()) as Record<string, unknown>[];
    const shape = (row: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(row).map(([name, value]) => [name, value === null ? "null" : typeof value]));
    expect(rows.map(shape)).toEqual([
      { name: "string", status: "string", spec: "string", sshHost: "string", sshPort: "number", installSet: "object", provider: "string", profile: "string", size: "string", desc: "null" },
      { name: "string", status: "string", spec: "string", sshHost: "null", sshPort: "null", installSet: "null", provider: "string", profile: "string", size: "string", desc: "null" },
    ]);
    expect(dockerCalls(r.calls).filter((args) => args[0] === "exec")).toEqual([
      ["exec", "--user", "mifune", ID, "cat", "/home/mifune/.agro/install-set.json"],
    ]);
  });

  it("points the TLS pull at the docker folder under the brain home", async () => {
    const r = fakeDocker({ imageMissing: true });
    const h = harness(r.run, { env: { DOCKER_HOST: "tcp://docker.internal:2376", DOCKER_TLS_VERIFY: "1" } }, ["/.dockerenv"]);
    expect(await runHands(["create", "--name", "dev"], h.io, h.deps)).toBe(0);
    const pull = r.calls.find((c) => c.cmd === "docker" && c.args[0] === "pull")!;
    expect(pull.certPath).toBe(join(h.home, ".docker"));
  });

  it("uses host mode on a VM with only the sandbox marker and no /.dockerenv", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run, { inContainer: () => true }, ["/etc/agro/sandbox"]);
    expect(await runHands(["exec", "alpha", "--", "true"], h.io, h.deps)).toBe(0);
    const ssh = r.calls.filter((c) => c.cmd === "ssh");
    expect(ssh.map((c) => c.args)).toEqual([[...SSH_HOST_OPTIONS, "-o", "Port=49153", "--", "sandbox@127.0.0.1", "bash -lc true"]]);
    expect(dockerCalls(r.calls).some((args) => args[3] === BRAIN_FORMAT)).toBe(false);
  });

  it("fetches the hand remote with the published port", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run);
    expect(await runHands(["fetch", "alpha", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    const fetch = r.calls.find((c) => c.cmd === "git" && c.args.includes("fetch"))!;
    expect(fetch.args.slice(-2)).toEqual(["fetch", "hand-alpha"]);
    expect(fetch.gitSsh).toBe(`ssh -o StrictHostKeyChecking=accept-new -o HostKeyAlias=${ID} -o Port=49153`);
  });

  it("pauses and resumes with docker stop and docker start", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run);
    expect(await runHands(["pause", "alpha"], h.io, h.deps)).toBe(0);
    expect(await runHands(["resume", "alpha"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("paused alpha\nresumed alpha\n");
    const writes = dockerCalls(r.calls).filter((args) => ["stop", "start"].includes(args[0]));
    expect(writes).toEqual([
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
    expect(calls[runAt]).toEqual(expect.arrayContaining(["-e", "SANDBOX_NAME=copy"]));
    expect(labelValues(calls[runAt])).toContain('devcontainer.metadata=[{"remoteUser":"sandbox"}]');
    expect(calls[runAt][calls[runAt].indexOf("--user") + 1]).toBe("root");
    const seedAt = calls.findIndex((args) => args[0] === "exec" && args[4]?.startsWith("AGRO_ZSHRC="));
    expect(seedAt).toBeGreaterThan(runAt);
    expect(calls[seedAt]).toEqual(expect.arrayContaining(["--user", "sandbox", "copy"]));
    expect(calls.some((args) => args[0] === "pause" || args[0] === "unpause")).toBe(false);
    expect(h.stdout()).toBe("name: copy\nstatus: running\nsize: n4\nssh host: 127.0.0.1\nssh port: 49153\n");
  });

  it("forks with --cpus 2 --memory 4g and gives the fork those limits", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, state: "exited", spec: "n8" }], memCaps: [8 * GIB] });
    const h = harness(r.run);
    expect(await runHands(["fork", "alpha", "--name", "copy", "--cpus", "2", "--memory", "4g"], h.io, h.deps)).toBe(0);
    const run = dockerCalls(r.calls).find((args) => args[0] === "run" && args[1] === "-d")!;
    expect(run.slice(run.indexOf("--memory"), run.indexOf("--cpus") + 2)).toEqual(["--memory", "4g", "--memory-swap", "4g", "--cpus", "2"]);
    expect(labelValues(run)).toContain("agro.hand.spec=n8");
  });

  it("destroys the container and its labeled volume", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run);
    expect(await runHands(["destroy", "alpha", "--yes"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("destroyed alpha\n");
    const writes = dockerCalls(r.calls).filter((args) => args[0] === "rm" || (args[0] === "volume" && args[1] === "rm"));
    expect(writes).toEqual([
      ["rm", "-f", ID],
      ["volume", "rm", "alpha_workspace"],
    ]);
  });

  it("still asks for confirmation before it destroys a hand without the socket", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const asked: string[] = [];
    const typed: string[] = [];
    const h = harness(r.run, {
      confirm: async (question: string) => {
        asked.push(question);
        return false;
      },
      interactive: () => true,
      ask: async (question: string) => {
        typed.push(question);
        return "alpha";
      },
    });
    expect(await runHands(["destroy", "alpha"], h.io, h.deps)).toBe(1);
    expect(asked).toEqual(["Destroy hand alpha?"]);
    expect(typed).toEqual([]);
    expect(h.stdout()).toBe("");
    expect(h.stderr()).toBe("agro node destroy: aborted — hand alpha unchanged\n");
    expect(dockerCalls(r.calls).some((args) => args[0] === "rm")).toBe(false);
  });

  it("refuses to destroy a container without the hand label", async () => {
    const r = fakeDocker({ hands: [{ id: ID, name: "alpha", label: "" }] });
    const h = harness(r.run);
    expect(await runHands(["destroy", "alpha", "--yes"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node destroy: refusing to destroy alpha: it is not labeled agro.hand=1\n");
    expect(dockerCalls(r.calls).some((args) => args[0] === "rm")).toBe(false);
  });

  function confirming() {
    const asked: string[] = [];
    return {
      asked,
      overrides: {
        confirm: async (question: string) => {
          asked.push(question);
          return true;
        },
      } satisfies Partial<HandsDeps>,
    };
  }
  const removes = (calls: RunCall[]) => dockerCalls(calls).filter((args) => args[1] === "rm" || args[0] === "rm");

  it("asks no question and reports a missing node without a container, a volume, or a fork image", async () => {
    const r = fakeDocker({ handVolumes: [] });
    const t = confirming();
    const h = harness(r.run, t.overrides);
    expect(await runHands(["destroy", "ghost"], h.io, h.deps)).toBe(1);
    expect(t.asked).toEqual([]);
    expect(h.stdout()).toBe("");
    expect(h.stderr()).toBe("agro node destroy: no docker hand named ghost\n");
    expect(removes(r.calls)).toEqual([]);
  });

  it.each(["ghost_workspace", "agro-hand-ghost"])("asks no question and names the kept volume %s of a missing node", async (volume) => {
    const r = fakeDocker({ handVolumes: [volume] });
    const t = confirming();
    const h = harness(r.run, t.overrides);
    expect(await runHands(["destroy", "ghost"], h.io, h.deps)).toBe(1);
    expect(t.asked).toEqual([]);
    expect(h.stderr()).toBe(
      `agro node destroy: no docker hand named ghost; volume ${volume} stays; it can hold kept data; mount it on a new node named ghost with --volume ${volume}, or delete it with docker volume rm ${volume}\n`,
    );
    expect(removes(r.calls)).toEqual([]);
  });

  it("asks before it removes the fork image of a missing node", async () => {
    const r = fakeDocker({ handVolumes: [], forkTags: "fork-1\n" });
    const t = confirming();
    const h = harness(r.run, t.overrides);
    expect(await runHands(["destroy", "ghost"], h.io, h.deps)).toBe(0);
    expect(t.asked).toEqual(["Destroy hand ghost?"]);
    expect(h.stdout()).toBe("destroyed ghost\n");
    expect(removes(r.calls)).toEqual([["image", "rm", "agro-hand-ghost:fork-1"]]);
  });
});

describe("agro node destroy <brain> asks for the typed name", () => {
  const BRAIN: HandFixture = { ...ALPHA, socket: true };
  const removals = (calls: RunCall[]) =>
    dockerCalls(calls).filter((args) => ["rm", "stop", "image"].includes(args[0]) || (args[0] === "volume" && args[1] === "rm"));

  function typing(answer: string, interactive = true) {
    const asked: string[] = [];
    const confirmed: string[] = [];
    return {
      asked,
      confirmed,
      overrides: {
        interactive: () => interactive,
        ask: async (question: string) => {
          asked.push(question);
          return answer;
        },
        confirm: async (question: string) => {
          confirmed.push(question);
          return true;
        },
      } satisfies Partial<HandsDeps>,
    };
  }

  it("names the container and the volume, asks for the typed name, and removes both on the right answer", async () => {
    const r = fakeDocker({ hands: [BRAIN] });
    const t = typing("alpha");
    const h = harness(r.run, t.overrides);
    expect(await runHands(["destroy", "alpha"], h.io, h.deps)).toBe(0);
    expect(t.asked).toEqual(["Type the brain name `alpha` to destroy it:"]);
    expect(t.confirmed).toEqual([]);
    expect(h.stdout()).toContain("removes the brain container alpha");
    expect(h.stdout()).toContain("deletes its home volume with everything in it:\n\n  alpha_workspace\n");
    expect(h.stdout()).toContain("destroyed the brain alpha: removed the container alpha and the volume alpha_workspace\n");
    expect(h.stderr()).toBe("");
    expect(removals(r.calls)).toEqual([
      ["rm", "-f", ID],
      ["volume", "rm", "alpha_workspace"],
    ]);
  });

  it.each(["", "ALPHA", "yes"])("aborts on the typed answer %j and removes nothing", async (answer) => {
    const r = fakeDocker({ hands: [BRAIN] });
    const t = typing(answer);
    const h = harness(r.run, t.overrides);
    expect(await runHands(["destroy", "alpha"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node destroy: aborted — nothing was removed\n");
    expect(removals(r.calls)).toEqual([]);
  });

  it("refuses without a terminal and without --yes and removes nothing", async () => {
    const r = fakeDocker({ hands: [BRAIN] });
    const t = typing("alpha", false);
    const h = harness(r.run, t.overrides);
    expect(await runHands(["destroy", "alpha"], h.io, h.deps)).toBe(1);
    expect(t.asked).toEqual([]);
    expect(h.stdout()).toBe("");
    expect(h.stderr()).toBe(
      "agro node destroy: refusing to destroy `alpha` without a terminal — re-run with --yes to confirm non-interactively\n",
    );
    expect(removals(r.calls)).toEqual([]);
  });

  it.each([["--yes"], ["-y"]])("skips the prompt under %s and removes the container and the volume", async (yes) => {
    const r = fakeDocker({ hands: [BRAIN] });
    const t = typing("", false);
    const h = harness(r.run, t.overrides);
    expect(await runHands(["destroy", "alpha", yes], h.io, h.deps)).toBe(0);
    expect(t.asked).toEqual([]);
    expect(t.confirmed).toEqual([]);
    expect(h.stdout()).toBe("destroyed the brain alpha: removed the container alpha and the volume alpha_workspace\n");
    expect(removals(r.calls)).toEqual([
      ["rm", "-f", ID],
      ["volume", "rm", "alpha_workspace"],
    ]);
  });

  it("removes the container and keeps the volume under --keep-volume --yes", async () => {
    const r = fakeDocker({ hands: [BRAIN] });
    const h = harness(r.run, typing("", false).overrides);
    expect(await runHands(["destroy", "alpha", "--keep-volume", "--yes"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("destroyed the brain alpha: removed the container alpha and kept the volume alpha_workspace\n");
    expect(removals(r.calls)).toEqual([["rm", "-f", ID]]);
  });

  it("routes agro node destroy <brain> --keep-volume --yes through runDestroyCommand to the brain removal", async () => {
    const { runDestroyCommand } = await vi.importActual<typeof import("../lifecycle.js")>("../lifecycle.js");
    const r = fakeDocker({ hands: [BRAIN] });
    const h = harness(r.run, typing("", false).overrides);
    expect(await runDestroyCommand({ bin: "agro", args: ["alpha", "--keep-volume", "--yes"], handsDeps: h.deps }, h.io)).toBe(0);
    expect(h.stderr()).toBe("");
    expect(h.stdout()).toBe("destroyed the brain alpha: removed the container alpha and kept the volume alpha_workspace\n");
    expect(removals(r.calls)).toEqual([["rm", "-f", ID]]);
  });

  it("refuses --keep-volume on a docker hand and removes nothing", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const t = typing("alpha");
    const h = harness(r.run, t.overrides);
    expect(await runHands(["destroy", "alpha", "--keep-volume"], h.io, h.deps)).toBe(1);
    expect(t.asked).toEqual([]);
    expect(t.confirmed).toEqual([]);
    expect(h.stderr()).toBe("agro node destroy: --keep-volume applies only to a docker brain\n");
    expect(removals(r.calls)).toEqual([]);
  });

  it.each(["console", "exedev"])("refuses --keep-volume with --provider %s before any call", async (provider) => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run, typing("alpha").overrides);
    expect(await runHands(["--provider", provider, "destroy", "alpha", "--keep-volume", "--yes"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node destroy: --keep-volume applies only to a docker brain\n");
    expect(r.calls).toEqual([]);
  });
});

describe("agro node refuses brain operations inside a brain", () => {
  const CONTRACT = "/etc/mifunetu-contract";
  const SOCKET_FILE = "/var/run/docker.sock";
  const IN_BRAIN = [CONTRACT, SOCKET_FILE];
  const SOCKET = "/var/run/docker.sock:/var/run/docker.sock";
  const refusal = (prefix: string, action: string, command: string) =>
    `${prefix}: refusing to ${action} inside a brain: only the host creates, recreates, or destroys a brain; run ${command} on the host\n`;
  const writes = (calls: RunCall[]) =>
    dockerCalls(calls).filter(
      (args) => ["rename", "run", "rm", "start", "stop"].includes(args[0]) || (args[0] === "volume" && args[1] === "rm"),
    );
  const startRun = (calls: RunCall[]) => dockerCalls(calls).find((args) => args[0] === "run" && args[1] === "-d");

  it.each([
    [["--profile", "brain"]],
    [["--profile=brain"]],
  ])("refuses create %j before the docker preflight", async (flag) => {
    const r = fakeDocker();
    const h = harness(r.run, {}, IN_BRAIN);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", ...flag], h.io, h.deps)).toBe(1);
    expect(h.stdout()).toBe("");
    expect(h.stderr()).toContain(
      refusal("agro node create", "create brain hb", "agro node create --provider docker --name hb --profile brain"),
    );
    expect(r.calls).toEqual([]);
  });

  it.each([[["--profile", "brain"]], [["--profile=brain"]]])("refuses recreate %j of a hand before any docker call", async (flag) => {
    const r = fakeDocker({ hands: [ALPHA], live: true });
    const h = harness(r.run, {}, IN_BRAIN);
    expect(await runHands(["recreate", "alpha", ...flag], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(
      refusal("agro node recreate", "recreate hand alpha to a brain", "agro node recreate alpha --provider docker --profile brain"),
    );
    expect(r.calls).toEqual([]);
  });

  it("refuses recreate --docker-socket of a hand inside a brain with the --profile brain refusal and no docker call", async () => {
    const r = fakeDocker({ hands: [ALPHA], live: true });
    const h = harness(r.run, {}, IN_BRAIN);
    expect(await runHands(["recreate", "alpha", "--docker-socket"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(RECREATE_SOCKET_REFUSAL);
    expect(r.calls).toEqual([]);
  });

  it.each([[["/.dockerenv"]], [["/run/.containerenv"]]])(
    "refuses recreate --profile brain inside a container with %j before any docker call",
    async (markers) => {
      const r = fakeDocker({ hands: [ALPHA], live: true });
      const h = harness(r.run, { inContainer: () => true }, markers);
      expect(await runHands(["recreate", "alpha", "--profile", "brain"], h.io, h.deps)).toBe(1);
      expect(h.stderr()).toBe(
        refusal("agro node recreate", "recreate hand alpha to a brain", "agro node recreate alpha --provider docker --profile brain"),
      );
      expect(r.calls).toEqual([]);
    },
  );

  it("refuses recreate of a brain after read calls only", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, socket: true }], live: true });
    const h = harness(r.run, {}, IN_BRAIN);
    expect(await runHands(["recreate", "alpha"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(refusal("agro node recreate", "recreate brain alpha", "agro node recreate alpha --provider docker"));
    expect(writes(r.calls)).toEqual([]);
    expect(dockerCalls(r.calls).every((args) => ["version", "container", "ps", "info", "context", "network"].includes(args[0]))).toBe(true);
  });

  it.each([[[]], [["--yes"]], [["-y"]], [["--keep-volume", "--yes"]]])("refuses destroy of a brain with %j and removes nothing", async (flags) => {
    const r = fakeDocker({ hands: [{ ...ALPHA, socket: true }] });
    const asked: string[] = [];
    const h = harness(
      r.run,
      {
        interactive: () => true,
        ask: async (question: string) => {
          asked.push(question);
          return "alpha";
        },
      },
      IN_BRAIN,
    );
    expect(await runHands(["destroy", "alpha", ...flags], h.io, h.deps)).toBe(1);
    expect(asked).toEqual([]);
    expect(h.stdout()).toBe("");
    expect(h.stderr()).toBe(refusal("agro node destroy", "destroy brain alpha", `agro node destroy alpha --provider docker${flags.includes("--keep-volume") ? " --keep-volume" : ""}`));
    expect(writes(r.calls)).toEqual([]);
  });

  it.each([
    ["alpha", []],
    ["alpha", ["--keep-volume"]],
    ["agro-hand-alpha", []],
  ])("refuses destroy of this brain with the host name %s and %j and names the host command", async (host, flags) => {
    const r = fakeDocker({ hands: [{ ...ALPHA, name: host, socket: true }] });
    const asked: string[] = [];
    const h = harness(
      r.run,
      {
        hostname: () => host,
        confirm: async (question: string) => {
          asked.push(question);
          return true;
        },
      },
      [...IN_BRAIN, "/.dockerenv"],
    );
    expect(await runHands(["destroy", "alpha", "--provider", "docker", ...flags], h.io, h.deps)).toBe(1);
    expect(asked).toEqual([]);
    expect(h.stdout()).toBe("");
    expect(h.stderr()).toBe(
      flags.length === 0
        ? "agro node destroy: refusing to destroy brain alpha inside a brain: only the host creates, recreates, or destroys a brain; run agro node destroy alpha --provider docker on the host\n"
        : "agro node destroy: refusing to destroy brain alpha inside a brain: only the host creates, recreates, or destroys a brain; run agro node destroy alpha --provider docker --keep-volume on the host\n",
    );
    expect(writes(r.calls)).toEqual([]);
  });

  it.each(["base", "hand"])("keeps create --profile %s inside a brain", async (profile) => {
    const r = fakeDocker();
    const h = harness(r.run, {}, IN_BRAIN);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", "--profile", profile], h.io, h.deps)).toBe(0);
    expect(startRun(r.calls)).not.toContain(SOCKET);
  });

  it("keeps recreate of a hand inside a brain", async () => {
    const r = fakeDocker({ hands: [ALPHA], live: true });
    const h = harness(r.run, {}, IN_BRAIN);
    expect(await runHands(["recreate", "alpha"], h.io, h.deps)).toBe(0);
    expect(startRun(r.calls)).not.toContain(SOCKET);
    expect(h.stderr()).toBe("");
  });

  it("keeps destroy of a hand inside a brain", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run, {}, IN_BRAIN);
    expect(await runHands(["destroy", "alpha", "--yes"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("destroyed alpha\n");
    expect(writes(r.calls)).toEqual([
      ["rm", "-f", ID],
      ["volume", "rm", "alpha_workspace"],
    ]);
  });

  it.each([[[CONTRACT]], [[SOCKET_FILE]], [["/etc/agro/sandbox", SOCKET_FILE]]])("treats %j as the host and keeps the brain create", async (markers) => {
    const r = fakeDocker();
    const h = harness(r.run, {}, markers);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", "--profile", "brain"], h.io, h.deps)).toBe(0);
    expect(startRun(r.calls)).toContain(SOCKET);
  });

  it("keeps the typed-name brain destroy on the host", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, socket: true }] });
    const h = harness(r.run, { interactive: () => false });
    expect(await runHands(["destroy", "alpha", "--yes"], h.io, h.deps)).toBe(0);
    expect(writes(r.calls)).toEqual([
      ["rm", "-f", ID],
      ["volume", "rm", "alpha_workspace"],
    ]);
  });

  it.each([[[]], [["--yes"]]])(
    "refuses destroy of a brain with %j from a registry sandbox with the socket and no contract",
    async (flags) => {
      const r = fakeDocker({ hands: [{ ...ALPHA, socket: true }] });
      const asked: string[] = [];
      const h = harness(
        r.run,
        {
          inContainer: () => true,
          interactive: () => true,
          ask: async (question: string) => {
            asked.push(question);
            return "alpha";
          },
        },
        ["/etc/agro/sandbox", SOCKET_FILE],
      );
      expect(await runHands(["destroy", "alpha", ...flags], h.io, h.deps)).toBe(1);
      expect(asked).toEqual([]);
      expect(h.stdout()).toBe("");
      expect(h.stderr()).toBe(refusal("agro node destroy", "destroy brain alpha", `agro node destroy alpha --provider docker${flags.includes("--keep-volume") ? " --keep-volume" : ""}`));
      expect(writes(r.calls)).toEqual([]);
    },
  );

  it("keeps destroy of a hand inside a container", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run, { inContainer: () => true }, ["/etc/agro/sandbox", SOCKET_FILE]);
    expect(await runHands(["destroy", "alpha", "--yes"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("destroyed alpha\n");
    expect(writes(r.calls)).toEqual([
      ["rm", "-f", ID],
      ["volume", "rm", "alpha_workspace"],
    ]);
  });

  it("states the host-only brain rule in the guards paragraph of the help", () => {
    const help = handsHelp("agro");
    expect(help).toContain("Only the host creates, recreates to, or destroys a docker brain");
  });
});

describe("agro hands help for docker", () => {
  it("lists docker among the providers and documents the docker section", () => {
    const help = handsHelp("agro");
    expect(help).toContain("--provider console|exedev|docker");
    expect(help).toContain("docker hands:");
    expect(help).toContain("A hand is the container <name>");
    expect(help).toContain("agro.hand=1");
    expect(help).toContain("n4 (2 CPUs, 4 GiB)");
    expect(help).toContain("75%");
    expect(help).toContain("docker version");
    expect(help).toContain("`exec` and `fetch` refuse a hand that a brain in\nthe other mode created.");
    expect(help).not.toContain("A verb refuses a hand");
    expect(help).toContain("Use `agro node fetch` or\n`agro node exec` for the remote.");
    expect(help).toContain("A plain `git fetch hand-<name>` does\nnot know the published port.");
    expect(help).toContain("A brain in a container reaches the hand at\n<name>.agro-hands on the agro-hands network, or at agro-hand-<name> for a\nlegacy container.");
    expect(help).toContain("The provider connects the brain container to that network.");
    expect(help).not.toContain("on the brain network");
    expect(help).toContain("`fork` needs a stopped source; run `agro node pause`\nfirst.");
    expect(help).toContain("/etc/ssh/agro_authorized_keys/<user>");
    expect(help).toContain("For docker hands, it connects to <user>@<name>.agro-hands, to\n<user>@agro-hand-<name> for a legacy container, or to <user>@127.0.0.1");
    expect(help).toContain("of the container, or sandbox for an older node without the label.");
    expect(help).not.toContain("<container name>");
    expect(help).toContain("/home/<user>/.agro/install-set.json");
    expect(help).toContain("needs a local Docker endpoint.");
  });

  it("states the accepted brain host names and the network rule of each", () => {
    const help = handsHelp("agro").replace(/\s+/g, " ");
    expect.soft(help).toContain("the first 12 characters of the container id, or the container name, which `create --profile brain` and `recreate --profile brain` set. The container name is <name>, or agro-hand-<name> for a legacy brain.");
    expect.soft(help).toContain("the container name, the configured host name, the labels agro.hand=1 and agro.hand.name, and the Docker socket mount.");
    expect.soft(help).toContain("The verbs refuse each other host name.");
    expect.soft(help).toContain("Only a brain container whose host name is its container name can use the default bridge network, or agro-hands as its only network, for example after `recreate --profile brain` of a hand.");
    expect.soft(help).toContain("Each other brain container needs a user-defined network other than agro-hands that is not internal.");
    expect.soft(help).toContain("The provider refuses host, none, and a brain with only internal networks (egress mode) for each host name.");
    expect.soft(help).not.toContain("`create` refuses the default bridge");
  });
});

describe("agro hands recreate with docker", () => {
  const DIRTY = ["C /etc", "A /etc/ssh/agro-host", "C /run", "A /run/sshd.pid", "C /root", "A /root/.cache/x", ""].join("\n");
  const ATTACH = 'devcontainer.metadata=[{"remoteUser":"sandbox"}]';
  const swaps = (calls: RunCall[]) =>
    dockerCalls(calls).filter((args) => ["stop", "rename", "rm", "start"].includes(args[0]) || (args[0] === "run" && args[1] === "-d"));

  it("exits 1, lists each changed path, and changes nothing without --discard-container-changes", async () => {
    const r = fakeDocker({ hands: [ALPHA], diff: DIRTY, live: true });
    const h = harness(r.run);
    expect(await runHands(["recreate", "alpha"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("agro node recreate: hand alpha has 2 container changes outside /home/sandbox\n");
    expect(h.stderr()).toContain("  C /root\n  A /root/.cache/x\n");
    expect(h.stderr()).not.toContain("/etc");
    expect(h.stderr()).not.toContain("/run");
    expect(h.stderr()).toContain("rerun with --discard-container-changes to discard them");
    expect(swaps(r.calls)).toEqual([]);
    expect(h.stdout()).toBe("");
  });

  it("lists the same paths, recreates at the current spec, keeps the volume, and agro shell connects to the new container", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, spec: "n4", nanoCpus: 4_000_000_000, memory: 8 * GIB }], diff: DIRTY, live: true });
    const h = harness(r.run);
    expect(await runHands(["recreate", "alpha", "--discard-container-changes"], h.io, h.deps)).toBe(0);
    expect(h.stderr()).toContain("  C /root\n  A /root/.cache/x\n");
    expect(h.stderr()).toContain("agro node recreate: discarded 2 container changes of hand alpha\n");
    const steps = swaps(r.calls);
    expect(steps.map((args) => args.slice(0, 2).join(" "))).toEqual([`stop ${ID}`, `rename ${ID}`, "run -d", `rm ${ID}`]);
    const run = steps[2];
    expect(labelValues(run)).toEqual(expect.arrayContaining(["agro.hand=1", "agro.hand.name=alpha", "agro.hand.spec=n4", "agro.hand.mode=host", ATTACH]));
    expect(run).toEqual(expect.arrayContaining(["--name", "alpha", "-v", "alpha_workspace:/home/sandbox", "-e", "SANDBOX_NAME=alpha", "--cpus", "4", "--memory", "8g", "-p", "127.0.0.1::22"]));
    expect(run[run.indexOf("--user") + 1]).toBe("root");
    expect(dockerCalls(r.calls).some((args) => args[0] === "exec" && args[4]?.startsWith("AGRO_ZSHRC="))).toBe(true);
    expect(dockerCalls(r.calls).some((args) => args[0] === "volume" && args[1] === "rm")).toBe(false);
    expect(h.stdout()).toBe("name: alpha\nstatus: running\nsize: 4c/8g\nssh host: 127.0.0.1\nssh port: 49153\n");

    const registry = tempDir();
    vi.stubEnv("AGRO_HOME", registry);
    try {
      const shell: string[][] = [];
      const sources = () => allHandSources(h.io, h.deps).filter((source) => source.provider === "docker");
      const code = await runShellCommand(
        {
          bin: "agro",
          name: "alpha",
          run: (cmd, args) => {
            shell.push([cmd, ...args]);
            return { status: 0 };
          },
          handSources: sources,
        },
        { stdout: () => {}, stderr: () => {} },
      );
      expect(code).toBe(0);
      expect(shell).toEqual([
        ["ssh", "-t", "-o", "StrictHostKeyChecking=accept-new", "-o", `HostKeyAlias=${ID2}`, "-o", "Port=49153", "--", "sandbox@127.0.0.1", HAND_LOGIN_SHELL],
      ]);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("prints counts per path prefix before the full list of a long change list", async () => {
    const paths = Array.from({ length: 25 }, (_, i) => `A /root/.vscode-server/f${String(i).padStart(2, "0")}`);
    const r = fakeDocker({ hands: [ALPHA], diff: [...paths, "C /usr/local/bin/tool", ""].join("\n") });
    const h = harness(r.run);
    expect(await runHands(["recreate", "alpha"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("counts by path prefix:\n  25 /root/.vscode-server\n  1 /usr/local\n");
    expect(h.stderr()).toContain("  A /root/.vscode-server/f24\n  C /usr/local/bin/tool\n");
  });

  it("recreates a hand whose diff holds only start script writes and the docker-init mount point, and lists nothing", async () => {
    const diff = ["C /etc", "A /etc/ssh/agro-host", "C /run", "A /run/sshd.pid", "C /usr", "C /usr/sbin", "A /usr/sbin/docker-init", ""].join("\n");
    const r = fakeDocker({ hands: [ALPHA], diff, live: true });
    const h = harness(r.run);
    expect(await runHands(["recreate", "alpha"], h.io, h.deps)).toBe(0);
    expect(h.stderr()).toBe("");
    expect(swaps(r.calls).map((args) => args.slice(0, 2).join(" "))).toEqual([`stop ${ID}`, `rename ${ID}`, "run -d", `rm ${ID}`]);
  });

  it.each([
    [["recreate", "alpha", "--provider", "console"], "recreate applies only to docker hands; use --provider docker"],
    [["recreate", "alpha", "--provider", "exedev"], "recreate applies only to docker hands; use --provider docker"],
    [["recreate", "alpha", "--discard-container-changes", "--provider", "exedev"], "--discard-container-changes applies only to docker hands"],
    [["pause", "alpha", "--discard-container-changes", "--provider", "console"], "--discard-container-changes applies only to docker hands"],
  ])("refuses %j outside the docker provider", async (args, error) => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run);
    expect(await runHands(args, h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain(`: ${error}\n`);
    expect(r.calls).toEqual([]);
  });

  it("keeps a stopped hand stopped: it stops the new container before it removes the old one", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, state: "exited" }], live: true });
    const h = harness(r.run);
    expect(await runHands(["recreate", "alpha"], h.io, h.deps)).toBe(0);
    expect(swaps(r.calls).map((args) => args.slice(0, 2).join(" "))).toEqual([`rename ${ID}`, "run -d", `stop ${ID2}`, `rm ${ID}`]);
    expect(dockerCalls(r.calls).some((args) => args[0] === "volume" && args[1] === "rm")).toBe(false);
  });

  it("restores the backup of an interrupted recreate and recreates nothing in the same call", async () => {
    const backup: HandFixture = { id: ID, name: "alpha-recreate-old", handName: "alpha", state: "exited" };
    const r = fakeDocker({ hands: [backup], live: true });
    const h = harness(r.run);
    expect(await runHands(["recreate", "alpha"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("restored hand alpha from an interrupted recreate\n");
    expect(swaps(r.calls)).toEqual([["rename", ID, "alpha"]]);
    expect(dockerCalls(r.calls).some((args) => args[0] === "diff" || (args[0] === "volume" && args[1] === "rm"))).toBe(false);
  });

  it("exits 1 and names both containers when the hand name and the backup both exist", async () => {
    const backup: HandFixture = { id: ID, name: "alpha-recreate-old", handName: "alpha", state: "exited" };
    const r = fakeDocker({ hands: [{ id: ID2, name: "alpha" }, backup], live: true });
    const h = harness(r.run);
    expect(await runHands(["recreate", "alpha"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(
      `agro node recreate: hand alpha has an interrupted recreate: alpha (${ID2}) and alpha-recreate-old (${ID}) both exist; check alpha, then run docker rm alpha-recreate-old\n`,
    );
    expect(swaps(r.calls)).toEqual([]);
  });

  it.each([
    { from: "agro-hand-alpha", socket: true, flags: [], next: nextUpdate("alpha") },
    { from: "agro-hand-alpha", socket: false, flags: ["--profile", "brain"], next: nextUpdate("alpha") },
    { from: "agro-hand-alpha", socket: false, flags: [], next: "" },
    { from: "alpha", socket: true, flags: [], next: "" },
    { from: "alpha", socket: false, flags: ["--profile", "brain"], next: nextUpdate("alpha") },
  ])("recreates $from with socket $socket and $flags as alpha and ends with the next line $next", async ({ from, socket, flags, next }) => {
    const r = fakeDocker({ hands: [{ ...ALPHA, name: from, socket }], live: true });
    const h = harness(r.run);
    expect(await runHands(["recreate", "alpha", ...flags], h.io, h.deps)).toBe(0);
    const steps = swaps(r.calls);
    expect(steps[1]).toEqual(["rename", ID, `${from}-recreate-old`]);
    expect(steps[2]).toEqual(expect.arrayContaining(["--name", "alpha", "--hostname", "alpha", "-v", `${from === "alpha" ? "alpha_workspace" : from}:/home/sandbox`]));
    expect(h.stdout().split("ssh port: 49153\n")[1]).toBe(`${socket || flags.length > 0 ? "docker socket: mounted\n" : ""}${next}`);
  });

  it.each([[["--profile", "brain"]], [["--profile=brain"]]])(
    "graduates a hand to a brain with %j: same name, same volume, the socket mounted",
    async (flag) => {
      const r = fakeDocker({ hands: [ALPHA], live: true });
      const h = harness(r.run);
      expect(await runHands(["recreate", "alpha", ...flag], h.io, h.deps)).toBe(0);
      const run = swaps(r.calls).find((args) => args[0] === "run")!;
      expect(run).toEqual(
        expect.arrayContaining(["--name", "alpha", "-v", "alpha_workspace:/home/sandbox", "-v", "/var/run/docker.sock:/var/run/docker.sock"]),
      );
      expect(labelValues(run)).toContain("agro.hand.profile=brain");
      expect(dockerCalls(r.calls).some((args) => args[0] === "volume" && args[1] === "rm")).toBe(false);
      expect(h.stdout()).toBe(`name: alpha\nstatus: running\nsize: 2c/4g\nssh host: 127.0.0.1\nssh port: 49153\ndocker socket: mounted\n${nextUpdate("alpha")}`);
    },
  );

  it("exits 1 and mounts no socket when the recreate of a graduation refuses", async () => {
    const r = fakeDocker({ hands: [ALPHA], diff: DIRTY, live: true });
    const h = harness(r.run);
    expect(await runHands(["recreate", "alpha", "--profile", "brain"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("rerun with --discard-container-changes to discard them");
    expect(swaps(r.calls)).toEqual([]);
    expect(dockerCalls(r.calls).some((args) => args.includes("/var/run/docker.sock:/var/run/docker.sock"))).toBe(false);
  });

  it("graduates with --profile brain and --discard-container-changes in either order", async () => {
    const r = fakeDocker({ hands: [ALPHA], diff: DIRTY, live: true });
    const h = harness(r.run);
    expect(await runHands(["recreate", "--profile", "brain", "alpha", "--discard-container-changes"], h.io, h.deps)).toBe(0);
    const run = swaps(r.calls).find((args) => args[0] === "run")!;
    expect(run).toEqual(expect.arrayContaining(["-v", "/var/run/docker.sock:/var/run/docker.sock"]));
    expect(h.stdout()).toContain("docker socket: mounted\n");
  });

  it.each([
    [["--profile", "hand"], "recreate accepts only --profile brain (got --profile hand); a plain recreate keeps the profile of the node"],
    [["--profile=base"], "recreate accepts only --profile brain (got --profile base); a plain recreate keeps the profile of the node"],
    [["--profile", "agro"], "recreate accepts only --profile brain (got --profile agro); a plain recreate keeps the profile of the node"],
    [["--profile"], "--profile requires a value"],
    [["--profile="], "--profile requires a value"],
  ])("refuses recreate alpha %j before any docker call", async (flag, error) => {
    const r = fakeDocker({ hands: [ALPHA], live: true });
    const h = harness(r.run);
    expect(await runHands(["recreate", "alpha", ...flag], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro node recreate: ${error}\n`);
    expect(r.calls).toEqual([]);
  });

  it.each([
    [["recreate", "alpha", "--docker-socket"]],
    [["recreate", "alpha", "--discard-container-changes", "--docker-socket"]],
    [["recreate", "alpha", "--docker-socket", "--help"]],
  ])("refuses %j with exit 1, names agro node recreate alpha --profile brain, and runs no docker call", async (argv) => {
    const r = fakeDocker({ hands: [ALPHA], live: true });
    const h = harness(r.run);
    expect(await runHands([...argv], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(RECREATE_SOCKET_REFUSAL);
    expect(h.stdout()).toBe("");
    expect(r.calls).toEqual([]);
  });

  it("keeps the socket of a brain on a later plain recreate and exits 0", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, socket: true }], live: true });
    const h = harness(r.run);
    expect(await runHands(["recreate", "alpha"], h.io, h.deps)).toBe(0);
    const run = swaps(r.calls).find((args) => args[0] === "run")!;
    expect(run).toEqual(expect.arrayContaining(["-v", "/var/run/docker.sock:/var/run/docker.sock"]));
    expect(h.stdout()).toContain("docker socket: mounted\n");
  });

  it("recreates a container-mode hand on the host and keeps the container mode", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, mode: "container" }], live: true });
    const h = harness(r.run);
    expect(await runHands(["recreate", "alpha"], h.io, h.deps)).toBe(0);
    const run = swaps(r.calls).find((args) => args[0] === "run")!;
    expect(labelValues(run)).toContain("agro.hand.mode=container");
    expect(labelValues(run)).not.toContain("agro.hand.mode=host");
    expect(run).toEqual(expect.arrayContaining(["--network", "agro-hands", "-e", "SANDBOX_NETWORK=agro-hands"]));
    expect(run).not.toContain("-p");
    expect(dockerCalls(r.calls).some((args) => args[0] === "network" && args[1] === "connect")).toBe(false);
  });

  it("graduates a container-mode hand on the host with --profile brain and keeps the container mode", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, mode: "container" }], live: true });
    const h = harness(r.run);
    expect(await runHands(["recreate", "alpha", "--profile", "brain"], h.io, h.deps)).toBe(0);
    const run = swaps(r.calls).find((args) => args[0] === "run")!;
    expect(run).toEqual(expect.arrayContaining(["-v", "/var/run/docker.sock:/var/run/docker.sock", "--network", "agro-hands"]));
    expect(labelValues(run)).toContain("agro.hand.mode=container");
    expect(run).not.toContain("-p");
    expect(h.stdout()).toContain("docker socket: mounted\n");
  });

  it("refuses recreate --profile brain outside the docker provider", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run);
    expect(await runHands(["recreate", "alpha", "--profile", "brain", "--provider", "exedev"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain(": recreate applies only to docker hands; use --provider docker\n");
    expect(r.calls).toEqual([]);
  });

  it("refuses recreate of a host-mode hand from a brain in container mode and names the host", async () => {
    const r = fakeDocker({ hands: [ALPHA], live: true });
    const h = harness(r.run, { inContainer: () => true }, ["/.dockerenv"]);
    expect(await runHands(["recreate", "alpha"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(
      "agro node recreate: hand alpha was created by a brain in host mode; run this verb from a brain in host mode or run it from the host\n",
    );
    expect(swaps(r.calls)).toEqual([]);
  });

  it("refuses --docker-socket outside the docker provider with the same refusal", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run);
    expect(await runHands(["recreate", "alpha", "--docker-socket", "--provider", "exedev"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(RECREATE_SOCKET_REFUSAL);
    expect(r.calls).toEqual([]);
  });

  it("documents recreate in the help", () => {
    const help = handsHelp("agro");
    expect(help).toContain("agro node recreate <hand> [--discard-container-changes] [--profile brain]\n");
    expect(help).toContain("`recreate` replaces the container of a docker hand");
    expect(help).toContain("`recreate --profile brain` graduates a hand to a brain");
    expect(help.replace(/\s+/g, " ")).toContain("`recreate` accepts only --profile brain: a plain `recreate` keeps the profile of the node.");
    expect(help).not.toContain("recreate --docker-socket");
    expect(help).toContain("The host recreates a hand of either mode");
  });
});

describe("agro node create --profile brain on the host", () => {
  const SOCKET = "/var/run/docker.sock:/var/run/docker.sock";
  const BRAIN: HandFixture = { id: ID2, name: "hb", socket: true };
  const brainRun = (calls: RunCall[]) => dockerCalls(calls).find((args) => args[0] === "run" && args[1] === "-d")!;

  it("starts mifunetu in host mode with the socket, the home folder, docker-init, and the brain start script, then installs agro", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", "--profile", "brain"], h.io, h.deps)).toBe(0);
    const run = brainRun(r.calls);
    expect(run).toEqual(
      expect.arrayContaining(["--name", "hb", "--mount", `type=bind,source=${h.homeFolder("hb")},target=/home/sandbox`, "-v", SOCKET, "-e", `SANDBOX_VOLUME=${h.homeFolder("hb")}`, "-p", "127.0.0.1::22", "--init"]),
    );
    expect(labelValues(run)).toContain("agro.hand.mode=host");
    expect(run[run.indexOf("--user") + 1]).toBe("root");
    expect(run.slice(-4, -1)).toEqual(["sh", `ghcr.io/mifunedev/mifunetu:${VERSION}`, "-c"]);
    expect(run.at(-1)).toMatch(/cc-safety-net@.* && .*exec \/usr\/sbin\/sshd -D -e$/);
    const execs = dockerCalls(r.calls).filter((args) => args[0] === "exec");
    const install = execs.findIndex((args) => args.at(-1)?.includes(`@mifune/agro@${VERSION}`));
    expect(execs[0].slice(0, 4)).toEqual(["exec", "--user", "root", "hb"]);
    expect(install).toBeGreaterThan(0);
    expect(execs.some((args) => args.at(-1)?.includes("install-set.json"))).toBe(true);
    expect(h.stdout()).toBe(
      `name: hb\nstatus: running\nsize: n4\nssh host: 127.0.0.1\nssh port: 49153\ndocker socket: mounted\nharness: claude\nhome folder: ${h.homeFolder("hb")}\n`,
    );
  });

  it("mounts no socket and prints no socket line without --profile brain", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb"], h.io, h.deps)).toBe(0);
    expect(brainRun(r.calls)).not.toContain(SOCKET);
    expect(h.stdout()).not.toContain("docker socket");
  });

  it.each([
    [["create", "--provider", "docker", "--name", "hb", "--docker-socket"]],
    [["create", "--provider", "docker", "--name", "hb", "--docker-socket", "--profile", "brain"]],
    [["create", "--provider", "docker", "--name", "hb", "--profile", "hand", "--docker-socket"]],
    [["create", "--provider", "docker", "--name", "hb", "--docker-socket=true"]],
    [["create", "--provider", "docker", "--name", "hb", "--docker-socket", "--help"]],
    [["create", "--provider", "console", "--name", "hb", "--docker-socket"]],
    [["create", "--provider", "exedev", "--name", "hb", "--docker-socket"]],
  ])("refuses %j with exit 1, names --profile brain, and runs nothing", async (argv) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands([...argv], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(CREATE_SOCKET_REFUSAL);
    expect(h.stdout()).toBe("");
    expect(r.calls).toEqual([]);
  });

  it("lists the brain on the host with agro hands list", async () => {
    const r = fakeDocker({ hands: [BRAIN] });
    const h = harness(r.run);
    expect(await runHands(["list", "--provider", "docker"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("NAME  PROVIDER  PROFILE  SIZE   STATUS\nhb    docker    brain    2c/4g  running\n");
  });

  it("lists the brain on the host in the provider fan-out of agro hands list", async () => {
    const r = fakeDocker({ hands: [BRAIN] });
    const h = harness(r.run);
    const sources = allHandSources(h.io, h.deps).filter((source) => source.provider === "docker");
    const { listAllHands } = await import("../hands.js");
    const fanOut = await listAllHands({ sources, stderr: h.io.stderr });
    expect(fanOut.rows.map((row) => [row.provider, row.hand.name, row.hand.profile, row.hand.size, row.hand.sshDest])).toEqual([
      ["docker", "hb", "brain", "2c/4g", "sandbox@127.0.0.1"],
    ]);
  });

  it("opens a login shell as user sandbox on the brain with agro shell on the host", async () => {
    const r = fakeDocker({ hands: [BRAIN] });
    const h = harness(r.run);
    const registry = tempDir();
    vi.stubEnv("AGRO_HOME", registry);
    try {
      const shell: string[][] = [];
      const code = await runShellCommand(
        {
          bin: "agro",
          name: "hb",
          run: (cmd, args) => {
            shell.push([cmd, ...args]);
            return { status: 0 };
          },
          handSources: () => allHandSources(h.io, h.deps).filter((source) => source.provider === "docker"),
        },
        { stdout: () => {}, stderr: () => {} },
      );
      expect(code).toBe(0);
      expect(shell).toEqual([
        ["ssh", "-t", "-o", "StrictHostKeyChecking=accept-new", "-o", `HostKeyAlias=${ID2}`, "-o", "Port=49153", "--", "sandbox@127.0.0.1", HAND_LOGIN_SHELL],
      ]);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("prints the old and the new meaning of an explicit --spec on create", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "dev", "--spec", "n8"], h.io, h.deps)).toBe(0);
    expect(h.stderr()).toContain(
      "agro node create: --spec n8 on docker now means 4 CPUs and 8 GiB; it meant 8 CPUs and 16 GiB before this release\n",
    );
    expect(h.stderr().match(/before this release/g)).toHaveLength(1);
  });

  it("prints the old and the new meaning of an explicit --spec on fork", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, state: "exited" }] });
    const h = harness(r.run);
    expect(await runHands(["fork", "alpha", "--name", "copy", "--spec=n8"], h.io, h.deps)).toBe(0);
    expect(h.stderr()).toContain(
      "agro node fork: --spec n8 on docker now means 4 CPUs and 8 GiB; it meant 8 CPUs and 16 GiB before this release\n",
    );
  });

  it.each([
    [["create", "--provider", "docker", "--name", "dev"]],
    [["create", "--provider", "docker", "--name", "dev", "--cpus", "2"]],
    [["fork", "alpha", "--name", "copy"]],
  ])("prints no size notice without --spec: %j", async (args) => {
    const r = fakeDocker({ hands: [{ ...ALPHA, state: "exited" }] });
    const h = harness(r.run);
    expect(await runHands(args, h.io, h.deps)).toBe(0);
    expect(h.stderr()).not.toContain("before this release");
  });

  it("documents the docker size table, the default, --cpus, and --memory in the help", () => {
    const help = handsHelp("agro");
    const prose = help.replace(/\s+/g, " ");
    expect(help).toContain(
      "agro node create --provider docker [--name <name>] [--spec <spec>] [--profile base|hand|brain] [--cpus <n>] [--memory <size>]",
    );
    expect(help).toContain("agro node fork <hand> --provider docker [--spec <spec>] [--cpus <n>] [--memory <size>] [--name <name>]");
    expect(help).toContain("agro node fork <hand> [--spec <spec>] [--name <name>]\n");
    expect(prose).toContain(
      "`--spec` takes n2 (1 CPU, 2 GiB), n4 (2 CPUs, 4 GiB), n8 (4 CPUs, 8 GiB), n16 (4 CPUs, 16 GiB), n32 (8 CPUs, 32 GiB), or n64 (8 CPUs, 64 GiB).",
    );
    expect(prose).toContain("The default is n4.");
    expect(prose).toContain("`--cpus <n>` sets the CPUs: a positive number up to the host CPU count, with at most two decimals.");
    expect(prose).toContain("`--memory <size>` sets the memory: <N>g or <N>m, at least 512m.");
    expect(prose).toContain("Each flag replaces the value of the spec.");
    expect(prose).toContain("The fork keeps the CPU and memory limits of the source unless --spec, --cpus, or --memory is given.");  });

  it("documents create --profile brain and the removed --docker-socket in the help", () => {
    const help = handsHelp("agro");
    expect(help).toContain("agro node create --provider docker [--name <name>] [--spec <spec>] [--profile base|hand|brain]");
    expect(help).toContain("agro node create [--name <name>] [--spec <spec>] [--profile base|hand|brain]");
    expect(help).toContain("`create --profile brain` creates a brain");
    expect(help).toContain("`--docker-socket` is removed: use `--profile brain`.");
    expect(help).not.toContain("for one release");
    expect(help).not.toContain("is an alias");
    expect(help).toContain("The profile defaults to hand.");
    expect(help).toContain("A hand serves the dev environment");
    expect(help).toContain("A base\nruns build and test: it has no sshd and no agro");
    expect(help).toContain("A brain holds\nthe host Docker socket.");
    expect(help).toContain("agro node recreate <hand> [--discard-container-changes] [--profile brain]\n");
  });
});

describe("agro node create --provider docker --profile", () => {
  const SOCKET = "/var/run/docker.sock:/var/run/docker.sock";
  const startRun = (calls: RunCall[]) => dockerCalls(calls).find((args) => args[0] === "run" && args[1] === "-d");

  it.each([[["--profile", "brain"]], [["--profile=brain"]]])("starts a brain with the socket for %j and prints nothing on stderr", async (flag) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", ...flag], h.io, h.deps)).toBe(0);
    expect(startRun(r.calls)).toContain(SOCKET);
    expect(h.stdout()).toContain("docker socket: mounted\n");
    expect(h.stderr()).toBe("");
  });

  it.each(["base", "hand"])("accepts --profile %s and mounts no socket", async (profile) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", "--profile", profile], h.io, h.deps)).toBe(0);
    expect(startRun(r.calls)).not.toContain(SOCKET);
    expect(h.stdout()).not.toContain("docker socket");
    expect(h.stderr()).toBe("");
  });

  it.each([
    ["agro", "--profile agro is now --profile brain"],
    ["sandbox", "--profile sandbox is now --profile hand"],
    ["desktop", "--profile must be base, hand, or brain"],
  ])("refuses --profile %s before any docker run", async (profile, error) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", "--profile", profile], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro node create: ${error}\n`);
    expect(startRun(r.calls)).toBeUndefined();
  });

  it.each([
    [["--profile", "hand"], "hand"],
    [[], "hand"],
    [["--profile", "brain"], "brain"],
    [["--profile=brain"], "brain"],
    [["--profile", "base"], "base"],
  ])("labels the node created with %j agro.hand.profile=%s", async (flags, profile) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", ...flags], h.io, h.deps)).toBe(0);
    expect(labelValues(startRun(r.calls)!)).toContain(`agro.hand.profile=${profile}`);
  });

  it("starts a hand with the published SSH port, the hand key, sshd, and the agro install", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", "--profile", "hand"], h.io, h.deps)).toBe(0);
    const run = startRun(r.calls)!;
    expect(run).toEqual(expect.arrayContaining(["-p", "127.0.0.1::22", "-e", `AGRO_HAND_PUBKEY=${KEY}`]));
    expect(run.at(-1)).toMatch(/exec \/usr\/sbin\/sshd -D -e$/);
    expect(dockerCalls(r.calls).some((args) => args[0] === "exec" && args.at(-1)?.includes(`@mifune/agro@${VERSION}`))).toBe(true);
  });

  it("starts a base with no socket, no published SSH port, no hand key, no sshd, and no agro install", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", "--profile", "base"], h.io, h.deps)).toBe(0);
    const run = startRun(r.calls)!;
    expect(run).not.toContain(SOCKET);
    expect(run).not.toContain("127.0.0.1::22");
    expect(run.join(" ")).not.toContain("AGRO_HAND_PUBKEY");
    expect(run).toEqual(expect.arrayContaining(["--init", "--user", "root"]));
    expect(run.slice(-2)).toEqual(["-c", "exec sleep infinity"]);
    const execs = dockerCalls(r.calls).filter((args) => args[0] === "exec");
    expect(execs.some((args) => args.at(-1)?.includes("@mifune/agro@"))).toBe(false);
    expect(execs.some((args) => args.at(-1)?.includes("sshd") || args.at(-1)?.includes("/proc/net/tcp"))).toBe(false);
    expect(dockerCalls(r.calls).some((args) => args[0] === "port")).toBe(false);
  });

  it.each([["--project"], ["--clone"]])("refuses --profile base with %s before any container starts", async (flag) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", "--profile", "base", flag, "acme/widget"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro node create: ${flag} needs sshd and agro, and a base has no sshd and no agro CLI; use --profile hand\n`);
    expect(dockerCalls(r.calls).some((args) => args[0] !== "version")).toBe(false);
  });

  it("keeps --profile out of docker fork", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const h = harness(r.run);
    expect(await runHands(["fork", "alpha", "--profile", "hand"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("--profile");
    expect(startRun(r.calls)).toBeUndefined();
  });
});

describe("agro node create --provider docker --harness", () => {
  beforeEach(() => {
    dockerRequests.length = 0;
  });

  it.each([
    [["--profile", "brain"], "claude"],
    [["--profile", "brain", "--harness", "codex"], "codex"],
    [["--profile", "brain", "--harness=codex"], "codex"],
    [["--profile=brain", "--harness", "codex"], "codex"],
    [["--profile=brain"], "claude"],
  ])("passes the harness of %j to the docker provider request as %s", async (flags, harnessId) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", ...flags], h.io, h.deps)).toBe(0);
    expect(dockerRequests).toHaveLength(1);
    expect(dockerRequests[0]).toMatchObject({ dockerProfile: "brain", harness: harnessId });
  });

  it.each([[["--profile", "hand"]], [["--profile", "base"]], [[]]])("sets no harness in the request for %j", async (flags) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", ...flags], h.io, h.deps)).toBe(0);
    expect(dockerRequests).toHaveLength(1);
    expect(dockerRequests[0]).not.toHaveProperty("harness");
  });

  it("refuses an unknown harness id, lists the valid ids, and runs no docker command", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", "--profile", "brain", "--harness", "nope"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro node create: unknown harness "nope"; valid ids: ${harnessIds().join(", ")}\n`);
    expect(r.calls).toEqual([]);
    expect(dockerRequests).toEqual([]);
  });

  it("refuses --harness with no value", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", "--profile", "brain", "--harness"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node create: --harness requires a value\n");
    expect(r.calls).toEqual([]);
  });

  it.each([[["--profile", "hand"]], [["--profile", "base"]], [[]]])("refuses --harness with %j and runs no docker command", async (flags) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", ...flags, "--harness", "claude"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node create: --harness applies only to --profile brain\n");
    expect(r.calls).toEqual([]);
    expect(dockerRequests).toEqual([]);
  });

  it.each([
    ["console", ["--harness", "claude"]],
    ["console", ["--harness=claude"]],
    ["exedev", ["--harness", "claude"]],
  ])("refuses --harness with --provider %s %j and runs no command", async (provider, flags) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", provider, "--name", "hb", ...flags], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node create: --harness applies only to docker brains\n");
    expect(r.calls).toEqual([]);
  });

  it.each([
    [["--profile", "brain"], "claude"],
    [["--profile", "brain", "--harness", "codex"], "codex"],
  ])("runs the workspace create, then the harness install, after the install-set exec for %j", async (flags, harnessId) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", ...flags], h.io, h.deps)).toBe(0);
    expect(setupScripts(r.calls, "hb")).toEqual([WORKSPACE_SCRIPT, harnessScript(harnessId)]);
    const scripts = dockerCalls(r.calls).map((args) => (args[0] === "exec" ? args.at(-1) ?? "" : ""));
    const installSet = scripts.map((script) => script.includes(".agro/install-set.json")).lastIndexOf(true);
    const workspace = scripts.indexOf(WORKSPACE_SCRIPT);
    expect(installSet).toBeGreaterThan(-1);
    expect(workspace).toBeGreaterThan(installSet);
    expect(scripts.indexOf(harnessScript(harnessId))).toBeGreaterThan(workspace);
    expect(h.stdout()).toContain(`docker socket: mounted\nharness: ${harnessId}\n`);
  });

  it.each(["hand", "base"])("runs neither setup command for --profile %s and prints no harness line", async (profile) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", "--profile", profile], h.io, h.deps)).toBe(0);
    expect(dockerCalls(r.calls).filter((args) => args[0] === "exec" && args.some((arg) => isSetupScript(arg)))).toEqual([]);
    expect(h.stdout()).not.toContain("harness:");
  });

  it.each([
    ["workspace create", "workspace", []],
    ["harness install", "harness", [WORKSPACE_SCRIPT]],
  ])("exits 1 when %s fails, keeps the brain, and names the manual retry", async (failingScript, step, ran) => {
    const r = fakeDocker({ failingScript });
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "hb", "--profile", "brain", "--harness", "codex"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(
      `agro node create: brain setup on hb failed at step ${step}: docker exec failed with status 7: ${failingScript} broke; ` +
        "the brain container stays; run agro node shell hb --provider docker, then agro workspace create, then cd ~/.agro/workspaces/harness and agro harness install codex" +
        `; the host folder ${h.homeFolder("hb")} stays; mount it with --volume ${h.homeFolder("hb")}\n`,
    );
    const attempted = setupScripts(r.calls, "hb");
    expect(attempted).toEqual([...ran, step === "workspace" ? WORKSPACE_SCRIPT : harnessScript("codex")]);
    expect(dockerCalls(r.calls).some((args) => args[0] === "rm" || (args[0] === "volume" && args[1] === "rm"))).toBe(false);
  });

  it("shows --harness in the docker usage line and names the brain setup steps in the help", () => {
    const help = handsHelp("agro");
    const dockerUsage = help.split("\n").find((line) => line.includes("node create --provider docker"));
    expect(dockerUsage).toContain("[--harness <id>]");
    const flat = help.replace(/\s+/g, " ");
    expect(flat).toContain("`agro workspace create`");
    expect(flat).toContain("`agro harness install <id>`");
    expect(flat).toContain("--harness <id>");
    expect(flat).toContain("the default is `claude`");
  });
});

describe("agro node exec, fetch, and update on a docker base", () => {
  const BASE: HandFixture = { id: ID, name: "bb", profile: "base" };
  const NO_DOCKER: RunResult = { status: 1, stdout: "", stderr: "Cannot connect to the Docker daemon at unix:///var/run/docker.sock\n" };
  const REFUSAL = "agro node exec: hand bb is a base; run shell and exec on a base from the host or a brain, where Docker is reachable";
  const execCalls = (calls: RunCall[]) => dockerCalls(calls).filter((args) => args[0] === "exec");

  it("runs the command through docker exec as sandbox in /home/sandbox and returns its exit status", async () => {
    const r = fakeDocker({ hands: [BASE], execResult: { status: 3, stdout: "", stderr: "" } });
    const h = harness(r.run);
    expect(await runHands(["exec", "bb", "--", "echo", "hi there"], h.io, h.deps)).toBe(3);
    expect(execCalls(r.calls)).toEqual([["exec", "-i", "--user", "sandbox", "-w", "/home/sandbox", ID, "sh", "-lc", "echo 'hi there'"]]);
    expect(r.calls.some((c) => c.cmd === "ssh")).toBe(false);
  });

  it("runs the command on a labeled base as its user in its home", async () => {
    const r = fakeDocker({ hands: [{ ...BASE, user: "mifune" }] });
    const h = harness(r.run);
    expect(await runHands(["exec", "bb", "--", "true"], h.io, h.deps)).toBe(0);
    expect(execCalls(r.calls)).toEqual([["exec", "-i", "--user", "mifune", "-w", "/home/mifune", ID, "sh", "-lc", "true"]]);
  });

  it("fails exec on a base whose label read fails with the docker error and runs no exec", async () => {
    const r = fakeDocker({ hands: [{ ...BASE, user: "mifune" }], userInspect: { status: 1, stdout: "", stderr: "Error response from daemon: i/o timeout\n" } });
    const h = harness(r.run);
    expect(await runHands(["exec", "bb", "--", "true"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(
      `agro node exec: could not read the agro.node.user label of container ${ID}: docker container inspect failed with status 1: Error response from daemon: i/o timeout\n`,
    );
    expect(execCalls(r.calls)).toEqual([]);
  });

  it("changes to the project path first with --project", async () => {
    const r = fakeDocker({ hands: [BASE] });
    const h = harness(r.run);
    expect(await runHands(["exec", "bb", "--project", "acme/widget", "--", "git", "status"], h.io, h.deps)).toBe(0);
    expect(execCalls(r.calls)).toEqual([["exec", "-i", "--user", "sandbox", "-w", "/home/sandbox", ID, "sh", "-lc", "cd ~/projects/acme/widget && git status"]]);
  });

  it("exits 1 and names the host or a brain when Docker is not reachable for the exec", async () => {
    const r = fakeDocker({ hands: [BASE], preflight: [ok("27.3.1\n"), NO_DOCKER] });
    const h = harness(r.run);
    expect(await runHands(["exec", "bb", "--", "true"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain(REFUSAL);
    expect(execCalls(r.calls)).toEqual([]);
  });

  it("exits 1 on a stopped base, names the status and agro node resume, and runs no docker exec", async () => {
    const r = fakeDocker({ hands: [{ ...BASE, state: "exited" }] });
    const h = harness(r.run);
    expect(await runHands(["exec", "bb", "--", "true"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node exec: base `bb` on docker is exited; start it with `agro node resume bb --provider docker`\n");
    expect(execCalls(r.calls)).toEqual([]);
  });

  it("keeps ssh exec for a hand", async () => {
    const r = fakeDocker({ hands: [{ ...ALPHA, profile: "hand" }] });
    const h = harness(r.run);
    expect(await runHands(["exec", "alpha", "--", "true"], h.io, h.deps)).toBe(0);
    expect(r.calls.some((c) => c.cmd === "ssh")).toBe(true);
    expect(execCalls(r.calls)).toEqual([]);
  });

  it("refuses fetch on a base", async () => {
    const r = fakeDocker({ hands: [BASE] });
    const h = harness(r.run);
    expect(await runHands(["fetch", "bb", "--project", "acme/widget"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node fetch: hand bb is a base; a base has no sshd and no agro CLI\n");
    expect(r.calls.some((c) => c.cmd === "git" && c.args.includes("fetch"))).toBe(false);
  });

  it("refuses update on a base", async () => {
    const r = fakeDocker({ hands: [BASE] });
    const h = harness(r.run);
    expect(await runHands(["update", "bb", "--provider", "docker"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("hand bb is a base; a base has no sshd and no agro CLI");
    expect(r.calls.some((c) => c.cmd === "ssh")).toBe(false);
  });
});

describe("agro hands create --volume: move an agro-sbx brain", () => {
  const OLD = "agro-sbx-old";
  const VOLUME = "agro-sbx-old_workspace";
  const SOCKET = "/var/run/docker.sock:/var/run/docker.sock";
  const MOVE = ["create", "--provider", "docker", "--name", OLD, "--profile", "brain", "--volume", VOLUME];
  const runOf = (calls: RunCall[]) => dockerCalls(calls).find((args) => args[0] === "run" && args[1] === "-d");

  it("mounts the existing volume at /home/sandbox with the socket, names the container <name>, and installs agro", async () => {
    const r = fakeDocker({ volumes: [VOLUME] });
    const h = harness(r.run);
    expect(await runHands(MOVE, h.io, h.deps)).toBe(0);
    const run = runOf(r.calls)!;
    expect(run).toEqual(
      expect.arrayContaining(["--name", OLD, "-v", `${VOLUME}:/home/sandbox`, "-v", SOCKET, "-e", `SANDBOX_VOLUME=${VOLUME}`, "--init"]),
    );
    expect(dockerCalls(r.calls).some((args) => args[0] === "volume" && args[1] === "create")).toBe(false);
    expect(dockerCalls(r.calls).some((args) => args[0] === "exec" && args.at(-1)?.includes(`@mifune/agro@${VERSION}`))).toBe(true);
    expect(h.stdout()).toBe(
      `name: ${OLD}\nstatus: running\nsize: n4\nssh host: 127.0.0.1\nssh port: 49153\ndocker socket: mounted\nharness: claude\nhome volume: ${VOLUME}\n${nextUpdate(OLD)}`,
    );
  });

  it("prints no update step for a hand on an existing volume and for a brain on a new volume", async () => {
    const hand = harness(fakeDocker({ volumes: [VOLUME] }).run);
    expect(await runHands(["create", "--provider", "docker", "--name", OLD, "--volume", VOLUME], hand.io, hand.deps)).toBe(0);
    expect(hand.stdout()).not.toContain("next: ");
    const created = harness(fakeDocker().run);
    expect(await runHands(["create", "--provider", "docker", "--name", OLD, "--profile", "brain"], created.io, created.deps)).toBe(0);
    expect(created.stdout()).not.toContain("next: ");
  });

  it("runs the workspace create and the harness install in the moved brain", async () => {
    const r = fakeDocker({ volumes: [VOLUME] });
    const h = harness(r.run);
    expect(await runHands([...MOVE, "--harness", "codex"], h.io, h.deps)).toBe(0);
    expect(setupScripts(r.calls, OLD)).toEqual([WORKSPACE_SCRIPT, harnessScript("codex")]);
  });

  it("exits 1 and creates no container when a container uses the volume", async () => {
    const r = fakeDocker({ volumes: [VOLUME], volumeUsers: `${OLD}\n` });
    const h = harness(r.run);
    expect(await runHands(MOVE, h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain(`refusing to mount volume ${VOLUME}: it is in use by ${OLD}`);
    expect(runOf(r.calls)).toBeUndefined();
  });

  it("exits 1 and creates no container when the volume does not exist", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(MOVE, h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain(`no volume named ${VOLUME}`);
    expect(runOf(r.calls)).toBeUndefined();
  });

  it.each(["console", "exedev"])("refuses --volume on create with --provider %s and runs nothing", async (provider) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", provider, "--name", OLD, "--volume", VOLUME], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("agro node create: --volume applies only to docker hands\n");
    expect(r.calls).toEqual([]);
  });

  it("rejects --volume without a value", async () => {
    const r = fakeDocker({ volumes: [VOLUME] });
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", OLD, "--volume"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("--volume requires a value");
    expect(runOf(r.calls)).toBeUndefined();
  });

  it("resolves agro shell <old> to the moved brain", async () => {
    const r = fakeDocker({ hands: [{ id: ID2, name: OLD, socket: true }] });
    const h = harness(r.run);
    vi.stubEnv("AGRO_HOME", tempDir());
    try {
      const shell: string[][] = [];
      const code = await runShellCommand(
        {
          bin: "agro",
          name: OLD,
          run: (cmd, args) => {
            shell.push([cmd, ...args]);
            return { status: 0 };
          },
          handSources: () => allHandSources(h.io, h.deps).filter((source) => source.provider === "docker"),
        },
        { stdout: () => {}, stderr: () => {} },
      );
      expect(code).toBe(0);
      expect(shell).toEqual([
        ["ssh", "-t", "-o", "StrictHostKeyChecking=accept-new", "-o", `HostKeyAlias=${ID2}`, "-o", "Port=49153", "--", "sandbox@127.0.0.1", HAND_LOGIN_SHELL],
      ]);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("documents create --volume in the help", () => {
    const help = handsHelp("agro");
    expect(help).toMatch(/agro node create --provider docker \[--name <name>\].* \[--volume <volume\|absolute path>\]/);
    expect(help).toContain("agro node create --provider docker --name <old> --profile brain --volume <old>_workspace");
    expect(help).toContain("`create --volume <volume>` mounts an existing home volume");
    expect(help).toContain("agro node destroy <old> --keep-volume");
    expect(help).not.toContain("agro destroy <old>");
    expect(help).toContain(
      "`agro node destroy` of a hand keeps a volume that --volume mounted, also\nafter a recreate and with matching volume labels. `agro node destroy` of a\nbrain removes its mounted home volume, <old>_workspace included, unless\n--keep-volume is given.",
    );
  });

  it("documents the default volume name and the legacy volume name in the help", () => {
    const help = handsHelp("agro").replace(/\s+/g, " ");
    expect(help).toContain("The default home volume is <name>_workspace.");
    expect(help).toContain("An older CLI named the container and the volume agro-hand-<name>.");
    expect(help).toContain("The volume keeps its name.");
  });

  it("documents the typed-name destroy of a brain and --keep-volume in the help", () => {
    const help = handsHelp("agro");
    expect(help).toContain("  agro node destroy <name> [--yes] [--keep-volume]\n");
    expect(help).toContain("For a brain, `destroy` asks for the typed brain name");
    expect(help).toContain("--keep-volume keeps the home volume of a brain");
  });

  it("documents that a destroy without a container keeps the volume in the help", () => {
    expect(handsHelp("agro")).toContain("Without a container, `destroy` keeps the hand volume and\nexits 1.");
  });
});

describe("agro node destroy keeps the direct hand path", () => {
  beforeEach(() => {
    vi.mocked(runHands).mockClear();
    vi.mocked(lifecycle.runDestroyCommand).mockClear();
  });

  afterEach(() => {
    vi.mocked(runHands).mockReset();
    vi.mocked(lifecycle.runDestroyCommand).mockReset();
    vi.restoreAllMocks();
  });

  function throughCli(r: ReturnType<typeof fakeDocker>) {
    const h = harness(r.run);
    vi.mocked(runHands).mockImplementation((args, io, _overrides, bin) => actualRunHands(args, io, h.deps, bin));
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    return {
      out: () => stdout.mock.calls.map((c) => String(c[0])).join(""),
      err: () => stderr.mock.calls.map((c) => String(c[0])).join(""),
    };
  }

  it.each([["--yes"], ["-y"]])("destroys a brain with agro node destroy <brain> %s through runHands", async (yes) => {
    const r = fakeDocker({ hands: [{ ...ALPHA, socket: true }] });
    const streams = throughCli(r);

    expect(await runCli(["node", "destroy", "alpha", yes])).toBe(0);
    expect(vi.mocked(runHands).mock.calls.map((c) => c[0])).toEqual([["destroy", "alpha", yes]]);
    expect(lifecycle.runDestroyCommand).toHaveBeenCalledTimes(1);
    expect(streams.out()).toBe("destroyed the brain alpha: removed the container alpha and the volume alpha_workspace\n");
    expect(streams.err()).toBe("");
    const writes = dockerCalls(r.calls).filter((args) => ["rm", "stop"].includes(args[0]) || (args[0] === "volume" && args[1] === "rm"));
    expect(writes).toEqual([
      ["rm", "-f", ID],
      ["volume", "rm", "alpha_workspace"],
    ]);
  });

  it("exits 1 for agro node destroy without a name and runs no docker call", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const streams = throughCli(r);

    expect(await runCli(["node", "destroy"])).toBe(1);
    expect(streams.err().startsWith("agro node destroy: ")).toBe(true);
    expect(dockerCalls(r.calls).filter((args) => args[0] === "rm" || (args[0] === "volume" && args[1] === "rm"))).toEqual([]);
  });

  it("destroys a plain hand with agro node destroy <hand> --yes", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const streams = throughCli(r);

    expect(await runCli(["node", "destroy", "alpha", "--yes"])).toBe(0);
    expect(streams.out()).toBe("destroyed alpha\n");
    expect(streams.err()).toBe("");
  });

  it("refuses --keep-volume on agro node destroy <hand> and removes nothing", async () => {
    const r = fakeDocker({ hands: [ALPHA] });
    const streams = throughCli(r);

    expect(await runCli(["node", "destroy", "alpha", "--keep-volume"])).toBe(1);
    expect(streams.out()).toBe("");
    expect(streams.err()).toBe("agro node destroy: --keep-volume applies only to a docker brain\n");
    expect(dockerCalls(r.calls).filter((args) => args[0] === "rm" || (args[0] === "volume" && args[1] === "rm"))).toEqual([]);
  });
});

describe("agro node with the home in a host folder", () => {
  const CREATE = ["create", "--provider", "docker", "--name", "alpha"];
  const nodeRun = (calls: RunCall[]) => dockerCalls(calls).find((args) => args[0] === "run" && args[1] === "-d");

  it("makes the default folder on the host, mounts it, and prints it", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(CREATE, h.io, h.deps)).toBe(0);
    const folder = h.homeFolder("alpha");
    expect(statSync(folder).isDirectory()).toBe(true);
    expect(nodeRun(r.calls)).toContain(`type=bind,source=${folder},target=/home/sandbox`);
    expect(h.stdout()).toContain(`home folder: ${folder}\n`);
    expect(h.stdout()).not.toContain("home volume:");
  });

  it("uses an empty default folder that a failed create left, and destroy keeps it", async () => {
    const r = fakeDocker({ hands: [] });
    const h = harness((cmd, args, opts) =>
      cmd === "docker" && args[0] === "run" ? { status: 125, stdout: "", stderr: "no space left\n" } : r.run(cmd, args, opts),
    );
    const folder = h.homeFolder("alpha");
    expect(await runHands(CREATE, h.io, h.deps)).toBe(1);
    expect(readdirSync(join(h.home, ".agro", "nodes"))).toEqual(["alpha"]);
    expect(await runHands(CREATE, h.io, { ...h.deps, run: r.run })).toBe(0);
    const made = fakeDocker({ hands: [{ ...ALPHA, hostFolder: folder }] });
    expect(await runHands(["destroy", "alpha", "--yes"], h.io, { ...h.deps, run: made.run })).toBe(0);
    expect(existsSync(folder)).toBe(true);
  });

  it("gives a node named harness its own folder beside the workspace harness", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", "docker", "--name", "harness"], h.io, h.deps)).toBe(0);
    expect(nodeRun(r.calls)).toContain(`type=bind,source=${h.homeFolder("harness")},target=/home/sandbox`);
    expect(readdirSync(join(h.home, ".agro", "workspaces", "harness"))).toEqual(["projects"]);
  });

  it.each(["folder", "missing folder"])("refuses a default folder that is a link to a %s", async (kind) => {
    const r = fakeDocker();
    const h = harness(r.run);
    const real = join(h.home, "elsewhere");
    if (kind === "folder") mkdirSync(real);
    mkdirSync(join(h.home, ".agro", "nodes"));
    symlinkSync(real, h.homeFolder("alpha"));
    expect(await runHands(CREATE, h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain(`the default home folder ${h.homeFolder("alpha")} is a symbolic link; give the real path with --volume <folder>`);
    expect(dockerCalls(r.calls).some((args) => args[0] === "run" || args[0] === "pull")).toBe(false);
    expect(existsSync(real)).toBe(kind === "folder");
  });

  it("allows a link at the nodes folder itself", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    mkdirSync(join(h.home, "disk"));
    symlinkSync(join(h.home, "disk"), join(h.home, ".agro", "nodes"));
    expect(await runHands(CREATE, h.io, h.deps)).toBe(0);
    expect(readdirSync(join(h.home, "disk"))).toEqual(["alpha"]);
  });

  it("runs no git in a brain project that is a link into the nodes tree", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    const project = join(h.home, ".agro", "workspaces", "harness", ...PROJECT_SUFFIX);
    const planted = join(h.homeFolder("beta"), "planted");
    mkdirSync(join(planted, ".git"), { recursive: true });
    rmSync(project, { recursive: true });
    symlinkSync(planted, project);
    expect(await runHands([...CREATE, "--project", PROJECT_SUFFIX.slice(-2).join("/")], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain(`${project} is in ${join(h.home, ".agro", "nodes")}, which holds the homes of docker nodes, and a node can write there — use a path outside it\n`);
    expect(r.calls.some((call) => call.cmd === "git")).toBe(false);
    expect(nodeRun(r.calls)).toBeUndefined();
  });

  it.each([
    ["cannot", false, false],
    ["can", true, false],
    ["cannot see, from a brain container,", false, true],
  ])("tells the caller that it %s read the home folder", async (_, readable, inside) => {
    const r = fakeDocker();
    const h = harness(r.run, { isReadableFolder: () => readable }, inside ? ["/.dockerenv"] : []);
    expect(await runHands(CREATE, h.io, h.deps)).toBe(0);
    expect(h.stderr()).toBe(
      readable || inside
        ? ""
        : `agro node create: note: you cannot read the home folder ${h.homeFolder("alpha")}: the node user owns the folder, and its mode gives you no access\n`,
    );
  });

  it("exits 1 and names --volume when the default folder holds a file", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    const folder = h.homeFolder("alpha");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "notes"), "mine\n");
    expect(await runHands(CREATE, h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain(`has content; mount it with --volume ${folder}`);
    expect(nodeRun(r.calls)).toBeUndefined();
    expect(readFileSync(join(folder, "notes"), "utf8")).toBe("mine\n");
  });

  it.each(["hand", "brain"])("mounts the folder of --volume for a %s and prints the folder", async (profile) => {
    const r = fakeDocker();
    const h = harness(r.run);
    const folder = join(h.home, "node-home");
    mkdirSync(folder);
    expect(await runHands([...CREATE, "--profile", profile, "--volume", folder], h.io, h.deps)).toBe(0);
    expect(nodeRun(r.calls)).toEqual(expect.arrayContaining([`type=bind,source=${folder},target=/home/sandbox`, `agro.hand.volume=${folder}`]));
    expect(h.stdout()).toContain(`home folder: ${folder}\n`);
    expect(h.stdout()).not.toContain("home volume");
    expect(h.stdout().includes("next: ")).toBe(profile === "brain");
  });

  it.each([
    ["a missing folder", "missing", "no folder"],
    ["a file", ".agro/config.json", "no folder"],
    ["the home of the caller", "", "add --allow-host-home"],
  ])("exits 1 for %s", async (_, path, error) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands([...CREATE, "--volume", join(h.home, path)], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain(error);
    expect(nodeRun(r.calls)).toBeUndefined();
  });

  it("mounts the home of the caller with --allow-host-home", async () => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands([...CREATE, "--volume", h.home, "--allow-host-home"], h.io, h.deps)).toBe(0);
    expect(nodeRun(r.calls)).toContain(`type=bind,source=${h.home},target=/home/sandbox`);
  });

  it.each(["console", "exedev"])("refuses --allow-host-home with --provider %s and runs nothing", async (provider) => {
    const r = fakeDocker();
    const h = harness(r.run);
    expect(await runHands(["create", "--provider", provider, "--name", "alpha", "--allow-host-home"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("agro node create: --allow-host-home applies only to docker hands\n");
    expect(r.calls).toEqual([]);
  });

  it("names the container that uses the folder", async () => {
    const r = fakeDocker({ hands: [{ id: ID2, name: "beta", hostFolder: "/srv/beta" }] });
    const h = harness(r.run);
    expect(await runHands([...CREATE, "--volume", "/srv/beta"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("refusing to mount host folder /srv/beta: it is in use by beta;");
  });

  const NEEDS_IMAGE = "agro update: NEEDS-IMAGE: agro 0.41.1 needs baselayer contract 2; this node runs 1; nothing changed\n";
  it.each<[string, HandFixture, string]>([
    [
      "a hand",
      { ...ALPHA, hostFolder: "/srv/alpha" },
      "agro node fetch alpha --provider docker --project <owner>/<repo> for each project; destroy keeps the hand home in the host folder /srv/alpha; " +
        "copy the flags of the hand (spec, profile, desc, and app options) from agro node list --json; " +
        "then agro node destroy alpha --provider docker, then agro node create --provider docker --name alpha --volume /srv/alpha, then agro node update alpha --provider docker; " +
        "agro node recreate keeps the image of the node",
    ],
    [
      "a brain",
      { ...ALPHA, profile: "brain", socket: true, hostFolder: "/srv/alpha" },
      `on the host: agro update --version ${VERSION}, then copy the flags of the brain (spec, cpus, memory, and desc) from agro node list --json; ` +
        "then agro node destroy alpha --provider docker --keep-volume, then agro node create --provider docker --name alpha --profile brain --volume /srv/alpha; " +
        "agro node recreate keeps the image of the node",
    ],
  ])("adds --volume <path> to the create command in the next line of an update of %s", async (_, hand, next) => {
    const r = fakeDocker({ hands: [hand] });
    const run: LifecycleRunner = (cmd, args, opts) => (cmd === "ssh" ? { status: 1, stdout: "", stderr: NEEDS_IMAGE } : r.run(cmd, args, opts));
    const h = harness(run);
    expect(await runHands(["update", "alpha", "--provider", "docker"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain(`next: ${next}\n`);
  });

  it.each([{ flags: [] }, { flags: ["--keep-volume"] }])("says that the folder of a brain stays and deletes no folder on destroy $flags", async ({ flags }) => {
    const r = fakeDocker({ hands: [{ ...ALPHA, socket: true, hostFolder: "/srv/alpha" }] });
    const h = harness(r.run, { interactive: () => true, ask: async () => "alpha" });
    expect(await runHands(["destroy", "alpha", ...flags], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toContain("removes the brain container alpha. The host folder of its home stays:\n\n  /srv/alpha\n");
    expect(h.stdout()).not.toMatch(/deletes|volume/);
    expect(h.stdout()).toContain("destroyed the brain alpha: removed the container alpha and kept the host folder /srv/alpha\n");
    expect(dockerCalls(r.calls).filter((args) => args[0] === "rm" || args[1] === "rm")).toEqual([["rm", "-f", ID]]);
  });

  it("documents the host folder home in the help", () => {
    const help = handsHelp("agro").replace(/\s+/g, " ");
    expect(help).toContain("[--volume <volume|absolute path>] [--allow-host-home]");
    expect(help).toContain("On the host, the default home of `create` is the folder ${AGRO_HOME:-~/.agro}/nodes/<name>.");
    expect(help).toContain("No verb deletes a host folder.");
  });
});
