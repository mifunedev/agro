import { afterEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import projectsGuide from "agro-asset:projects/AGENTS.md";
import type { LifecycleRunner, RunResult } from "../../execution/runner.js";
import {
  BRAINS_FORMAT,
  createDockerProvider,
  dockerPreflight,
  INSPECT_FORMAT,
  PROJECTS_GUIDE_SCRIPT as PROJECTS_GUIDE_SCRIPT_UNDER_TEST,
  PS_FORMAT,
  START_SCRIPT as START_SCRIPT_UNDER_TEST,
  type DockerDeps,
} from "../docker-provider.js";
import { installAgroScript } from "../../install-agro.js";
import type { Hand, HandProvider } from "../provider.js";

const VERSION = "0.41.1";
const IMAGE = `ghcr.io/mifunedev/mifunetu:${VERSION}`;
const GIB = 1024 ** 3;
const MEM_TOTAL = 25_200_000_000;
const BRAIN_ID = "b".repeat(64);
const OTHER_BRAIN_ID = "e".repeat(64);
const BRAIN_HOST = "agro-brain";
const NODE_ID = "0a1b2c3d4e5f";
const OTHER_NODE_ID = "ffffffffffff";
const NET = `agro-net-${NODE_ID}`;
const RECREATE = "recreate the brain with the current agro: run agro sandbox install docker --name <name> on the host";
const INSIDE_ONLY = "docker hands are reachable only on the network of their brain; run this verb inside the brain";
const ID = "a1".repeat(32);
const ID2 = "c2".repeat(32);
const KEY = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIBrain brain@agro";
const HOST_KEY = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIHost sandbox@agro";
const TMP = "/tmp/agro-docker-config-test";
const START_SCRIPT =
  'install -d -m 755 -o root -g root /etc/ssh/agro_authorized_keys && printf "%s\\n" "$AGRO_HAND_PUBKEY" > /etc/ssh/agro_authorized_keys/sandbox && chmod 644 /etc/ssh/agro_authorized_keys/sandbox && mkdir -p /etc/ssh/sshd_config.d && printf "PermitRootLogin no\\nPubkeyAuthentication yes\\nPasswordAuthentication no\\nAuthorizedKeysFile /etc/ssh/agro_authorized_keys/%%u .ssh/authorized_keys\\n" > /etc/ssh/sshd_config.d/agro.conf && mkdir -p /run/sshd && if [ "$(cat /etc/ssh/agro-host 2>/dev/null)" != "$(cat /etc/hostname)" ]; then rm -f /etc/ssh/ssh_host_*; cat /etc/hostname > /etc/ssh/agro-host; fi && ssh-keygen -A && exec /usr/sbin/sshd -D -e';
const INSTALL_SCRIPT = installAgroScript(VERSION);

interface Call {
  cmd: string;
  args: string[];
  env?: NodeJS.ProcessEnv;
}

type Script = Record<string, RunResult | RunResult[]>;

function key(...args: string[]): string {
  return ["docker", ...args].join(" ");
}

function fakeRunner(script: Script) {
  const calls: Call[] = [];
  const run: LifecycleRunner = (cmd, args, opts) => {
    calls.push({ cmd, args, ...(opts.env === undefined ? {} : { env: opts.env }) });
    const reply = script[[cmd, ...args].join(" ")];
    if (reply === undefined) return { status: 1, stderr: `unscripted: ${[cmd, ...args].join(" ")}\n` };
    if (Array.isArray(reply)) return reply.length > 1 ? reply.shift()! : reply[0];
    return reply;
  };
  return { calls, run };
}

const ok = (stdout = ""): RunResult => ({ status: 0, stdout, stderr: "" });
const noSuch = (what: string): RunResult => ({ status: 1, stdout: "", stderr: `Error: No such container: ${what}\n` });

const INFO = key("info", "--format", "{{.MemTotal}} {{.NCPU}}");
const IDS = key("ps", "-a", "-q", "--no-trunc", "--filter", "label=agro.hand=1");
const IMAGE_INSPECT = key("image", "inspect", "--format", "{{.Id}}", IMAGE);
const PULL = key("pull", IMAGE);
const brainRow = (id: string, ...nets: string[]): RunResult => ok(`${id}\t${nets.join(",")}\t${NODE_ID}\n`);
const BRAIN_FORMAT = '{{.ID}}\t{{.Networks}}\t{{.Label "agro.node.id"}}';
const BRAIN_PS_ARGS = ["ps", "--no-trunc", "--filter", `label=agro.node.id=${NODE_ID}`, "--filter", "label=agro.role=brain", "--format", BRAIN_FORMAT];
const BRAIN_PS = key(...BRAIN_PS_ARGS);
const NAMED_BRAIN_PS_ARGS = ["ps", "--no-trunc", "--filter", `name=^/${BRAIN_HOST}$`, "--filter", "label=agro.role=brain", "--format", BRAIN_FORMAT];
const NAMED_BRAIN_PS = key(...NAMED_BRAIN_PS_ARGS);
const HOST_BRAINS = key("ps", "--no-trunc", "--filter", "label=agro.role=brain", "--format", BRAINS_FORMAT);
const brainKey = (id = BRAIN_ID) => key("exec", "--user", "sandbox", id, "cat", "/home/sandbox/.ssh/id_ed25519.pub");
const LIST = key("ps", "-a", "--no-trunc", "--filter", "label=agro.hand=1", "--filter", `label=agro.brain=${NODE_ID}`, "--format", PS_FORMAT);
const CONTEXT = key("context", "inspect", "--format", "{{.Endpoints.docker.Host}}");

const exists = (name: string) => key("container", "inspect", "--format", "{{.Id}}", `agro-hand-${name}`);
const inspect = (target: string) => key("container", "inspect", "--format", INSPECT_FORMAT, target);
const volumeCreate = (name: string) =>
  key(
    "volume",
    "create",
    "--label",
    "agro.hand=1",
    "--label",
    `agro.hand.name=${name}`,
    "--label",
    "agro.hand.owner=c0ffee",
    "--label",
    `agro.brain=${NODE_ID}`,
    `agro-hand-${name}`,
  );
const owner = (name: string) => key("volume", "inspect", "--format", '{{index .Labels "agro.hand.owner"}}', `agro-hand-${name}`);
const volumeLabels = (name: string) =>
  key(
    "volume",
    "inspect",
    "--format",
    '{{index .Labels "agro.hand"}}\t{{index .Labels "agro.hand.name"}}\t{{index .Labels "agro.brain"}}',
    `agro-hand-${name}`,
  );
const mine = (name: string): RunResult => ok(`1\t${name}\t${NODE_ID}\n`);
const install = (name: string) => key("exec", "--user", "sandbox", `agro-hand-${name}`, "bash", "-lc", INSTALL_SCRIPT);
const GUIDE_SCRIPT =
  'f="$HOME/projects/AGENTS.md"; mkdir -p "$HOME/projects" && { [ -e "$f" ] || [ -L "$f" ] || printf "%s" "$1" > "$f"; }';
const guide = (name: string) => key("exec", "--user", "sandbox", `agro-hand-${name}`, "sh", "-c", GUIDE_SCRIPT, "sh", projectsGuide);
const PROBE_SCRIPT =
  'i=0; while [ $i -lt 120 ]; do grep -Eqi ":0016 [0-9A-F]+:0000 0A" /proc/net/tcp /proc/net/tcp6 2>/dev/null && exit 0; i=$((i+1)); sleep 0.25; done; exit 1';
const probe = (name: string) => key("exec", "--user", "root", `agro-hand-${name}`, "sh", "-c", PROBE_SCRIPT);
const probeId = key("exec", "--user", "root", ID, "sh", "-c", PROBE_SCRIPT);
const mems = (...ids: string[]) => key("container", "inspect", "--format", "{{.HostConfig.Memory}}", ...ids);
const volumeExists = (name: string) => key("volume", "inspect", "--format", "{{.Name}}", `agro-hand-${name}`);
const internal = (net: string) => key("network", "inspect", "--format", "{{.Internal}}", net);
const noVolume = (name: string): RunResult => ({ status: 1, stdout: "", stderr: `Error response from daemon: get ${name}: no such volume\n` });
const noObject = (what: string): RunResult => ({ status: 1, stdout: "", stderr: `Error: No such object: ${what}\n` });
const volumeCreated = (name: string) => key("volume", "inspect", "--format", "{{.CreatedAt}}", `agro-hand-${name}`);
const imageTags = (name: string) =>
  key("image", "ls", "--filter", `label=agro.brain=${NODE_ID}`, "--format", "{{.Tag}}", `agro-hand-${name}`);
const volumeUsers = (name: string) => key("ps", "-a", "-q", "--filter", `volume=agro-hand-${name}`);
const NOW = Date.parse("2026-12-01T12:00:00Z");
const OLD_VOLUME = ok("2026-12-01T11:00:00Z\n");
const CLEANUP_OK: Script = {
  [key("rm", "-f", ID)]: ok(),
  [key("rm", "-f", ID2)]: ok(),
  [key("volume", "rm", "agro-hand-alpha")]: ok(),
  [key("volume", "rm", "agro-hand-copy")]: ok(),
  [key("image", "rm", "agro-hand-copy:fork-c0ffee")]: ok(),
};
const brainNets = (...nets: string[]): Script => ({
  [BRAIN_PS]: brainRow(BRAIN_ID, ...nets),
  [HOST_BRAINS]: ok(`${BRAIN_ID}\tagro\t${NODE_ID}\t${nets.join(",")}\n`),
  ...Object.fromEntries(nets.map((net) => [internal(net), ok("false\n")])),
});
const networkChanges = (calls: Call[]) =>
  calls.filter((c) => c.args[0] === "network" && c.args[1] !== "inspect").map((c) => c.args.join(" "));

function setup(script: Script, over: Partial<DockerDeps> = {}) {
  const { calls, run } = fakeRunner({
    [CONTEXT]: ok(""),
    [brainKey()]: ok(`${HOST_KEY}\n`),
    ...brainNets("agro-sbx-local_default", NET),
    ...script,
  });
  const temps = { made: [] as string[], removed: [] as string[] };
  const deps: DockerDeps = {
    run,
    env: { PATH: "/usr/bin", AGRO_NODE_ID: NODE_ID },
    hostname: () => BRAIN_HOST,
    inContainer: () => true,
    version: VERSION,
    publicKey: () => `${KEY}\n`,
    makeTempDir: () => {
      temps.made.push(TMP);
      return TMP;
    },
    removeTempDir: (path) => {
      temps.removed.push(path);
    },
    randomHex: () => "c0ffee",
    now: () => NOW,
    home: () => "/home/brain",
    ...over,
  };
  return { calls, temps, provider: createDockerProvider(deps) };
}

function onHost(script: Script, over: Partial<DockerDeps> = {}) {
  return setup(script, { env: { PATH: "/usr/bin" }, inContainer: () => false, publicKey: () => undefined, ...over });
}

function inspectLine(fields: {
  id?: string;
  name: string;
  state?: string;
  image?: string;
  label?: string;
  handName?: string;
  spec?: string;
  brain?: string;
  profile?: string;
}): RunResult {
  return ok(
    [
      fields.id ?? ID,
      `/${fields.name}`,
      fields.state ?? "running",
      fields.image ?? IMAGE,
      fields.label ?? "1",
      fields.handName ?? fields.name.replace(/^agro-hand-/, ""),
      fields.spec ?? "n2",
      fields.brain ?? NODE_ID,
      fields.profile ?? "",
    ].join("\t") + "\n",
  );
}

function runArgv(name: string, n: number, image = IMAGE, publicKey = KEY, profile: string | null = "sandbox"): string[] {
  return [
    "run",
    "-d",
    "--name",
    `agro-hand-${name}`,
    "--hostname",
    `agro-hand-${name}`,
    "--label",
    "agro.hand=1",
    "--label",
    `agro.hand.name=${name}`,
    "--label",
    `agro.hand.spec=n${n}`,
    ...(profile === null ? [] : ["--label", `agro.hand.profile=${profile}`]),
    "--label",
    "agro.hand.owner=c0ffee",
    "--label",
    `agro.brain=${NODE_ID}`,
    "--label",
    "agro.node=1",
    "--label",
    "agro.node.id=c0ffee",
    "--label",
    `agro.name=agro-hand-${name}`,
    "--label",
    "agro.role=hand",
    "--label",
    "agro.provider=docker",
    "--restart",
    "unless-stopped",
    "--init",
    "--user",
    "root",
    "--memory",
    `${2 * n}g`,
    "--memory-swap",
    `${2 * n}g`,
    "--cpus",
    `${n}`,
    "--pids-limit",
    "1024",
    "--oom-score-adj",
    "1000",
    "-v",
    `agro-hand-${name}:/home/sandbox`,
    "-e",
    `AGRO_HAND_PUBKEY=${publicKey}`,
    "--network",
    NET,
    "--entrypoint",
    "sh",
    image,
    "-c",
    START_SCRIPT,
  ];
}

function createScript(name: string, extra: Script = {}): Script {
  return {
    [INFO]: ok(`${MEM_TOTAL} 32\n`),
    [exists(name)]: noSuch(`agro-hand-${name}`),
    [volumeExists(name)]: noVolume(`agro-hand-${name}`),
    [IDS]: ok(""),
    [IMAGE_INSPECT]: ok("sha256:abc\n"),
    [volumeCreate(name)]: ok(`agro-hand-${name}\n`),
    [owner(name)]: ok("c0ffee\n"),
    [probe(name)]: ok(),
    [guide(name)]: ok(),
    [install(name)]: ok(`agro ${VERSION} installed\n`),
    ...extra,
  };
}

const handRun = (name: string, n = 2, profile = "sandbox") => key(...runArgv(name, n, IMAGE, KEY, profile));
const containerOwner = (name: string) =>
  key("container", "inspect", "--format", '{{index .Config.Labels "agro.hand.owner"}}', `agro-hand-${name}`);
const FORK_IMAGE = "agro-hand-copy:fork-c0ffee";
const COPY_ARGV = [
  "run",
  "--rm",
  "--network",
  "none",
  "--label",
  "agro.hand=",
  "--label",
  "agro.hand.name=",
  "--label",
  "agro.hand.spec=",
  "--label",
  "agro.hand.owner=",
  "--user",
  "root",
  "--memory",
  "1g",
  "--memory-swap",
  "1g",
  "--cpus",
  "1",
  "--pids-limit",
  "256",
  "-v",
  "agro-hand-alpha:/from",
  "-v",
  "agro-hand-copy:/to",
  "--entrypoint",
  "sh",
  FORK_IMAGE,
  "-c",
  "cp -a /from/. /to/",
];

function forkScript(extra: Script = {}, source: { state?: string; spec?: string; profile?: string } = {}): Script {
  const spec = source.spec ?? "n2";
  const profile = source.profile ?? "sandbox";
  return {
    [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", spec, state: source.state ?? "exited", profile }),
    [volumeLabels("alpha")]: mine("alpha"),
    [INFO]: ok(`${MEM_TOTAL} 32\n`),
    [exists("copy")]: noSuch("agro-hand-copy"),
    [volumeExists("copy")]: noVolume("agro-hand-copy"),
    [IDS]: ok(""),
    [key("commit", ID, FORK_IMAGE)]: ok("sha256:fork\n"),
    [volumeCreate("copy")]: ok("agro-hand-copy\n"),
    [owner("copy")]: ok("c0ffee\n"),
    [key(...COPY_ARGV)]: ok(),
    [key(...runArgv("copy", Number(spec.slice(1)), FORK_IMAGE, KEY, profile === "" ? null : profile))]: ok(`${ID2}\n`),
    [probe("copy")]: ok(),
    [guide("copy")]: ok(),
    ...extra,
  };
}

function dockerRuns(calls: Call[]): string[][] {
  return calls.filter((c) => c.cmd === "docker" && c.args[0] === "run").map((c) => c.args);
}

function volumeCreates(calls: Call[]): Call[] {
  return calls.filter((c) => c.args[0] === "volume" && c.args[1] === "create");
}

function silent(): void {}

describe("docker provider remoteCommand", () => {
  it("wraps the command in a login shell, quotes only unsafe words, and escapes single quotes", () => {
    const { provider } = setup({});
    expect(provider.remoteCommand("echo 'hi' && agro --version")).toBe(`bash -lc 'echo '\\''hi'\\'' && agro --version'`);
    expect(provider.remoteCommand("true")).toBe("bash -lc true");
  });
});

describe("dockerPreflight", () => {
  const VERSION_KEY = key("version", "--format", "{{.Server.Version}}");

  it("passes when the docker server answers", () => {
    const { run } = fakeRunner({ [VERSION_KEY]: ok("27.3.1\n") });
    expect(dockerPreflight(run)).toEqual({ ok: true, value: undefined });
  });

  it("names a remedy when the docker CLI is missing", () => {
    const { run } = fakeRunner({ [VERSION_KEY]: { status: null, error: { code: "ENOENT", message: "spawn docker ENOENT" } } });
    const result = dockerPreflight(run);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/^docker is not reachable: /);
      expect(result.error).toContain("start Docker or mount the Docker socket into this brain");
    }
  });

  it("names a remedy when the daemon refuses", () => {
    const { run } = fakeRunner({
      [VERSION_KEY]: { status: 1, stderr: "Cannot connect to the Docker daemon at unix:///var/run/docker.sock\n" },
    });
    const result = dockerPreflight(run);
    expect(result).toEqual({
      ok: false,
      error:
        "docker is not reachable: Cannot connect to the Docker daemon at unix:///var/run/docker.sock; start Docker or mount the Docker socket into this brain",
    });
  });
});

describe("docker provider list", () => {
  it("lists only the labeled containers of this brain and skips a malformed docker ps line", async () => {
    const { provider, calls } = setup({
      [LIST]: ok(
        [
          `${ID}\tagro-hand-alpha\trunning\talpha\tn2\tagro`,
          "garbage line without tabs",
          `${ID2}\tagro-hand-beta\texited\tbeta\tn4\t`,
          `${"d".repeat(64)}\tother\trunning\t\t\t`,
          "",
        ].join("\n"),
      ),
    });
    const result = await provider.list();
    expect(calls.filter((c) => c.args[0] === "ps" && c.args[1] === "-a")).toEqual([
      {
        cmd: "docker",
        args: ["ps", "-a", "--no-trunc", "--filter", "label=agro.hand=1", "--filter", `label=agro.brain=${NODE_ID}`, "--format", PS_FORMAT],
      },
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual<Hand[]>([
      {
        id: ID,
        label: "alpha",
        index: null,
        alias: "alpha",
        name: "alpha",
        profile: "agro",
        status: "running",
        spec: "n2",
        sshHost: "agro-hand-alpha",
        sshDest: "sandbox@agro-hand-alpha",
        hostKeyAlias: ID,
        remoteName: "hand-alpha",
      },
      {
        id: ID2,
        label: "beta",
        index: null,
        alias: "beta",
        name: "beta",
        profile: null,
        status: "exited",
        spec: "n4",
        sshHost: null,
        sshDest: null,
        hostKeyAlias: ID2,
        remoteName: "hand-beta",
      },
    ]);
  });

  it("lists a running hand with no SSH host on the host", async () => {
    const { provider } = onHost({ [LIST]: ok(`${ID}\tagro-hand-alpha\trunning\talpha\tn2\tsandbox\n`) });
    const listed = await provider.list();
    expect(listed.ok && listed.value.map((hand) => [hand.name, hand.sshHost, hand.sshDest])).toEqual([["alpha", null, null]]);
  });

  it("returns an error when docker ps fails", async () => {
    const { provider } = setup({ [LIST]: { status: 1, stderr: "permission denied\n" } });
    expect(await provider.list()).toEqual({ ok: false, error: "docker ps failed with status 1: permission denied" });
  });
});

describe("docker provider resolve", () => {
  it("uses the container name inside the brain", async () => {
    const { provider } = setup({ [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }) });
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value).toMatchObject({ sshHost: "agro-hand-alpha", sshDest: "sandbox@agro-hand-alpha", hostKeyAlias: ID });
  });

  it("reports a stopped hand with no SSH destination", async () => {
    const { provider } = setup({
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", state: "exited" }),
    });
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value.sshDest).toBeNull();
  });

  it("reports an unknown hand", async () => {
    const { provider } = setup({
      [inspect("agro-hand-ghost")]: noSuch("agro-hand-ghost"),
      [inspect("ghost")]: noSuch("ghost"),
    });
    expect(await provider.resolve("ghost")).toEqual({ ok: false, error: "no docker hand named ghost" });
  });

  it("refuses a brain that is not attached to its network", async () => {
    const { provider, calls } = setup({
      ...brainNets("agro-sbx-local_default"),
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }),
    });
    expect(await provider.resolve("alpha")).toEqual({ ok: false, error: `the brain is not attached to its network ${NET}; ${RECREATE}` });
    expect(mutations(calls)).toEqual([]);
  });

  it("refuses a brain whose only network is internal", async () => {
    const { provider, calls } = setup({
      ...brainNets("egress_internal"),
      [internal("egress_internal")]: ok("true\n"),
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }),
    });
    expect(await provider.resolve("alpha")).toEqual({
      ok: false,
      error:
        "the brain networks (egress_internal) give the hand no registry access or name resolution; run the brain on a user-defined network without internal: true",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("tells the operator on the host to run the verb inside the brain and makes no docker call", async () => {
    const { provider, calls } = onHost({ [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }) });
    expect(await provider.resolve("alpha")).toEqual({ ok: false, error: INSIDE_ONLY });
    expect(calls).toEqual([]);
  });
});

type Verb = "resolve" | "pause" | "resume" | "fork" | "destroy";
const VERBS: Verb[] = ["resolve", "pause", "resume", "fork", "destroy"];

function act(provider: HandProvider, verb: Verb, ref: string) {
  if (verb === "fork") return provider.fork(ref, { name: "copy" }, silent);
  return provider[verb](ref);
}

function mutations(calls: Call[]): string[] {
  return calls
    .filter((c) => ["stop", "start", "rm", "pause", "unpause", "commit", "run", "volume", "image"].includes(c.args[0]) && !["inspect", "ls"].includes(c.args[1]))
    .map((c) => c.args.join(" "));
}

describe("docker provider guards", () => {
  it.each(VERBS)("%s refuses a container without the agro.hand=1 label", async (verb) => {
    const { provider, calls } = setup({
      [inspect("agro-hand-web")]: inspectLine({ id: ID2, name: "agro-hand-web", label: "", handName: "", spec: "", brain: "" }),
    });
    const result = await act(provider, verb, "web");
    expect(result).toEqual({ ok: false, error: `refusing to ${verb} agro-hand-web: it is not labeled agro.hand=1` });
    expect(mutations(calls)).toEqual([]);
  });

  it.each(VERBS)("%s refuses the brain container by its full id", async (verb) => {
    const { provider, calls } = setup({
      [inspect(`agro-hand-${BRAIN_ID}`)]: noSuch(`agro-hand-${BRAIN_ID}`),
      [inspect(BRAIN_ID)]: inspectLine({ id: BRAIN_ID, name: "agro-sbx-local" }),
    });
    const result = await act(provider, verb, BRAIN_ID);
    expect(result).toEqual({ ok: false, error: `refusing to ${verb} ${BRAIN_ID}: it is this brain` });
    expect(mutations(calls)).toEqual([]);
  });

  it.each(VERBS)("%s refuses a labeled container that is the brain", async (verb) => {
    const { provider, calls } = setup(
      {
        [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }),
        [BRAIN_PS]: brainRow(ID, "agro-sbx-local_default", NET),
      },
      { hostname: () => "web" },
    );
    const result = await act(provider, verb, "alpha");
    expect(result).toEqual({ ok: false, error: `refusing to ${verb} alpha: it is this brain` });
    expect(mutations(calls)).toEqual([]);
  });

  it.each(VERBS)("%s refuses a ref whose container name is the brain container before any inspect", async (verb) => {
    const { provider, calls } = setup({}, { hostname: () => "agro-hand-alpha" });
    const result = await act(provider, verb, "alpha");
    expect(result).toEqual({ ok: false, error: `refusing to ${verb} alpha: it is this brain` });
    expect(calls.some((c) => c.args[3] === INSPECT_FORMAT)).toBe(false);
  });

  it("creates and removes a hand named after the brain container", async () => {
    const name = BRAIN_HOST;
    const { provider } = setup(
      createScript(name, {
        [handRun(name)]: ok(`${ID}\n`),
        [inspect(`agro-hand-${name}`)]: inspectLine({ name: `agro-hand-${name}` }),
        [key("rm", "-f", ID)]: ok(),
        [volumeLabels(name)]: mine(name),
        [key("volume", "rm", `agro-hand-${name}`)]: ok(),
      }),
    );
    expect((await provider.create({ name }, silent)).ok).toBe(true);
    expect(await provider.destroy(name)).toEqual({ ok: true, value: undefined });
  });

  it.each(["create", "destroy"] as const)("%s refuses the brain container by its hand name", async (verb) => {
    const { provider, calls } = setup(createScript("alpha"), { hostname: () => "agro-hand-alpha" });
    const result = verb === "create" ? await provider.create({ name: "alpha" }, silent) : await provider.destroy("alpha");
    expect(result).toEqual({ ok: false, error: `refusing to ${verb} alpha: it is this brain` });
    expect(mutations(calls)).toEqual([]);
  });
});

describe("docker provider brain filter", () => {
  it.each(VERBS.map((verb) => [verb, OTHER_NODE_ID] as const))(
    "%s treats a hand with the brain label %j as absent and changes nothing",
    async (verb, brain) => {
      const { provider, calls } = setup({
        [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", state: "exited", brain }),
        [volumeLabels("alpha")]: ok(`1\talpha\t${brain}\n`),
        [imageTags("alpha")]: ok(""),
        [key("stop", ID)]: ok(),
        [key("start", ID)]: ok(),
        [key("rm", "-f", ID)]: ok(),
        [key("volume", "rm", "agro-hand-alpha")]: ok(),
      });
      expect(await act(provider, verb, "alpha")).toEqual({ ok: false, error: "no docker hand named alpha" });
      expect(mutations(calls)).toEqual([]);
    },
  );

  it("treats a hand of another brain named by its full id as absent", async () => {
    const { provider, calls } = setup({
      [inspect(`agro-hand-${ID}`)]: noSuch(`agro-hand-${ID}`),
      [inspect(ID)]: inspectLine({ name: "agro-hand-alpha", brain: OTHER_NODE_ID }),
      [key("stop", ID)]: ok(),
    });
    expect(await provider.pause(ID)).toEqual({ ok: false, error: `no docker hand named ${ID}` });
    expect(mutations(calls)).toEqual([]);
  });

  it("destroy leaves a leftover volume and fork images of another brain", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: noSuch("agro-hand-alpha"),
      [volumeLabels("alpha")]: ok(`1\talpha\t${OTHER_NODE_ID}\n`),
      [imageTags("alpha")]: ok(""),
      [volumeCreated("alpha")]: OLD_VOLUME,
      [volumeUsers("alpha")]: ok(""),
      [key("volume", "rm", "agro-hand-alpha")]: ok(),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: false, error: "no docker hand named alpha" });
    expect(mutations(calls)).toEqual([]);
  });

  it("refuses to create over a volume of another brain", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        [volumeExists("alpha")]: ok("agro-hand-alpha\n"),
        [volumeLabels("alpha")]: ok(`1\talpha\t${OTHER_NODE_ID}\n`),
      }),
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "a volume named agro-hand-alpha already exists and is not a hand volume of this brain",
    });
    expect(volumeCreates(calls)).toEqual([]);
    expect(dockerRuns(calls)).toEqual([]);
  });
});

describe("docker provider hands from before brain networks", () => {
  const LEGACY =
    "agro-hand-alpha has no agro.brain label: hands from before brain networks must be recreated; remove it with docker rm -f agro-hand-alpha, docker volume rm agro-hand-alpha, and docker image rm for each agro-hand-alpha:fork-* image that docker image ls agro-hand-alpha lists, then run agro hands create";

  it.each(VERBS)("%s names the cleanup for a hand without an agro.brain label and changes nothing", async (verb) => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", state: "exited", brain: "" }),
      [volumeLabels("alpha")]: ok("1\talpha\t\n"),
      [imageTags("alpha")]: ok(""),
      [key("stop", ID)]: ok(),
      [key("start", ID)]: ok(),
      [key("rm", "-f", ID)]: ok(),
      [key("volume", "rm", "agro-hand-alpha")]: ok(),
    });
    expect(await act(provider, verb, "alpha")).toEqual({ ok: false, error: LEGACY });
    expect(mutations(calls)).toEqual([]);
  });

  it("destroy names the cleanup for a leftover volume without an agro.brain label", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: noSuch("agro-hand-alpha"),
      [volumeLabels("alpha")]: ok("1\talpha\t\n"),
      [imageTags("alpha")]: ok(""),
      [key("volume", "rm", "agro-hand-alpha")]: ok(),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: false, error: LEGACY });
    expect(mutations(calls)).toEqual([]);
  });

  it("create names the cleanup for a leftover volume without an agro.brain label", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        [volumeExists("alpha")]: ok("agro-hand-alpha\n"),
        [volumeLabels("alpha")]: ok("1\talpha\t\n"),
      }),
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({ ok: false, error: LEGACY });
    expect(volumeCreates(calls)).toEqual([]);
    expect(dockerRuns(calls)).toEqual([]);
  });
});

describe("docker provider create", () => {
  it("runs the exact capped container for n2 on the brain network with the brain label", async () => {
    const name = "alpha";
    const { provider, calls } = setup(createScript(name, { [handRun(name)]: ok(`${ID}\n`) }));
    const result = await provider.create({ name }, silent);
    expect(dockerRuns(calls)).toEqual([runArgv(name, 2)]);
    const argv = dockerRuns(calls)[0];
    expect(argv[argv.indexOf("--hostname") + 1]).toBe("agro-hand-alpha");
    expect(argv[argv.indexOf("--network") + 1]).toBe(NET);
    expect(argv).toContain(`agro.brain=${NODE_ID}`);
    expect(volumeCreates(calls).map((c) => c.args)).toEqual([volumeCreate(name).split(" ").slice(1)]);
    expect(result).toEqual({
      ok: true,
      value: {
        id: ID,
        label: name,
        index: null,
        alias: name,
        name,
        profile: "sandbox",
        status: "running",
        spec: "n2",
        sshHost: "agro-hand-alpha",
        sshDest: "sandbox@agro-hand-alpha",
        hostKeyAlias: ID,
        remoteName: "hand-alpha",
      },
    });
    expect(calls.map((c) => c.args[0])).toEqual([
      "ps",
      "info",
      "container",
      "volume",
      "ps",
      "network",
      "image",
      "volume",
      "volume",
      "run",
      "ps",
      "exec",
      "exec",
    ]);
    expect(networkChanges(calls)).toEqual([]);
  });

  it.each([[undefined], ["sandbox" as const]])("labels a bare hand and runs no agro install with profile %s", async (profile) => {
    const name = "alpha";
    const { provider, calls } = setup(createScript(name, { [handRun(name)]: ok(`${ID}\n`) }));
    const result = await provider.create({ name, profile }, silent);
    expect(result.ok && result.value.profile).toBe("sandbox");
    expect(dockerRuns(calls)[0]).toContain("agro.hand.profile=sandbox");
    expect(calls.filter((c) => c.args[0] === "exec").map((c) => ["docker", ...c.args].join(" "))).toEqual([probe(name), guide(name)]);
  });

  it("labels an agro hand and runs installAgro after sshd with profile agro", async () => {
    const name = "alpha";
    const { provider, calls } = setup(createScript(name, { [handRun(name, 2, "agro")]: ok(`${ID}\n`) }));
    const result = await provider.create({ name, profile: "agro" }, silent);
    expect(result.ok && result.value.profile).toBe("agro");
    expect(dockerRuns(calls)).toEqual([runArgv(name, 2, IMAGE, KEY, "agro")]);
    expect(calls.filter((c) => c.args[0] === "exec").map((c) => ["docker", ...c.args].join(" "))).toEqual([probe(name), guide(name), install(name)]);
  });

  it("runs the exact capped container for n4", async () => {
    const name = "beta";
    const { provider, calls } = setup(createScript(name, { [handRun(name, 4)]: ok(`${ID}\n`) }));
    const result = await provider.create({ name, spec: "n4" }, silent);
    expect(dockerRuns(calls)).toEqual([runArgv(name, 4)]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.sshDest).toBe("sandbox@agro-hand-beta");
    expect(result.value.spec).toBe("n4");
  });

  it("generates a default name", async () => {
    const name = "c0ffee";
    const { provider } = setup(createScript(name, { [handRun(name)]: ok(`${ID}\n`) }));
    const result = await provider.create({}, silent);
    expect(result.ok && result.value.name).toBe(name);
    expect(result.ok && result.value.remoteName).toBe("hand-c0ffee");
  });

  it.each(["n0", "n33", "m2", "2", "n02", "n2x", ""])("refuses spec %j and runs no container", async (spec) => {
    const { provider, calls } = setup(createScript("alpha"));
    const result = await provider.create({ name: "alpha", spec }, silent);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/--spec must be nN/);
    expect(dockerRuns(calls)).toEqual([]);
  });

  it.each(["Alpha", "-alpha", "alpha-", "a_b", "x".repeat(54)])("refuses name %j", async (name) => {
    const { provider, calls } = setup({});
    const result = await provider.create({ name }, silent);
    expect(result.ok).toBe(false);
    expect(calls).toEqual([]);
  });

  it("refuses a name whose container already exists", async () => {
    const { provider, calls } = setup(createScript("alpha", { [exists("alpha")]: ok(`${ID}\n`) }));
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "a container named agro-hand-alpha already exists",
    });
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("refuses when hand memory caps would pass 75% of host memory", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        [IDS]: ok(`${ID}\n${ID2}\n`),
        [mems(ID)]: ok(`${8 * GIB}\n`),
        [mems(ID2)]: ok(`${4 * GIB}\n`),
      }),
    );
    const result = await provider.create({ name: "alpha", spec: "n4" }, silent);
    expect(result).toEqual({
      ok: false,
      error: "refusing n4: hand memory caps would total 20.0 GiB, above the 75% limit of 17.6 GiB of host memory",
    });
    expect(dockerRuns(calls)).toEqual([]);
    expect(volumeCreates(calls)).toEqual([]);
  });

  it("pulls a missing image with an empty DOCKER_CONFIG and removes it", async () => {
    const name = "alpha";
    const { provider, calls, temps } = setup(
      createScript(name, {
        [IMAGE_INSPECT]: { status: 1, stderr: "Error: No such image\n" },
        [PULL]: ok("pulled\n"),
        [handRun(name)]: ok(`${ID}\n`),
      }),
    );
    const result = await provider.create({ name }, silent);
    expect(result.ok).toBe(true);
    const pull = calls.find((c) => c.args[0] === "pull");
    expect(pull?.env).toEqual({ PATH: "/usr/bin", AGRO_NODE_ID: NODE_ID, DOCKER_CONFIG: TMP });
    expect(temps).toEqual({ made: [TMP], removed: [TMP] });
    expect(calls.filter((c) => !["pull", "context"].includes(c.args[0])).every((c) => c.env === undefined)).toBe(true);
  });

  it("removes the temp DOCKER_CONFIG when the pull fails", async () => {
    const { provider, calls, temps } = setup(
      createScript("alpha", {
        [IMAGE_INSPECT]: { status: 1, stderr: "Error: No such image\n" },
        [PULL]: { status: 1, stderr: "manifest unknown\n" },
      }),
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "docker pull failed with status 1: manifest unknown",
    });
    expect(temps).toEqual({ made: [TMP], removed: [TMP] });
    expect(dockerRuns(calls)).toEqual([]);
  });

  it.each<[string, RunResult]>([
    ["a failed install", { status: 1, stdout: "", stderr: "npm ERR! 404 Not Found\n" }],
    ["a wrong version", { status: 1, stdout: "", stderr: `agro --version did not report ${VERSION}\n` }],
  ])("removes the container and volume after %s", async (_case, reply) => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [handRun(name, 2, "agro")]: ok(`${ID}\n`),
        [install(name)]: reply,
        [key("rm", "-f", ID)]: ok(),
        [key("volume", "rm", "agro-hand-alpha")]: ok(),
      }),
    );
    const result = await provider.create({ name, profile: "agro" }, silent);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe(`agro install on hand alpha failed: docker exec failed with status 1: ${reply.stderr!.trim()}`);
    const tail = calls.slice(-2).map((c) => c.args.join(" "));
    expect(tail).toEqual([`rm -f ${ID}`, "volume rm agro-hand-alpha"]);
  });

  it("removes its volume but leaves a container that another call owns when docker run fails", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        ...CLEANUP_OK,
        [handRun("alpha")]: { status: 125, stderr: "docker: Conflict. The container name is already in use\n" },
        [containerOwner("alpha")]: ok("beef01\n"),
      }),
    );
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result).toEqual({
      ok: false,
      error: "docker run failed with status 125: docker: Conflict. The container name is already in use",
    });
    expect(calls.at(-1)?.args.join(" ")).toBe("volume rm agro-hand-alpha");
    expect(calls.some((c) => c.args[0] === "rm")).toBe(false);
  });
});

describe("docker provider failure environments", () => {
  it("passes no host key so a fresh known_hosts learns the container id alias", async () => {
    const name = "alpha";
    const { provider, calls } = setup(createScript(name, { [handRun(name)]: ok(`${ID}\n`) }));
    const result = await provider.create({ name }, silent);
    expect(result.ok && result.value.hostKeyAlias).toBe(ID);
    expect(calls.every((c) => c.cmd === "docker")).toBe(true);
    const passed = calls.flatMap((c) => c.args.filter((a) => a !== START_SCRIPT_UNDER_TEST));
    expect(passed.some((a) => a.includes("known_hosts") || a.includes("ssh_host_"))).toBe(false);
  });

  it("refuses when the brain container has no networks", async () => {
    const { provider, calls } = setup(createScript("alpha", { [BRAIN_PS]: brainRow(BRAIN_ID) }));
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
    expect(volumeCreates(calls)).toEqual([]);
  });

  it.each([undefined, "  \n"])("refuses to create with the brain public key %j and creates nothing", async (publicKey) => {
    const { provider, calls } = setup(createScript("alpha"), { publicKey: () => publicKey });
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("~/.ssh/id_ed25519.pub");
    expect(mutations(calls)).toEqual([]);
  });
});

describe("docker provider brain network", () => {
  it("skips internal networks and the default bridge", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [BRAIN_PS]: brainRow(BRAIN_ID, "bridge", "locked", NET),
        [internal("locked")]: ok("true\n"),
        [handRun(name)]: ok(`${ID}\n`),
      }),
    );
    expect((await provider.create({ name }, silent)).ok).toBe(true);
    expect(dockerRuns(calls)).toEqual([runArgv(name, 2)]);
    expect(calls.some((c) => c.args.join(" ") === "network inspect --format {{.Internal}} bridge")).toBe(false);
    expect(networkChanges(calls)).toEqual([]);
  });

  it.each(["host", "none", "bridge"])("rejects the %s network", async (net) => {
    const { provider, calls } = setup(createScript("alpha", { [BRAIN_PS]: brainRow(BRAIN_ID, net) }));
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: `the brain networks (${net}) give the hand no registry access or name resolution; run the brain on a user-defined network without internal: true`,
    });
    expect(calls.some((c) => c.args[0] === "network")).toBe(false);
    expect(mutations(calls)).toEqual([]);
  });

  it("refuses an egress-mode brain whose networks are all internal and creates no container and no volume", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        [BRAIN_PS]: brainRow(BRAIN_ID, "egress_internal"),
        [internal("egress_internal")]: ok("true\n"),
      }),
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error:
        "the brain networks (egress_internal) give the hand no registry access or name resolution; run the brain on a user-defined network without internal: true",
    });
    expect(mutations(calls)).toEqual([]);
    expect(networkChanges(calls)).toEqual([]);
  });

  it("refuses a brain that is not attached to its network and creates no container and no volume", async () => {
    const { provider, calls } = setup(createScript("alpha", brainNets("agro-sbx-local_default")));
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: `the brain is not attached to its network ${NET}; ${RECREATE}`,
    });
    expect(mutations(calls)).toEqual([]);
    expect(networkChanges(calls)).toEqual([]);
  });

  it("refuses a fork from a brain that is not attached to its network and commits nothing", async () => {
    const { provider, calls } = setup(forkScript(brainNets("agro-sbx-local_default")));
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: `the brain is not attached to its network ${NET}; ${RECREATE}`,
    });
    expect(mutations(calls)).toEqual([]);
  });

  const internalOwn = { ...brainNets("agro-sbx-local_default", NET), [internal(NET)]: ok("true\n") };
  const internalOwnError = `the brain networks (agro-sbx-local_default, ${NET}) give the hand no registry access or name resolution; run the brain on a user-defined network without internal: true`;

  it("refuses a brain whose own network is internal and creates no container and no volume", async () => {
    const { provider, calls } = setup(createScript("alpha", internalOwn));
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({ ok: false, error: internalOwnError });
    expect(mutations(calls)).toEqual([]);
    expect(networkChanges(calls)).toEqual([]);
  });

  it("refuses a fork from a brain whose own network is internal and commits nothing", async () => {
    const { provider, calls } = setup(forkScript(internalOwn));
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({ ok: false, error: internalOwnError });
    expect(mutations(calls)).toEqual([]);
  });

  it("refuses a brain attached to the network of another brain", async () => {
    const { provider, calls } = setup(createScript("alpha", brainNets("agro-sbx-local_default", `agro-net-${OTHER_NODE_ID}`)));
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain(`not attached to its network ${NET}`);
    expect(mutations(calls)).toEqual([]);
  });
});

describe("docker provider brain discovery", () => {
  it("finds a brain in a container by its agro.node.id label", async () => {
    const { provider, calls } = setup(createScript("alpha", { [handRun("alpha")]: ok(`${ID}\n`) }), {
      hostname: () => "agro-sbx-local",
    });
    expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(true);
    const lookups = calls.filter((c) => c.args.includes(`label=agro.node.id=${NODE_ID}`)).map((c) => c.args);
    expect(lookups).toEqual([BRAIN_PS_ARGS]);
    expect(calls.some((c) => c.args.join(" ") === HOST_BRAINS.slice(7))).toBe(false);
  });

  it.each([{ PATH: "/usr/bin" }, { PATH: "/usr/bin", AGRO_NODE_ID: "not-a-node-id" }])(
    "finds a brain in a container with env %j by the container named like the hostname",
    async (env) => {
      const { provider, calls } = setup(
        createScript("alpha", {
          [NAMED_BRAIN_PS]: brainRow(BRAIN_ID, "agro-sbx-local_default", NET),
          [handRun("alpha")]: ok(`${ID}\n`),
        }),
        { env },
      );
      expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(true);
      const lookups = calls.filter((c) => c.args.includes("label=agro.role=brain")).map((c) => c.args);
      expect(lookups).toEqual([NAMED_BRAIN_PS_ARGS]);
      expect(dockerRuns(calls)[0]).toContain(`agro.brain=${NODE_ID}`);
    },
  );

  it.each([
    ["an old brain without labels", ok(""), `this brain runs in a container without AGRO_NODE_ID and no single running brain container is named ${BRAIN_HOST}; ${RECREATE}`],
    ["a brain whose node label is not a node id", ok(`${BRAIN_ID}\t${NET}\tnot-a-node-id\n`), `the brain container ${BRAIN_HOST} carries no valid agro.node.id label; ${RECREATE}`],
    ["a brain without a node label", ok(`${BRAIN_ID}\t${NET}\t\n`), `the brain container ${BRAIN_HOST} carries no valid agro.node.id label; ${RECREATE}`],
  ])("refuses the hostname fallback for %s and names the remedy", async (_case, reply, error) => {
    const { provider, calls } = setup(
      { [NAMED_BRAIN_PS]: reply, [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }), [key("rm", "-f", ID)]: ok() },
      { env: { PATH: "/usr/bin" } },
    );
    expect(await provider.destroy("alpha")).toEqual({ ok: false, error });
    expect(mutations(calls)).toEqual([]);
    expect(calls.some((c) => c.args[0] === "network")).toBe(false);
  });

  it("refuses the hostname fallback without a docker call when the hostname is not a valid name", async () => {
    const { provider, calls } = setup(
      { [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }), [key("rm", "-f", ID)]: ok() },
      { env: { PATH: "/usr/bin" }, hostname: () => "Bad_Host" },
    );
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error: `this brain runs in a container without AGRO_NODE_ID and its hostname is not a valid name; ${RECREATE}`,
    });
    expect(calls).toEqual([]);
  });

  it("refuses a brain when no running container carries its node label", async () => {
    const { provider, calls } = setup(createScript("alpha", { [BRAIN_PS]: ok("") }));
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: `no running container carries the label agro.node.id=${NODE_ID}; ${RECREATE}`,
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("refuses a brain when two running containers carry its node label", async () => {
    const { provider } = setup({ [BRAIN_PS]: ok(`${BRAIN_ID}\t${NET}\n${ID2}\t${NET}\n`) });
    expect(await provider.list()).toEqual({
      ok: false,
      error: `2 running containers carry the label agro.node.id=${NODE_ID}; remove every copy but this brain`,
    });
  });

  it("refuses --brain inside a brain container", async () => {
    const { provider, calls } = setup({}, { brainName: "agro" });
    expect(await provider.list()).toEqual({
      ok: false,
      error: "--brain applies only on the host; inside a brain, agro hands uses the AGRO_NODE_ID of the brain",
    });
    expect(calls).toEqual([]);
  });

  it("uses the only brain container on the host and filters by its node id", async () => {
    const { provider, calls } = onHost({ [LIST]: ok("") });
    expect(await provider.list()).toEqual({ ok: true, value: [] });
    expect(calls.map((c) => c.args.join(" "))).toEqual([HOST_BRAINS.slice(7), LIST.slice(7)]);
  });

  it("selects the brain named by --brain on the host", async () => {
    const otherList = key("ps", "-a", "--no-trunc", "--filter", "label=agro.hand=1", "--filter", `label=agro.brain=${OTHER_NODE_ID}`, "--format", PS_FORMAT);
    const { provider, calls } = onHost(
      {
        [HOST_BRAINS]: ok(`${BRAIN_ID}\tagro\t${NODE_ID}\t${NET}\n${OTHER_BRAIN_ID}\twork\t${OTHER_NODE_ID}\tagro-net-${OTHER_NODE_ID}\n`),
        [otherList]: ok(""),
      },
      { brainName: "work" },
    );
    expect(await provider.list()).toEqual({ ok: true, value: [] });
    expect(calls.some((c) => c.args.join(" ") === otherList.slice(7))).toBe(true);
    expect(calls.some((c) => c.args.join(" ") === LIST.slice(7))).toBe(false);
  });

  it("lists the brain names when more than one brain runs on the host without --brain", async () => {
    const { provider, calls } = onHost({
      [HOST_BRAINS]: ok(`${BRAIN_ID}\tagro\t${NODE_ID}\n${OTHER_BRAIN_ID}\twork\t${OTHER_NODE_ID}\n`),
    });
    expect(await provider.list()).toEqual({
      ok: false,
      error: "2 brains run on this host; select one with --brain <name>; brains: agro, work",
    });
    expect(calls).toHaveLength(1);
  });

  it("lists the brain names when --brain names no running brain", async () => {
    const { provider } = onHost({}, { brainName: "ghost" });
    expect(await provider.pause("alpha")).toEqual({ ok: false, error: "no running brain is named ghost; brains: agro" });
  });

  it("refuses when no brain container runs on the host", async () => {
    const { provider, calls } = onHost({ [HOST_BRAINS]: ok("") });
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error: "no running brain container carries the label agro.role=brain; start a brain first",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("refuses a host brain without a node id label", async () => {
    const { provider } = onHost({ [HOST_BRAINS]: ok(`${BRAIN_ID}\tagro\t\n`) });
    expect(await provider.list()).toEqual({ ok: false, error: `brain agro has no valid agro.node.id label; ${RECREATE}` });
  });

  it("creates a hand from the host with the public key of the selected brain and no SSH host", async () => {
    const { provider, calls } = onHost(createScript("alpha", { [key(...runArgv("alpha", 2, IMAGE, HOST_KEY))]: ok(`${ID}\n`) }));
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok && result.value).toMatchObject({ name: "alpha", sshHost: null, sshDest: null });
    expect(dockerRuns(calls)).toEqual([runArgv("alpha", 2, IMAGE, HOST_KEY)]);
    expect(calls.filter((c) => c.args[0] === "exec").map((c) => c.args.join(" "))[0]).toBe(brainKey().slice(7));
  });

  it.each<[string, RunResult]>([
    ["a missing key file", { status: 1, stdout: "", stderr: "cat: /home/sandbox/.ssh/id_ed25519.pub: No such file or directory\n" }],
    ["an empty key file", ok("\n")],
  ])("refuses a host create when the brain has %s and creates nothing", async (_case, reply) => {
    const { provider, calls } = onHost(createScript("alpha", { [brainKey()]: reply }));
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/^could not read the SSH public key \/home\/sandbox\/\.ssh\/id_ed25519\.pub of brain agro/);
      expect(result.error).toContain("create it in the brain with ssh-keygen -t ed25519");
    }
    expect(mutations(calls)).toEqual([]);
  });

  it("lets a host brain create a hand named like the host name", async () => {
    const { provider, calls } = onHost(createScript(BRAIN_HOST, { [key(...runArgv(BRAIN_HOST, 2, IMAGE, HOST_KEY))]: ok(`${ID}\n`) }));
    expect((await provider.create({ name: BRAIN_HOST }, silent)).ok).toBe(true);
    expect(dockerRuns(calls)).toHaveLength(1);
  });

  it("pauses a hand of the selected brain from the host", async () => {
    const { provider, calls } = onHost({
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }),
      [key("stop", ID)]: ok(),
    });
    expect(await provider.pause("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`stop ${ID}`]);
  });
});

describe("docker provider lifecycle verbs", () => {
  const SOURCE = inspectLine({ name: "agro-hand-alpha", spec: "n4", state: "exited" });

  it("pause stops the hand container", async () => {
    const { provider, calls } = setup({ [inspect("agro-hand-alpha")]: SOURCE, [key("stop", ID)]: ok() });
    expect(await provider.pause("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`stop ${ID}`]);
  });

  it("treats a full container name as a hand name, not as the container", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-agro-hand-alpha")]: noSuch("agro-hand-agro-hand-alpha"),
      [inspect("agro-hand-alpha")]: SOURCE,
      [key("stop", ID)]: ok(),
    });
    expect(await provider.pause("agro-hand-alpha")).toEqual({ ok: false, error: "no docker hand named agro-hand-alpha" });
    expect(calls.filter((c) => c.args[0] === "container" && c.args[3] === INSPECT_FORMAT).map((c) => c.args.at(-1))).toEqual([
      "agro-hand-agro-hand-alpha",
    ]);
    expect(mutations(calls)).toEqual([]);
  });

  it("destroy removes the container and the labeled hand volume only", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: SOURCE,
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels("alpha")]: mine("alpha"),
      [key("volume", "rm", "agro-hand-alpha")]: ok(),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`, "volume rm agro-hand-alpha"]);
    expect(networkChanges(calls)).toEqual([]);
  });

  it("destroy keeps a volume without the hand label", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: SOURCE,
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels("alpha")]: ok("\t\t\n"),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(calls.some((c) => c.args.join(" ") === "volume rm agro-hand-alpha")).toBe(false);
  });

  it("destroy removes the fork image of a forked hand and ignores a missing image", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-copy")]: inspectLine({ name: "agro-hand-copy", image: "agro-hand-copy:fork-c0ffee" }),
      [key("rm", "-f", ID)]: ok(),
      [key("image", "rm", "agro-hand-copy:fork-c0ffee")]: { status: 1, stderr: "Error: No such image: agro-hand-copy:fork-c0ffee\n" },
      [volumeLabels("copy")]: mine("copy"),
      [key("volume", "rm", "agro-hand-copy")]: ok(),
    });
    expect(await provider.destroy("copy")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toContain("image rm agro-hand-copy:fork-c0ffee");
  });

  const sourceN4 = (extra: Script = {}) =>
    forkScript({ [IDS]: ok(`${ID}\n`), [mems(ID)]: ok(`${8 * GIB}\n`), ...extra }, { spec: "n4" });

  it("fork commits, copies the volume, and runs the copy with the source caps", async () => {
    const { provider, calls } = setup(sourceN4());
    const result = await provider.fork("alpha", { name: "copy" }, silent);
    expect(mutations(calls)).toEqual([
      `commit ${ID} ${FORK_IMAGE}`,
      volumeCreate("copy").slice(7),
      "run --rm --network none --label agro.hand= --label agro.hand.name= --label agro.hand.spec= --label agro.hand.owner= --user root --memory 1g --memory-swap 1g --cpus 1 --pids-limit 256 -v agro-hand-alpha:/from -v agro-hand-copy:/to --entrypoint sh agro-hand-copy:fork-c0ffee -c cp -a /from/. /to/",
      runArgv("copy", 4, FORK_IMAGE).join(" "),
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.job).toBeNull();
    expect(result.value.hand).toMatchObject({ id: ID2, name: "copy", spec: "n4", sshHost: "agro-hand-copy", hostKeyAlias: ID2 });
    expect(calls.filter((c) => c.args[0] === "exec").map((c) => ["docker", ...c.args].join(" "))).toEqual([probe("copy"), guide("copy")]);
  });

  it.each<[string, string | null]>([
    ["agro", "agro"],
    ["", null],
  ])("fork carries the source profile label %j and runs no agro install", async (source, carried) => {
    const { provider, calls } = setup(forkScript({}, { profile: source }));
    const result = await provider.fork("alpha", { name: "copy" }, silent);
    expect(result.ok && result.value.hand?.profile).toBe(carried);
    expect(dockerRuns(calls).at(-1)).toEqual(runArgv("copy", 2, FORK_IMAGE, KEY, carried));
    expect(calls.filter((c) => c.args[0] === "exec").map((c) => ["docker", ...c.args].join(" "))).toEqual([probe("copy"), guide("copy")]);
  });

  it("fork refuses when admission fails and commits nothing", async () => {
    const { provider, calls } = setup(sourceN4({ [mems(ID)]: ok(`${12 * GIB}\n`) }));
    const result = await provider.fork("alpha", { name: "copy" }, silent);
    expect(result).toEqual({
      ok: false,
      error: "refusing n4: hand memory caps would total 21.0 GiB, above the 75% limit of 17.6 GiB of host memory",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("counts the 1 GiB copy container in fork admission", async () => {
    const { provider, calls } = setup(sourceN4({ [mems(ID)]: ok(`${9 * GIB}\n`) }));
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "refusing n4: hand memory caps would total 18.0 GiB, above the 75% limit of 17.6 GiB of host memory",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("fork cleans up the volume and image when the copy fails", async () => {
    const { provider, calls } = setup(
      forkScript({ ...CLEANUP_OK, [key(...COPY_ARGV)]: { status: 1, stderr: "cp: no space\n" } }),
    );
    const result = await provider.fork("alpha", { name: "copy" }, silent);
    expect(result.ok).toBe(false);
    expect(calls.slice(-2).map((c) => c.args.join(" "))).toEqual([
      "image rm agro-hand-copy:fork-c0ffee",
      "volume rm agro-hand-copy",
    ]);
  });
});

describe("docker provider projects guide", () => {
  const homes: string[] = [];
  afterEach(() => {
    while (homes.length > 0) rmSync(homes.pop()!, { recursive: true, force: true });
  });

  function runGuide(content: string, prepare: (home: string) => void = () => {}) {
    const home = mkdtempSync(join(tmpdir(), "agro-guide-"));
    homes.push(home);
    prepare(home);
    const r = spawnSync("sh", ["-c", PROJECTS_GUIDE_SCRIPT_UNDER_TEST, "sh", content], { cwd: home, encoding: "utf8", env: { HOME: home, PATH: "/usr/bin:/bin" } });
    return { status: r.status, home, read: () => readFileSync(join(home, "projects", "AGENTS.md"), "utf8") };
  }

  it("passes the bundled projects/AGENTS.md as an argument, never inside the script", () => {
    expect(PROJECTS_GUIDE_SCRIPT_UNDER_TEST).toBe(GUIDE_SCRIPT);
    expect(projectsGuide).toContain("# `projects/`");
    expect(projectsGuide).not.toMatch(/\.agro\/|agro-path|\/worktrees skill|harness root/);
  });

  it("writes the file verbatim when it is missing", () => {
    const content = "# guide\n$(touch pwned) `id` '\"; $HOME\n";
    const r = runGuide(content);
    expect(r.status).toBe(0);
    expect(r.read()).toBe(content);
    expect(existsSync(join(r.home, "pwned"))).toBe(false);
  });

  it("leaves an existing file unchanged", () => {
    const r = runGuide("new\n", (home) => {
      mkdirSync(join(home, "projects"));
      writeFileSync(join(home, "projects", "AGENTS.md"), "operator edits\n");
    });
    expect(r.status).toBe(0);
    expect(r.read()).toBe("operator edits\n");
  });

  it("removes the container and volume and names the error when the write fails in create", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [handRun(name)]: ok(`${ID}\n`),
        [guide(name)]: { status: 1, stdout: "", stderr: "sh: can't create /home/sandbox/projects/AGENTS.md: Read-only file system\n" },
        ...CLEANUP_OK,
      }),
    );
    expect(await provider.create({ name }, silent)).toEqual({
      ok: false,
      error:
        "writing ~/projects/AGENTS.md on hand alpha failed: docker exec failed with status 1: sh: can't create /home/sandbox/projects/AGENTS.md: Read-only file system",
    });
    expect(calls.slice(-2).map((c) => c.args.join(" "))).toEqual([`rm -f ${ID}`, "volume rm agro-hand-alpha"]);
    expect(calls.some((c) => c.args.includes("bash"))).toBe(false);
  });

  it("removes the fork container, volume, and image when the write fails in fork", async () => {
    const { provider, calls } = setup(forkScript({ ...CLEANUP_OK, [guide("copy")]: { status: 1, stdout: "", stderr: "denied\n" } }));
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "writing ~/projects/AGENTS.md on hand copy failed: docker exec failed with status 1: denied",
    });
    const removals = calls.map((c) => c.args.join(" ")).filter((args) => args.startsWith("rm ") || args.includes(" rm "));
    expect(removals).toEqual(expect.arrayContaining([`rm -f ${ID2}`, "volume rm agro-hand-copy", "image rm agro-hand-copy:fork-c0ffee"]));
  });
});

describe("docker provider admission", () => {
  it("removes a new hand when the post-run admission sum exceeds the limit", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [IDS]: [ok(""), ok(`${ID}\n${ID2}\n`)],
        [mems(ID)]: ok(`${8 * GIB}\n`),
        [mems(ID2)]: ok(`${12 * GIB}\n`),
        [handRun(name, 4)]: ok(`${ID}\n`),
        [key("rm", "-f", ID)]: ok(),
        [key("volume", "rm", "agro-hand-alpha")]: ok(),
      }),
    );
    expect(await provider.create({ name, spec: "n4" }, silent)).toEqual({
      ok: false,
      error: "refusing n4: hand memory caps would total 20.0 GiB, above the 75% limit of 17.6 GiB of host memory",
    });
    expect(calls.some((c) => c.args[0] === "exec")).toBe(false);
    expect(calls.slice(-2).map((c) => c.args.join(" "))).toEqual([`rm -f ${ID}`, "volume rm agro-hand-alpha"]);
  });

  it("removes a fork and its image when the post-run admission sum exceeds the limit", async () => {
    const { provider, calls } = setup(
      forkScript(
        {
          ...CLEANUP_OK,
          [IDS]: [ok(`${ID}\n`), ok(`${ID}\n${ID2}\n${"d".repeat(64)}\n`)],
          [mems(ID)]: ok(`${8 * GIB}\n`),
          [mems(ID2)]: ok(`${8 * GIB}\n`),
          [mems("d".repeat(64))]: ok(`${4 * GIB}\n`),
        },
        { spec: "n4" },
      ),
    );
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "refusing n4: hand memory caps would total 20.0 GiB, above the 75% limit of 17.6 GiB of host memory",
    });
    expect(calls.slice(-3).map((c) => c.args.join(" "))).toEqual([`rm -f ${ID2}`, `image rm ${FORK_IMAGE}`, "volume rm agro-hand-copy"]);
  });

  it("admits a hand when another listed hand disappears during the sum", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [IDS]: ok(`${ID}\n${ID2}\n`),
        [mems(ID)]: ok(`${8 * GIB}\n`),
        [mems(ID2)]: noObject(ID2),
        [handRun(name)]: ok(`${ID}\n`),
      }),
    );
    expect((await provider.create({ name }, silent)).ok).toBe(true);
    expect(dockerRuns(calls)).toHaveLength(1);
  });

  it("still refuses admission when a cap inspect fails for another reason", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        [IDS]: ok(`${ID}\n${ID2}\n`),
        [mems(ID)]: ok(`${8 * GIB}\n`),
        [mems(ID2)]: { status: 1, stderr: "permission denied\n" },
      }),
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "docker container inspect failed with status 1: permission denied",
    });
    expect(dockerRuns(calls)).toEqual([]);
  });
});

describe("docker provider owner nonce", () => {
  it("refuses a name whose volume already exists", async () => {
    const { provider, calls } = setup(
      createScript("alpha", { [volumeExists("alpha")]: ok("agro-hand-alpha\n"), [volumeLabels("alpha")]: mine("alpha") }),
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "a volume named agro-hand-alpha already exists; run agro hands destroy alpha to remove a leftover volume after the volume is 10 minutes old",
    });
    expect(volumeCreates(calls)).toEqual([]);
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("refuses an existing volume that is not a hand volume of this brain", async () => {
    const { provider, calls } = setup(
      createScript("alpha", { [volumeExists("alpha")]: ok("agro-hand-alpha\n"), [volumeLabels("alpha")]: ok("\t\t\n") }),
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "a volume named agro-hand-alpha already exists and is not a hand volume of this brain",
    });
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("does not remove a volume this call did not create", async () => {
    const { provider, calls } = setup(forkScript({ [volumeCreate("copy")]: { status: 1, stderr: "volume create raced\n" } }));
    expect((await provider.fork("alpha", { name: "copy" }, silent)).ok).toBe(false);
    expect(calls.some((c) => c.args.join(" ") === "volume rm agro-hand-copy")).toBe(false);
    expect(calls.filter((c) => c.args[0] === "image").map((c) => c.args.join(" "))).toEqual([`image rm ${FORK_IMAGE}`]);
  });

  it("a losing create leaves the winner's volume when the owner label names another call", async () => {
    const { provider, calls } = setup(createScript("alpha", { [owner("alpha")]: ok("beef01\n") }));
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "a volume named agro-hand-alpha already exists",
    });
    expect(calls.some((c) => c.args[0] === "rm")).toBe(false);
    expect(calls.some((c) => c.args.join(" ") === "volume rm agro-hand-alpha")).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("a losing fork removes only its own unique image and leaves the winner's volume", async () => {
    const { provider, calls } = setup(forkScript({ [owner("copy")]: ok("beef01\n"), [key("image", "rm", FORK_IMAGE)]: ok() }));
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "a volume named agro-hand-copy already exists",
    });
    expect(calls.some((c) => c.args[0] === "rm")).toBe(false);
    expect(calls.some((c) => c.args.join(" ") === "volume rm agro-hand-copy")).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
    expect(calls.filter((c) => c.args[0] === "image" && c.args[1] === "rm").map((c) => c.args[2])).toEqual([FORK_IMAGE]);
    expect(calls.some((c) => c.args.includes("agro-hand-copy:fork-beef01"))).toBe(false);
  });

  it("removes a container that docker run left behind with this call's owner label", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        [handRun("alpha")]: { status: 125, stderr: "docker: Error response from daemon: failed to start\n" },
        [containerOwner("alpha")]: ok("c0ffee\n"),
        [key("rm", "-f", "agro-hand-alpha")]: ok(),
        [key("volume", "rm", "agro-hand-alpha")]: ok(),
      }),
    );
    expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(false);
    expect(calls.slice(-2).map((c) => c.args.join(" "))).toEqual(["rm -f agro-hand-alpha", "volume rm agro-hand-alpha"]);
  });

  it("removes the container it created when docker run prints more than an id", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        [handRun("alpha")]: ok(`WARNING: memory limited\n${ID}\n`),
        [containerOwner("alpha")]: ok("c0ffee\n"),
        [key("rm", "-f", "agro-hand-alpha")]: ok(),
        [key("volume", "rm", "agro-hand-alpha")]: ok(),
      }),
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "docker run returned no container id for agro-hand-alpha",
    });
    expect(calls.slice(-2).map((c) => c.args.join(" "))).toEqual(["rm -f agro-hand-alpha", "volume rm agro-hand-alpha"]);
  });

  it("reports an unverifiable volume owner and keeps the volume", async () => {
    const { provider, calls } = setup(
      createScript("alpha", { [owner("alpha")]: { status: 1, stderr: "Error response from daemon: timeout\n" } }),
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error:
        "could not verify the owner of volume agro-hand-alpha: docker volume inspect failed with status 1: Error response from daemon: timeout; run agro hands destroy alpha to remove a leftover volume after the volume is 10 minutes old",
    });
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "rm")).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("names cleanup failures and the destroy remedy", async () => {
    const { provider } = setup(
      createScript("alpha", {
        [handRun("alpha", 2, "agro")]: ok(`${ID}\n`),
        [install("alpha")]: { status: 1, stdout: "", stderr: "npm ERR! 404\n" },
        [key("rm", "-f", ID)]: { status: 1, stderr: "permission denied\n" },
        [key("volume", "rm", "agro-hand-alpha")]: noVolume("agro-hand-alpha"),
      }),
    );
    expect(await provider.create({ name: "alpha", profile: "agro" }, silent)).toEqual({
      ok: false,
      error:
        "agro install on hand alpha failed: docker exec failed with status 1: npm ERR! 404; cleanup failed: docker rm failed with status 1: permission denied; run agro hands destroy alpha",
    });
  });

  it("treats a lowercase no such volume on cleanup volume rm as removed", async () => {
    const { provider } = setup(
      createScript("alpha", {
        [handRun("alpha", 2, "agro")]: ok(`${ID}\n`),
        [install("alpha")]: { status: 1, stdout: "", stderr: "npm ERR! 404\n" },
        [key("rm", "-f", ID)]: ok(),
        [key("volume", "rm", "agro-hand-alpha")]: noVolume("agro-hand-alpha"),
      }),
    );
    expect(await provider.create({ name: "alpha", profile: "agro" }, silent)).toEqual({
      ok: false,
      error: "agro install on hand alpha failed: docker exec failed with status 1: npm ERR! 404",
    });
  });

  it("names the volume age in the destroy remedy when cleanup removes the container but not the volume", async () => {
    const { provider } = setup(
      createScript("alpha", {
        [handRun("alpha", 2, "agro")]: ok(`${ID}\n`),
        [install("alpha")]: { status: 1, stdout: "", stderr: "npm ERR! 404\n" },
        [key("rm", "-f", ID)]: ok(),
        [key("volume", "rm", "agro-hand-alpha")]: { status: 1, stderr: "volume is in use\n" },
      }),
    );
    expect(await provider.create({ name: "alpha", profile: "agro" }, silent)).toEqual({
      ok: false,
      error:
        "agro install on hand alpha failed: docker exec failed with status 1: npm ERR! 404; cleanup failed: docker volume rm failed with status 1: volume is in use; run agro hands destroy alpha after the volume is 10 minutes old",
    });
  });

  it("names the released-version need for a dev CLI", async () => {
    const { provider, calls } = setup({}, { version: "0.0.0-dev" });
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "docker hands need a released CLI version; this CLI is 0.0.0-dev",
    });
    expect(calls).toEqual([]);
  });
});

describe("docker provider sshd readiness", () => {
  it("waits for sshd before the agro install in create", async () => {
    const name = "alpha";
    const { provider, calls } = setup(createScript(name, { [handRun(name, 2, "agro")]: ok(`${ID}\n`) }));
    expect((await provider.create({ name, profile: "agro" }, silent)).ok).toBe(true);
    const execs = calls.filter((c) => c.args[0] === "exec").map((c) => ["docker", ...c.args].join(" "));
    expect(execs).toEqual([probe(name), guide(name), install(name)]);
  });

  it("removes the container and volume when sshd never listens in create", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [handRun(name)]: ok(`${ID}\n`),
        [probe(name)]: { status: 1, stdout: "", stderr: "" },
        [key("rm", "-f", ID)]: ok(),
        [key("volume", "rm", "agro-hand-alpha")]: ok(),
      }),
    );
    expect(await provider.create({ name }, silent)).toEqual({
      ok: false,
      error: "sshd did not start in hand alpha within 30 s",
    });
    expect(calls.some((c) => c.args.join(" ") === install(name).slice(7))).toBe(false);
    expect(calls.slice(-2).map((c) => c.args.join(" "))).toEqual([`rm -f ${ID}`, "volume rm agro-hand-alpha"]);
  });

  it("names the probe failure detail when create cannot reach sshd", async () => {
    const { provider } = setup(
      createScript("alpha", {
        ...CLEANUP_OK,
        [handRun("alpha")]: ok(`${ID}\n`),
        [probe("alpha")]: { status: 126, stdout: "", stderr: "Error: container is not running\n" },
      }),
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "sshd did not start in hand alpha within 30 s: docker exec failed with status 126: Error: container is not running",
    });
  });

  it("waits for sshd before fork returns and cleans up when it never listens", async () => {
    const { provider, calls } = setup(forkScript({ ...CLEANUP_OK, [probe("copy")]: { status: 1, stdout: "", stderr: "" } }));
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "sshd did not start in hand copy within 30 s",
    });
    expect(calls.slice(-4).map((c) => c.args.join(" "))).toEqual([
      probe("copy").slice(7),
      `rm -f ${ID2}`,
      `image rm ${FORK_IMAGE}`,
      "volume rm agro-hand-copy",
    ]);
  });

  const order = (calls: Call[]) =>
    calls.filter((c) => ["start", "unpause", "exec"].includes(c.args[0])).map((c) => ["docker", ...c.args].join(" "));

  it("resume starts an exited hand and then waits for sshd", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", state: "exited" }),
      [key("start", ID)]: ok(),
      [probeId]: ok(),
    });
    expect(await provider.resume("alpha")).toEqual({ ok: true, value: undefined });
    expect(order(calls)).toEqual([key("start", ID), probeId]);
  });

  it("resume unpauses a paused hand and then waits for sshd", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", state: "paused" }),
      [key("unpause", ID)]: ok(),
      [probeId]: ok(),
    });
    expect(await provider.resume("alpha")).toEqual({ ok: true, value: undefined });
    expect(order(calls)).toEqual([key("unpause", ID), probeId]);
  });

  it("reports sshd that never listens after resume and leaves the hand running", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", state: "exited" }),
      [key("start", ID)]: ok(),
      [probeId]: { status: 1, stdout: "", stderr: "" },
    });
    expect(await provider.resume("alpha")).toEqual({
      ok: false,
      error: "sshd did not start in hand alpha within 30 s",
    });
    expect(mutations(calls)).toEqual([`start ${ID}`]);
  });

  it("pause of a paused hand unpauses and then stops it", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", state: "paused" }),
      [key("unpause", ID)]: ok(),
      [key("stop", ID)]: ok(),
    });
    expect(await provider.pause("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`unpause ${ID}`, `stop ${ID}`]);
  });

  it("never lets root touch the hand volume in the start script", () => {
    expect(START_SCRIPT_UNDER_TEST).not.toContain("/home/sandbox");
    expect(START_SCRIPT_UNDER_TEST).toContain(
      "install -d -m 755 -o root -g root /etc/ssh/agro_authorized_keys && printf \"%s\\n\" \"$AGRO_HAND_PUBKEY\" > /etc/ssh/agro_authorized_keys/sandbox && chmod 644 /etc/ssh/agro_authorized_keys/sandbox",
    );
    expect(START_SCRIPT_UNDER_TEST).toContain("AuthorizedKeysFile /etc/ssh/agro_authorized_keys/%%u .ssh/authorized_keys");
  });
});

describe("docker provider exact-name references and brain guard", () => {
  const CAFE_ID = `cafe91${"0".repeat(58)}`;
  const prefixScript: Script = {
    [inspect("agro-hand-cafe")]: noSuch("agro-hand-cafe"),
    [inspect("cafe")]: inspectLine({ id: CAFE_ID, name: "agro-hand-web" }),
    [volumeLabels("cafe")]: noVolume("agro-hand-cafe"),
    [imageTags("cafe")]: ok(""),
    [key("rm", "-f", "agro-hand-web")]: ok(),
    [key("stop", "agro-hand-web")]: ok(),
  };

  it.each<"destroy" | "pause" | "fork">(["destroy", "pause", "fork"])(
    "%s does not match a hand by a container id prefix",
    async (verb) => {
      const { provider, calls } = setup(prefixScript);
      const result =
        verb === "fork" ? await provider.fork("cafe", { name: "copy" }, silent) : await provider[verb]("cafe");
      expect(result).toEqual({ ok: false, error: "no docker hand named cafe" });
      expect(mutations(calls)).toEqual([]);
    },
  );

  it("accepts a bare reference that is the full container id", async () => {
    const { provider } = setup({
      [inspect(`agro-hand-${CAFE_ID}`)]: noSuch(`agro-hand-${CAFE_ID}`),
      [inspect(CAFE_ID)]: inspectLine({ id: CAFE_ID, name: "agro-hand-web" }),
    });
    const result = await provider.resolve(CAFE_ID);
    expect(result.ok && result.value.name).toBe("web");
  });

  it("finds a hand named with the agro-hand- prefix again by name", async () => {
    const name = "agro-hand-x";
    const container = "agro-hand-agro-hand-x";
    const { provider, calls } = setup(
      createScript(name, {
        [handRun(name)]: ok(`${ID}\n`),
        [inspect(container)]: inspectLine({ name: container }),
        [key("stop", ID)]: ok(),
        [key("rm", "-f", ID)]: ok(),
        [volumeLabels(name)]: mine(name),
        [key("volume", "rm", container)]: ok(),
      }),
    );
    expect((await provider.create({ name }, silent)).ok).toBe(true);
    const resolved = await provider.resolve(name);
    expect(resolved.ok && resolved.value.name).toBe(name);
    expect(await provider.pause(name)).toEqual({ ok: true, value: undefined });
    expect(await provider.destroy(name)).toEqual({ ok: true, value: undefined });
    expect(calls.some((c) => c.args.join(" ") === `rm -f ${ID}`)).toBe(true);
  });

  it("destroy agro-hand-foo never touches the container or volume of hand foo", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-agro-hand-foo")]: noSuch("agro-hand-agro-hand-foo"),
      [inspect("agro-hand-foo")]: inspectLine({ id: ID2, name: "agro-hand-foo" }),
      [volumeLabels("foo")]: mine("foo"),
      [volumeLabels("agro-hand-foo")]: mine("agro-hand-foo"),
      [volumeCreated("agro-hand-foo")]: OLD_VOLUME,
      [key("volume", "rm", "agro-hand-agro-hand-foo")]: ok(),
      [imageTags("agro-hand-foo")]: ok(""),
      [volumeUsers("agro-hand-foo")]: ok(""),
    });
    expect(await provider.destroy("agro-hand-foo")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual(["volume rm agro-hand-agro-hand-foo"]);
    expect(calls.some((c) => c.args.at(-1) === "agro-hand-foo" || c.args.at(-1) === ID2)).toBe(false);
  });

  it.each(
    ["create", "fork"].flatMap((verb) =>
      ["foo-", "-foo", "Foo", "foo_bar", "", "a".repeat(54)].map((name) => [verb, name]),
    ),
  )("%s refuses the name %j", async (verb, name) => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", state: "exited" }),
      [volumeLabels("alpha")]: mine("alpha"),
    });
    const result =
      verb === "create"
        ? await provider.create({ name }, silent)
        : await provider.fork("alpha", { name }, silent);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe(
        "--name must make agro-hand-<name> 1-63 lowercase letters, digits and dashes, and the name must start and end with a letter or digit",
      );
    }
    expect(mutations(calls)).toEqual([]);
  });

  it("refuses a hand whose container name has 64 characters and accepts 63", async () => {
    const tooLong = "a".repeat(54);
    expect(`agro-hand-${tooLong}`).toHaveLength(64);
    const refused = setup({});
    expect((await refused.provider.create({ name: tooLong }, silent)).ok).toBe(false);
    expect(refused.calls).toEqual([]);
    const longest = "a".repeat(53);
    expect(`agro-hand-${longest}`).toHaveLength(63);
    const accepted = setup(createScript(longest, { [handRun(longest)]: ok(`${ID}\n`) }));
    expect((await accepted.provider.create({ name: longest }, silent)).ok).toBe(true);
  });

  it.each(["a", `a${"b".repeat(51)}c`])("accepts the name %s", async (name) => {
    const { provider, calls } = setup(createScript(name, { [handRun(name)]: ok(`${ID}\n`) }));
    expect((await provider.create({ name }, silent)).ok).toBe(true);
    expect(dockerRuns(calls)).toHaveLength(1);
  });

  it("matches the brain by id prefix only for a hex hostname", async () => {
    const { provider } = setup({ [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }) }, { hostname: () => "a1a1" });
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value.id).toBe(ID);
  });
});

describe("docker provider stopped-source fork", () => {
  it.each(["running", "paused", "restarting"])("refuses to fork a %s source with no call after the lookup", async (state) => {
    const { provider, calls } = setup(forkScript({}, { state }));
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "fork needs a stopped source; run agro hands pause alpha first",
    });
    expect(calls.map((c) => c.args.join(" ")).at(-1)).toBe(inspect("agro-hand-alpha").slice(7));
  });

  it.each(["exited", "created"])("forks a %s source with a plain commit and no pause", async (state) => {
    const { provider, calls } = setup(forkScript({}, { state }));
    expect((await provider.fork("alpha", { name: "copy" }, silent)).ok).toBe(true);
    expect(calls.find((c) => c.args[0] === "commit")?.args).toEqual(["commit", ID, FORK_IMAGE]);
    expect(calls.some((c) => c.args[0] === "pause" || c.args[0] === "unpause")).toBe(false);
  });

  it.each(["\t\t\n", `1\tother\t${NODE_ID}\n`, `1\talpha\t${OTHER_NODE_ID}\n`])(
    "refuses to fork a hand whose volume is missing or foreign (%j)",
    async (labels) => {
      const { provider, calls } = setup(forkScript({ [volumeLabels("alpha")]: ok(labels) }));
      expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
        ok: false,
        error: "the volume agro-hand-alpha of hand alpha is missing or is not a hand volume",
      });
      expect(calls.some((c) => c.args[0] === "commit")).toBe(false);
      expect(volumeCreates(calls)).toEqual([]);
    },
  );
});

describe("docker provider destroy leftovers", () => {
  const leftover = (extra: Script = {}): Script => ({
    [inspect("agro-hand-alpha")]: noSuch("agro-hand-alpha"),
    [volumeLabels("alpha")]: mine("alpha"),
    [volumeCreated("alpha")]: OLD_VOLUME,
    [key("volume", "rm", "agro-hand-alpha")]: ok(),
    [imageTags("alpha")]: ok("fork-c0ffee\nfork-beef01\nlatest\n"),
    [volumeUsers("alpha")]: ok(""),
    [key("image", "rm", "agro-hand-alpha:fork-c0ffee")]: ok(),
    [key("image", "rm", "agro-hand-alpha:fork-beef01")]: ok(),
    ...extra,
  });

  it("removes the fork images of a leftover volume before the volume", async () => {
    const { provider, calls } = setup(leftover());
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual(["image rm agro-hand-alpha:fork-c0ffee", "image rm agro-hand-alpha:fork-beef01", "volume rm agro-hand-alpha"]);
  });

  it("reports a fork image removal failure on the leftover path and keeps the volume", async () => {
    const { provider, calls } = setup(
      leftover({ [key("image", "rm", "agro-hand-alpha:fork-c0ffee")]: { status: 1, stderr: "Error: conflict: image is in use\n" } }),
    );
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error: "docker image rm failed with status 1: Error: conflict: image is in use",
    });
    expect(mutations(calls)).not.toContain("volume rm agro-hand-alpha");
  });

  it("refuses to remove a leftover volume younger than 10 minutes", async () => {
    const { provider, calls } = setup(leftover({ [volumeCreated("alpha")]: ok("2026-12-01T11:55:00Z\n") }));
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error: "volume agro-hand-alpha is less than 10 minutes old and may belong to a create in progress; retry later",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("refuses a leftover destroy while a container uses the volume", async () => {
    const { provider, calls } = setup(leftover({ [volumeUsers("alpha")]: ok(`${ID2}\n`) }));
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error: "volume agro-hand-alpha is in use by a container; retry later",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("removes a labeled leftover volume next to an unrelated unlabeled container", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-web")]: noSuch("agro-hand-web"),
      [inspect("web")]: inspectLine({ id: ID2, name: "web", label: "", handName: "", spec: "", brain: "" }),
      [volumeLabels("web")]: mine("web"),
      [volumeCreated("web")]: OLD_VOLUME,
      [imageTags("web")]: ok(""),
      [volumeUsers("web")]: ok(""),
      [key("volume", "rm", "agro-hand-web")]: ok(),
    });
    expect(await provider.destroy("web")).toEqual({ ok: true, value: undefined });
    expect(calls.some((c) => c.args[0] === "rm")).toBe(false);
    expect(calls.some((c) => c.args.at(-1) === "web" && c.args[3] === INSPECT_FORMAT)).toBe(false);
    expect(calls.filter((c) => c.args[0] === "volume" && c.args[1] === "rm").map((c) => c.args[2])).toEqual([
      "agro-hand-web",
    ]);
  });

  it("leaves a volume whose name label does not match", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: noSuch("agro-hand-alpha"),
      [volumeLabels("alpha")]: ok(`1\tother\t${NODE_ID}\n`),
      [imageTags("alpha")]: ok(""),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: false, error: "no docker hand named alpha" });
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "rm")).toBe(false);
  });

  it("removes a leftover fork image of this brain when no container or volume remains", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-copy")]: noSuch("agro-hand-copy"),
      [volumeLabels("copy")]: noVolume("agro-hand-copy"),
      [imageTags("copy")]: ok("fork-c0ffee\n"),
      [key("image", "rm", FORK_IMAGE)]: ok(),
    });
    expect(await provider.destroy("copy")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`image rm ${FORK_IMAGE}`]);
  });

  it("reports no docker hand for a name with no container, volume, or fork image", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-typo")]: noSuch("agro-hand-typo"),
      [inspect("typo")]: noSuch("typo"),
      [volumeLabels("typo")]: noVolume("agro-hand-typo"),
      [imageTags("typo")]: ok(""),
    });
    expect(await provider.destroy("typo")).toEqual({ ok: false, error: "no docker hand named typo" });
    expect(mutations(calls)).toEqual([]);
  });

  it("removes a leftover fork image and ignores a lowercase missing-image error", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-copy")]: noSuch("agro-hand-copy"),
      [volumeLabels("copy")]: noVolume("agro-hand-copy"),
      [imageTags("copy")]: ok("fork-c0ffee\n"),
      [key("image", "rm", FORK_IMAGE)]: { status: 1, stderr: `Error response from daemon: no such image: ${FORK_IMAGE}\n` },
    });
    expect(await provider.destroy("copy")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`image rm ${FORK_IMAGE}`]);
  });

  it("reports a volume inspect daemon error", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-copy")]: noSuch("agro-hand-copy"),
      [volumeLabels("copy")]: { status: 1, stderr: "Error response from daemon: connection refused\n" },
    });
    expect(await provider.destroy("copy")).toEqual({
      ok: false,
      error: "docker volume inspect failed with status 1: Error response from daemon: connection refused",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("reports a failed volume removal after removing the container", async () => {
    const { provider } = setup({
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", state: "exited" }),
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels("alpha")]: mine("alpha"),
      [key("volume", "rm", "agro-hand-alpha")]: { status: 1, stderr: "volume is in use\n" },
    });
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error: "docker volume rm failed with status 1: volume is in use",
    });
  });

  it("reports a fork image removal failure after removing the container and keeps the volume", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-copy")]: inspectLine({ name: "agro-hand-copy", image: FORK_IMAGE }),
      [key("rm", "-f", ID)]: ok(),
      [key("image", "rm", FORK_IMAGE)]: { status: 1, stderr: "Error: conflict: image has dependent child images\n" },
      [volumeLabels("copy")]: mine("copy"),
      [key("volume", "rm", "agro-hand-copy")]: ok(),
    });
    expect(await provider.destroy("copy")).toEqual({
      ok: false,
      error: "docker image rm failed with status 1: Error: conflict: image has dependent child images",
    });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`, `image rm ${FORK_IMAGE}`]);
  });
});

describe("docker provider pull environment", () => {
  const hostRun = key(...runArgv("alpha", 2, IMAGE, HOST_KEY));
  const pullScript = (extra: Script = {}): Script =>
    createScript("alpha", {
      [IMAGE_INSPECT]: { status: 1, stderr: "Error: No such image\n" },
      [PULL]: ok(),
      [hostRun]: ok(`${ID}\n`),
      ...extra,
    });
  const pullEnvOf = (calls: Call[]) => calls.find((c) => c.args[0] === "pull")?.env;

  it("keeps an explicit DOCKER_HOST for the pull", async () => {
    const { provider, calls } = onHost(pullScript(), { env: { PATH: "/usr/bin", DOCKER_HOST: "unix:///var/run/docker.sock" } });
    await provider.create({ name: "alpha" }, silent);
    expect(pullEnvOf(calls)).toEqual({ PATH: "/usr/bin", DOCKER_HOST: "unix:///var/run/docker.sock", DOCKER_CONFIG: TMP });
    expect(calls.some((c) => c.args[0] === "context")).toBe(false);
  });

  it("drops DOCKER_CONTEXT from the pull env and pins the resolved endpoint", async () => {
    const { provider, calls } = onHost(pullScript({ [CONTEXT]: ok("unix:///home/sandbox/.colima/default/docker.sock\n") }), {
      env: { PATH: "/usr/bin", DOCKER_CONTEXT: "colima" },
    });
    expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(true);
    expect(calls.find((c) => c.args[0] === "context")?.env).toEqual({ PATH: "/usr/bin", DOCKER_CONTEXT: "colima" });
    expect(pullEnvOf(calls)).toEqual({
      PATH: "/usr/bin",
      DOCKER_HOST: "unix:///home/sandbox/.colima/default/docker.sock",
      DOCKER_CONFIG: TMP,
    });
  });

  it("fails the pull with the endpoint error when the endpoint does not resolve", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        [IMAGE_INSPECT]: { status: 1, stderr: "Error: No such image\n" },
        [CONTEXT]: { status: 1, stderr: "context not found\n" },
        [PULL]: ok(),
        [handRun("alpha")]: ok(`${ID}\n`),
      }),
      { env: { PATH: "/usr/bin", AGRO_NODE_ID: NODE_ID, DOCKER_CONTEXT: "colima" } },
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "could not read the Docker endpoint: docker context inspect failed with status 1: context not found",
    });
    expect(calls.some((c) => c.args[0] === "pull")).toBe(false);
  });

  it("points DOCKER_CERT_PATH at the original config dir for a TLS tcp pull", async () => {
    const { provider, calls } = onHost(pullScript(), {
      env: { PATH: "/usr/bin", DOCKER_HOST: "tcp://127.0.0.1:2376", DOCKER_TLS_VERIFY: "1" },
    });
    expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(true);
    expect(pullEnvOf(calls)).toEqual({
      PATH: "/usr/bin",
      DOCKER_HOST: "tcp://127.0.0.1:2376",
      DOCKER_TLS_VERIFY: "1",
      DOCKER_CERT_PATH: "/home/brain/.docker",
      DOCKER_CONFIG: TMP,
    });
  });

  it("uses the caller DOCKER_CONFIG as the cert path for a TLS tcp pull", async () => {
    const { provider, calls } = onHost(pullScript(), {
      env: { PATH: "/usr/bin", DOCKER_HOST: "tcp://localhost:2376", DOCKER_TLS_VERIFY: "1", DOCKER_CONFIG: "/srv/docker-conf" },
    });
    await provider.create({ name: "alpha" }, silent);
    expect(pullEnvOf(calls)).toMatchObject({ DOCKER_CERT_PATH: "/srv/docker-conf", DOCKER_CONFIG: TMP });
  });

  it("keeps an explicit DOCKER_CERT_PATH for a TLS tcp pull", async () => {
    const { provider, calls } = onHost(pullScript(), {
      env: {
        PATH: "/usr/bin",
        DOCKER_HOST: "tcp://127.0.0.1:2376",
        DOCKER_TLS_VERIFY: "1",
        DOCKER_CERT_PATH: "/etc/docker-certs",
      },
    });
    await provider.create({ name: "alpha" }, silent);
    expect(pullEnvOf(calls)).toMatchObject({ DOCKER_CERT_PATH: "/etc/docker-certs", DOCKER_TLS_VERIFY: "1" });
  });
});
