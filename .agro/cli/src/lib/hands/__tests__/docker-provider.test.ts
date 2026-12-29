import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import agroZshrc from "agro-asset:.agro/install/.zshrc";
import type { LifecycleRunner, RunResult } from "../../execution/runner.js";
import {
  containerUser,
  createDockerProvider,
  dockerPreflight,
  handInstallSet,
  INSPECT_FORMAT,
  LIST_FORMAT,
  MOUNTS_FORMAT,
  BRAIN_FORMAT,
  PS_FORMAT,
  installSteps,
  PENDING_RECORD,
  startScript,
  brainStartScript,
  gatewayRestoreScript,
  GUARD_SETTINGS,
  NODE_USER_FORMAT,
  zshrcSeedScript,
  specMeaningNotice,
  prepareHomeScript,
  type DockerDeps,
  type DockerHandProvider,
  type InstallStep,
} from "../docker-provider.js";
import type { HostPath } from "../../host-config.js";
import { parseInstallSet, SAFETY_NET_VERSION } from "../../install-set.js";
import type { Hand } from "../provider.js";
import { LEGACY_NODE_USER, NODE_USER, NODE_USER_LABEL, nodeHome, nodeUserOf } from "../../node-user.js";

const START_SCRIPT_UNDER_TEST = startScript(LEGACY_NODE_USER);
const BRAIN_START_SCRIPT = brainStartScript(LEGACY_NODE_USER);
const GATEWAY_RESTORE_SCRIPT = gatewayRestoreScript(LEGACY_NODE_USER);
const ZSHRC_SEED_SCRIPT = zshrcSeedScript(LEGACY_NODE_USER);

const VERSION = "0.41.1";
const IMAGE = `ghcr.io/mifunedev/mifunetu:${VERSION}`;
const GIB = 1024 ** 3;
const MEM_TOTAL = 25_200_000_000;
const BRAIN_ID = "b".repeat(64);
const BRAIN_HOST = BRAIN_ID.slice(0, 12);
const ID = "a1".repeat(32);
const ID2 = "c2".repeat(32);
const KEY = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIBrain brain@agro";
const TMP = "/tmp/agro-docker-config-test";
const START_SCRIPT =
  'install -d -m 755 -o root -g root /etc/ssh/agro_authorized_keys && printf "%s\\n" "$AGRO_HAND_PUBKEY" > /etc/ssh/agro_authorized_keys/sandbox && chmod 644 /etc/ssh/agro_authorized_keys/sandbox && mkdir -p /etc/ssh/sshd_config.d && printf "PermitRootLogin no\\nPubkeyAuthentication yes\\nPasswordAuthentication no\\nAuthorizedKeysFile /etc/ssh/agro_authorized_keys/%%u .ssh/authorized_keys\\nSetEnv SANDBOX_NAME=%s SANDBOX_VOLUME=%s SANDBOX_NETWORK=%s\\n" "$SANDBOX_NAME" "$SANDBOX_VOLUME" "$SANDBOX_NETWORK" > /etc/ssh/sshd_config.d/agro.conf && mkdir -p /run/sshd && if [ "$(cat /etc/ssh/agro-host 2>/dev/null)" != "$(cat /etc/hostname)" ]; then rm -f /etc/ssh/ssh_host_*; cat /etc/hostname > /etc/ssh/agro-host; fi && ssh-keygen -A && exec /usr/sbin/sshd -D -e';

interface Call {
  cmd: string;
  args: string[];
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
}

type Script = Record<string, RunResult | RunResult[]>;

function key(...args: string[]): string {
  return ["docker", ...args].join(" ");
}

function fakeRunner(script: Script) {
  const calls: Call[] = [];
  const run: LifecycleRunner = (cmd, args, opts) => {
    calls.push({
      cmd,
      args,
      ...(opts.env === undefined ? {} : { env: opts.env }),
      ...(opts.timeoutMs === undefined ? {} : { timeoutMs: opts.timeoutMs }),
    });
    const reply = script[[cmd, ...args].join(" ")];
    const target = args.at(-1) ?? "";
    if (reply === undefined && args[1] === "inspect" && target.startsWith("agro-hand-")) {
      if (args[0] === "container") return noSuch(target);
      if (args[0] === "volume") return noVolume(target);
    }
    if (reply === undefined) return { status: 1, stderr: `unscripted: ${[cmd, ...args].join(" ")}\n` };
    if (Array.isArray(reply)) return reply.length > 1 ? reply.shift()! : reply[0];
    return reply;
  };
  return { calls, run };
}

function setup(script: Script, over: Partial<DockerDeps> = {}, hostPaths: Record<string, HostPath> = {}) {
  const { calls, run } = fakeRunner({
    [CONTEXT]: ok(""),
    [mounts(ID)]: homeMounts("alpha_workspace"),
    [volumeNamed("alpha_workspace")]: ok("alpha_workspace\n"),
    [mounts(ID2)]: ok("[]\n"),
    [limits(ID)]: measured(2, 4),
    [limits(ID2)]: measured(2, 4),
    [IMAGE_INSPECT]: ok("sha256:abc\n"),
    [IMAGE_USER]: ok("\n"),
    ...script,
  });
  const temps = { made: [] as string[], removed: [] as string[] };
  const folders: string[] = [];
  const deps: DockerDeps = {
    run,
    env: { PATH: "/usr/bin" },
    hostname: () => BRAIN_HOST,
    inContainer: () => false,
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
    home: () => "/home/brain",
    readHostPath: (path) => hostPaths[path],
    isLink: () => false,
    makeFolder: (path) => {
      folders.push(path);
    },
    ...over,
  };
  return { calls, temps, folders, provider: createDockerProvider(deps) };
}

const ok = (stdout = ""): RunResult => ({ status: 0, stdout, stderr: "" });
const noSuch = (what: string): RunResult => ({ status: 1, stdout: "", stderr: `Error: No such container: ${what}\n` });

const INFO = key("info", "--format", "{{.MemTotal}} {{.NCPU}}");
const IDS = key("ps", "-a", "-q", "--no-trunc", "--filter", "label=agro.hand=1");
const IMAGE_INSPECT = key("image", "inspect", "--format", "{{.Id}}", IMAGE);
const PULL = key("pull", IMAGE);
const imageUser = (image: string) => key("image", "inspect", "--format", NODE_USER_FORMAT, image);
const IMAGE_USER = imageUser(IMAGE);
const NETS = key("container", "inspect", "--format", BRAIN_FORMAT, BRAIN_HOST);
const LIST = key("ps", "-a", "--no-trunc", "--filter", "label=agro.hand=1", "--format", PS_FORMAT);

const exists = (name: string) => key("container", "inspect", "--format", "{{.Name}}", name);
const inspect = (target: string) => key("container", "inspect", "--format", INSPECT_FORMAT, target);
const mounts = (target: string) => key("container", "inspect", "--format", MOUNTS_FORMAT, target);
const details = (...ids: string[]) => key("container", "inspect", "--format", LIST_FORMAT, ...ids);
const detailLine = (id: string, cpus: number, gib: number, mounted: object[]) =>
  `${[id, cpus * 1_000_000_000, gib * GIB, JSON.stringify(mounted)].join("\t")}\n`;
const containerInspects = (calls: Call[]) =>
  calls.filter((c) => c.args[0] === "container" && c.args[1] === "inspect").map((c) => key(...c.args));
const homeMount = (name: string) => ({ Type: "volume", Name: name, Source: `/var/lib/docker/volumes/${name}/_data`, Destination: "/home/sandbox", RW: true });
const SOCKET_MOUNT = { Type: "bind", Source: "/var/run/docker.sock", Destination: "/var/run/docker.sock", RW: true };
const volumeCreate = (name: string) =>
  key("volume", "create", "--label", "agro.hand=1", "--label", `agro.hand.name=${name}`, "--label", "agro.hand.owner=c0ffee", `${name}_workspace`);
const owner = (name: string) => key("volume", "inspect", "--format", '{{index .Labels "agro.hand.owner"}}', `${name}_workspace`);
const labelsOf = (volume: string) =>
  key("volume", "inspect", "--format", '{{index .Labels "agro.hand"}}\t{{index .Labels "agro.hand.name"}}', volume);
const volumeLabels = (name: string) => labelsOf(`${name}_workspace`);
const STEPS = installSteps(VERSION);
const scriptOf = (step: InstallStep) => STEPS.find((s) => s.step === step)!.script;
const installStep = (name: string, step: InstallStep) =>
  key("exec", "--user", "sandbox", name, "bash", "-lc", scriptOf(step));
const installs = (name: string) => STEPS.map(({ step }) => installStep(name, step));
const install = (name: string) => installStep(name, "install");
const PROBE_SCRIPT =
  'i=0; while [ $i -lt 120 ]; do grep -Eqi ":0016 [0-9A-F]+:0000 0A" /proc/net/tcp /proc/net/tcp6 2>/dev/null && exit 0; i=$((i+1)); sleep 0.25; done; exit 1';
const BRAIN_PROBE_SCRIPT =
  'i=0; while [ $i -lt 720 ]; do grep -Eqi ":0016 [0-9A-F]+:0000 0A" /proc/net/tcp /proc/net/tcp6 2>/dev/null && exit 0; i=$((i+1)); sleep 0.25; done; exit 1';
const SEED_SCRIPT = 'test -s /home/sandbox/.zshrc || printf "%s" "$AGRO_ZSHRC" > /home/sandbox/.zshrc';
const seed = (name: string) =>
  key("exec", "--user", "sandbox", "-e", `AGRO_ZSHRC=${agroZshrc}`, name, "sh", "-c", SEED_SCRIPT);
const probe = (name: string) => key("exec", "--user", "root", name, "sh", "-c", PROBE_SCRIPT);
const brainProbe = (name: string) => key("exec", "--user", "root", name, "sh", "-c", BRAIN_PROBE_SCRIPT);
const probeId = key("exec", "--user", "root", ID, "sh", "-c", PROBE_SCRIPT);
const port = (name: string) => key("port", name, "22/tcp");
const limits = (id: string) => key("container", "inspect", "--format", "{{.HostConfig.NanoCpus}} {{.HostConfig.Memory}}", id);
const measured = (cpus: number, gib: number): RunResult => ok(`${cpus * 1_000_000_000} ${gib * GIB}\n`);
const mems = (...ids: string[]) => key("container", "inspect", "--format", "{{.HostConfig.Memory}}", ...ids);
const volumeNamed = (volume: string) => key("volume", "inspect", "--format", "{{.Name}}", volume);
const homeMounts = (volume: string, ...others: object[]) => ok(`${JSON.stringify([homeMount(volume), ...others])}\n`);
const internal = (net: string) => key("network", "inspect", "--format", "{{.Internal}}", net);
const CONTEXT = key("context", "inspect", "--format", "{{.Endpoints.docker.Host}}");
const noVolume = (name: string): RunResult => ({ status: 1, stdout: "", stderr: `Error response from daemon: get ${name}: no such volume\n` });
const noObject = (what: string): RunResult => ({ status: 1, stdout: "", stderr: `Error: No such object: ${what}\n` });
const NET_LABEL = key("network", "inspect", "--format", '{{index .Labels "agro.hand.network"}}', "agro-hands");
const NET_CREATE = key("network", "create", "--label", "agro.hand.network=1", "agro-hands");
const brainConnect = (host = BRAIN_HOST) => key("network", "connect", "agro-hands", host);
const imageTags = (name: string) => key("image", "ls", "--format", "{{.Tag}}", `agro-hand-${name}`);
const volumeRemedy = (volume: string, node?: string) =>
  `it can hold kept data; mount it on a new node ${node === undefined ? "that has another name" : `named ${node}`} with --volume ${volume}, or delete it with docker volume rm ${volume}`;
const onVolume = (argv: string[], from: string, to: string) =>
  argv.map((arg) => (arg.startsWith(`${from}:`) || arg === `SANDBOX_VOLUME=${from}` ? arg.replace(from, to) : arg));
const defaultFolder = (name: string) => `/home/brain/.agro/nodes/${name}`;
const bindOf = (folder: string, home = "/home/sandbox") => `type=bind,source=${folder},target=${home}`;
const withHomeFolder = (argv: string[], volume: string, folder: string) =>
  onVolume(argv, volume, folder).flatMap((arg, i, args) => {
    if (arg === "agro.hand.volume=") return [`agro.hand.volume=${folder}`];
    if (arg === "-v" && args[i + 1].startsWith(`${folder}:`)) return ["--mount"];
    return [arg.startsWith(`${folder}:`) ? bindOf(folder, arg.slice(folder.length + 1)) : arg];
  });
const inDefaultFolder = (argv: string[]) => {
  const name = argv[argv.indexOf("--name") + 1];
  return withHomeFolder(argv, `${name}_workspace`, defaultFolder(name));
};
const FOLDER: HostPath = { folder: true, empty: false, realPath: "/srv/alpha" };
const withMountedLabel = (argv: string[]) => argv.map((arg) => (arg === "agro.hand.volume=" ? "agro.hand.volume=mounted" : arg));
const CLEANUP_OK: Script = {
  [key("rm", "-f", ID)]: ok(),
  [key("rm", "-f", ID2)]: ok(),
  [key("volume", "rm", "alpha_workspace")]: ok(),
  [key("volume", "rm", "copy_workspace")]: ok(),
  [key("image", "rm", "agro-hand-copy:fork-c0ffee")]: ok(),
};
const handsNetwork = (host = BRAIN_HOST): Script => ({ [NET_LABEL]: ok("1\n"), [brainConnect(host)]: ok() });
const brainNets = (...nets: string[]): Script => ({
  [NETS]: composeFacts(nets.join(" ")),
  ...Object.fromEntries(nets.map((net) => [internal(net), ok("false\n")])),
  ...handsNetwork(),
});
const NODE_BRAIN = "b1";
const BRAIN_FACTS = key("container", "inspect", "--format", BRAIN_FORMAT, NODE_BRAIN);
const onNodeBrain: Partial<DockerDeps> = { hostname: () => NODE_BRAIN, inContainer: () => true };
const brainFacts = ({
  name = NODE_BRAIN,
  hostname = name,
  label = "1",
  handName = name.replace(/^agro-hand-/, ""),
  mounts = "/home/sandbox,/var/run/docker.sock,",
  networks = ["user_net"],
}: { name?: string; hostname?: string; label?: string; handName?: string; mounts?: string; networks?: string[] }): RunResult =>
  ok(`${[BRAIN_ID, `/${name}`, hostname, label, handName, mounts, networks.join(" ")].join("\t")}\n`);
const composeFacts = (networks: string, id = BRAIN_ID): RunResult =>
  ok(`${[id, "/agro-sbx-local", BRAIN_HOST, "", "", "/var/run/docker.sock,", networks].join("\t")}\n`);
const networkCalls = (calls: Call[]) =>
  calls.filter((c) => c.args[0] === "network" && c.args[1] !== "inspect").map((c) => c.args.join(" "));

function inspectLine(fields: {
  id?: string;
  name: string;
  state?: string;
  image?: string;
  label?: string;
  handName?: string;
  spec?: string;
  mode?: string;
  profile?: string;
  mounts?: string;
  user?: string;
  volume?: string;
}): RunResult {
  return ok(
    [
      fields.id ?? ID,
      `/${fields.name}`,
      fields.state ?? "running",
      fields.image ?? IMAGE,
      fields.label ?? "1",
      fields.handName ?? fields.name.replace(/^agro-hand-/, ""),
      fields.spec ?? "n4",
      fields.mode ?? "",
      fields.profile ?? "",
      fields.mounts ?? "",
      ...(fields.user === undefined && fields.volume === undefined ? [] : [fields.user ?? ""]),
      ...(fields.volume === undefined ? [] : [fields.volume]),
    ].join("\t") + "\n",
  );
}

type Profile = "base" | "hand" | "brain";

const BASE_START = "exec sleep infinity";

const SIZES: Record<string, { cpus: string; memory: string }> = {
  n2: { cpus: "1", memory: "2g" },
  n3: { cpus: "3", memory: "6g" },
  n4: { cpus: "2", memory: "4g" },
  n8: { cpus: "4", memory: "8g" },
  n16: { cpus: "4", memory: "16g" },
  n32: { cpus: "8", memory: "32g" },
  n64: { cpus: "8", memory: "64g" },
};

function runArgv(
  name: string,
  spec: string,
  network: string[],
  image = IMAGE,
  profile: Profile = "hand",
  user = LEGACY_NODE_USER,
): string[] {
  const host = network[0] !== "--network";
  const { cpus, memory } = SIZES[spec];
  return [
    "run",
    "-d",
    "--name",
    name,
    "--hostname",
    name,
    "--label",
    "agro.hand=1",
    "--label",
    `agro.hand.name=${name}`,
    "--label",
    `agro.hand.spec=${spec}`,
    "--label",
    "agro.hand.owner=c0ffee",
    "--label",
    network[0] === "--network" ? "agro.hand.mode=container" : "agro.hand.mode=host",
    "--label",
    `agro.hand.profile=${profile}`,
    "--label",
    "agro.hand.volume=",
    "--label",
    `devcontainer.metadata=[{"remoteUser":"${user}"}]`,
    "--label",
    `agro.node.user=${user}`,
    "--restart",
    "unless-stopped",
    "--init",
    "--user",
    "root",
    "--memory",
    memory,
    "--memory-swap",
    memory,
    "--cpus",
    cpus,
    "--pids-limit",
    "1024",
    "--oom-score-adj",
    "1000",
    "-v",
    `${name}_workspace:/home/${user}`,
    ...(profile === "brain" ? ["-v", "/var/run/docker.sock:/var/run/docker.sock", "-e", `AGRO_GUARD_SETTINGS=${GUARD_SETTINGS}`] : []),
    ...(profile === "base" ? [] : ["-e", `AGRO_HAND_PUBKEY=${KEY}`]),
    "-e",
    `SANDBOX_NAME=${name}`,
    "-e",
    `SANDBOX_VOLUME=${name}_workspace`,
    ...(host ? [] : ["-e", "SANDBOX_NETWORK=agro-hands"]),
    ...(host && profile === "base" ? [] : network),
    ...(host ? [] : ["--network-alias", `${name}.agro-hands`]),
    "--entrypoint",
    "sh",
    image,
    "-c",
    profile === "base" ? BASE_START : profile === "brain" ? brainStartScript(user) : user === LEGACY_NODE_USER ? START_SCRIPT : startScript(user),
  ];
}

function withLimits(argv: string[], cpus: string, memory: string): string[] {
  const sized = [...argv];
  sized[sized.indexOf("--cpus") + 1] = cpus;
  sized[sized.indexOf("--memory") + 1] = memory;
  sized[sized.indexOf("--memory-swap") + 1] = memory;
  return sized;
}

function limitsOf(argv: string[]): string[] {
  return argv.slice(argv.indexOf("--memory"), argv.indexOf("--cpus") + 2);
}

function createScript(name: string, extra: Script = {}): Script {
  return {
    [INFO]: ok(`${MEM_TOTAL} 32\n`),
    [exists(name)]: noSuch(name),
    [volumeLabels(name)]: noVolume(`${name}_workspace`),
    [IDS]: ok(""),
    [IMAGE_INSPECT]: ok("sha256:abc\n"),
    [volumeCreate(name)]: ok(`${name}_workspace\n`),
    [owner(name)]: ok("c0ffee\n"),
    [probe(name)]: ok(),
    [brainProbe(name)]: ok(),
    [seed(name)]: ok(),
    [installStep(name, "install")]: ok("added 1 package in 516ms\n"),
    [installStep(name, "verify")]: ok(`${VERSION}\n`),
    [installStep(name, "link")]: ok(),
    [installStep(name, "record")]: ok(),
    [port(name)]: ok("127.0.0.1:49153\n"),
    [key(...prepareArgv(defaultFolder(name)))]: ok(),
    [key(...prepareArgv(defaultFolder(name), NODE_USER))]: ok(),
    ...extra,
  };
}

const createdArgv = (...node: Parameters<typeof runArgv>) => inDefaultFolder(runArgv(...node));
const hostRun = (name: string, spec = "n4") => key(...createdArgv(name, spec, ["-p", "127.0.0.1::22"]));
const containerRun = (name: string) => key(...runArgv(name, "n4", ["--network", "agro-hands"]));
const inBrain: Partial<DockerDeps> = { inContainer: () => true };
const brainCreateScript = (name: string, extra: Script) => createScript(name, { ...brainNets("agro-sbx-local_default"), ...extra });
const folderStays = (name: string) => `; the host folder ${defaultFolder(name)} stays; mount it with --volume ${defaultFolder(name)}`;
const containerOwner = (name: string) =>
  key("container", "inspect", "--format", '{{index .Config.Labels "agro.hand.owner"}}', name);
const FORK_IMAGE = "agro-hand-copy:fork-c0ffee";
const HELPER_ARGV = [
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
];
const prepareArgv = (folder: string, user = LEGACY_NODE_USER) => [
  ...HELPER_ARGV,
  "--mount",
  `type=bind,source=${folder},target=/to`,
  "--entrypoint",
  "sh",
  IMAGE,
  "-c",
  prepareHomeScript(user),
];
const folderProbeArgv = (folder: string) => [
  ...HELPER_ARGV,
  "--mount",
  "type=bind,source=/,target=/host,readonly",
  "--entrypoint",
  "sh",
  IMAGE,
  "-c",
  'test -d "/host$1"',
  "sh",
  folder,
];
const COPY_ARGV = [
  ...HELPER_ARGV,
  "-v",
  "alpha_workspace:/from:ro",
  "-v",
  "copy_workspace:/to",
  "--entrypoint",
  "sh",
  FORK_IMAGE,
  "-c",
  "cp -a /from/. /to/",
];

function forkScript(extra: Script = {}, source: { state?: string; spec?: string } = {}): Script {
  const spec = source.spec ?? "n4";
  return {
    [inspect("alpha")]: inspectLine({ name: "alpha", spec, state: source.state ?? "exited" }),
    [volumeLabels("alpha")]: ok("1\talpha\n"),
    [INFO]: ok(`${MEM_TOTAL} 32\n`),
    [exists("copy")]: noSuch("copy"),
    [volumeLabels("copy")]: noVolume("copy_workspace"),
    [IDS]: ok(""),
    [key("commit", ID, FORK_IMAGE)]: ok("sha256:fork\n"),
    [volumeCreate("copy")]: ok("copy_workspace\n"),
    [owner("copy")]: ok("c0ffee\n"),
    [key(...COPY_ARGV)]: ok(),
    [key(...runArgv("copy", spec, ["-p", "127.0.0.1::22"], FORK_IMAGE))]: ok(`${ID2}\n`),
    [probe("copy")]: ok(),
    [seed("copy")]: ok(),
    [port("copy")]: ok("127.0.0.1:49300\n"),
    ...extra,
  };
}

function dockerRuns(calls: Call[]): string[][] {
  return calls.filter((c) => c.cmd === "docker" && c.args[0] === "run").map((c) => c.args);
}

function nodeRuns(calls: Call[]): string[][] {
  return dockerRuns(calls).filter((argv) => argv[1] === "-d");
}

function handHostname(calls: Call[]): string | undefined {
  const args = dockerRuns(calls).find((argv) => argv[1] === "-d");
  return args?.[args.indexOf("--hostname") + 1];
}

function silent(): void {}

describe("specMeaningNotice", () => {
  it.each([
    ["n2", "--spec n2 on docker now means 1 CPU and 2 GiB; it meant 2 CPUs and 4 GiB before this release"],
    ["n4", "--spec n4 on docker now means 2 CPUs and 4 GiB; it meant 4 CPUs and 8 GiB before this release"],
    ["n8", "--spec n8 on docker now means 4 CPUs and 8 GiB; it meant 8 CPUs and 16 GiB before this release"],
    ["n16", "--spec n16 on docker now means 4 CPUs and 16 GiB; it meant 16 CPUs and 32 GiB before this release"],
    ["n32", "--spec n32 on docker now means 8 CPUs and 32 GiB; it meant 32 CPUs and 64 GiB before this release"],
    ["n64", "--spec n64 on docker now means 8 CPUs and 64 GiB; it meant 64 CPUs and 128 GiB before this release"],
  ])("names the new and the old meaning of %s", (spec, line) => {
    expect(specMeaningNotice(spec)).toBe(line);
  });

  it.each([undefined, "n3", "n128", "abc", "constructor"])("gives no notice for %j", (spec) => {
    expect(specMeaningNotice(spec)).toBeUndefined();
  });
});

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
  it("lists only labeled containers and skips a malformed docker ps line", async () => {
    const { provider, calls } = setup({
      [LIST]: ok(
        [
          `${ID}\talpha\trunning\talpha\tn2\t`,
          "garbage line without tabs",
          `${ID2}\tbeta\texited\tbeta\tn3\t`,
          `${"d".repeat(64)}\tother\trunning\t\t\t`,
          "",
        ].join("\n"),
      ),
      [details(ID, ID2)]: ok(detailLine(ID, 1, 2, []) + detailLine(ID2, 3, 6, [])),
      [port("alpha")]: ok("127.0.0.1:49153\n"),
    });
    const result = await provider.list();
    expect(calls.find((c) => c.args[0] === "ps")).toEqual({
      cmd: "docker",
      args: ["ps", "-a", "--no-trunc", "--filter", "label=agro.hand=1", "--format", PS_FORMAT],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual<Hand[]>([
      {
        id: ID,
        label: "alpha",
        index: null,
        alias: "alpha",
        name: "alpha",
        profile: "hand",
        status: "running",
        spec: "n2",
        size: "n2",
        sshHost: "127.0.0.1",
        sshDest: "sandbox@127.0.0.1",
        sshPort: 49153,
        hostKeyAlias: ID,
        remoteName: "hand-alpha",
      },
      {
        id: ID2,
        label: "beta",
        index: null,
        alias: "beta",
        name: "beta",
        profile: "hand",
        status: "exited",
        spec: "n3",
        size: "3c/6g",
        sshHost: null,
        sshDest: null,
        hostKeyAlias: ID2,
        remoteName: "hand-beta",
      },
    ]);
    expect(calls.some((c) => c.args.join(" ") === port("beta").slice(7))).toBe(false);
  });

  it("returns an error when docker ps fails", async () => {
    const { provider } = setup({ [LIST]: { status: 1, stderr: "permission denied\n" } });
    expect(await provider.list()).toEqual({ ok: false, error: "docker ps failed with status 1: permission denied" });
  });
});

describe("docker provider resolve", () => {
  it("reads the live published port in host mode", async () => {
    const { provider } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha" }),
      [port("alpha")]: ok("0.0.0.0:1\n127.0.0.1:49200\n"),
    });
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value).toMatchObject({ sshDest: "sandbox@127.0.0.1", sshPort: 49200, hostKeyAlias: ID });
  });

  it("uses the container name and no port inside a container", async () => {
    const { provider, calls } = setup(
      { [inspect("alpha")]: inspectLine({ name: "alpha" }), ...brainNets("agro-sbx-local_default") },
      { inContainer: () => true },
    );
    const result = await provider.resolve("alpha");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.sshDest).toBe("sandbox@alpha.agro-hands");
    expect(result.value.sshPort).toBeUndefined();
    expect(calls.some((c) => c.args[0] === "port")).toBe(false);
  });

  it("reports a stopped hand with no SSH destination", async () => {
    const { provider } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha", state: "exited" }),
    });
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value.sshDest).toBeNull();
  });

  it("reports an unknown hand", async () => {
    const { provider } = setup({
      [inspect("ghost")]: noSuch("ghost"),
      [inspect("ghost")]: noSuch("ghost"),
    });
    expect(await provider.resolve("ghost")).toEqual({ ok: false, error: "no docker hand named ghost" });
  });
});

type Verb = "resolve" | "pause" | "resume" | "fork" | "destroy" | "recreate";
const VERBS: Verb[] = ["resolve", "pause", "resume", "fork", "destroy", "recreate"];

function act(provider: DockerHandProvider, verb: Verb, ref: string) {
  if (verb === "fork") return provider.fork(ref, { name: "copy" }, silent);
  if (verb === "recreate") return provider.recreate(ref, true);
  return provider[verb](ref);
}

function mutations(calls: Call[]): string[] {
  return calls
    .filter((c) => ["stop", "start", "rm", "rename", "pause", "unpause", "commit", "run", "volume", "image"].includes(c.args[0]) && !["inspect", "ls"].includes(c.args[1]))
    .map((c) => c.args.join(" "));
}

describe("docker provider guards", () => {
  it.each(VERBS)("%s refuses a container without the agro.hand=1 label", async (verb) => {
    const { provider, calls } = setup({
      [inspect("web")]: inspectLine({ id: ID2, name: "web", label: "", handName: "", spec: "" }),
      [inspect("web-recreate-old")]: noSuch("web-recreate-old"),
    });
    const result = await act(provider, verb, "web");
    expect(result).toEqual({ ok: false, error: `refusing to ${verb} web: it is not labeled agro.hand=1` });
    expect(mutations(calls)).toEqual([]);
  });

  it.each(VERBS)("%s refuses the brain container by its full id", async (verb) => {
    const { provider, calls } = setup(
      {
        [inspect(BRAIN_ID)]: inspectLine({ id: BRAIN_ID, name: "agro-sbx-local" }),
        ...brainNets("agro-sbx-local_default"),
      },
      { inContainer: () => true },
    );
    const result = await act(provider, verb, BRAIN_ID);
    expect(result).toEqual({ ok: false, error: `refusing to ${verb} ${BRAIN_ID}: it is this brain` });
    expect(mutations(calls)).toEqual([]);
  });

  it.each(
    VERBS.flatMap((verb) => [
      { verb, form: "node name", ref: NODE_BRAIN },
      { verb, form: "full id", ref: BRAIN_ID },
    ]),
  )("$verb refuses a labeled container that is the brain by its $form", async ({ verb, ref }) => {
    const itself = inspectLine({ id: BRAIN_ID, name: NODE_BRAIN, state: "exited", mode: "host", profile: "brain" });
    const { provider, calls } = setup(
      {
        [BRAIN_FACTS]: brainFacts({ networks: ["agro-hands", "user_net"] }),
        [internal("user_net")]: ok("false\n"),
        [NET_LABEL]: ok("1\n"),
        [inspect(NODE_BRAIN)]: itself,
        [inspect(BRAIN_ID)]: itself,
      },
      onNodeBrain,
    );
    expect(await act(provider, verb, ref)).toEqual({ ok: false, error: `refusing to ${verb} ${ref}: it is this brain` });
    expect(mutations(calls)).toEqual([]);
    expect(networkCalls(calls)).toEqual([]);
  });

  it.each([NODE_BRAIN, BRAIN_ID])("destroyTarget names %s as this brain while brain still refuses it", async (ref) => {
    const itself = inspectLine({ id: BRAIN_ID, name: NODE_BRAIN, state: "exited", mode: "host", profile: "brain" });
    const { provider, calls } = setup(
      {
        [BRAIN_FACTS]: brainFacts({ networks: ["agro-hands", "user_net"] }),
        [inspect(NODE_BRAIN)]: itself,
        [inspect(BRAIN_ID)]: itself,
      },
      onNodeBrain,
    );
    expect(await provider.destroyTarget(ref)).toEqual({ ok: true, value: { kind: "self" } });
    expect(await provider.brain(ref)).toEqual({ ok: false, error: `refusing to destroy ${ref}: it is this brain` });
    expect(mutations(calls)).toEqual([]);
  });

  it("lists and destroys a hand from a brain that Docker knows by its node host name", async () => {
    const { provider, calls } = setup(
      {
        [BRAIN_FACTS]: brainFacts({ networks: ["user_net"] }),
        [LIST]: ok(`${ID}\talpha\trunning\talpha\tn4\tcontainer\thand\n`),
        [inspect("alpha")]: inspectLine({ name: "alpha", mode: "container" }),
        [key("rm", "-f", ID)]: ok(),
        [volumeLabels("alpha")]: ok("1\talpha\n"),
        [key("volume", "rm", "alpha_workspace")]: ok(),
      },
      onNodeBrain,
    );
    const listed = await provider.list();
    expect(listed.ok && listed.value.map((hand) => hand.sshHost)).toEqual(["alpha.agro-hands"]);
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`, "volume rm alpha_workspace"]);
    expect(networkCalls(calls)).toEqual([]);
  });

  it.each<[string, RunResult]>([
    ["another container name", brainFacts({ name: "other" })],
    ["another configured host name", brainFacts({ hostname: "web" })],
    ["no agro.hand=1 label", brainFacts({ label: "" })],
    ["no Docker socket mount", brainFacts({ mounts: "/home/sandbox," })],
    ["unreadable facts", ok("\n")],
    ["no container", noSuch(NODE_BRAIN)],
  ])("refuses a node host name when Docker reports %s", async (_case, facts) => {
    const { provider, calls } = setup(
      {
        [BRAIN_FACTS]: facts,
        ...handsNetwork(NODE_BRAIN),
        [inspect("alpha")]: inspectLine({ name: "alpha", mode: "container" }),
        [key("rm", "-f", ID)]: ok(),
      },
      onNodeBrain,
    );
    for (const verb of ["resolve", "pause", "resume", "destroy", "recreate"] as const) {
      expect(await act(provider, verb, "alpha")).toEqual({
        ok: false,
        error: `this brain runs in a container that Docker does not know by its host name ${NODE_BRAIN}; run the brain container with its default host name on a user-defined network, not the host network`,
      });
    }
    expect(calls.map((c) => key(...c.args))).toEqual([BRAIN_FACTS]);
  });

  it("reports a Docker failure when the inspect of a node host name fails", async () => {
    const { provider } = setup(
      { [BRAIN_FACTS]: { status: 1, stdout: "", stderr: "permission denied on the Docker socket\n" } },
      onNodeBrain,
    );
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error: "docker container inspect failed with status 1: permission denied on the Docker socket",
    });
  });

  it("inspects only a host name that is a valid container name of a node", async () => {
    const inspected: string[] = [];
    for (const host of [NODE_BRAIN, "agro-hand-b1", `agro-hand-${"x".repeat(40)}`, "x".repeat(41), "agro-hand-", "agro-hand-B1", "b1-", "b1.local"]) {
      const { provider, calls } = setup({}, { hostname: () => host, inContainer: () => true });
      expect((await provider.destroy("alpha")).ok).toBe(false);
      inspected.push(...calls.map((c) => c.args.at(-1)!));
    }
    expect(inspected).toEqual([NODE_BRAIN, "agro-hand-b1", `agro-hand-${"x".repeat(40)}`]);
  });

  it.each([["host"], ["none"], ["locked"]])("refuses to join agro-hands from a node brain with only the %s network", async (net) => {
    const { provider, calls } = setup(
      { [BRAIN_FACTS]: brainFacts({ networks: [net] }), [internal("locked")]: ok("true\n"), ...handsNetwork(NODE_BRAIN) },
      onNodeBrain,
    );
    expect(await provider.resolve("alpha")).toEqual({
      ok: false,
      error: `the brain networks (${net}) give the hand no registry access or name resolution; run the brain on a user-defined network without internal: true`,
    });
    expect(networkCalls(calls)).toEqual([]);
  });

  it.each(VERBS)("%s refuses the brain hostname before any container inspect", async (verb) => {
    const { provider, calls } = setup(brainNets("agro-sbx-local_default"), { inContainer: () => true });
    const result = await act(provider, verb, BRAIN_HOST);
    expect(result).toEqual({ ok: false, error: `refusing to ${verb} ${BRAIN_HOST}: it is this brain` });
    expect(calls.some((c) => c.args[3] === INSPECT_FORMAT)).toBe(false);
  });
});

describe("docker provider create", () => {
  it("runs the exact capped container for the default n4 with a published loopback port", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, { [key(...createdArgv(name, "n4", ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`) }),
    );
    const result = await provider.create({ name }, silent);
    expect(nodeRuns(calls)).toEqual([createdArgv(name, "n4", ["-p", "127.0.0.1::22"])]);
    expect(result).toEqual({
      ok: true,
      value: {
        id: ID,
        label: name,
        index: null,
        alias: name,
        name,
        profile: "hand",
        status: "running",
        spec: "n4",
        size: "n4",
        sshHost: "127.0.0.1",
        sshDest: "sandbox@127.0.0.1",
        sshPort: 49153,
        hostKeyAlias: ID,
        remoteName: "hand-alpha",
        hostFolder: defaultFolder(name),
      },
    });
    const run = nodeRuns(calls)[0];
    expect(run.slice(run.indexOf("--memory"), run.indexOf("--cpus") + 2)).toEqual(["--memory", "4g", "--memory-swap", "4g", "--cpus", "2"]);
    expect(run).toContain("agro.hand.spec=n4");
    expect(calls.map((c) => c.args[0])).toEqual(["info", "container", "container", "volume", "volume", "ps", "context", "image", "image", "run", "run", "ps", "exec", "exec", "exec", "exec", "exec", "exec", "port"]);
  });

  it("runs the exact capped container for n8 on the agro-hands network inside a container", async () => {
    const name = "beta";
    const argv = runArgv(name, "n8", ["--network", "agro-hands"]);
    const { provider, calls } = setup(
      createScript(name, {
        ...brainNets("agro-sbx-local_default", "extra_net"),
        [key(...argv)]: ok(`${ID}\n`),
      }),
      { inContainer: () => true },
    );
    const result = await provider.create({ name, spec: "n8" }, silent);
    expect(nodeRuns(calls)).toEqual([argv]);
    expect(networkCalls(calls)).toEqual([`network connect agro-hands ${BRAIN_HOST}`]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.sshDest).toBe("sandbox@beta.agro-hands");
    expect(result.value.sshPort).toBeUndefined();
    expect(result.value.spec).toBe("n8");
    expect(calls.some((c) => c.args[0] === "port")).toBe(false);
  });

  it("sets the hostname of a created hand to its container name", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, { [key(...createdArgv(name, "n4", ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`) }),
    );
    expect((await provider.create({ name }, silent)).ok).toBe(true);
    expect(handHostname(calls)).toBe("alpha");
  });

  it("generates a default name", async () => {
    const name = "c0ffee";
    const { provider } = setup(createScript(name, { [key(...createdArgv(name, "n4", ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`) }));
    const result = await provider.create({}, silent);
    expect(result.ok && result.value.name).toBe(name);
    expect(result.ok && result.value.remoteName).toBe("hand-c0ffee");
  });

  it.each([
    ["n2", "1", "2g"],
    ["n4", "2", "4g"],
    ["n8", "4", "8g"],
    ["n16", "4", "16g"],
    ["n32", "8", "32g"],
    ["n64", "8", "64g"],
  ])("runs %s with %s CPUs and %s of memory", async (spec, cpus, memory) => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, { [INFO]: ok(`${1024 * GIB} 32\n`), [hostRun(name, spec)]: ok(`${ID}\n`) }),
    );
    expect((await provider.create({ name, spec }, silent)).ok).toBe(true);
    const run = nodeRuns(calls)[0];
    expect(run.slice(run.indexOf("--memory"), run.indexOf("--cpus") + 2)).toEqual(["--memory", memory, "--memory-swap", memory, "--cpus", cpus]);
    expect(run).toContain(`agro.hand.spec=${spec}`);
  });

  it.each(["n0", "n1", "n3", "n6", "n128", "n33", "m2", "2", "n02", "n2x", ""])(
    "refuses spec %j outside the table and runs no container",
    async (spec) => {
      const { provider, calls } = setup(createScript("alpha"));
      expect(await provider.create({ name: "alpha", spec }, silent)).toEqual({
        ok: false,
        error: `--spec must be one of n2, n4, n8, n16, n32, n64 (got "${spec}")`,
      });
      expect(dockerRuns(calls)).toEqual([]);
    },
  );

  it("refuses a spec whose table CPUs pass the host CPU count and names the count", async () => {
    const { provider, calls } = setup(createScript("alpha", { [INFO]: ok(`${MEM_TOTAL} 2\n`) }));
    expect(await provider.create({ name: "alpha", spec: "n8" }, silent)).toEqual({
      ok: false,
      error: "--spec n8 needs 4 CPUs, above the host CPU count of 2",
    });
    expect(dockerRuns(calls)).toEqual([]);
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "create")).toBe(false);
  });

  it("admits n4 on a host whose CPU count equals the n4 CPUs", async () => {
    const name = "alpha";
    const { provider } = setup(createScript(name, { [INFO]: ok(`${MEM_TOTAL} 2\n`), [hostRun(name)]: ok(`${ID}\n`) }));
    expect((await provider.create({ name, spec: "n4" }, silent)).ok).toBe(true);
  });

  it("counts the table memory of n8 in admission up to the 75% limit", async () => {
    const name = "alpha";
    const admitted = setup(
      createScript(name, { [IDS]: ok(`${ID}\n`), [mems(ID)]: ok(`${9 * GIB}\n`), [hostRun(name, "n8")]: ok(`${ID}\n`) }),
    );
    expect((await admitted.provider.create({ name, spec: "n8" }, silent)).ok).toBe(true);
    const refused = setup(createScript(name, { [IDS]: ok(`${ID}\n`), [mems(ID)]: ok(`${10 * GIB}\n`) }));
    expect(await refused.provider.create({ name, spec: "n8" }, silent)).toEqual({
      ok: false,
      error: "refusing n8: hand memory caps would total 18.0 GiB, above the 75% limit of 17.6 GiB of host memory",
    });
    expect(dockerRuns(refused.calls)).toEqual([]);
  });

  it("overrides the table CPUs with --cpus and keeps the spec memory and label", async () => {
    const name = "alpha";
    const argv = withLimits(createdArgv(name, "n4", ["-p", "127.0.0.1::22"]), "3", "4g");
    const { provider, calls } = setup(createScript(name, { [key(...argv)]: ok(`${ID}\n`) }));
    expect((await provider.create({ name, spec: "n4", cpus: "3" }, silent)).ok).toBe(true);
    expect(nodeRuns(calls)).toEqual([argv]);
    expect(limitsOf(argv)).toEqual(["--memory", "4g", "--memory-swap", "4g", "--cpus", "3"]);
    expect(argv).toContain("agro.hand.spec=n4");
  });

  it.each([
    ["6g", "6g"],
    ["512m", "512m"],
    ["2048m", "2g"],
  ])("overrides the table memory with --memory %s and keeps the default CPUs", async (memory, flag) => {
    const name = "alpha";
    const argv = withLimits(createdArgv(name, "n4", ["-p", "127.0.0.1::22"]), "2", flag);
    const { provider, calls } = setup(createScript(name, { [key(...argv)]: ok(`${ID}\n`) }));
    expect((await provider.create({ name, memory }, silent)).ok).toBe(true);
    expect(limitsOf(nodeRuns(calls)[0])).toEqual(["--memory", flag, "--memory-swap", flag, "--cpus", "2"]);
  });

  it("accepts --cpus with two decimals and up to the host CPU count", async () => {
    const name = "alpha";
    const argv = withLimits(createdArgv(name, "n4", ["-p", "127.0.0.1::22"]), "1.25", "4g");
    const { provider, calls } = setup(createScript(name, { [key(...argv)]: ok(`${ID}\n`) }));
    expect((await provider.create({ name, cpus: "1.25" }, silent)).ok).toBe(true);
    expect(nodeRuns(calls)).toEqual([argv]);
    const full = withLimits(createdArgv(name, "n4", ["-p", "127.0.0.1::22"]), "32", "4g");
    const host = setup(createScript(name, { [key(...full)]: ok(`${ID}\n`) }));
    expect((await host.provider.create({ name, cpus: "32" }, silent)).ok).toBe(true);
  });

  it("lets --cpus within the host count replace a spec whose table CPUs pass it", async () => {
    const name = "alpha";
    const argv = withLimits(createdArgv(name, "n8", ["-p", "127.0.0.1::22"]), "2", "8g");
    const { provider } = setup(createScript(name, { [INFO]: ok(`${MEM_TOTAL} 2\n`), [key(...argv)]: ok(`${ID}\n`) }));
    expect((await provider.create({ name, spec: "n8", cpus: "2" }, silent)).ok).toBe(true);
  });

  it.each(["0", "-1", "abc", "33", "1.234", "0.00", "1.", ".5", "1e1", ""])(
    "refuses --cpus %j and runs no container",
    async (cpus) => {
      const { provider, calls } = setup(createScript("alpha"));
      expect(await provider.create({ name: "alpha", cpus }, silent)).toEqual({
        ok: false,
        error: `--cpus must be a positive number up to the host CPU count of 32, with at most two decimals (got "${cpus}")`,
      });
      expect(dockerRuns(calls)).toEqual([]);
    },
  );

  it.each(["0g", "1.5g", "4G", "256m", "abc", "511m", "0m", "04g", "4", "4gb", ""])(
    "refuses --memory %j and runs no container",
    async (memory) => {
      const { provider, calls } = setup(createScript("alpha"));
      expect(await provider.create({ name: "alpha", memory }, silent)).toEqual({
        ok: false,
        error: `--memory must be <N>g or <N>m with a positive integer N, at least 512m (got "${memory}")`,
      });
      expect(dockerRuns(calls)).toEqual([]);
    },
  );

  it("counts the --memory value in admission instead of the table memory", async () => {
    const { provider, calls } = setup(createScript("alpha", { [IDS]: ok(`${ID}\n`), [mems(ID)]: ok(`${10 * GIB}\n`) }));
    expect(await provider.create({ name: "alpha", spec: "n4", memory: "8g" }, silent)).toEqual({
      ok: false,
      error: "refusing n4: hand memory caps would total 18.0 GiB, above the 75% limit of 17.6 GiB of host memory",
    });
    expect(dockerRuns(calls)).toEqual([]);
  });

  it.each(["Alpha", "-alpha", "a_b", "x".repeat(41)])("refuses name %j", async (name) => {
    const { provider, calls } = setup({});
    const result = await provider.create({ name }, silent);
    expect(result.ok).toBe(false);
    expect(calls).toEqual([]);
  });

  it("refuses a name whose container already exists", async () => {
    const { provider, calls } = setup(createScript("alpha", { [exists("alpha")]: ok("/alpha\n") }));
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "a container named alpha already exists",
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
    const result = await provider.create({ name: "alpha", spec: "n8" }, silent);
    expect(result).toEqual({
      ok: false,
      error: "refusing n8: hand memory caps would total 20.0 GiB, above the 75% limit of 17.6 GiB of host memory",
    });
    expect(dockerRuns(calls)).toEqual([]);
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "create")).toBe(false);
  });

  it("pulls a missing image with an empty DOCKER_CONFIG and removes it", async () => {
    const name = "alpha";
    const { provider, calls, temps } = setup(
      createScript(name, {
        [IMAGE_INSPECT]: { status: 1, stderr: "Error: No such image\n" },
        [PULL]: ok("pulled\n"),
        [key(...createdArgv(name, "n4", ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`),
      }),
    );
    const result = await provider.create({ name }, silent);
    expect(result.ok).toBe(true);
    const pull = calls.find((c) => c.args[0] === "pull");
    expect(pull?.env).toEqual({ PATH: "/usr/bin", DOCKER_CONFIG: TMP });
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

  it("removes its volume but leaves a container that another call owns when docker run fails", async () => {
    const { provider, calls } = setup(
      brainCreateScript("alpha", {
        ...CLEANUP_OK,
        [containerRun("alpha")]: { status: 125, stderr: "docker: Conflict. The container name is already in use\n" },
        [containerOwner("alpha")]: ok("beef01\n"),
      }),
      inBrain,
    );
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result).toEqual({
      ok: false,
      error: "docker run failed with status 125: docker: Conflict. The container name is already in use",
    });
    expect(calls.at(-1)?.args.join(" ")).toBe("volume rm alpha_workspace");
    expect(calls.some((c) => c.args[0] === "rm")).toBe(false);
  });
});

describe("docker provider pinned install", () => {
  const created = (extra: Script = {}) => createScript("alpha", { ...CLEANUP_OK, [hostRun("alpha")]: ok(`${ID}\n`), ...extra });
  const execScripts = (calls: Call[]) => calls.filter((c) => c.args[0] === "exec").map((c) => c.args);
  const INTEGRITY_OFF = /--no-package-lock|package-lock=false|--force|strict-ssl|--global|\s-g\b|NPM_CONFIG_|--offline/;

  it("runs install, verify, link, and record in order as user sandbox after the seed", async () => {
    const { provider, calls } = setup(created());
    expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(true);
    const execs = calls.filter((c) => c.args[0] === "exec").map((c) => ["docker", ...c.args].join(" "));
    expect(execs).toEqual([probe("alpha"), seed("alpha"), ...installs("alpha")]);
    expect(STEPS.map((s) => s.step)).toEqual(["install", "verify", "link", "record"]);
    for (const args of execScripts(calls).slice(2)) {
      expect(args.slice(0, 6)).toEqual(["exec", "--user", "sandbox", "alpha", "bash", "-lc"]);
    }
  });

  it("pins the exact brain version into a per-version prefix with no sudo and the integrity check on", () => {
    expect(scriptOf("install")).toContain(
      `npm i --prefix "$HOME/.agro/cli/${VERSION}" --save-exact @mifune/agro@${VERSION} cc-safety-net@${SAFETY_NET_VERSION}`,
    );
    for (const { script } of STEPS) {
      expect(script).not.toMatch(/\bsudo\b/);
      expect(script).not.toMatch(INTEGRITY_OFF);
      expect(script).not.toMatch(/@latest|@\^|@~/);
    }
  });

  it("installs the pinned guard in user space with the CLI on a plain hand, with no root guard step", async () => {
    const { provider, calls } = setup(created());
    expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(true);
    const ran = execScripts(calls).map((args) => args.at(-1));
    expect(ran).toContain(scriptOf("install"));
    expect(scriptOf("install")).toContain(`cc-safety-net@${SAFETY_NET_VERSION}`);
    expect(scriptOf("install")).not.toMatch(/--global|\s-g\b|\/usr\/local/);
    expect(nodeRuns(calls)[0].at(-1)).toBe(START_SCRIPT);
    expect(START_SCRIPT).not.toContain("cc-safety-net");
  });

  it("checks the staged guard in verify before the CLI version line and links it next to agro", () => {
    const verify = scriptOf("verify");
    expect(verify).toContain("cc-safety-net");
    expect(verify).toContain(SAFETY_NET_VERSION);
    expect(verify.indexOf("cc-safety-net")).toBeLessThan(verify.indexOf("./node_modules/.bin/agro --version"));
    expect(scriptOf("link")).toContain("../../.agro/cli/current/node_modules/.bin/cc-safety-net");
    expect(scriptOf("link")).toContain('"$HOME/.local/bin/cc-safety-net"');
    for (const step of ["install", "verify", "record"] as InstallStep[]) expect(scriptOf(step)).not.toContain(".local/bin/cc-safety-net");
  });

  it("verifies registry signatures and the attestation in the staged prefix and prints the staged version", () => {
    const verify = scriptOf("verify");
    expect(verify).toContain(`cd "$HOME/.agro/cli/${VERSION}"`);
    expect(verify).toContain("npm audit signatures");
    expect(verify).toContain("verified attestation");
    expect(verify).toContain("./node_modules/.bin/agro --version");
  });

  it("checks provenance, integrity, version, and contract in verify, before link, and links nothing unverified", () => {
    const verify = scriptOf("verify");
    expect(verify).toContain(`npm view @mifune/agro@${VERSION} dist.attestations.provenance.predicateType`);
    for (const check of ["https:\\/\\/slsa\\.dev\\/provenance\\/", "sha512 integrity", "is not @mifune/agro@", "baselayerContract is not a positive integer"]) {
      expect(verify).toContain(check);
    }
    expect(verify.indexOf("node -e")).toBeLessThan(verify.indexOf("./node_modules/.bin/agro --version"));
    expect(STEPS.map((s) => s.step).indexOf("verify")).toBeLessThan(STEPS.map((s) => s.step).indexOf("link"));
    for (const step of ["install", "link", "record"] as InstallStep[]) {
      expect(scriptOf(step)).not.toMatch(/npm view|slsa|integrity/);
    }
    expect(scriptOf("record")).toBe(
      `set -euo pipefail\ntest -s "$HOME/.agro/cli/${VERSION}/${PENDING_RECORD}"\nmv -f "$HOME/.agro/cli/${VERSION}/${PENDING_RECORD}" "$HOME/.agro/install-set.json"`,
    );
  });

  it.each([
    ["a missing provenance attestation", "install-set: the package has no npm provenance attestation"],
    ["a bad integrity", "install-set: package-lock.json has no sha512 integrity"],
  ])("fails at step verify on %s and runs no link command", async (_case, stderr) => {
    const { provider, calls } = setup(created({ [installStep("alpha", "verify")]: { status: 1, stdout: "", stderr: `${stderr}\n` } }));
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: `agro install on hand alpha failed at step verify: docker exec failed with status 1: ${stderr}; the hand container stays; run agro node destroy alpha --provider docker${folderStays("alpha")}`,
    });
    const ran = execScripts(calls).map((args) => args.at(-1));
    expect(ran).not.toContain(scriptOf("link"));
    expect(ran).not.toContain(scriptOf("record"));
    expect(ran.some((script) => /ln -sfn|mv -Tf|install-set\.json/.test(script ?? ""))).toBe(false);
  });

  it("writes the install set only in the last step", () => {
    expect(STEPS.at(-1)?.step).toBe("record");
    for (const { step, script } of STEPS) expect(script.includes("install-set.json")).toBe(step === "record");
  });

  it.each(["install", "verify", "link", "record"] as InstallStep[])(
    "names the failed %s step, keeps the hand container, and runs no later step",
    async (step) => {
      const { provider, calls } = setup(created({ [installStep("alpha", step)]: { status: 1, stdout: "", stderr: "npm ERR! boom\n" } }));
      expect(await provider.create({ name: "alpha" }, silent)).toEqual({
        ok: false,
        error: `agro install on hand alpha failed at step ${step}: docker exec failed with status 1: npm ERR! boom; the hand container stays; run agro node destroy alpha --provider docker${folderStays("alpha")}`,
      });
      const ran = execScripts(calls).slice(2).map((args) => args.at(-1));
      expect(ran).toEqual(STEPS.slice(0, STEPS.findIndex((s) => s.step === step) + 1).map((s) => s.script));
      if (step !== "record") expect(ran).not.toContain(scriptOf("record"));
      expect(calls.some((c) => c.args[0] === "rm" || (c.args[0] === "volume" && c.args[1] === "rm"))).toBe(false);
    },
  );

  it.each<[string, RunResult]>([
    ["garbage", ok("garbage\n")],
    ["a different version", ok("0.40.0\n")],
    ["an empty answer", ok("")],
    ["the version with a suffix", ok(`${VERSION}-evil\n`)],
    ["trailing output after the version", ok(`${VERSION}\nnpm notice\n`)],
    ["an exec spawn error", { status: null, error: { code: "ENOENT", message: "spawn docker ENOENT" } }],
  ])("fails the verify step on a malformed install response: %s", async (_case, reply) => {
    const { provider, calls } = setup(created({ [installStep("alpha", "verify")]: reply }));
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/^agro install on hand alpha failed at step verify: /);
      expect(result.error.endsWith(`; the hand container stays; run agro node destroy alpha --provider docker${folderStays("alpha")}`)).toBe(true);
    }
    expect(execScripts(calls).map((args) => args.at(-1))).not.toContain(scriptOf("link"));
    expect(execScripts(calls).map((args) => args.at(-1))).not.toContain(scriptOf("record"));
    expect(calls.some((c) => c.args[0] === "rm")).toBe(false);
  });

  it("mounts only the hand home and no Docker socket", async () => {
    const { provider, calls } = setup(created());
    expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(true);
    const run = nodeRuns(calls)[0];
    const mounts = run.filter((_, i) => run[i - 1] === "-v" || run[i - 1] === "--mount");
    expect(mounts).toEqual([bindOf(defaultFolder("alpha"))]);
    expect(run.join(" ")).not.toMatch(/docker\.sock|DOCKER_HOST|--privileged|--group-add/);
  });

  it("writes no brain credential file and passes no console credential to the hand", async () => {
    const { provider, calls } = setup(created(), {
      env: { PATH: "/usr/bin", AGRO_CONSOLE_TOKEN: "brn_secret_token", AGRO_CONSOLE_URL: "https://console.example" },
    });
    expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(true);
    const text = calls.map((c) => c.args.join(" ")).join("\n");
    expect(text).not.toMatch(/brain-token|brain-console-url|brn_secret_token|console\.example|AGRO_CONSOLE/);
    expect(calls.filter((c) => c.args[0] === "exec").every((c) => c.env === undefined)).toBe(true);
  });

  it("keeps the install output off stdout so a --json caller reads one JSON line", async () => {
    const stdio: string[] = [];
    const { run } = fakeRunner({ [CONTEXT]: ok(""), [IMAGE_USER]: ok("\n"), ...created() });
    const provider = createDockerProvider({
      run: (cmd, args, opts) => {
        stdio.push(String(opts.stdio));
        return run(cmd, args, opts);
      },
      env: { PATH: "/usr/bin" },
      hostname: () => BRAIN_HOST,
      inContainer: () => false,
      version: VERSION,
      publicKey: () => KEY,
      makeTempDir: () => TMP,
      removeTempDir: () => {},
      randomHex: () => "c0ffee",
      home: () => "/home/brain",
      readHostPath: () => undefined,
      isLink: () => false,
      makeFolder: () => {},
    });
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok).toBe(true);
    expect(stdio.length).toBeGreaterThan(0);
    expect(stdio.every((value) => value === "capture")).toBe(true);
    if (result.ok) expect(JSON.parse(JSON.stringify(result.value))).toEqual(result.value);
  });

  it("touches no ssh state, so a fresh known_hosts learns the hand on first connect", () => {
    for (const { script } of STEPS) expect(script).not.toMatch(/\.ssh|known_hosts|ssh_host_/);
  });
});

describe("docker provider install scripts on a local home", () => {
  interface Local {
    home: string;
    bin: string;
    staged: string;
  }

  function withHome(body: (local: Local) => void, guard: string | null = SAFETY_NET_VERSION) {
    const home = mkdtempSync(join(tmpdir(), "agro-hand-install-"));
    try {
      const bin = join(home, "fakebin");
      mkdirSync(bin);
      writeFileSync(
        join(bin, "npm"),
        [
          "#!/bin/sh",
          'case "$*" in',
          '  "audit signatures") [ -n "$FAKE_AUDIT_FAIL" ] && { echo "1 package has an invalid registry signature"; exit 1; }',
          '    echo "audited 1 package in 0s"; echo "1 package has a verified registry signature"',
          '    [ -n "$FAKE_NO_ATTESTATION" ] || echo "1 package has a verified attestation" ;;',
          `  "view @mifune/agro@${VERSION} dist.attestations.provenance.predicateType") printf '%s\\n' "\${FAKE_PREDICATE-https://slsa.dev/provenance/v1}" ;;`,
          "  *) exit 9 ;;",
          "esac",
          "",
        ].join("\n"),
        { mode: 0o755 },
      );
      const staged = join(home, ".agro", "cli", VERSION);
      const dist = join(staged, "node_modules", "@mifune", "agro", "dist");
      mkdirSync(dist, { recursive: true });
      mkdirSync(join(staged, "node_modules", ".bin"));
      writeFileSync(join(dist, "agro.js"), `#!/bin/sh\necho ${VERSION}\n`, { mode: 0o755 });
      symlinkSync("../@mifune/agro/dist/agro.js", join(staged, "node_modules", ".bin", "agro"));
      if (guard !== null) {
        const guardDir = join(staged, "node_modules", "cc-safety-net");
        mkdirSync(join(guardDir, "dist"), { recursive: true });
        writeFileSync(join(guardDir, "package.json"), JSON.stringify({ name: "cc-safety-net", version: guard }));
        writeFileSync(join(guardDir, "dist", "index.js"), `#!/bin/sh\necho ${guard}\n`, { mode: 0o755 });
        symlinkSync("../cc-safety-net/dist/index.js", join(staged, "node_modules", ".bin", "cc-safety-net"));
      }
      body({ home, bin, staged });
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  }

  function runStep(local: Local, step: InstallStep, env: Record<string, string> = {}) {
    return spawnSync("bash", ["-c", scriptOf(step)], {
      encoding: "utf8",
      env: { HOME: local.home, PATH: `${local.bin}:${dirname(process.execPath)}:/usr/bin:/bin`, ...env },
    });
  }

  function stage(local: Local, lock: unknown, manifest: Record<string, unknown> = {}) {
    writeFileSync(join(local.staged, "package-lock.json"), JSON.stringify(lock));
    writeFileSync(
      join(local.staged, "node_modules", "@mifune", "agro", "package.json"),
      JSON.stringify({ name: "@mifune/agro", version: VERSION, ...manifest }),
    );
  }

  const INTEGRITY = "sha512-y69yeCKIqSd5gEYGvQO5ADPgQBin+anZEkwMI3AxjYNWu5aWH12wUtAC8PInb+HJyMDffUSsJRIuymM6MUIc4A==";
  const lockOf = (integrity: unknown = INTEGRITY, version = VERSION) => ({
    lockfileVersion: 3,
    packages: { "": {}, "node_modules/@mifune/agro": { version, integrity } },
  });
  const setPath = (local: Local) => join(local.home, ".agro", "install-set.json");
  const pendingPath = (local: Local) => join(local.staged, PENDING_RECORD);
  const currentPath = (local: Local) => join(local.home, ".agro", "cli", "current");
  const binPath = (local: Local) => join(local.home, ".local", "bin", "agro");

  it("verify checks the package, stages the pending record, and prints the staged version", () => {
    withHome((local) => {
      stage(local, lockOf());
      const result = runStep(local, "verify");
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toBe(`${VERSION}\n`);
      expect(parseInstallSet(readFileSync(pendingPath(local), "utf8")).ok).toBe(true);
      expect(existsSync(setPath(local))).toBe(false);
    });
  });

  it.each([
    ["an invalid signature", { FAKE_AUDIT_FAIL: "1" }, "invalid registry signature"],
    ["no attestation", { FAKE_NO_ATTESTATION: "1" }, "no verified attestation"],
  ])("verify fails on %s", (_case, env, message) => {
    withHome((local) => {
      stage(local, lockOf());
      const result = runStep(local, "verify", env);
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain(message);
      expect(result.stdout).toBe("");
      expect(existsSync(pendingPath(local))).toBe(false);
    });
  });

  it("link makes current and ~/.local/bin/agro resolve to the staged version", () => {
    withHome((local) => {
      const result = runStep(local, "link");
      expect(result.status, result.stderr).toBe(0);
      expect(readlinkSync(join(local.home, ".agro", "cli", "current"))).toBe(VERSION);
      expect(readlinkSync(join(local.home, ".local", "bin", "agro"))).toBe("../../.agro/cli/current/node_modules/.bin/agro");
      const version = spawnSync(join(local.home, ".local", "bin", "agro"), ["--version"], { encoding: "utf8" });
      expect(version.stdout).toBe(`${VERSION}\n`);
    });
  });

  it("link makes ~/.local/bin/cc-safety-net resolve to the pinned guard of the current version", () => {
    withHome((local) => {
      const result = runStep(local, "link");
      expect(result.status, result.stderr).toBe(0);
      const guard = join(local.home, ".local", "bin", "cc-safety-net");
      expect(readlinkSync(guard)).toBe("../../.agro/cli/current/node_modules/.bin/cc-safety-net");
      expect(spawnSync(guard, ["--version"], { encoding: "utf8" }).stdout).toBe(`${SAFETY_NET_VERSION}\n`);
    });
  });

  it.each<[string, string | null]>([
    ["no staged guard", null],
    ["a staged guard of another version", "2.0.0"],
  ])("verify fails before link on %s and stages no record", (_case, guard) => {
    withHome((local) => {
      stage(local, lockOf());
      const result = runStep(local, "verify");
      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(existsSync(pendingPath(local))).toBe(false);
      expect(existsSync(setPath(local))).toBe(false);
      expect(existsSync(currentPath(local))).toBe(false);
      expect(existsSync(join(local.home, ".local", "bin", "cc-safety-net"))).toBe(false);
    }, guard);
  });

  it("record moves the verified record into a parseable install set with the lock integrity, the provenance predicate, and contract 1", () => {
    withHome((local) => {
      stage(local, lockOf());
      expect(runStep(local, "verify").status).toBe(0);
      const result = runStep(local, "record");
      expect(result.status, result.stderr).toBe(0);
      expect(existsSync(pendingPath(local))).toBe(false);
      expect(parseInstallSet(readFileSync(setPath(local), "utf8"))).toEqual({
        ok: true,
        value: {
          version: VERSION,
          integrity: INTEGRITY,
          provenance: "https://slsa.dev/provenance/v1",
          previous: null,
          baselayerContract: 1,
        },
      });
    });
  });

  it("record takes the contract from agro.baselayerContract of the installed package", () => {
    withHome((local) => {
      stage(local, lockOf(), { agro: { baselayerContract: 2 } });
      expect(runStep(local, "verify").status).toBe(0);
      expect(runStep(local, "record").status).toBe(0);
      const parsed = parseInstallSet(readFileSync(setPath(local), "utf8"));
      expect(parsed.ok && parsed.value.baselayerContract).toBe(2);
    });
  });

  it.each<[string, unknown, Record<string, unknown>, Record<string, string>]>([
    ["no lock integrity", lockOf(null), {}, {}],
    ["a sha1 lock integrity", lockOf("sha1-abc"), {}, {}],
    ["a lock for another version", lockOf(INTEGRITY, "0.40.0"), {}, {}],
    ["no provenance attestation", lockOf(), {}, { FAKE_PREDICATE: "" }],
    ["a malformed contract", lockOf(), { agro: { baselayerContract: "2" } }, {}],
  ])("verify fails before link on %s and stages no record", (_case, lock, manifest, env) => {
    withHome((local) => {
      stage(local, lock, manifest);
      const result = runStep(local, "verify", env);
      expect(result.status).not.toBe(0);
      expect(result.stderr).toMatch(/^install-set: /m);
      expect(result.stdout).toBe("");
      expect(existsSync(pendingPath(local))).toBe(false);
      expect(existsSync(`${pendingPath(local)}.tmp`)).toBe(false);
      expect(existsSync(setPath(local))).toBe(false);
      expect(existsSync(currentPath(local))).toBe(false);
      expect(existsSync(binPath(local))).toBe(false);
    });
  });

  it("record fails and writes no install set when verify staged no record", () => {
    withHome((local) => {
      stage(local, lockOf());
      const result = runStep(local, "record");
      expect(result.status).not.toBe(0);
      expect(existsSync(setPath(local))).toBe(false);
    });
  });
});

describe("docker provider failure environments", () => {
  it("passes no host key so a fresh known_hosts learns the container id alias", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, { [key(...createdArgv(name, "n4", ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`) }),
    );
    const result = await provider.create({ name }, silent);
    expect(result.ok && result.value.hostKeyAlias).toBe(ID);
    expect(calls.every((c) => c.cmd === "docker")).toBe(true);
    const passed = calls.flatMap((c) => c.args.filter((a) => a !== START_SCRIPT_UNDER_TEST));
    expect(passed.some((a) => a.includes("known_hosts") || a.includes("ssh_host_"))).toBe(false);
  });

  it("refuses when the brain container has no networks", async () => {
    const { provider, calls } = setup(createScript("alpha", { [NETS]: composeFacts("") }), { inContainer: () => true });
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
  });

  it.each([undefined, "  \n"])("refuses to create with the brain public key %j and runs no docker command", async (publicKey) => {
    const { provider, calls } = setup(createScript("alpha"), { publicKey: () => publicKey });
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("~/.ssh/id_ed25519.pub");
    expect(calls).toEqual([]);
  });
});

describe("docker provider lifecycle verbs", () => {
  const SOURCE = inspectLine({ name: "alpha", spec: "n4", state: "exited" });

  it("pause stops the hand container", async () => {
    const { provider, calls } = setup({ [inspect("alpha")]: SOURCE, [key("stop", ID)]: ok() });
    expect(await provider.pause("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`stop ${ID}`]);
  });

  it("treats a full container name as a hand name, not as the container", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: noSuch("agro-hand-alpha"),
      [inspect("alpha")]: SOURCE,
      [key("stop", ID)]: ok(),
    });
    expect(await provider.pause("agro-hand-alpha")).toEqual({ ok: false, error: "no docker hand named agro-hand-alpha" });
    expect(calls.filter((c) => c.args[0] === "container").map((c) => c.args.at(-1))).toEqual([
      "agro-hand-alpha",
      "agro-hand-agro-hand-alpha",
    ]);
    expect(mutations(calls)).toEqual([]);
  });

  it("destroy removes the container and the labeled hand volume only", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: SOURCE,
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [key("volume", "rm", "alpha_workspace")]: ok(),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([
      `rm -f ${ID}`,
      "volume rm alpha_workspace",
    ]);
  });

  it.each([
    ["no label", "\t\n"],
    ["the label of another node", "1\tother\n"],
    ["a name label without the hand label", "\talpha\n"],
  ])("destroy keeps a mounted volume with %s", async (_, labels) => {
    const { provider, calls } = setup({
      [inspect("alpha")]: SOURCE,
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels("alpha")]: ok(labels),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`]);
  });

  it.each([
    ["the legacy volume", "agro-hand-alpha", "alpha_workspace"],
    ["the current volume", "alpha_workspace", "agro-hand-alpha"],
  ])("destroy removes only %s when the node mounts it and both labeled forms exist", async (_, mounted, other) => {
    const { provider, calls } = setup({
      [inspect("alpha")]: SOURCE,
      [mounts(ID)]: homeMounts(mounted),
      [key("rm", "-f", ID)]: ok(),
      [labelsOf(mounted)]: ok("1\talpha\n"),
      [labelsOf(other)]: ok("1\talpha\n"),
      [key("volume", "rm", mounted)]: ok(),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`, `volume rm ${mounted}`]);
  });

  it.each([
    ["removes the volume that create made", "agro-hand-alpha", "1\talpha\n", ["volume rm agro-hand-alpha"]],
    ["keeps a volume whose labels do not name the hand", "agro-sbx-old_workspace", "\t\n", []],
  ])("destroy of a hand from CLI 0.57.0 with an empty agro.hand.volume field %s", async (_, volume, labels, removals) => {
    const { provider, calls } = setup({
      [inspect("alpha")]: noSuch("alpha"),
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", volume: "" }),
      [mounts(ID)]: homeMounts(volume),
      [key("rm", "-f", ID)]: ok(),
      [labelsOf(volume)]: ok(labels),
      [key("volume", "rm", volume)]: ok(),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`, ...removals]);
  });

  it("destroy of a hand without a home volume mount removes no volume", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: SOURCE,
      [mounts(ID)]: ok("[]\n"),
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`]);
  });

  it("destroy changes nothing when it cannot read the volume labels", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: SOURCE,
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels("alpha")]: { status: 1, stderr: "Error response from daemon: timeout\n" },
    });
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error: "docker volume inspect failed with status 1: Error response from daemon: timeout",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("destroy reads the mounts of the hand container before it removes anything", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: SOURCE,
      [mounts(ID)]: homeMounts("alpha_workspace"),
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [key("volume", "rm", "alpha_workspace")]: ok(),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    const order = calls.map((c) => c.args.join(" "));
    expect(order).toContain(mounts(ID).slice("docker ".length));
    expect(order.indexOf(mounts(ID).slice("docker ".length))).toBeLessThan(order.indexOf(`rm -f ${ID}`));
    expect(mutations(calls)).toEqual([`rm -f ${ID}`, "volume rm alpha_workspace"]);
  });

  it.each([
    ["the hand volume", "alpha_workspace"],
    ["a moved home volume", "agro-sbx-old_workspace"],
  ])("destroy refuses a node with the Docker socket mount and names %s and agro node destroy", async (_, volume) => {
    const { provider, calls } = setup({
      [inspect("alpha")]: SOURCE,
      [mounts(ID)]: ok(`${JSON.stringify([homeMount(volume), SOCKET_MOUNT])}\n`),
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [key("volume", "rm", "alpha_workspace")]: ok(),
    });
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error: `refusing to destroy alpha: it mounts the Docker socket, so it is a brain, and its home volume ${volume} holds the operator history; run agro node destroy alpha --provider docker on the host to remove the brain and its volume`,
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("destroy fails closed when it cannot read the mounts", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: SOURCE,
      [mounts(ID)]: ok("not json\n"),
      [key("rm", "-f", ID)]: ok(),
    });
    const result = await provider.destroy("alpha");
    expect(result.ok).toBe(false);
    expect(mutations(calls)).toEqual([]);
  });

  it("brain finds a hand with the Docker socket mount and its home volume", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: SOURCE,
      [mounts(ID)]: ok(`${JSON.stringify([SOCKET_MOUNT, homeMount("agro-sbx-old_workspace")])}\n`),
    });
    expect(await provider.brain("alpha")).toEqual({
      ok: true,
      value: { name: "alpha", id: ID, container: "alpha", volume: "agro-sbx-old_workspace" },
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("brain refuses a brain without a home volume mount and names no volume", async () => {
    const { provider } = setup({
      [inspect("alpha")]: SOURCE,
      [mounts(ID)]: ok(`${JSON.stringify([SOCKET_MOUNT])}\n`),
    });
    const refused = {
      ok: false,
      error: "brain alpha mounts no volume at /home/sandbox; inspect it, then remove the container on the host with docker rm -f alpha",
    };
    expect(await provider.brain("alpha")).toEqual(refused);
    expect(await provider.destroyTarget("alpha")).toEqual(refused);
    expect(await provider.destroy("alpha")).toEqual(refused);
  });

  it.each([
    ["a hand without the socket mount", { [inspect("alpha")]: SOURCE, [mounts(ID)]: homeMounts("alpha_workspace") }],
    ["no container", { [inspect("alpha")]: noSuch("alpha") }],
  ])("brain returns nothing for %s", async (_, script) => {
    const { provider, calls } = setup(script);
    expect(await provider.brain("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([]);
  });

  it("destroyBrain removes the brain container and its home volume", async () => {
    const { provider, calls } = setup({
      [key("rm", "-f", ID)]: ok(),
      [key("volume", "rm", "agro-sbx-old_workspace")]: ok(),
    });
    const brain = { name: "alpha", id: ID, container: "alpha", volume: "agro-sbx-old_workspace" };
    expect(await provider.destroyBrain(brain)).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`, "volume rm agro-sbx-old_workspace"]);
  });

  it("destroyBrain keeps the volume when the container removal fails", async () => {
    const { provider, calls } = setup({
      [key("rm", "-f", ID)]: { status: 1, stderr: "permission denied\n" },
      [key("volume", "rm", "alpha_workspace")]: ok(),
    });
    const brain = { name: "alpha", id: ID, container: "alpha", volume: "alpha_workspace" };
    expect(await provider.destroyBrain(brain)).toEqual({ ok: false, error: "docker rm failed with status 1: permission denied" });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`]);
  });

  it("destroy removes the fork image of a forked hand and ignores a missing image", async () => {
    const { provider, calls } = setup({
      [inspect("copy")]: inspectLine({ name: "copy", image: "agro-hand-copy:fork-c0ffee" }),
      [mounts(ID)]: homeMounts("copy_workspace"),
      [key("rm", "-f", ID)]: ok(),
      [key("image", "rm", "agro-hand-copy:fork-c0ffee")]: { status: 1, stderr: "Error: No such image: agro-hand-copy:fork-c0ffee\n" },
      [volumeLabels("copy")]: ok("1\tcopy\n"),
      [key("volume", "rm", "copy_workspace")]: ok(),
    });
    expect(await provider.destroy("copy")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toContain("image rm agro-hand-copy:fork-c0ffee");
  });

  const sourceN8 = (extra: Script = {}) =>
    forkScript({ [IDS]: ok(`${ID}\n`), [mems(ID)]: ok(`${8 * GIB}\n`), [limits(ID)]: measured(4, 8), ...extra }, { spec: "n8" });

  it("fork commits, copies the volume, and runs the copy with the source caps", async () => {
    const { provider, calls } = setup(sourceN8());
    const result = await provider.fork("alpha", { name: "copy" }, silent);
    expect(mutations(calls)).toEqual([
      `commit ${ID} ${FORK_IMAGE}`,
      volumeCreate("copy").slice(7),
      "run --rm --network none --label agro.hand= --label agro.hand.name= --label agro.hand.spec= --label agro.hand.owner= --user root --memory 1g --memory-swap 1g --cpus 1 --pids-limit 256 -v alpha_workspace:/from:ro -v copy_workspace:/to --entrypoint sh agro-hand-copy:fork-c0ffee -c cp -a /from/. /to/",
      runArgv("copy", "n8", ["-p", "127.0.0.1::22"], FORK_IMAGE).join(" "),
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.job).toBeNull();
    expect(result.value.hand).toMatchObject({ id: ID2, name: "copy", spec: "n8", sshPort: 49300, hostKeyAlias: ID2 });
    expect(calls.filter((c) => c.args[0] === "exec").map((c) => ["docker", ...c.args].join(" "))).toEqual([probe("copy"), seed("copy")]);
  });

  it("fork sets the hostname of the new hand to its container name and not on the copy container", async () => {
    const { provider, calls } = setup(sourceN8());
    expect((await provider.fork("alpha", { name: "copy" }, silent)).ok).toBe(true);
    expect(handHostname(calls)).toBe("copy");
    expect(dockerRuns(calls).find((argv) => argv[1] === "--rm")).not.toContain("--hostname");
  });

  it("fork refuses when admission fails and commits nothing", async () => {
    const { provider, calls } = setup(sourceN8({ [mems(ID)]: ok(`${12 * GIB}\n`) }));
    const result = await provider.fork("alpha", { name: "copy" }, silent);
    expect(result).toEqual({
      ok: false,
      error: "refusing n8: hand memory caps would total 21.0 GiB, above the 75% limit of 17.6 GiB of host memory",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("fork without size flags gives the fork the measured limits of the source", async () => {
    const argv = withLimits(runArgv("copy", "n8", ["-p", "127.0.0.1::22"], FORK_IMAGE), "3", "6g");
    const { provider, calls } = setup(sourceN8({ [limits(ID)]: measured(3, 6), [key(...argv)]: ok(`${ID2}\n`) }));
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toMatchObject({ ok: true, value: { hand: { size: "3c/6g" } } });
    expect(dockerRuns(calls).at(-1)).toEqual(argv);
    expect(limitsOf(argv)).toEqual(["--memory", "6g", "--memory-swap", "6g", "--cpus", "3"]);
    expect(argv).toContain("agro.hand.spec=n8");
  });

  it("fork --spec n8 gives the fork the n8 table values and reads no source limits", async () => {
    const argv = runArgv("copy", "n8", ["-p", "127.0.0.1::22"], FORK_IMAGE);
    const { provider, calls } = setup(forkScript({ [limits(ID)]: measured(1, 2), [key(...argv)]: ok(`${ID2}\n`) }));
    expect(await provider.fork("alpha", { name: "copy", spec: "n8" }, silent)).toMatchObject({ ok: true, value: { hand: { size: "n8" } } });
    expect(dockerRuns(calls).at(-1)).toEqual(argv);
    expect(limitsOf(argv)).toEqual(["--memory", "8g", "--memory-swap", "8g", "--cpus", "4"]);
    expect(calls.some((c) => c.args.join(" ") === limits(ID).slice(7))).toBe(false);
  });

  it.each([
    [{ cpus: "3" }, "3", "8g"],
    [{ memory: "6g" }, "4", "6g"],
  ])("fork %j without --spec takes the flag and fills the other limit from the source", async (flags, cpus, memory) => {
    const argv = withLimits(runArgv("copy", "n8", ["-p", "127.0.0.1::22"], FORK_IMAGE), cpus, memory);
    const { provider, calls } = setup(sourceN8({ [key(...argv)]: ok(`${ID2}\n`) }));
    expect((await provider.fork("alpha", { name: "copy", ...flags }, silent)).ok).toBe(true);
    expect(dockerRuns(calls).at(-1)).toEqual(argv);
  });

  it("refuses fork when the source limits cannot be read, names the container, and commits nothing", async () => {
    const { provider, calls } = setup(sourceN8({ [limits(ID)]: ok("0 0\n") }));
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: 'could not read the CPU and memory limits of alpha: docker container inspect returned "0 0"',
    });
    expect(dockerRuns(calls)).toEqual([]);
    expect(mutations(calls)).toEqual([]);
  });

  it("fork --cpus 2 --memory 4g gives the fork those limits and keeps the source spec label", async () => {
    const argv = withLimits(runArgv("copy", "n8", ["-p", "127.0.0.1::22"], FORK_IMAGE), "2", "4g");
    const { provider, calls } = setup(sourceN8({ [key(...argv)]: ok(`${ID2}\n`) }));
    expect((await provider.fork("alpha", { name: "copy", cpus: "2", memory: "4g" }, silent)).ok).toBe(true);
    expect(dockerRuns(calls).at(-1)).toEqual(argv);
    expect(argv).toContain("agro.hand.spec=n8");
  });

  it("counts the measured source memory, not the label table memory, in fork admission", async () => {
    const { provider, calls } = setup(sourceN8({ [mems(ID)]: ok(`${11 * GIB}\n`), [limits(ID)]: measured(4, 6) }));
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "refusing n8: hand memory caps would total 18.0 GiB, above the 75% limit of 17.6 GiB of host memory",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("counts the 1 GiB copy container in fork admission", async () => {
    const { provider, calls } = setup(sourceN8({ [mems(ID)]: ok(`${9 * GIB}\n`) }));
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "refusing n8: hand memory caps would total 18.0 GiB, above the 75% limit of 17.6 GiB of host memory",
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
      "volume rm copy_workspace",
    ]);
  });
});

const OPERATIONS = [
  { verb: "create", profile: "base" },
  { verb: "create", profile: "hand" },
  { verb: "create", profile: "brain" },
  { verb: "fork", profile: "base" },
  { verb: "fork", profile: "hand" },
] as const;
const ADMISSION_OUTCOMES = ["admitted", "refused before launch", "removed after launch"] as const;

interface AdmissionCase {
  operation: (typeof OPERATIONS)[number];
  hostBytes: bigint;
  memoryMiB: bigint;
  capsBeforeLaunch: bigint[];
  capsAfterLaunch: bigint[];
  vanishedAt: number | null;
}

const MIB_BYTES = 1024n ** 2n;
const GIB_BYTES = 1024n ** 3n;
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);
const MAX_MEMORY_MIB = MAX_SAFE;
const MAX_HOST_BYTES = MAX_SAFE / 3n;
const MILLION = 1_000_000n;

const sum = (values: bigint[]) => values.reduce((total, value) => total + value, 0n);
const fitsHost = (total: bigint, hostBytes: bigint) => 4n * total <= 3n * hostBytes;
const isNearLimit = (total: bigint, hostBytes: bigint) => {
  const quarterBytesOver = 4n * total - 3n * hostBytes;
  return quarterBytesOver >= -8n && quarterBytesOver <= 8n;
};
const copyBytes = (verb: "create" | "fork") => (verb === "fork" ? GIB_BYTES : 0n);

function capsTotalling(total: bigint, millionths: bigint[]): bigint[] {
  const caps = millionths.map((share) => (total * share) / (MILLION * BigInt(millionths.length)));
  return [...caps, total - sum(caps)];
}

const memoryUpTo = (maxMiB: bigint) =>
  fc.oneof(
    fc.bigInt(512n, 65_536n),
    fc.bigInt(512n, maxMiB),
    fc.bigInt(1n, maxMiB / 1024n).map((gib) => gib * 1024n),
  );
const millionthsUpTo = (maxLength: number) => fc.array(fc.bigInt(0n, MILLION), { maxLength });
const bytesOverLimit = fc.bigInt(-1n, 2n);
const anyOperationAndHost = {
  operation: fc.constantFrom(...OPERATIONS),
  hostBytes: fc.oneof(fc.bigInt(1n, MAX_HOST_BYTES), fc.bigInt(1n, 256n * GIB_BYTES)),
  vanishedAt: fc.option(fc.nat(8), { freq: 2 }),
};

const nearLimitCase: fc.Arbitrary<AdmissionCase> = fc
  .record({
    ...anyOperationAndHost,
    memoryMiB: memoryUpTo(MAX_HOST_BYTES / MIB_BYTES),
    millionths: millionthsUpTo(7),
    overBeforeLaunch: bytesOverLimit,
    overAfterLaunch: bytesOverLimit,
  })
  .map(({ millionths, overBeforeLaunch, overAfterLaunch, ...scenario }) => {
    const requested = scenario.memoryMiB * MIB_BYTES;
    const roomForOthers = (3n * scenario.hostBytes) / 4n - requested;
    const roomBeforeLaunch = roomForOthers - copyBytes(scenario.operation.verb);
    return {
      ...scenario,
      capsBeforeLaunch: capsTotalling(roomBeforeLaunch + overBeforeLaunch, millionths),
      capsAfterLaunch: [requested, ...capsTotalling(roomForOthers + overAfterLaunch, millionths)],
    };
  })
  .filter(({ capsBeforeLaunch, capsAfterLaunch }) => [...capsBeforeLaunch, ...capsAfterLaunch].every((cap) => cap >= 0n));

const anyCase: fc.Arbitrary<AdmissionCase> = fc
  .record({ ...anyOperationAndHost, memoryMiB: memoryUpTo(MAX_MEMORY_MIB), millionths: millionthsUpTo(8) })
  .map(({ millionths, ...scenario }) => {
    const capsBeforeLaunch = millionths.map((share) => (scenario.hostBytes * share) / MILLION);
    return { ...scenario, capsBeforeLaunch, capsAfterLaunch: [scenario.memoryMiB * MIB_BYTES, ...capsBeforeLaunch] };
  });

const admissionCase = fc.oneof({ weight: 3, arbitrary: nearLimitCase }, { weight: 1, arbitrary: anyCase });

function capListing(caps: bigint[], vanishedAt: number | null, idPrefix: string) {
  const replies = caps.map((cap) => ok(`${cap}\n`));
  if (vanishedAt !== null) replies.splice(vanishedAt, 0, noObject("vanished"));
  return replies.map((reply, index) => ({ id: `${idPrefix}${index}`.padEnd(64, "a"), reply }));
}

async function admissionOutcome(scenario: AdmissionCase): Promise<string> {
  const { verb, profile } = scenario.operation;
  const creates = verb === "create";
  const [name, image, id] = creates ? ["alpha", IMAGE, ID] : ["copy", FORK_IMAGE, ID2];
  const memory = scenario.memoryMiB % 1024n === 0n ? `${scenario.memoryMiB / 1024n}g` : `${scenario.memoryMiB}m`;
  const argv = withLimits((creates ? createdArgv : runArgv)(name, "n4", ["-p", "127.0.0.1::22"], image, profile), "2", memory);
  const listings = [
    capListing(scenario.capsBeforeLaunch, scenario.vanishedAt, "e"),
    capListing(scenario.capsAfterLaunch, scenario.vanishedAt, "f"),
  ];
  const script: Script = {
    ...CLEANUP_OK,
    [inspect("alpha")]: inspectLine({ name: "alpha", state: "exited", profile }),
    [INFO]: ok(`${scenario.hostBytes} 32\n`),
    [IDS]: listings.map((listing) => ok(listing.map((container) => container.id).join("\n"))),
    ...Object.fromEntries(listings.flat().map((container) => [mems(container.id), container.reply])),
    [key(...argv)]: ok(`${id}\n`),
  };
  const { provider, calls } = setup(creates ? createScript(name, script) : forkScript(script));
  const result = creates
    ? await provider.create({ name, memory, dockerProfile: profile }, silent)
    : await provider.fork("alpha", { name, memory }, silent);
  if (result.ok) return "admitted";
  if (!result.error.startsWith("refusing n4: hand memory caps would total")) return result.error;
  if (mutations(calls).length === 0) return "refused before launch";
  return mutations(calls).includes(`rm -f ${id}`) ? "removed after launch" : "left after refusal";
}

describe("docker provider admission", () => {
  it("removes a new hand when the post-run admission sum exceeds the limit", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      brainCreateScript(name, {
        [IDS]: [ok(""), ok(`${ID}\n${ID2}\n`)],
        [mems(ID)]: ok(`${8 * GIB}\n`),
        [mems(ID2)]: ok(`${12 * GIB}\n`),
        [containerRun(name)]: ok(`${ID}\n`),
        [key("rm", "-f", ID)]: ok(),
        [key("volume", "rm", "alpha_workspace")]: ok(),
      }),
      inBrain,
    );
    expect(await provider.create({ name, spec: "n4" }, silent)).toEqual({
      ok: false,
      error: "refusing n4: hand memory caps would total 20.0 GiB, above the 75% limit of 17.6 GiB of host memory",
    });
    expect(calls.some((c) => c.args[0] === "exec")).toBe(false);
    expect(calls.slice(-2).map((c) => c.args.join(" "))).toEqual([`rm -f ${ID}`, "volume rm alpha_workspace"]);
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
    expect(calls.slice(-3).map((c) => c.args.join(" "))).toEqual([`rm -f ${ID2}`, `image rm ${FORK_IMAGE}`, "volume rm copy_workspace"]);
  });

  it("admits a hand when another listed hand disappears during the sum", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [IDS]: ok(`${ID}\n${ID2}\n`),
        [mems(ID)]: ok(`${8 * GIB}\n`),
        [mems(ID2)]: noObject(ID2),
        [hostRun(name)]: ok(`${ID}\n`),
      }),
    );
    expect((await provider.create({ name }, silent)).ok).toBe(true);
    expect(nodeRuns(calls)).toHaveLength(1);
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

  it("admits a create whose total is exactly 75% of host memory", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [INFO]: ok(`${24 * GIB} 32\n`),
        [IDS]: ok(`${ID2}\n`),
        [mems(ID2)]: ok(`${10 * GIB}\n`),
        [hostRun(name, "n8")]: ok(`${ID}\n`),
      }),
    );
    expect((await provider.create({ name, spec: "n8" }, silent)).ok).toBe(true);
    expect(nodeRuns(calls)).toHaveLength(1);
  });

  it("agrees with an exact integer oracle for create and fork", async () => {
    const seen: string[] = [];
    const planningNearLimit: boolean[] = [];
    const recheckNearLimit: boolean[] = [];
    await fc.assert(
      fc.asyncProperty(admissionCase, async (scenario) => {
        const { operation, hostBytes, memoryMiB, capsBeforeLaunch, capsAfterLaunch } = scenario;
        const totalBeforeLaunch = sum(capsBeforeLaunch) + memoryMiB * MIB_BYTES + copyBytes(operation.verb);
        const totalAfterLaunch = sum(capsAfterLaunch);
        const launches = fitsHost(totalBeforeLaunch, hostBytes);
        const outcomeAfterLaunch = fitsHost(totalAfterLaunch, hostBytes) ? "admitted" : "removed after launch";
        const expected = launches ? outcomeAfterLaunch : "refused before launch";
        planningNearLimit.push(isNearLimit(totalBeforeLaunch, hostBytes));
        if (launches) recheckNearLimit.push(isNearLimit(totalAfterLaunch, hostBytes));
        seen.push(`${operation.verb} ${expected}`);
        expect(await admissionOutcome(scenario)).toBe(expected);
      }),
      { seed: 20261225, numRuns: 2000 },
    );
    for (const nearLimit of [planningNearLimit, recheckNearLimit]) {
      expect(nearLimit.filter(Boolean).length).toBeGreaterThanOrEqual(nearLimit.length / 2);
    }
    for (const label of ["create", "fork"].flatMap((verb) => ADMISSION_OUTCOMES.map((outcome) => `${verb} ${outcome}`))) {
      expect(seen.filter((entry) => entry === label).length, label).toBeGreaterThan(100);
    }
  }, 30_000);
});

describe("docker provider owner nonce", () => {
  it.each<[string, string, string]>([
    ["alpha_workspace", "1\talpha\n", ""],
    ["agro-hand-alpha", "1\talpha\n", ""],
    ["alpha_workspace", "\t\n", " and is not a hand volume"],
    ["agro-hand-alpha", "1\tother\n", " and is not a hand volume"],
  ])("create and fork refuse a name whose volume %s exists with the labels %j", async (volume, labels, kind) => {
    const created = setup(createScript("alpha", { [labelsOf(volume)]: ok(labels) }));
    expect(await created.provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: `a volume named ${volume} already exists${kind}; ${volumeRemedy(volume, "alpha")}`,
    });
    expect(mutations(created.calls)).toEqual([]);
    const copy = volume.replace("alpha", "copy");
    const forked = setup(forkScript({ [labelsOf(copy)]: ok(labels.replace("alpha", "copy")) }));
    expect(await forked.provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: `a volume named ${copy} already exists${kind}; ${volumeRemedy(copy, "copy")}`,
    });
    expect(mutations(forked.calls)).toEqual([]);
  });

  it("names another node name in the remedy when both volume forms exist", async () => {
    const { provider, calls } = setup(
      createScript("alpha", { [volumeLabels("alpha")]: ok("1\talpha\n"), [labelsOf("agro-hand-alpha")]: ok("1\talpha\n") }),
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: `a volume named alpha_workspace already exists; ${volumeRemedy("alpha_workspace")}`,
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("refuses to create a node when it cannot read a volume", async () => {
    const { provider, calls } = setup(createScript("alpha", { [volumeLabels("alpha")]: { status: 1, stderr: "daemon: timeout\n" } }));
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "docker volume inspect failed with status 1: daemon: timeout",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("does not remove a volume this call did not create", async () => {
    const { provider, calls } = setup(forkScript({ [volumeCreate("copy")]: { status: 1, stderr: "volume create raced\n" } }));
    expect((await provider.fork("alpha", { name: "copy" }, silent)).ok).toBe(false);
    expect(calls.some((c) => c.args.join(" ") === "volume rm copy_workspace")).toBe(false);
    expect(calls.filter((c) => c.args[0] === "image").map((c) => c.args.join(" "))).toEqual([`image rm ${FORK_IMAGE}`]);
  });

  it("a losing create leaves the winner's volume when the owner label names another call", async () => {
    const { provider, calls } = setup(brainCreateScript("alpha", { [owner("alpha")]: ok("beef01\n") }), inBrain);
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "a volume named alpha_workspace already exists",
    });
    expect(calls.some((c) => c.args[0] === "rm")).toBe(false);
    expect(calls.some((c) => c.args.join(" ") === "volume rm alpha_workspace")).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("a losing fork removes only its own unique image and leaves the winner's volume", async () => {
    const { provider, calls } = setup(forkScript({ [owner("copy")]: ok("beef01\n"), [key("image", "rm", FORK_IMAGE)]: ok() }));
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "a volume named copy_workspace already exists",
    });
    expect(calls.some((c) => c.args[0] === "rm")).toBe(false);
    expect(calls.some((c) => c.args.join(" ") === "volume rm copy_workspace")).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
    expect(calls.filter((c) => c.args[0] === "image" && c.args[1] === "rm").map((c) => c.args[2])).toEqual([FORK_IMAGE]);
    expect(calls.some((c) => c.args.includes("agro-hand-copy:fork-beef01"))).toBe(false);
  });

  it("removes a container that docker run left behind with this call's owner label", async () => {
    const { provider, calls } = setup(
      brainCreateScript("alpha", {
        [containerRun("alpha")]: { status: 125, stderr: "docker: Error response from daemon: failed to start\n" },
        [containerOwner("alpha")]: ok("c0ffee\n"),
        [key("rm", "-f", "alpha")]: ok(),
        [key("volume", "rm", "alpha_workspace")]: ok(),
      }),
      inBrain,
    );
    expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(false);
    expect(calls.slice(-2).map((c) => c.args.join(" "))).toEqual(["rm -f alpha", "volume rm alpha_workspace"]);
  });

  it("removes the container it created when docker run prints more than an id", async () => {
    const { provider, calls } = setup(
      brainCreateScript("alpha", {
        [containerRun("alpha")]: ok(`WARNING: memory limited\n${ID}\n`),
        [containerOwner("alpha")]: ok("c0ffee\n"),
        [key("rm", "-f", "alpha")]: ok(),
        [key("volume", "rm", "alpha_workspace")]: ok(),
      }),
      inBrain,
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "docker run returned no container id for alpha",
    });
    expect(calls.slice(-2).map((c) => c.args.join(" "))).toEqual(["rm -f alpha", "volume rm alpha_workspace"]);
  });

  it("reports an unverifiable volume owner and keeps the volume", async () => {
    const { provider, calls } = setup(
      brainCreateScript("alpha", { [owner("alpha")]: { status: 1, stderr: "Error response from daemon: timeout\n" } }),
      inBrain,
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: `could not verify the owner of volume alpha_workspace: docker volume inspect failed with status 1: Error response from daemon: timeout; the volume stays; ${volumeRemedy("alpha_workspace", "alpha")}`,
    });
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "rm")).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("names cleanup failures and the destroy remedy", async () => {
    const { provider } = setup(
      brainCreateScript("alpha", {
        [containerRun("alpha")]: ok(`${ID}\n`),
        [seed("alpha")]: { status: 1, stdout: "", stderr: "sh: denied\n" },
        [key("rm", "-f", ID)]: { status: 1, stderr: "permission denied\n" },
        [key("volume", "rm", "alpha_workspace")]: noVolume("alpha_workspace"),
      }),
      inBrain,
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error:
        "zshrc seed on hand alpha failed: docker exec failed with status 1: sh: denied; cleanup failed: docker rm failed with status 1: permission denied; run agro node destroy alpha --provider docker",
    });
  });

  it("treats a lowercase no such volume on cleanup volume rm as removed", async () => {
    const { provider } = setup(
      brainCreateScript("alpha", {
        [containerRun("alpha")]: ok(`${ID}\n`),
        [seed("alpha")]: { status: 1, stdout: "", stderr: "sh: denied\n" },
        [key("rm", "-f", ID)]: ok(),
        [key("volume", "rm", "alpha_workspace")]: noVolume("alpha_workspace"),
      }),
      inBrain,
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "zshrc seed on hand alpha failed: docker exec failed with status 1: sh: denied",
    });
  });

  it("names docker volume rm and then agro node destroy when a fork image and the volume stay", async () => {
    const { provider, calls } = setup(
      forkScript({
        ...CLEANUP_OK,
        [key(...COPY_ARGV)]: { status: 1, stderr: "cp: no space\n" },
        [key("image", "rm", FORK_IMAGE)]: { status: 1, stderr: "conflict\n" },
      }),
    );
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error:
        "docker run failed with status 1: cp: no space; cleanup failed: docker image rm failed with status 1: conflict; run docker volume rm copy_workspace, then agro node destroy copy --provider docker",
    });
    expect(calls.some((c) => c.args.join(" ") === "volume rm copy_workspace")).toBe(false);
  });

  it("names only docker volume rm when cleanup of a fork removes the image but not the volume", async () => {
    const { provider } = setup(
      forkScript({
        ...CLEANUP_OK,
        [key(...COPY_ARGV)]: { status: 1, stderr: "cp: no space\n" },
        [key("volume", "rm", "copy_workspace")]: { status: 1, stderr: "volume is in use\n" },
      }),
    );
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error:
        "docker run failed with status 1: cp: no space; cleanup failed: docker volume rm failed with status 1: volume is in use; run docker volume rm copy_workspace",
    });
  });

  it("names only docker image rm when a losing fork leaves its image, so the remedy never reaches the winner", async () => {
    const { provider } = setup(
      forkScript({ [owner("copy")]: ok("beef01\n"), [key("image", "rm", FORK_IMAGE)]: { status: 1, stderr: "conflict\n" } }),
    );
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error:
        "a volume named copy_workspace already exists; cleanup failed: docker image rm failed with status 1: conflict; run docker image rm agro-hand-copy:fork-c0ffee",
    });
  });

  it("names docker volume rm when cleanup removes the container but not the volume", async () => {
    const { provider } = setup(
      brainCreateScript("alpha", {
        [containerRun("alpha")]: ok(`${ID}\n`),
        [seed("alpha")]: { status: 1, stdout: "", stderr: "sh: denied\n" },
        [key("rm", "-f", ID)]: ok(),
        [key("volume", "rm", "alpha_workspace")]: { status: 1, stderr: "volume is in use\n" },
      }),
      inBrain,
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error:
        "zshrc seed on hand alpha failed: docker exec failed with status 1: sh: denied; cleanup failed: docker volume rm failed with status 1: volume is in use; run docker volume rm alpha_workspace",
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
    const { provider, calls } = setup(createScript(name, { [hostRun(name)]: ok(`${ID}\n`) }));
    expect((await provider.create({ name }, silent)).ok).toBe(true);
    const execs = calls.filter((c) => c.args[0] === "exec").map((c) => ["docker", ...c.args].join(" "));
    expect(execs).toEqual([probe(name), seed(name), ...installs(name)]);
  });

  it("removes the container and volume when sshd never listens in create", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      brainCreateScript(name, {
        [containerRun(name)]: ok(`${ID}\n`),
        [probe(name)]: { status: 1, stdout: "", stderr: "" },
        [key("rm", "-f", ID)]: ok(),
        [key("volume", "rm", "alpha_workspace")]: ok(),
      }),
      inBrain,
    );
    expect(await provider.create({ name }, silent)).toEqual({
      ok: false,
      error: "sshd did not start in hand alpha within 30 s",
    });
    expect(calls.some((c) => c.args.join(" ") === install(name).slice(7))).toBe(false);
    expect(calls.slice(-2).map((c) => c.args.join(" "))).toEqual([`rm -f ${ID}`, "volume rm alpha_workspace"]);
  });

  it("names the probe failure detail when create cannot reach sshd", async () => {
    const { provider } = setup(
      brainCreateScript("alpha", {
        ...CLEANUP_OK,
        [containerRun("alpha")]: ok(`${ID}\n`),
        [probe("alpha")]: { status: 126, stdout: "", stderr: "Error: container is not running\n" },
      }),
      inBrain,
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
      "volume rm copy_workspace",
    ]);
  });

  const order = (calls: Call[]) =>
    calls.filter((c) => ["start", "unpause", "exec"].includes(c.args[0])).map((c) => ["docker", ...c.args].join(" "));

  it("resume starts an exited hand and then waits for sshd", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha", state: "exited" }),
      [key("start", ID)]: ok(),
      [probeId]: ok(),
    });
    expect(await provider.resume("alpha")).toEqual({ ok: true, value: undefined });
    expect(order(calls)).toEqual([key("start", ID), probeId]);
  });

  it("resume unpauses a paused hand and then waits for sshd", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha", state: "paused" }),
      [key("unpause", ID)]: ok(),
      [probeId]: ok(),
    });
    expect(await provider.resume("alpha")).toEqual({ ok: true, value: undefined });
    expect(order(calls)).toEqual([key("unpause", ID), probeId]);
  });

  it("reports sshd that never listens after resume and leaves the hand running", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha", state: "exited" }),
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
      [inspect("alpha")]: inspectLine({ name: "alpha", state: "paused" }),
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

describe("docker provider shell theme and name", () => {
  function seedAt(path: string, content: string) {
    const script = ZSHRC_SEED_SCRIPT.replaceAll("/home/sandbox/.zshrc", path);
    execFileSync("sh", ["-c", script], { env: { PATH: process.env.PATH, AGRO_ZSHRC: content } });
  }

  function inTemp(body: (path: string) => void) {
    const dir = mkdtempSync(join(tmpdir(), "agro-zshrc-seed-"));
    try {
      body(join(dir, ".zshrc"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it("seeds the agro zshrc as sandbox in create before the agro install", async () => {
    const name = "alpha";
    const { provider, calls } = setup(createScript(name, { [hostRun(name)]: ok(`${ID}\n`) }));
    expect((await provider.create({ name }, silent)).ok).toBe(true);
    const execs = calls.filter((c) => c.args[0] === "exec").map((c) => c.args);
    expect(execs[1]).toEqual(["exec", "--user", "sandbox", "-e", `AGRO_ZSHRC=${agroZshrc}`, "alpha", "sh", "-c", SEED_SCRIPT]);
    expect(agroZshrc).toContain("$SANDBOX_NAME");
  });

  it("removes a new hand when the seed fails", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      brainCreateScript(name, {
        ...CLEANUP_OK,
        [containerRun(name)]: ok(`${ID}\n`),
        [seed(name)]: { status: 1, stdout: "", stderr: "sh: permission denied\n" },
      }),
      inBrain,
    );
    expect(await provider.create({ name }, silent)).toEqual({
      ok: false,
      error: "zshrc seed on hand alpha failed: docker exec failed with status 1: sh: permission denied",
    });
    expect(calls.some((c) => c.args.join(" ") === install(name).slice(7))).toBe(false);
    expect(calls.slice(-2).map((c) => c.args.join(" "))).toEqual([`rm -f ${ID}`, "volume rm alpha_workspace"]);
  });

  it("writes the zshrc when the file is missing or empty", () => {
    inTemp((path) => {
      seedAt(path, agroZshrc);
      expect(readFileSync(path, "utf8")).toBe(agroZshrc);
    });
    inTemp((path) => {
      writeFileSync(path, "");
      seedAt(path, agroZshrc);
      expect(readFileSync(path, "utf8")).toBe(agroZshrc);
    });
  });

  it("leaves a non-empty zshrc unchanged", () => {
    inTemp((path) => {
      writeFileSync(path, "export MINE=1\n");
      seedAt(path, agroZshrc);
      expect(readFileSync(path, "utf8")).toBe("export MINE=1\n");
    });
  });

  it("passes the hand name to sshd from the SANDBOX_NAME environment", () => {
    expect(START_SCRIPT_UNDER_TEST).toContain(
      'SetEnv SANDBOX_NAME=%s SANDBOX_VOLUME=%s SANDBOX_NETWORK=%s\\n" "$SANDBOX_NAME" "$SANDBOX_VOLUME" "$SANDBOX_NETWORK" > /etc/ssh/sshd_config.d/agro.conf',
    );
    expect(START_SCRIPT_UNDER_TEST).toContain('"$AGRO_HAND_PUBKEY"');
  });

  it("passes the home volume name and the agro-hands network to a created hand for the tier banner", async () => {
    const name = "beta";
    const argv = runArgv(name, "n4", ["--network", "agro-hands"]);
    const { provider, calls } = setup(
      createScript(name, { ...brainNets("agro-sbx-local_default"), [key(...argv)]: ok(`${ID}\n`) }),
      { inContainer: () => true },
    );
    expect((await provider.create({ name, spec: "n4" }, silent)).ok).toBe(true);
    const [run] = dockerRuns(calls);
    const env = run.flatMap((arg, index) => (run[index - 1] === "-e" && arg.startsWith("SANDBOX_") ? [arg] : []));
    expect(env).toEqual(["SANDBOX_NAME=beta", "SANDBOX_VOLUME=beta_workspace", "SANDBOX_NETWORK=agro-hands"]);
    expect(run).toContain("beta_workspace:/home/sandbox");
  });
});

describe("docker provider exact-name references and brain guard", () => {
  const CAFE_ID = `cafe91${"0".repeat(58)}`;
  const prefixScript: Script = {
    [inspect("cafe")]: inspectLine({ id: CAFE_ID, name: "web" }),
    [volumeLabels("cafe")]: noVolume("cafe_workspace"),
    [imageTags("cafe")]: ok(""),
    [key("rm", "-f", "web")]: ok(),
    [key("stop", "web")]: ok(),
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
      [inspect(CAFE_ID)]: inspectLine({ id: CAFE_ID, name: "web" }),
      [port("web")]: ok("127.0.0.1:49153\n"),
    });
    const result = await provider.resolve(CAFE_ID);
    expect(result.ok && result.value.name).toBe("web");
  });

  it("finds a hand named with the agro-hand- prefix again by name", async () => {
    const name = "agro-hand-x";
    const { provider, calls } = setup(
      createScript(name, {
        [hostRun(name)]: ok(`${ID}\n`),
        [inspect(name)]: inspectLine({ name, handName: name }),
        [port(name)]: ok("127.0.0.1:49153\n"),
        [key("stop", ID)]: ok(),
        [key("rm", "-f", ID)]: ok(),
        [volumeLabels(name)]: [noVolume(`${name}_workspace`), ok(`1\t${name}\n`)],
        [mounts(ID)]: homeMounts(`${name}_workspace`),
        [key("volume", "rm", `${name}_workspace`)]: ok(),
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
      [inspect("agro-hand-foo")]: noSuch("agro-hand-foo"),
      [inspect("foo")]: inspectLine({ id: ID2, name: "foo" }),
      [volumeLabels("foo")]: ok("1\tfoo\n"),
      [volumeLabels("agro-hand-foo")]: ok("1\tagro-hand-foo\n"),
    });
    expect(await provider.destroy("agro-hand-foo")).toEqual({
      ok: false,
      error: `no docker hand named agro-hand-foo; volume agro-hand-foo_workspace stays; ${volumeRemedy("agro-hand-foo_workspace", "agro-hand-foo")}`,
    });
    expect(mutations(calls)).toEqual([]);
    expect(calls.some((c) => c.args.at(-1) === "foo" || c.args.at(-1) === ID2)).toBe(false);
  });

  it.each(["create", "fork"])("%s refuses a name with a trailing dash", async (verb) => {
    const { provider, calls } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha", state: "exited" }),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
    });
    const result =
      verb === "create"
        ? await provider.create({ name: "foo-" }, silent)
        : await provider.fork("alpha", { name: "foo-" }, silent);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/^--name must have 2 to 40 characters and match /);
    expect(mutations(calls)).toEqual([]);
  });

  it.each(["create", "fork"])("%s refuses a name of one character before any change", async (verb) => {
    const { provider, calls } = setup(verb === "create" ? createScript("a") : forkScript());
    const result = verb === "create" ? await provider.create({ name: "a" }, silent) : await provider.fork("alpha", { name: "a" }, silent);
    expect(result).toEqual({
      ok: false,
      error: "--name must have 2 to 40 characters and match ^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it.each(["ab", `a${"b".repeat(38)}c`])("accepts the name %s", async (name) => {
    const { provider, calls } = setup(createScript(name, { [hostRun(name)]: ok(`${ID}\n`) }));
    expect((await provider.create({ name }, silent)).ok).toBe(true);
    expect(nodeRuns(calls)).toHaveLength(1);
  });

  it("lets a host brain with a hex host name create a hand of that name", async () => {
    const { provider, calls } = setup(createScript(BRAIN_HOST, { [hostRun(BRAIN_HOST)]: ok(`${ID}\n`) }));
    expect((await provider.create({ name: BRAIN_HOST }, silent)).ok).toBe(true);
    expect(nodeRuns(calls)).toHaveLength(1);
  });

  it("matches the brain by id prefix only for a hex hostname", async () => {
    const { provider } = setup(
      { [inspect("alpha")]: inspectLine({ name: "alpha" }), [port("alpha")]: ok("127.0.0.1:49153\n") },
      { hostname: () => "a1a1" },
    );
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value.id).toBe(ID);
  });

  it("refuses a brain container that Docker does not know by its host name", async () => {
    const { provider, calls } = setup(createScript("alpha", { [NETS]: noObject(BRAIN_HOST) }), {
      inContainer: () => true,
    });
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: `this brain runs in a container that Docker does not know by its host name ${BRAIN_HOST}; run the brain container with its default host name on a user-defined network, not the host network`,
    });
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "create")).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("refuses a hex brain host name whose container id does not start with it", async () => {
    const { provider, calls } = setup(
      { [NETS]: composeFacts("agro-sbx-local_default", ID2), [internal("agro-sbx-local_default")]: ok("false\n"), ...handsNetwork() },
      { inContainer: () => true },
    );
    const result = await provider.resolve("alpha");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("does not know by its host name");
    expect(networkCalls(calls)).toEqual([]);
  });

  it("refuses to destroy from a brain container with a custom host name", async () => {
    const { provider, calls } = setup(
      {
        [key("container", "inspect", "--format", BRAIN_FORMAT, "web")]: noSuch("web"),
        [inspect("alpha")]: inspectLine({ name: "alpha" }),
        [key("rm", "-f", ID)]: ok(),
      },
      { hostname: () => "web", inContainer: () => true },
    );
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error:
        "this brain runs in a container that Docker does not know by its host name web; run the brain container with its default host name on a user-defined network, not the host network",
    });
    expect(mutations(calls)).toEqual([]);
    expect(calls.some((c) => c.args[0] === "network")).toBe(false);
  });
});

describe("docker provider agro-hands network", () => {
  const HAND = inspectLine({ name: "alpha" });
  const inContainer = { inContainer: () => true };
  const MISSING = { status: 1, stdout: "", stderr: "Error response from daemon: network agro-hands not found\n" };
  const RACED_CREATE = {
    status: 1,
    stdout: "",
    stderr: "Error response from daemon: network with name agro-hands already exists\n",
  };

  it("skips internal networks and the default bridge", async () => {
    const name = "alpha";
    const argv = runArgv(name, "n4", ["--network", "agro-hands"]);
    const { provider, calls } = setup(
      createScript(name, {
        [NETS]: composeFacts("bridge locked user_net other_net"),
        [internal("locked")]: ok("true\n"),
        [internal("user_net")]: ok("false\n"),
        [internal("other_net")]: ok("false\n"),
        ...handsNetwork(),
        [key(...argv)]: ok(`${ID}\n`),
      }),
      inContainer,
    );
    expect((await provider.create({ name }, silent)).ok).toBe(true);
    expect(dockerRuns(calls)).toEqual([argv]);
    expect(networkCalls(calls)).toEqual([`network connect agro-hands ${BRAIN_HOST}`]);
    expect(calls.some((c) => c.args.join(" ") === "network inspect --format {{.Internal}} bridge")).toBe(false);
  });

  it.each(["host", "none", "bridge"])("rejects the %s network", async (net) => {
    const { provider, calls } = setup(createScript("alpha", { [NETS]: composeFacts(net) }), inContainer);
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: `the brain networks (${net}) give the hand no registry access or name resolution; run the brain on a user-defined network without internal: true`,
    });
    expect(calls.some((c) => c.args[0] === "network")).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
  });

  it.each([
    { networks: ["bridge"], connects: [`network connect agro-hands ${NODE_BRAIN}`] },
    { networks: ["bridge", "locked"], connects: [`network connect agro-hands ${NODE_BRAIN}`] },
    { networks: ["agro-hands", "bridge"], connects: [] },
  ])("accepts a node brain on $networks with $connects.length network connects", async ({ networks, connects }) => {
    const { provider, calls } = setup(
      {
        [BRAIN_FACTS]: brainFacts({ networks }),
        [internal("locked")]: ok("true\n"),
        ...handsNetwork(NODE_BRAIN),
        [inspect("alpha")]: inspectLine({ name: "alpha", mode: "container" }),
      },
      onNodeBrain,
    );
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value.sshDest).toBe("sandbox@alpha.agro-hands");
    expect(networkCalls(calls)).toEqual(connects);
  });

  it("creates and resolves a hand from a node brain that has only agro-hands and changes no network", async () => {
    const name = "alpha";
    const argv = runArgv(name, "n4", ["--network", "agro-hands"]);
    const { provider, calls } = setup(
      createScript(name, {
        [BRAIN_FACTS]: brainFacts({ networks: ["agro-hands"] }),
        [internal("agro-hands")]: ok("false\n"),
        [NET_LABEL]: ok("1\n"),
        [key(...argv)]: ok(`${ID}\n`),
        [inspect("alpha")]: inspectLine({ name: "alpha", mode: "container" }),
      }),
      onNodeBrain,
    );
    const resolved = await provider.resolve(name);
    expect.soft(resolved.ok && resolved.value.sshDest).toBe("sandbox@alpha.agro-hands");
    const created = await provider.create({ name }, silent);
    expect.soft(created.ok && created.value.sshDest).toBe("sandbox@alpha.agro-hands");
    expect.soft(dockerRuns(calls)).toEqual([argv]);
    expect.soft(networkCalls(calls)).toEqual([]);
  });

  it.each([
    {
      reason: "an internal agro-hands",
      isInternal: "true",
      label: "1",
      error:
        "the brain networks (agro-hands) give the hand no registry access or name resolution; run the brain on a user-defined network without internal: true",
    },
    {
      reason: "an agro-hands without the hand network label",
      isInternal: "false",
      label: "",
      error: "a network named agro-hands exists without the label agro.hand.network=1; remove or rename it",
    },
  ])("refuses a node brain that has only $reason", async ({ isInternal, label, error }) => {
    const { provider, calls } = setup(
      createScript("alpha", {
        [BRAIN_FACTS]: brainFacts({ networks: ["agro-hands"] }),
        [internal("agro-hands")]: ok(`${isInternal}\n`),
        [NET_LABEL]: ok(`${label}\n`),
      }),
      onNodeBrain,
    );
    expect.soft(await provider.create({ name: "alpha" }, silent)).toEqual({ ok: false, error });
    expect.soft(await provider.resolve("alpha")).toEqual({ ok: false, error });
    expect(dockerRuns(calls)).toEqual([]);
    expect(networkCalls(calls)).toEqual([]);
  });

  it.each([
    { form: "hex", networks: ["agro-hands"], named: "", inspected: [] },
    { form: "hex", networks: ["agro-hands", "locked"], named: "locked", inspected: ["locked"] },
    { form: "node", networks: ["agro-hands", "locked"], named: "locked", inspected: ["locked"] },
  ])("refuses a $form brain on $networks", async ({ form, networks, named, inspected }) => {
    const { provider, calls } = setup(
      {
        [NETS]: composeFacts(networks.join(" ")),
        [BRAIN_FACTS]: brainFacts({ networks }),
        [internal("agro-hands")]: ok("false\n"),
        [internal("locked")]: ok("true\n"),
        [NET_LABEL]: ok("1\n"),
      },
      form === "node" ? onNodeBrain : inContainer,
    );
    expect(await provider.resolve("alpha")).toEqual({
      ok: false,
      error: `the brain networks (${named}) give the hand no registry access or name resolution; run the brain on a user-defined network without internal: true`,
    });
    expect(calls.filter((c) => c.args[0] === "network").map((c) => key(...c.args))).toEqual(inspected.map(internal));
  });

  it("creates, resolves, lists, and destroys a hand from a node brain on the default bridge", async () => {
    const name = "alpha";
    const argv = runArgv(name, "n4", ["--network", "agro-hands"]);
    const script = createScript(name, {
      [BRAIN_FACTS]: [brainFacts({ networks: ["bridge"] }), brainFacts({ networks: ["agro-hands", "bridge"] })],
      ...handsNetwork(NODE_BRAIN),
      [key(...argv)]: ok(`${ID}\n`),
      [inspect("alpha")]: inspectLine({ name: "alpha", mode: "container", profile: "hand" }),
      [LIST]: ok(
        `${BRAIN_ID}\t${NODE_BRAIN}\trunning\tb1\tn4\thost\tbrain\n${ID}\talpha\trunning\talpha\tn4\tcontainer\thand\n`,
      ),
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels(name)]: [noVolume(`${name}_workspace`), ok(`1\t${name}\n`)],
      [key("volume", "rm", "alpha_workspace")]: ok(),
    });
    const calls: Call[] = [];
    const eachCommand = async <T>(command: (provider: DockerHandProvider) => Promise<T>): Promise<T> => {
      const session = setup(script, onNodeBrain);
      const result = await command(session.provider);
      calls.push(...session.calls);
      return result;
    };

    const created = await eachCommand((provider) => provider.create({ name }, silent));
    expect(created.ok && created.value.sshDest).toBe("sandbox@alpha.agro-hands");
    const resolved = await eachCommand((provider) => provider.resolve(name));
    expect(resolved.ok && resolved.value.sshDest).toBe("sandbox@alpha.agro-hands");
    const listed = await eachCommand((provider) => provider.list());
    expect(listed.ok && listed.value.map((hand) => [hand.name, hand.sshHost])).toEqual([
      ["b1", null],
      ["alpha", "alpha.agro-hands"],
    ]);
    expect(await eachCommand((provider) => provider.destroy(name))).toEqual({ ok: true, value: undefined });

    expect(dockerRuns(calls)).toEqual([argv]);
    expect(mutations(calls).slice(-2)).toEqual([`rm -f ${ID}`, "volume rm alpha_workspace"]);
    const brainCalls = calls.filter((c) => c.args.includes(NODE_BRAIN) || c.args.includes(BRAIN_ID));
    expect(brainCalls.filter((c) => c.args[1] !== "inspect").map((c) => c.args.join(" "))).toEqual([
      `network connect agro-hands ${NODE_BRAIN}`,
    ]);
    expect(networkCalls(calls)).toEqual([`network connect agro-hands ${NODE_BRAIN}`]);
  });

  it("never connects an egress-mode brain on an internal network to agro-hands", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        [NETS]: composeFacts("egress_internal"),
        [internal("egress_internal")]: ok("true\n"),
        ...handsNetwork(),
      }),
      inContainer,
    );
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("the brain networks (egress_internal)");
    expect(networkCalls(calls)).toEqual([]);
    const resolved = await provider.resolve("alpha");
    expect(resolved.ok).toBe(false);
    expect(networkCalls(calls)).toEqual([]);
  });

  it("creates the labeled agro-hands network when it is missing", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        ...brainNets("agro-sbx-local_default"),
        [NET_LABEL]: MISSING,
        [NET_CREATE]: ok("netid\n"),
        [key(...runArgv(name, "n4", ["--network", "agro-hands"]))]: ok(`${ID}\n`),
      }),
      inContainer,
    );
    expect((await provider.create({ name }, silent)).ok).toBe(true);
    expect(networkCalls(calls)).toEqual([
      "network create --label agro.hand.network=1 agro-hands",
      `network connect agro-hands ${BRAIN_HOST}`,
    ]);
  });

  it("refuses an agro-hands network without the hand network label", async () => {
    const { provider, calls } = setup(
      createScript("alpha", { ...brainNets("agro-sbx-local_default"), [NET_LABEL]: ok("\n") }),
      inContainer,
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "a network named agro-hands exists without the label agro.hand.network=1; remove or rename it",
    });
    expect(networkCalls(calls)).toEqual([]);
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("accepts agro-hands created by a racing call when it carries the label", async () => {
    const { provider, calls } = setup(
      {
        ...brainNets("agro-sbx-local_default"),
        [NET_LABEL]: [MISSING, ok("1\n")],
        [NET_CREATE]: RACED_CREATE,
        [inspect("alpha")]: HAND,
      },
      inContainer,
    );
    expect((await provider.resolve("alpha")).ok).toBe(true);
    expect(networkCalls(calls)).toEqual([
      "network create --label agro.hand.network=1 agro-hands",
      `network connect agro-hands ${BRAIN_HOST}`,
    ]);
  });

  it("refuses agro-hands created by a racing call without the label", async () => {
    const { provider } = setup(
      {
        ...brainNets("agro-sbx-local_default"),
        [NET_LABEL]: [MISSING, ok("\n")],
        [NET_CREATE]: RACED_CREATE,
        [inspect("alpha")]: HAND,
      },
      inContainer,
    );
    expect(await provider.resolve("alpha")).toEqual({
      ok: false,
      error: "a network named agro-hands exists without the label agro.hand.network=1; remove or rename it",
    });
  });

  it("treats an already-connected brain endpoint as success", async () => {
    const { provider } = setup(
      {
        ...brainNets("agro-sbx-local_default"),
        [brainConnect()]: {
          status: 1,
          stdout: "",
          stderr: `Error response from daemon: endpoint with name ${BRAIN_HOST} already exists in network agro-hands\n`,
        },
        [inspect("alpha")]: HAND,
      },
      inContainer,
    );
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value.sshDest).toBe("sandbox@alpha.agro-hands");
  });

  it("connects a brain that is not on agro-hands when it resolves a hand", async () => {
    const { provider, calls } = setup({ ...brainNets("agro-sbx-local_default"), [inspect("alpha")]: HAND }, inContainer);
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value.sshDest).toBe("sandbox@alpha.agro-hands");
    expect(networkCalls(calls)).toEqual([`network connect agro-hands ${BRAIN_HOST}`]);
  });

  it("makes no connect call for a brain that is already on agro-hands", async () => {
    const { provider, calls } = setup(
      { ...brainNets("agro-sbx-local_default", "agro-hands"), [inspect("alpha")]: HAND },
      inContainer,
    );
    expect((await provider.resolve("alpha")).ok).toBe(true);
    expect(networkCalls(calls)).toEqual([]);
  });

  it("lists hands in container mode with no network create and no network connect", async () => {
    const { provider, calls } = setup(
      {
        ...brainNets("agro-sbx-local_default"),
        [NET_LABEL]: MISSING,
        [LIST]: ok(`${ID}\talpha\trunning\talpha\tn2\tcontainer\n`),
      },
      inContainer,
    );
    const listed = await provider.list();
    expect(listed.ok && listed.value[0].sshHost).toBe("alpha.agro-hands");
    expect(networkCalls(calls)).toEqual([]);
  });

  it("keeps agro-hands and the brain connection after a hand is destroyed", async () => {
    const { provider, calls } = setup(
      {
        ...brainNets("agro-sbx-local_default", "agro-hands"),
        [inspect("alpha")]: HAND,
        [key("rm", "-f", ID)]: ok(),
        [volumeLabels("alpha")]: ok("1\talpha\n"),
        [key("volume", "rm", "alpha_workspace")]: ok(),
      },
      inContainer,
    );
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(networkCalls(calls)).toEqual([]);
  });
});

describe("docker provider stopped-source fork and placement mode", () => {
  it.each(["running", "paused", "restarting"])("refuses to fork a %s source with no call after the lookup", async (state) => {
    const { provider, calls } = setup(forkScript({}, { state }));
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "fork needs a stopped source; run agro node pause alpha --provider docker first",
    });
    expect(calls.map((c) => c.args.join(" "))).toEqual([inspect("alpha").slice(7)]);
  });

  it.each(["exited", "created"])("forks a %s source with a plain commit and no pause", async (state) => {
    const { provider, calls } = setup(forkScript({}, { state }));
    expect((await provider.fork("alpha", { name: "copy" }, silent)).ok).toBe(true);
    expect(calls.find((c) => c.args[0] === "commit")?.args).toEqual(["commit", ID, FORK_IMAGE]);
    expect(calls.some((c) => c.args[0] === "pause" || c.args[0] === "unpause")).toBe(false);
  });

  it.each([
    ["the current volume", "alpha_workspace"],
    ["the legacy volume", "agro-hand-alpha"],
    ["a volume from --volume", "agro-sbx-old_workspace"],
  ])("forks from %s that the source mounts and reads no volume label of the source", async (_, volume) => {
    const copy = COPY_ARGV.map((arg) => (arg === "alpha_workspace:/from:ro" ? `${volume}:/from:ro` : arg));
    const { provider, calls } = setup(
      forkScript({ [mounts(ID)]: homeMounts(volume), [volumeNamed(volume)]: ok(`${volume}\n`), [key(...copy)]: ok() }),
    );
    expect((await provider.fork("alpha", { name: "copy" }, silent)).ok).toBe(true);
    expect(dockerRuns(calls)[0]).toEqual(copy);
    expect(calls.some((c) => key(...c.args) === labelsOf(volume))).toBe(false);
  });

  it.each<[string, Script, string]>([
    ["is missing", { [volumeNamed("alpha_workspace")]: noVolume("alpha_workspace") }, "the home volume alpha_workspace of hand alpha is missing"],
    ["is not mounted", { [mounts(ID)]: ok("[]\n") }, "hand alpha mounts no volume at /home/sandbox"],
  ])("refuses to fork a hand whose home volume %s", async (_, extra, error) => {
    const { provider, calls } = setup(forkScript(extra));
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({ ok: false, error });
    expect(mutations(calls)).toEqual([]);
  });

  it("labels a hand created in host mode and returns it with a host destination", async () => {
    const { provider, calls } = setup(createScript("alpha", { [hostRun("alpha")]: ok(`${ID}\n`) }));
    expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(true);
    expect(nodeRuns(calls)[0]).toContain("agro.hand.mode=host");
  });

  it("refuses to resolve a host-made hand from a brain in container mode", async () => {
    const { provider } = setup(
      { ...brainNets("agro-sbx-local_default"), [inspect("alpha")]: inspectLine({ name: "alpha", mode: "host" }) },
      { inContainer: () => true },
    );
    expect(await provider.resolve("alpha")).toEqual({
      ok: false,
      error: "hand alpha was created by a brain in host mode; run this verb from a brain in host mode",
    });
  });

  it("refuses to resolve a container-made hand from a brain in host mode", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha", mode: "container" }),
      [port("alpha")]: ok("127.0.0.1:49153\n"),
    });
    expect(await provider.resolve("alpha")).toEqual({
      ok: false,
      error: "hand alpha was created by a brain in container mode; run this verb from a brain in container mode",
    });
    expect(calls.some((c) => c.args[0] === "port")).toBe(false);
  });

  it("lists a mismatched hand with no SSH destination", async () => {
    const { provider } = setup({
      [LIST]: ok(`${ID}\talpha\trunning\talpha\tn2\tcontainer\n${ID2}\tbeta\trunning\tbeta\tn2\thost\n`),
      [port("beta")]: ok("127.0.0.1:49154\n"),
    });
    const result = await provider.list();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((hand) => [hand.name, hand.sshHost, hand.sshDest])).toEqual([
      ["alpha", null, null],
      ["beta", "127.0.0.1", "sandbox@127.0.0.1"],
    ]);
  });
});

describe("docker provider destroy leftovers", () => {
  const volumeCreated = key("volume", "inspect", "--format", "{{.CreatedAt}}", "alpha_workspace");
  const volumeUsers = key("ps", "-a", "-q", "--filter", "volume=alpha_workspace");
  const leftover = (extra: Script = {}): Script => ({
    [inspect("alpha")]: noSuch("alpha"),
    [volumeLabels("alpha")]: ok("1\talpha\n"),
    [volumeCreated]: ok("2026-01-01T11:00:00Z\n"),
    [volumeUsers]: ok(""),
    [key("volume", "rm", "alpha_workspace")]: ok(),
    [imageTags("alpha")]: ok("fork-c0ffee\nfork-beef01\nlatest\n"),
    [key("image", "rm", "agro-hand-alpha:fork-c0ffee")]: ok(),
    [key("image", "rm", "agro-hand-alpha:fork-beef01")]: ok(),
    ...extra,
  });

  it.each([
    ["an old unused volume", {}],
    ["a young volume", { [volumeCreated]: ok("2099-12-01T11:55:00Z\n") }],
    ["a volume in use", { [volumeUsers]: ok(`${ID2}\n`) }],
  ])("refuses a destroy without a container and keeps %s and the fork images", async (_, extra: Script) => {
    const { provider, calls } = setup(leftover(extra));
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error: `no docker hand named alpha; volume alpha_workspace stays; ${volumeRemedy("alpha_workspace", "alpha")}`,
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("keeps the volume that destroyBrain kept when destroy runs again for the same name", async () => {
    const { provider, calls } = setup(leftover({ [key("rm", "-f", ID)]: ok() }));
    const brain = { name: "alpha", id: ID, container: "alpha", volume: "alpha_workspace" };
    expect(await provider.destroyBrain(brain, true)).toEqual({ ok: true, value: undefined });
    expect((await provider.destroy("alpha")).ok).toBe(false);
    expect(mutations(calls)).toEqual([`rm -f ${ID}`]);
  });

  it("refuses an unrelated unlabeled container and keeps the labeled volume and the fork images", async () => {
    const { provider, calls } = setup({
      [inspect("web")]: inspectLine({ id: ID2, name: "web", label: "", handName: "", spec: "" }),
      [volumeLabels("web")]: ok("1\tweb\n"),
      [imageTags("web")]: ok("fork-c0ffee\n"),
    });
    expect(await provider.destroy("web")).toEqual({
      ok: false,
      error: "refusing to destroy web: it is not labeled agro.hand=1",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("leaves a volume whose name label does not match", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: noSuch("alpha"),
      [volumeLabels("alpha")]: ok("1\tother\n"),
      [imageTags("alpha")]: ok(""),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: false, error: "no docker hand named alpha" });
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "rm")).toBe(false);
  });

  it("removes a leftover fork image when no container or volume remains", async () => {
    const { provider, calls } = setup({
      [inspect("copy")]: noSuch("copy"),
      [volumeLabels("copy")]: noVolume("copy_workspace"),
      [imageTags("copy")]: ok("fork-c0ffee\n"),
      [key("image", "rm", FORK_IMAGE)]: ok(),
    });
    expect(await provider.destroy("copy")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`image rm ${FORK_IMAGE}`]);
  });

  it("reports no docker hand for a name with no container, volume, or fork image", async () => {
    const { provider, calls } = setup({
      [inspect("typo")]: noSuch("typo"),
      [volumeLabels("typo")]: noVolume("typo_workspace"),
      [imageTags("typo")]: ok(""),
    });
    expect(await provider.destroy("typo")).toEqual({ ok: false, error: "no docker hand named typo" });
    expect(mutations(calls)).toEqual([]);
  });

  it.each<[string, Script, unknown]>([
    ["no container, volume, or fork image", { [volumeLabels("copy")]: noVolume("copy_workspace"), [imageTags("copy")]: ok("") }, { ok: false, error: "no docker hand named copy" }],
    ["a kept volume", { [volumeLabels("copy")]: ok("1\tcopy\n") }, { ok: false, error: `no docker hand named copy; volume copy_workspace stays; ${volumeRemedy("copy_workspace", "copy")}` }],
    ["a kept legacy volume", { [volumeLabels("copy")]: noVolume("copy_workspace"), [labelsOf("agro-hand-copy")]: ok("1\tcopy\n") }, { ok: false, error: `no docker hand named copy; volume agro-hand-copy stays; ${volumeRemedy("agro-hand-copy", "copy")}` }],
    ["a kept legacy volume and an unlabeled current volume", { [volumeLabels("copy")]: ok("\t\n"), [labelsOf("agro-hand-copy")]: ok("1\tcopy\n") }, { ok: false, error: `no docker hand named copy; volume agro-hand-copy stays; ${volumeRemedy("agro-hand-copy")}` }],
    ["a fork image", { [volumeLabels("copy")]: noVolume("copy_workspace"), [imageTags("copy")]: ok("fork-c0ffee\n") }, { ok: true, value: { kind: "fork images" } }],
  ])("destroyTarget of a missing name with %s removes nothing", async (_, extra, expected) => {
    const { provider, calls } = setup({ [inspect("copy")]: noSuch("copy"), ...extra });
    expect(await provider.destroyTarget("copy")).toEqual(expected);
    expect(mutations(calls)).toEqual([]);
  });

  it("removes a leftover fork image and ignores a lowercase missing-image error", async () => {
    const { provider, calls } = setup({
      [inspect("copy")]: noSuch("copy"),
      [volumeLabels("copy")]: noVolume("copy_workspace"),
      [imageTags("copy")]: ok("fork-c0ffee\n"),
      [key("image", "rm", FORK_IMAGE)]: { status: 1, stderr: `Error response from daemon: no such image: ${FORK_IMAGE}\n` },
    });
    expect(await provider.destroy("copy")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`image rm ${FORK_IMAGE}`]);
  });

  it("reports a volume inspect daemon error", async () => {
    const { provider, calls } = setup({
      [inspect("copy")]: noSuch("copy"),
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
      [inspect("alpha")]: inspectLine({ name: "alpha", state: "exited" }),
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [key("volume", "rm", "alpha_workspace")]: { status: 1, stderr: "volume is in use\n" },
    });
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error: "docker volume rm failed with status 1: volume is in use",
    });
  });

  it("reports a fork image removal failure after removing the container and keeps the volume", async () => {
    const { provider, calls } = setup({
      [inspect("copy")]: inspectLine({ name: "copy", image: FORK_IMAGE }),
      [mounts(ID)]: homeMounts("copy_workspace"),
      [key("rm", "-f", ID)]: ok(),
      [key("image", "rm", FORK_IMAGE)]: { status: 1, stderr: "Error: conflict: image has dependent child images\n" },
      [volumeLabels("copy")]: ok("1\tcopy\n"),
      [key("volume", "rm", "copy_workspace")]: ok(),
    });
    expect(await provider.destroy("copy")).toEqual({
      ok: false,
      error: "docker image rm failed with status 1: Error: conflict: image has dependent child images",
    });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`, `image rm ${FORK_IMAGE}`]);
  });
});

describe("docker provider pull environment", () => {
  const pullScript = (extra: Script = {}): Script =>
    createScript("alpha", {
      [IMAGE_INSPECT]: { status: 1, stderr: "Error: No such image\n" },
      [PULL]: ok(),
      [hostRun("alpha")]: ok(`${ID}\n`),
      ...extra,
    });
  const pullEnvOf = (calls: Call[]) => calls.find((c) => c.args[0] === "pull")?.env;

  it("keeps an explicit DOCKER_HOST for the pull", async () => {
    const { provider, calls } = setup(pullScript(), { env: { PATH: "/usr/bin", DOCKER_HOST: "unix:///var/run/docker.sock" } });
    await provider.create({ name: "alpha" }, silent);
    expect(pullEnvOf(calls)).toEqual({ PATH: "/usr/bin", DOCKER_HOST: "unix:///var/run/docker.sock", DOCKER_CONFIG: TMP });
    expect(calls.some((c) => c.args[0] === "context")).toBe(false);
  });

  it("drops DOCKER_CONTEXT from the pull env and pins the resolved endpoint", async () => {
    const { provider, calls } = setup(pullScript({ [CONTEXT]: ok("unix:///home/sandbox/.colima/default/docker.sock\n") }), {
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
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        ...brainNets("agro-sbx-local_default"),
        [IMAGE_INSPECT]: { status: 1, stderr: "Error: No such image\n" },
        [CONTEXT]: { status: 1, stderr: "context not found\n" },
        [PULL]: ok(),
        [key(...runArgv(name, "n4", ["--network", "agro-hands"]))]: ok(`${ID}\n`),
      }),
      { env: { PATH: "/usr/bin", DOCKER_CONTEXT: "colima" }, inContainer: () => true },
    );
    expect(await provider.create({ name }, silent)).toEqual({
      ok: false,
      error: "could not read the Docker endpoint: docker context inspect failed with status 1: context not found",
    });
    expect(calls.some((c) => c.args[0] === "pull")).toBe(false);
  });

  it("points DOCKER_CERT_PATH at the original config dir for a TLS tcp pull", async () => {
    const { provider, calls } = setup(pullScript(), {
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
    const { provider, calls } = setup(pullScript(), {
      env: { PATH: "/usr/bin", DOCKER_HOST: "tcp://localhost:2376", DOCKER_TLS_VERIFY: "1", DOCKER_CONFIG: "/srv/docker-conf" },
    });
    await provider.create({ name: "alpha" }, silent);
    expect(pullEnvOf(calls)).toMatchObject({ DOCKER_CERT_PATH: "/srv/docker-conf", DOCKER_CONFIG: TMP });
  });

  it("keeps an explicit DOCKER_CERT_PATH for a TLS tcp pull", async () => {
    const { provider, calls } = setup(pullScript(), {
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

describe("docker provider local endpoint", () => {
  it.each(["ssh://dev@build-box", "tcp://10.0.0.5:2376"])("refuses a remote DOCKER_HOST %s in host mode", async (endpoint) => {
    const { provider, calls } = setup(createScript("alpha"), { env: { PATH: "/usr/bin", DOCKER_HOST: endpoint } });
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: `docker hands need a local Docker endpoint in host mode; ${endpoint} is remote`,
    });
    expect(dockerRuns(calls)).toEqual([]);
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "create")).toBe(false);
  });

  it("refuses a remote docker context endpoint before it resolves a hand in host mode", async () => {
    const { provider } = setup({
      [CONTEXT]: ok("tcp://10.0.0.5:2376\n"),
      [inspect("alpha")]: inspectLine({ name: "alpha" }),
      [port("alpha")]: ok("127.0.0.1:49153\n"),
    });
    expect(await provider.resolve("alpha")).toEqual({
      ok: false,
      error: "docker hands need a local Docker endpoint in host mode; tcp://10.0.0.5:2376 is remote",
    });
  });

  it("refuses to list hands through a remote endpoint in host mode", async () => {
    const { provider, calls } = setup({ [LIST]: ok("") }, { env: { PATH: "/usr/bin", DOCKER_HOST: "tcp://10.0.0.5:2376" } });
    expect(await provider.list()).toEqual({
      ok: false,
      error: "docker hands need a local Docker endpoint in host mode; tcp://10.0.0.5:2376 is remote",
    });
    expect(calls.some((c) => c.args[0] === "ps")).toBe(false);
  });

  it.each(["destroy", "pause", "resume"] as const)("refuses to %s through a remote endpoint in host mode", async (verb) => {
    const { provider, calls } = setup(
      { [inspect("alpha")]: inspectLine({ name: "alpha" }), [key("rm", "-f", ID)]: ok() },
      { env: { PATH: "/usr/bin", DOCKER_HOST: "ssh://ops@build-box" } },
    );
    expect(await provider[verb]("alpha")).toEqual({
      ok: false,
      error: "docker hands need a local Docker endpoint in host mode; ssh://ops@build-box is remote",
    });
    expect(calls).toEqual([]);
  });

  it.each(["tcp://127.0.0.1:2375", "tcp://localhost:2375", "tcp://[::1]:2375", "tcp://localhost"])(
    "accepts the local tcp endpoint %s in host mode",
    async (endpoint) => {
      const { provider } = setup(
        { [inspect("alpha")]: inspectLine({ name: "alpha" }), [port("alpha")]: ok("127.0.0.1:49153\n") },
        { env: { PATH: "/usr/bin", DOCKER_HOST: endpoint } },
      );
      expect((await provider.resolve("alpha")).ok).toBe(true);
    },
  );

  it.each(["tcp://127.0.0.2:2375", "tcp://localhost.evil:2375"])("still refuses the endpoint %s", async (endpoint) => {
    const { provider } = setup({}, { env: { PATH: "/usr/bin", DOCKER_HOST: endpoint } });
    expect(await provider.resolve("alpha")).toEqual({
      ok: false,
      error: `docker hands need a local Docker endpoint in host mode; ${endpoint} is remote`,
    });
  });

  it("refuses host mode when the docker endpoint cannot be read", async () => {
    const { provider, calls } = setup({ [CONTEXT]: { status: 1, stderr: "context \"gone\" does not exist\n" } });
    expect(await provider.list()).toEqual({
      ok: false,
      error: 'could not read the Docker endpoint: docker context inspect failed with status 1: context "gone" does not exist',
    });
    expect(calls.some((c) => c.args[0] === "ps")).toBe(false);
  });
});

describe("docker provider recreate", () => {
  const BACKUP = "alpha-recreate-old";
  const START_WRITES = [
    "C /etc",
    "C /etc/ssh",
    "A /etc/ssh/agro-host",
    "C /etc/ssh/ssh_host_ed25519_key",
    "A /etc/ssh/agro_authorized_keys",
    "A /etc/ssh/agro_authorized_keys/sandbox",
    "C /run",
    "A /run/sshd",
    "A /run/sshd.pid",
    "C /home/sandbox",
  ];
  const DIRTY = [...START_WRITES, "C /root", "A /root/.vscode-server", "C /etc/environment", "D /usr/share/doc/x", "A /tmp/y"];
  const diff = (lines: string[]) => ({ [key("diff", ID)]: ok(`${lines.join("\n")}\n`) });
  const recreateArgv = runArgv("alpha", "n4", ["-p", "127.0.0.1::22"]);

  function recreateScript(extra: Script = {}, state = "running"): Script {
    return {
      [inspect("alpha")]: inspectLine({ name: "alpha", spec: "n4", state, mode: "host" }),
      [inspect(BACKUP)]: noSuch(BACKUP),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      ...diff(START_WRITES),
      [key("stop", ID)]: ok(),
      [key("rename", ID, BACKUP)]: ok(),
      [key(...recreateArgv)]: ok(`${ID2}\n`),
      [probe("alpha")]: ok(),
      [seed("alpha")]: ok(),
      [key("rm", ID)]: ok(),
      [port("alpha")]: ok("127.0.0.1:49300\n"),
      ...extra,
    };
  }

  it("refuses changes outside /home/sandbox without the discard flag, lists each path sorted, and changes nothing", async () => {
    const { provider, calls } = setup(recreateScript(diff(DIRTY)));
    expect(await provider.recreate("alpha", false)).toEqual({
      ok: true,
      value: {
        kind: "refused",
        home: "/home/sandbox",
        changes: [
          { kind: "C", path: "/etc" },
          { kind: "C", path: "/etc/environment" },
          { kind: "C", path: "/root" },
          { kind: "A", path: "/root/.vscode-server" },
          { kind: "A", path: "/tmp/y" },
          { kind: "D", path: "/usr/share/doc/x" },
        ],
      },
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("discards the listed changes with the flag and swaps the container at the current spec", async () => {
    const { provider, calls } = setup(recreateScript(diff(DIRTY)));
    const result = await provider.recreate("alpha", true);
    expect(result.ok).toBe(true);
    if (!result.ok || result.value.kind !== "recreated") return;
    expect(result.value.discarded.map((change) => change.path)).toEqual([
      "/etc",
      "/etc/environment",
      "/root",
      "/root/.vscode-server",
      "/tmp/y",
      "/usr/share/doc/x",
    ]);
    expect(result.value.hand).toMatchObject({ id: ID2, name: "alpha", spec: "n4", sshPort: 49300, hostKeyAlias: ID2 });
    expect(mutations(calls)).toEqual([`stop ${ID}`, `rename ${ID} ${BACKUP}`, recreateArgv.join(" "), `rm ${ID}`]);
    expect(recreateArgv).toEqual(expect.arrayContaining(["--label", 'devcontainer.metadata=[{"remoteUser":"sandbox"}]']));
    expect(recreateArgv).toEqual(
      expect.arrayContaining(["-v", "alpha_workspace:/home/sandbox", "-e", "SANDBOX_NAME=alpha", "-e", "SANDBOX_VOLUME=alpha_workspace"]),
    );
    expect(calls.filter((c) => c.args[0] === "exec").map((c) => ["docker", ...c.args].join(" "))).toEqual([probe("alpha"), seed("alpha")]);
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "rm")).toBe(false);
  });

  it("recreates a hand with the old n2 limits at 2 CPUs and 4 GiB and keeps its label", async () => {
    const kept = withLimits(runArgv("alpha", "n2", ["-p", "127.0.0.1::22"]), "2", "4g");
    const { provider, calls } = setup(
      recreateScript({
        [inspect("alpha")]: inspectLine({ name: "alpha", spec: "n2", mode: "host" }),
        [limits(ID)]: measured(2, 4),
        [key(...kept)]: ok(`${ID2}\n`),
      }),
    );
    expect(await provider.recreate("alpha", false)).toMatchObject({ ok: true, value: { kind: "recreated" } });
    expect(dockerRuns(calls)).toEqual([kept]);
    expect(limitsOf(kept)).toEqual(["--memory", "4g", "--memory-swap", "4g", "--cpus", "2"]);
    expect(kept).toContain("agro.hand.spec=n2");
  });

  it("recreates a hand outside the table with its measured fractional limits", async () => {
    const kept = withLimits(runArgv("alpha", "n3", ["-p", "127.0.0.1::22"]), "1.5", "1536m");
    const { provider, calls } = setup(
      recreateScript({
        [inspect("alpha")]: inspectLine({ name: "alpha", spec: "n3", mode: "host" }),
        [limits(ID)]: ok(`1500000000 ${1536 * 1024 * 1024}\n`),
        [key(...kept)]: ok(`${ID2}\n`),
      }),
    );
    expect(await provider.recreate("alpha", false)).toMatchObject({ ok: true, value: { kind: "recreated", hand: { size: "1.5c/1536m" } } });
    expect(dockerRuns(calls)).toEqual([kept]);
  });

  it.each([
    ["a failed inspect", { status: 1, stdout: "", stderr: "permission denied\n" }, "docker container inspect failed with status 1: permission denied"],
    ["no CPU limit", ok(`0 ${4 * GIB}\n`), `docker container inspect returned "0 ${4 * GIB}"`],
    ["no memory limit", ok("2000000000 0\n"), 'docker container inspect returned "2000000000 0"'],
    ["garbage", ok("<no value>\n"), 'docker container inspect returned "<no value>"'],
  ])("refuses recreate on %s, names the container, and starts nothing", async (_, reply, detail) => {
    const { provider, calls } = setup(recreateScript({ [limits(ID)]: reply as RunResult }));
    expect(await provider.recreate("alpha", false)).toEqual({
      ok: false,
      error: `could not read the CPU and memory limits of alpha: ${detail}`,
    });
    expect(dockerRuns(calls)).toEqual([]);
    expect(mutations(calls)).toEqual([]);
  });

  it("sets the hostname of the recreated hand to its container name", async () => {
    const { provider, calls } = setup(recreateScript());
    expect(await provider.recreate("alpha", false)).toMatchObject({ ok: true, value: { kind: "recreated" } });
    expect(handHostname(calls)).toBe("alpha");
  });

  it("recreates without the flag when the diff holds only start script writes", async () => {
    const { provider, calls } = setup(recreateScript());
    const result = await provider.recreate("alpha", false);
    expect(result).toMatchObject({ ok: true, value: { kind: "recreated", discarded: [] } });
    expect(mutations(calls)).toEqual([`stop ${ID}`, `rename ${ID} ${BACKUP}`, recreateArgv.join(" "), `rm ${ID}`]);
  });

  it("recreates without the flag when the diff adds only the docker-init mount point and its parents", async () => {
    const { provider, calls } = setup(recreateScript(diff([...START_WRITES, "C /usr", "C /usr/sbin", "A /usr/sbin/docker-init"])));
    const result = await provider.recreate("alpha", false);
    expect(result).toMatchObject({ ok: true, value: { kind: "recreated", discarded: [] } });
    expect(mutations(calls)).toEqual([`stop ${ID}`, `rename ${ID} ${BACKUP}`, recreateArgv.join(" "), `rm ${ID}`]);
  });

  it("keeps the docker-init parents when another path below them changed", async () => {
    const { provider } = setup(
      recreateScript(diff([...START_WRITES, "C /usr", "C /usr/sbin", "A /usr/sbin/docker-init", "A /usr/local/bin/tool"])),
    );
    expect(await provider.recreate("alpha", false)).toEqual({
      ok: true,
      value: {
        kind: "refused",
        home: "/home/sandbox",
        changes: [
          { kind: "C", path: "/usr" },
          { kind: "A", path: "/usr/local/bin/tool" },
        ],
      },
    });
  });

  it("does not stop a stopped hand and leaves it stopped on rollback", async () => {
    const { provider, calls } = setup(
      recreateScript(
        {
          [key(...recreateArgv)]: { status: 125, stderr: "docker: Error response from daemon: boom\n" },
          [containerOwner("alpha")]: noSuch("alpha"),
          [key("rename", ID, "alpha")]: ok(),
        },
        "exited",
      ),
    );
    expect(await provider.recreate("alpha", false)).toEqual({
      ok: false,
      error: "docker run failed with status 125: docker: Error response from daemon: boom; the old container of hand alpha is back",
    });
    expect(mutations(calls)).toEqual([`rename ${ID} ${BACKUP}`, recreateArgv.join(" "), `rename ${ID} alpha`]);
  });

  it("removes the new container, renames the old one back, and starts it when sshd never listens", async () => {
    const { provider, calls } = setup(
      recreateScript({
        [probe("alpha")]: { status: 1, stdout: "", stderr: "" },
        [key("rm", "-f", ID2)]: ok(),
        [key("rename", ID, "alpha")]: ok(),
        [key("start", ID)]: ok(),
      }),
    );
    expect(await provider.recreate("alpha", false)).toEqual({
      ok: false,
      error: "sshd did not start in hand alpha within 30 s; the old container of hand alpha is back",
    });
    expect(mutations(calls)).toEqual([
      `stop ${ID}`,
      `rename ${ID} ${BACKUP}`,
      recreateArgv.join(" "),
      `rm -f ${ID2}`,
      `rename ${ID} alpha`,
      `start ${ID}`,
    ]);
  });

  it("names the old container when the rollback fails", async () => {
    const { provider } = setup(
      recreateScript({
        [seed("alpha")]: { status: 1, stderr: "seed broke\n" },
        [key("rm", "-f", ID2)]: { status: 1, stderr: "Error: rm broke\n" },
      }),
    );
    expect(await provider.recreate("alpha", false)).toEqual({
      ok: false,
      error: `zshrc seed on hand alpha failed: docker exec failed with status 1: seed broke; rollback failed: docker rm failed with status 1: Error: rm broke; the old container is ${BACKUP} (${ID})`,
    });
  });

  it("refuses a paused hand", async () => {
    const { provider, calls } = setup(
      recreateScript({ [inspect("alpha")]: inspectLine({ name: "alpha", spec: "n4", state: "paused" }) }),
    );
    expect(await provider.recreate("alpha", true)).toEqual({
      ok: false,
      error: "refusing to recreate alpha: it is paused; run agro node pause alpha --provider docker to stop it first",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("recreates a container-mode hand on the host and keeps the container mode", async () => {
    const containerArgv = runArgv("alpha", "n4", ["--network", "agro-hands"]);
    const { provider, calls } = setup(
      recreateScript({
        [inspect("alpha")]: inspectLine({ name: "alpha", spec: "n4", mode: "container" }),
        [key(...containerArgv)]: ok(`${ID2}\n`),
      }),
    );
    const result = await provider.recreate("alpha", true);
    expect(result.ok && result.value.kind).toBe("recreated");
    expect(mutations(calls)).toEqual([`stop ${ID}`, `rename ${ID} ${BACKUP}`, containerArgv.join(" "), `rm ${ID}`]);
    expect(containerArgv).toEqual(expect.arrayContaining(["agro.hand.mode=container", "--network", "agro-hands", "SANDBOX_NETWORK=agro-hands"]));
    expect(containerArgv).not.toContain("-p");
    expect(networkCalls(calls)).toEqual([]);
  });

  it("refuses a host-mode hand from a brain in container mode and names the host", async () => {
    const { provider, calls } = setup(
      { ...recreateScript(), ...brainNets("agro-sbx-local_default", "agro-hands") },
      { inContainer: () => true },
    );
    expect(await provider.recreate("alpha", true)).toEqual({
      ok: false,
      error: "hand alpha was created by a brain in host mode; run this verb from a brain in host mode or run it from the host",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it.each<[string, Script, string]>([
    ["is missing", { [volumeNamed("alpha_workspace")]: noVolume("alpha_workspace") }, "the home volume alpha_workspace of hand alpha is missing"],
    ["is not mounted", { [mounts(ID)]: ok("[]\n") }, "hand alpha mounts no volume at /home/sandbox"],
  ])("refuses a hand whose home volume %s and changes nothing", async (_, extra, error) => {
    const { provider, calls } = setup(recreateScript(extra));
    expect(await provider.recreate("alpha", true)).toEqual({ ok: false, error });
    expect(mutations(calls)).toEqual([]);
  });

  it.each(["agro-hand-alpha", "agro-sbx-old_workspace"])("keeps the mounted volume %s when alpha_workspace also exists", async (volume) => {
    const argv = onVolume(recreateArgv, "alpha_workspace", volume);
    const { provider, calls } = setup(
      recreateScript({ [mounts(ID)]: homeMounts(volume), [volumeNamed(volume)]: ok(`${volume}\n`), [key(...argv)]: ok(`${ID2}\n`) }),
    );
    expect((await provider.recreate("alpha", false)).ok).toBe(true);
    expect(argv).toContain(`${volume}:/home/sandbox`);
    expect(mutations(calls)).toEqual([`stop ${ID}`, `rename ${ID} ${BACKUP}`, argv.join(" "), `rm ${ID}`]);
  });

  it("reports the remedy when the old container cannot be removed after a successful swap", async () => {
    const { provider, calls } = setup(recreateScript({ [key("rm", ID)]: { status: 1, stderr: "Error: busy\n" } }));
    expect(await provider.recreate("alpha", false)).toEqual({
      ok: false,
      error: `hand alpha runs in a new container, but docker rm failed with status 1: Error: busy; remove the old container with docker rm ${BACKUP}`,
    });
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "rm")).toBe(false);
  });

  const LOGIN_RECORDS = ["C /var", "C /var/log", "C /var/log/wtmp", "C /var/log/btmp", "C /var/log/lastlog", "A /run/utmp"];

  it("recreates without the flag when the diff adds only login records and their parents", async () => {
    const { provider, calls } = setup(recreateScript(diff([...START_WRITES, ...LOGIN_RECORDS])));
    expect(await provider.recreate("alpha", false)).toMatchObject({ ok: true, value: { kind: "recreated", discarded: [] } });
    expect(mutations(calls)).toEqual([`stop ${ID}`, `rename ${ID} ${BACKUP}`, recreateArgv.join(" "), `rm ${ID}`]);
  });

  it("recreates without the flag when the diff holds only the motd and wtmpdb login records", async () => {
    const motdAndWtmpdb = ["C /run", "A /run/motd.dynamic", "C /var", "C /var/log", "A /var/log/wtmp.db"];
    const { provider, calls } = setup(recreateScript(diff(motdAndWtmpdb)));
    expect(await provider.recreate("alpha", false)).toMatchObject({ ok: true, value: { kind: "recreated", discarded: [] } });
    expect(mutations(calls)).toEqual([`stop ${ID}`, `rename ${ID} ${BACKUP}`, recreateArgv.join(" "), `rm ${ID}`]);
  });

  it("still lists a real change under /var next to the login records", async () => {
    const { provider, calls } = setup(recreateScript(diff([...START_WRITES, ...LOGIN_RECORDS, "C /var/lib", "A /var/lib/foo"])));
    expect(await provider.recreate("alpha", false)).toEqual({
      ok: true,
      value: {
        kind: "refused",
        home: "/home/sandbox",
        changes: [
          { kind: "C", path: "/var" },
          { kind: "C", path: "/var/lib" },
          { kind: "A", path: "/var/lib/foo" },
        ],
      },
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("stops the new container of a stopped hand before it removes the old one", async () => {
    const { provider, calls } = setup(recreateScript({ [key("stop", ID2)]: ok() }, "exited"));
    const result = await provider.recreate("alpha", false);
    expect(result).toMatchObject({ ok: true, value: { kind: "recreated", hand: { id: ID2, status: "exited", sshDest: null } } });
    expect(mutations(calls)).toEqual([`rename ${ID} ${BACKUP}`, recreateArgv.join(" "), `stop ${ID2}`, `rm ${ID}`]);
    expect(calls.filter((c) => c.args[0] === "exec").map((c) => ["docker", ...c.args].join(" "))).toEqual([probe("alpha"), seed("alpha")]);
  });

  it("rolls back a stopped hand when the new container does not stop", async () => {
    const { provider, calls } = setup(
      recreateScript(
        {
          [key("stop", ID2)]: { status: 1, stderr: "Error: stuck\n" },
          [key("rm", "-f", ID2)]: ok(),
          [key("rename", ID, "alpha")]: ok(),
        },
        "exited",
      ),
    );
    expect(await provider.recreate("alpha", false)).toEqual({
      ok: false,
      error: "docker stop failed with status 1: Error: stuck; the old container of hand alpha is back",
    });
    expect(mutations(calls)).toEqual([
      `rename ${ID} ${BACKUP}`,
      recreateArgv.join(" "),
      `stop ${ID2}`,
      `rm -f ${ID2}`,
      `rename ${ID} alpha`,
    ]);
  });

  it("restores the backup of an interrupted recreate when no container holds the hand name", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: noSuch("alpha"),
      [inspect(BACKUP)]: inspectLine({ name: BACKUP, handName: "alpha", spec: "n4", state: "exited", mode: "host" }),
      [key("rename", ID, "alpha")]: ok(),
    });
    expect(await provider.recreate("alpha", true)).toEqual({ ok: true, value: { kind: "restored" } });
    expect(mutations(calls)).toEqual([`rename ${ID} alpha`]);
  });

  it("refuses when the hand name and the backup of an interrupted recreate both hold a container", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: inspectLine({ id: ID2, name: "alpha", spec: "n4", mode: "host" }),
      [inspect(BACKUP)]: inspectLine({ name: BACKUP, handName: "alpha", spec: "n4", state: "exited", mode: "host" }),
    });
    expect(await provider.recreate("alpha", true)).toEqual({
      ok: false,
      error: `hand alpha has an interrupted recreate: alpha (${ID2}) and ${BACKUP} (${ID}) both exist; check alpha, then run docker rm ${BACKUP}`,
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("ignores a backup name that carries the labels of another hand", async () => {
    const { provider, calls } = setup(
      recreateScript({ [inspect(BACKUP)]: inspectLine({ id: ID2, name: BACKUP, handName: "other", state: "exited" }) }),
    );
    expect(await provider.recreate("alpha", false)).toMatchObject({ ok: true, value: { kind: "recreated" } });
    expect(mutations(calls)).not.toContain(`rename ${ID2} alpha`);
  });
});

describe("docker provider graduation to a brain", () => {
  const BACKUP = "alpha-recreate-old";
  const START_WRITES = ["C /etc", "C /etc/ssh", "A /etc/ssh/agro-host", "C /run", "A /run/sshd", "A /run/sshd.pid", "C /home/sandbox"];
  const GUARD_DIFF = [
    "C /etc/group",
    "A /etc/group-",
    "C /etc/gshadow",
    "A /etc/gshadow-",
    "A /etc/claude-code",
    "A /etc/claude-code/managed-settings.json",
    "C /usr",
    "C /usr/local",
    "C /usr/local/bin",
    "A /usr/local/bin/cc-safety-net",
    "A /usr/local/bin/ccsn",
    "A /run/docker.sock",
    "C /usr/local/lib",
    "C /usr/local/lib/node_modules",
    "A /usr/local/lib/node_modules/cc-safety-net",
    "A /usr/local/lib/node_modules/cc-safety-net/package.json",
  ];
  const diff = (lines: string[]) => ({ [key("diff", ID)]: ok(`${lines.join("\n")}\n`) });
  const brainArgv = (network: string[]) => runArgv("alpha", "n4", network, IMAGE, "brain");
  const graduatedArgv = brainArgv(["-p", "127.0.0.1::22"]);
  const socketMounts = { [mounts(ID)]: homeMounts("alpha_workspace", SOCKET_MOUNT) };

  function graduationScript(extra: Script = {}): Script {
    return {
      [inspect("alpha")]: inspectLine({ name: "alpha", spec: "n4", mode: "host" }),
      [inspect(BACKUP)]: noSuch(BACKUP),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      ...diff(START_WRITES),
      [key("stop", ID)]: ok(),
      [key("rename", ID, BACKUP)]: ok(),
      [key(...graduatedArgv)]: ok(`${ID2}\n`),
      [probe("alpha")]: ok(),
      [brainProbe("alpha")]: ok(),
      [seed("alpha")]: ok(),
      [key("rm", ID)]: ok(),
      [port("alpha")]: ok("127.0.0.1:49300\n"),
      ...extra,
    };
  }

  it("mounts the host Docker socket, keeps the name and the volume, and reports the socket", async () => {
    const { provider, calls } = setup(graduationScript());
    const result = await provider.recreate("alpha", false, true);
    expect(result).toMatchObject({ ok: true, value: { kind: "recreated", dockerSocket: true, discarded: [], hand: { id: ID2, name: "alpha" } } });
    expect(mutations(calls)).toEqual([`stop ${ID}`, `rename ${ID} ${BACKUP}`, graduatedArgv.join(" "), `rm ${ID}`]);
    expect(graduatedArgv).toEqual(
      expect.arrayContaining(["--name", "alpha", "-v", "alpha_workspace:/home/sandbox", "-v", "/var/run/docker.sock:/var/run/docker.sock"]),
    );
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "rm")).toBe(false);
  });

  it("starts the brain with docker-init as PID 1 and the brain start script", async () => {
    const { provider, calls } = setup(graduationScript());
    expect(await provider.recreate("alpha", false, true)).toMatchObject({ ok: true });
    const run = dockerRuns(calls)[0];
    expect(run.slice(run.indexOf("--init") - 2, run.indexOf("--init") + 1)).toEqual(["--restart", "unless-stopped", "--init"]);
    expect(run.slice(-4)).toEqual(["sh", IMAGE, "-c", BRAIN_START_SCRIPT]);
  });

  it("starts a plain hand without the socket, the guard settings, or the guard script", async () => {
    const { provider, calls } = setup({ ...graduationScript(), [key(...runArgv("alpha", "n4", ["-p", "127.0.0.1::22"]))]: ok(`${ID2}\n`) });
    expect(await provider.recreate("alpha", false)).toMatchObject({ ok: true, value: { kind: "recreated", dockerSocket: false } });
    const run = dockerRuns(calls)[0];
    expect(run.join(" ")).not.toContain("docker.sock");
    expect(run.join(" ")).not.toContain("AGRO_GUARD_SETTINGS");
    expect(run.at(-1)).toBe(START_SCRIPT);
  });

  it("refuses changes outside /home/sandbox before any root install and mounts no socket", async () => {
    const { provider, calls } = setup(graduationScript(diff([...START_WRITES, "C /root", "A /root/.vscode-server"])));
    expect(await provider.recreate("alpha", false, true)).toEqual({
      ok: true,
      value: { kind: "refused", home: "/home/sandbox", changes: [{ kind: "C", path: "/root" }, { kind: "A", path: "/root/.vscode-server" }] },
    });
    expect(mutations(calls)).toEqual([]);
    expect(calls.some((c) => c.args[0] === "exec")).toBe(false);
  });

  it("keeps the socket on a later plain recreate of a brain and ignores the writes of the guard install", async () => {
    const { provider, calls } = setup(graduationScript({ ...socketMounts, ...diff([...START_WRITES, ...GUARD_DIFF]) }));
    expect(await provider.recreate("alpha", false)).toMatchObject({ ok: true, value: { kind: "recreated", dockerSocket: true, discarded: [] } });
    expect(mutations(calls)).toEqual([`stop ${ID}`, `rename ${ID} ${BACKUP}`, graduatedArgv.join(" "), `rm ${ID}`]);
  });

  it("still refuses the guard paths on a hand without the socket", async () => {
    const { provider, calls } = setup(graduationScript(diff([...START_WRITES, "A /etc/claude-code", "A /etc/claude-code/managed-settings.json"])));
    expect(await provider.recreate("alpha", false, true)).toEqual({
      ok: true,
      value: {
        kind: "refused",
        home: "/home/sandbox",
        changes: [
          { kind: "C", path: "/etc" },
          { kind: "A", path: "/etc/claude-code" },
          { kind: "A", path: "/etc/claude-code/managed-settings.json" },
        ],
      },
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("lists a real change next to the guard writes of a brain", async () => {
    const { provider } = setup(graduationScript({ ...socketMounts, ...diff([...START_WRITES, ...GUARD_DIFF, "A /usr/local/bin/tool"]) }));
    expect(await provider.recreate("alpha", false)).toEqual({
      ok: true,
      value: {
        kind: "refused",
        home: "/home/sandbox",
        changes: [
          { kind: "C", path: "/usr" },
          { kind: "C", path: "/usr/local" },
          { kind: "C", path: "/usr/local/bin" },
          { kind: "A", path: "/usr/local/bin/tool" },
        ],
      },
    });
  });

  it("rolls back to the hand without the socket when sshd never starts behind the guard install", async () => {
    const { provider, calls } = setup(
      graduationScript({
        [brainProbe("alpha")]: { status: 1, stdout: "", stderr: "" },
        [key("rm", "-f", ID2)]: ok(),
        [key("rename", ID, "alpha")]: ok(),
        [key("start", ID)]: ok(),
      }),
    );
    expect(await provider.recreate("alpha", false, true)).toEqual({
      ok: false,
      error: "sshd did not start in hand alpha within 180 s; the old container of hand alpha is back",
    });
    expect(mutations(calls)).toEqual([`stop ${ID}`, `rename ${ID} ${BACKUP}`, graduatedArgv.join(" "), `rm -f ${ID2}`, `rename ${ID} alpha`, `start ${ID}`]);
  });

  it("waits 180 s for sshd on a graduation and 30 s on a plain hand recreate", async () => {
    const brain = setup(graduationScript());
    expect(await brain.provider.recreate("alpha", false, true)).toMatchObject({ ok: true });
    expect(brain.calls.filter((c) => c.args.includes(BRAIN_PROBE_SCRIPT))).toHaveLength(1);
    expect(brain.calls.some((c) => c.args.includes(PROBE_SCRIPT))).toBe(false);
    const hand = setup({ ...graduationScript(), [key(...runArgv("alpha", "n4", ["-p", "127.0.0.1::22"]))]: ok(`${ID2}\n`) });
    expect(await hand.provider.recreate("alpha", false)).toMatchObject({ ok: true });
    expect(hand.calls.filter((c) => c.args.includes(PROBE_SCRIPT))).toHaveLength(1);
    expect(hand.calls.some((c) => c.args.includes(BRAIN_PROBE_SCRIPT))).toBe(false);
  });

  it.each([
    ["a custom DOCKER_HOST", { DOCKER_HOST: "unix:///home/sandbox/.colima/default/docker.sock" }, {}],
    ["a rootless docker context", {}, { [CONTEXT]: ok("unix:///run/user/1000/docker.sock\n") }],
  ])("refuses to graduate a hand through %s and changes nothing", async (_, env, extra) => {
    const { provider, calls } = setup(graduationScript(extra), { env: { PATH: "/usr/bin", ...env } });
    const result = await provider.recreate("alpha", false, true);
    expect(result).toMatchObject({ ok: false });
    expect(result.ok ? "" : result.error).toMatch(/^a brain mounts \/var\/run\/docker\.sock, but the Docker endpoint is unix:\/\/\/(home|run)\//);
    expect(mutations(calls)).toEqual([]);
  });
});

describe("docker brain start script", () => {
  const steps = BRAIN_START_SCRIPT.split(" && ");
  const at = (text: string) => steps.findIndex((step) => step.includes(text));

  it("installs the guards as root, then opens the socket to the docker group, then starts sshd", () => {
    expect(BRAIN_START_SCRIPT.endsWith(START_SCRIPT)).toBe(true);
    expect(at("npm install --global --prefix /usr/local")).toBeGreaterThanOrEqual(0);
    expect(at("npm install --global --prefix /usr/local")).toBeLessThan(at("/etc/claude-code/managed-settings.json"));
    expect(at("/etc/claude-code/managed-settings.json")).toBeLessThan(at("/var/run/docker.sock"));
    expect(at("/var/run/docker.sock")).toBeLessThan(at("exec /usr/sbin/sshd"));
    expect(BRAIN_START_SCRIPT).toContain("cc-safety-net@2.6.8");
    expect(BRAIN_START_SCRIPT).toContain("install -d -m 755 -o root -g root /etc/claude-code");
    expect(BRAIN_START_SCRIPT).toContain("chmod 644 /etc/claude-code/managed-settings.json");
    expect(BRAIN_START_SCRIPT).toContain("test -x /usr/local/bin/cc-safety-net");
  });

  it("keeps the root npm install out of the node compile cache in /tmp", () => {
    expect(steps[at("npm install --global")]).toContain("NODE_DISABLE_COMPILE_CACHE=1 npm install --global");
  });

  it("runs the root npm install without package install scripts", () => {
    expect(steps[at("npm install --global")]).toMatch(/npm install --global [^;]*--ignore-scripts[^;]* cc-safety-net@/);
  });

  it("wires cc-safety-net into Claude Code from the root-owned managed settings", () => {
    const settings = JSON.parse(GUARD_SETTINGS) as { hooks: { PreToolUse: unknown[] } };
    expect(settings.hooks.PreToolUse).toEqual([
      {
        matcher: "Bash",
        hooks: [{ type: "command", command: `sh -c '[ "$CC_SAFETY_NET_OFF" = "1" ] || exec /usr/local/bin/cc-safety-net hook --claude-code'` }],
      },
    ]);
  });

  it("pins the cc-safety-net version of the agro image", () => {
    const dockerfile = readFileSync(join(import.meta.dirname, "../../../../../../.devcontainer/Dockerfile"), "utf8");
    const pins = [...dockerfile.matchAll(/cc-safety-net@([0-9][^\s]*)/g)].map((match) => match[1]);
    expect(pins).toEqual([SAFETY_NET_VERSION]);
    expect(BRAIN_START_SCRIPT).toContain(`cc-safety-net@${SAFETY_NET_VERSION}`);
  });

  it("passes the shell syntax check", () => {
    expect(spawnSync("sh", ["-n", "-c", BRAIN_START_SCRIPT], { encoding: "utf8" }).status).toBe(0);
  });

  it("restores the gateway sessions in the background after the guards and the socket step, before sshd", () => {
    const restore = `{ ( ${GATEWAY_RESTORE_SCRIPT} ) </dev/null & }`;
    expect(BRAIN_START_SCRIPT).toContain(` && ${restore} && ${START_SCRIPT}`);
    expect(BRAIN_START_SCRIPT.indexOf(restore)).toBeGreaterThan(BRAIN_START_SCRIPT.lastIndexOf("/var/run/docker.sock"));
    expect(BRAIN_START_SCRIPT.indexOf(restore)).toBeLessThan(BRAIN_START_SCRIPT.indexOf("exec /usr/sbin/sshd"));
    expect(START_SCRIPT_UNDER_TEST).not.toContain("gateway");
  });

  it("reads the gateway state and runs the cached CLI of the home volume as sandbox from the harness folder, skipping pi", () => {
    expect(GATEWAY_RESTORE_SCRIPT).toContain("for b in hermes openclaw;");
    expect(GATEWAY_RESTORE_SCRIPT).not.toContain("for b in pi");
    expect(GATEWAY_RESTORE_SCRIPT).toContain("/home/sandbox/.pi/gateway/$b.state");
    expect(GATEWAY_RESTORE_SCRIPT).toContain("cd /home/sandbox/.agro/workspaces/harness");
    expect(GATEWAY_RESTORE_SCRIPT).toContain('gosu sandbox bash -lc "exec /home/sandbox/.agro/cli/current/node_modules/.bin/agro gateway $b"');
  });
});

describe("docker brain gateway restore on a local home", () => {
  function withHome(body: (home: string, fakebin: string) => void) {
    const home = mkdtempSync(join(tmpdir(), "agro-brain-restore-"));
    try {
      const fakebin = join(home, "fakebin");
      mkdirSync(fakebin);
      writeFileSync(join(fakebin, "gosu"), '#!/bin/sh\nshift\nexec "$@"\n', { mode: 0o755 });
      mkdirSync(join(home, ".pi", "gateway"), { recursive: true });
      mkdirSync(join(home, ".agro", "workspaces", "harness"), { recursive: true });
      body(home, fakebin);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  }

  function cachedCli(home: string, body: string) {
    const bin = join(home, ".agro", "cli", "0.50.0", "node_modules", ".bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, "agro"), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
    symlinkSync("0.50.0", join(home, ".agro", "cli", "current"));
  }

  function restore(home: string, fakebin: string) {
    return spawnSync("sh", ["-c", GATEWAY_RESTORE_SCRIPT.replaceAll("/home/sandbox", home)], {
      encoding: "utf8",
      env: { HOME: home, PATH: `${fakebin}:/usr/bin:/bin` },
    });
  }

  const calls = (home: string) => (existsSync(join(home, "calls")) ? readFileSync(join(home, "calls"), "utf8") : "");

  it("starts each non-pi gateway that has a state file, through the cached CLI, from the harness folder, and skips pi", () => {
    withHome((home, fakebin) => {
      cachedCli(home, `printf '%s %s\\n' "$PWD" "$*" >> ${home}/calls`);
      writeFileSync(join(home, ".pi", "gateway", "pi.state"), "backend=pi\n");
      writeFileSync(join(home, ".pi", "gateway", "openclaw.state"), "backend=openclaw\n");
      writeFileSync(join(home, ".pi", "gateway", "hermes.heartbeat"), "1\n");
      const result = restore(home, fakebin);
      expect(result.status, result.stderr).toBe(0);
      const harness = join(home, ".agro", "workspaces", "harness");
      expect(calls(home)).toBe(`${harness} gateway openclaw\n`);
    });
  });

  it("starts nothing without gateway state", () => {
    withHome((home, fakebin) => {
      cachedCli(home, `printf '%s\\n' "$*" >> ${home}/calls`);
      const result = restore(home, fakebin);
      expect(result.status).toBe(0);
      expect(calls(home)).toBe("");
    });
  });

  it("starts nothing and exits 0 without the cached CLI", () => {
    withHome((home, fakebin) => {
      writeFileSync(join(home, ".pi", "gateway", "hermes.state"), "backend=hermes\n");
      const result = restore(home, fakebin);
      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
    });
  });

  it("reports a failed gateway and still restores the next one", () => {
    withHome((home, fakebin) => {
      cachedCli(home, `printf '%s\\n' "$*" >> ${home}/calls; [ "$2" != hermes ]`);
      writeFileSync(join(home, ".pi", "gateway", "hermes.state"), "backend=hermes\n");
      writeFileSync(join(home, ".pi", "gateway", "openclaw.state"), "backend=openclaw\n");
      const result = restore(home, fakebin);
      expect(result.status).toBe(0);
      expect(result.stderr).toContain("gateway hermes was not restored");
      expect(calls(home)).toBe("gateway hermes\ngateway openclaw\n");
    });
  });
});

describe("docker provider create of a brain on the host", () => {
  const brainRunArgv = () => createdArgv("alpha", "n4", ["-p", "127.0.0.1::22"], IMAGE, "brain");

  it("runs mifunetu in host mode with the socket, the home folder, docker-init, and the brain start script", async () => {
    const { provider, calls } = setup(createScript("alpha", { [key(...brainRunArgv())]: ok(`${ID}\n`) }));
    const result = await provider.create({ name: "alpha", dockerSocket: true }, silent);
    expect(result).toMatchObject({ ok: true, value: { id: ID, name: "alpha", sshDest: "sandbox@127.0.0.1", sshPort: 49153 } });
    const run = nodeRuns(calls)[0];
    expect(run).toEqual(brainRunArgv());
    expect(run.slice(run.indexOf("--init") - 2, run.indexOf("--init") + 1)).toEqual(["--restart", "unless-stopped", "--init"]);
    expect(run).toEqual(expect.arrayContaining(["--mount", bindOf(defaultFolder("alpha")), "-v", "/var/run/docker.sock:/var/run/docker.sock", "-p", "127.0.0.1::22"]));
    expect(run).toContain("agro.hand.mode=host");
  });

  it("installs agro with the pinned install as sandbox only after sshd listens, so the guards run first", async () => {
    const { provider, calls } = setup(createScript("alpha", { [key(...brainRunArgv())]: ok(`${ID}\n`) }));
    expect((await provider.create({ name: "alpha", dockerSocket: true }, silent)).ok).toBe(true);
    const execs = calls.filter((c) => c.args[0] === "exec").map((c) => ["docker", ...c.args].join(" "));
    expect(execs).toEqual([brainProbe("alpha"), seed("alpha"), ...installs("alpha")]);
    expect(BRAIN_START_SCRIPT.indexOf("cc-safety-net@")).toBeLessThan(BRAIN_START_SCRIPT.indexOf("exec /usr/sbin/sshd"));
    expect(scriptOf("record")).toContain("install-set.json");
  });

  it("installs the user-space guard with the CLI and keeps the root guard of the brain start script", async () => {
    const { provider, calls } = setup(createScript("alpha", { [key(...brainRunArgv())]: ok(`${ID}\n`) }));
    expect((await provider.create({ name: "alpha", dockerSocket: true }, silent)).ok).toBe(true);
    expect(calls.map((c) => ["docker", ...c.args].join(" "))).toContain(installStep("alpha", "install"));
    expect(scriptOf("install")).toContain(`--save-exact @mifune/agro@${VERSION} cc-safety-net@${SAFETY_NET_VERSION}`);
    const start = nodeRuns(calls)[0].at(-1);
    expect(start).toBe(BRAIN_START_SCRIPT);
    expect(start).toContain("npm install --global --prefix /usr/local");
    expect(start).toContain(`cc-safety-net@${SAFETY_NET_VERSION}`);
    expect(start).toContain("/etc/claude-code/managed-settings.json");
  });

  it("removes the container and keeps the folder of a brain whose guard step stops the start before sshd", async () => {
    const { provider, calls } = setup(
      createScript("alpha", { ...CLEANUP_OK, [key(...brainRunArgv())]: ok(`${ID}\n`), [brainProbe("alpha")]: { status: 1, stderr: "" } }),
    );
    const result = await provider.create({ name: "alpha", dockerSocket: true }, silent);
    expect(result).toEqual({ ok: false, error: `sshd did not start in hand alpha within 180 s${folderStays("alpha")}` });
    expect(mutations(calls).slice(2)).toEqual([`rm -f ${ID}`]);
    expect(calls.some((c) => c.args[0] === "exec" && c.args.includes("bash"))).toBe(false);
  });

  it("mounts no socket for a plain create", async () => {
    const { provider, calls } = setup(createScript("alpha", { [hostRun("alpha")]: ok(`${ID}\n`) }));
    expect((await provider.create({ name: "alpha", dockerSocket: false }, silent)).ok).toBe(true);
    expect(nodeRuns(calls)[0].join(" ")).not.toContain("docker.sock");
  });

  it("waits 30 s for sshd on a plain create", async () => {
    const { provider, calls } = setup(createScript("alpha", { ...CLEANUP_OK, [hostRun("alpha")]: ok(`${ID}\n`), [probe("alpha")]: { status: 1, stderr: "" } }));
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({ ok: false, error: `sshd did not start in hand alpha within 30 s${folderStays("alpha")}` });
    expect(calls.some((c) => c.args.includes(BRAIN_PROBE_SCRIPT))).toBe(false);
  });

  it.each([
    ["a custom DOCKER_HOST", { DOCKER_HOST: "unix:///home/sandbox/.colima/default/docker.sock" }, {}],
    ["a rootless docker context", {}, { [CONTEXT]: ok("unix:///run/user/1000/docker.sock\n") }],
  ])("refuses --docker-socket through %s and creates nothing", async (_, env, extra) => {
    const { provider, calls } = setup(createScript("alpha", { [key(...brainRunArgv())]: ok(`${ID}\n`), ...extra }), {
      env: { PATH: "/usr/bin", ...env },
    });
    const result = await provider.create({ name: "alpha", dockerSocket: true }, silent);
    expect(result).toMatchObject({ ok: false });
    expect(result.ok ? "" : result.error).toMatch(
      /^a brain mounts \/var\/run\/docker\.sock, but the Docker endpoint is unix:\/\/\/(home|run)\/.*; run Docker at unix:\/\/\/var\/run\/docker\.sock, or create the node without --profile brain$/,
    );
    expect(mutations(calls)).toEqual([]);
  });

  it.each([
    ["the default DOCKER_HOST", { DOCKER_HOST: "unix:///var/run/docker.sock" }, {}],
    ["the default docker context", {}, { [CONTEXT]: ok("unix:///var/run/docker.sock\n") }],
    ["an empty docker context endpoint", {}, {}],
  ])("allows --docker-socket through %s", async (_, env, extra) => {
    const { provider } = setup(createScript("alpha", { [key(...brainRunArgv())]: ok(`${ID}\n`), ...extra }), {
      env: { PATH: "/usr/bin", ...env },
    });
    expect((await provider.create({ name: "alpha", dockerSocket: true }, silent)).ok).toBe(true);
  });

  it("allows a plain create through a custom unix endpoint", async () => {
    const { provider } = setup(createScript("alpha", { [hostRun("alpha")]: ok(`${ID}\n`) }), {
      env: { PATH: "/usr/bin", DOCKER_HOST: "unix:///home/sandbox/.colima/default/docker.sock" },
    });
    expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(true);
  });
});

describe("docker provider create on an existing home volume", () => {
  const VOLUME = "agro-sbx-old_workspace";
  const NAME = "agro-sbx-old";
  const VOLUME_INSPECT = key("volume", "inspect", "--format", "{{.Name}}", VOLUME);
  const VOLUME_USERS = key("ps", "-a", "--filter", `volume=${VOLUME}`, "--format", "{{.Names}}");
  const cliProbe = (name: string) => key("exec", "--user", "sandbox", name, "test", "-x", "/home/sandbox/.local/bin/agro");
  const movedArgv = (name: string, socket: boolean) =>
    withMountedLabel(onVolume(runArgv(name, "n4", ["-p", "127.0.0.1::22"], IMAGE, socket ? "brain" : "hand"), `${name}_workspace`, VOLUME));
  const movedScript = (extra: Script = {}): Script =>
    createScript(NAME, {
      [VOLUME_INSPECT]: ok(`${VOLUME}\n`),
      [volumeLabels(NAME)]: ok("\t\n"),
      [VOLUME_USERS]: ok(""),
      [cliProbe(NAME)]: { status: 1, stdout: "", stderr: "" },
      [key(...movedArgv(NAME, true))]: ok(`${ID}\n`),
      ...extra,
    });
  const execs = (calls: Call[]) => calls.filter((c) => c.args[0] === "exec").map((c) => ["docker", ...c.args].join(" "));

  it("mounts the volume at /home/sandbox with the socket, creates no hand volume, and installs agro into a home without the CLI", async () => {
    const { provider, calls } = setup(movedScript());
    const result = await provider.create({ name: NAME, dockerSocket: true, volume: VOLUME }, silent);
    expect(result).toMatchObject({ ok: true, value: { id: ID, name: NAME, sshDest: "sandbox@127.0.0.1" } });
    expect(dockerRuns(calls)).toEqual([movedArgv(NAME, true)]);
    expect(mutations(calls)).toEqual([movedArgv(NAME, true).join(" ")]);
    expect(execs(calls)).toEqual([brainProbe(NAME), seed(NAME), cliProbe(NAME), ...installs(NAME)]);
    const order = calls.map((c) => ["docker", ...c.args].join(" "));
    expect(order.indexOf(VOLUME_USERS)).toBeLessThan(order.indexOf(key(...movedArgv(NAME, true))));
  });

  it("installs the pinned guard with the CLI into a moved brain home without the CLI", async () => {
    const { provider, calls } = setup(movedScript());
    expect((await provider.create({ name: NAME, dockerSocket: true, volume: VOLUME }, silent)).ok).toBe(true);
    expect(execs(calls)).toContain(installStep(NAME, "install"));
    expect(scriptOf("install")).toContain(`cc-safety-net@${SAFETY_NET_VERSION}`);
    expect(dockerRuns(calls)[0].at(-1)).toBe(BRAIN_START_SCRIPT);
  });

  it("keeps the CLI of a home that already has it and runs no install", async () => {
    const { provider, calls } = setup(movedScript({ [cliProbe(NAME)]: ok() }));
    expect((await provider.create({ name: NAME, dockerSocket: true, volume: VOLUME }, silent)).ok).toBe(true);
    expect(execs(calls)).toEqual([brainProbe(NAME), seed(NAME), cliProbe(NAME)]);
  });

  it("mounts the volume without the socket for a hand", async () => {
    const { provider, calls } = setup(movedScript({ [key(...movedArgv(NAME, false))]: ok(`${ID}\n`) }));
    expect((await provider.create({ name: NAME, volume: VOLUME }, silent)).ok).toBe(true);
    expect(dockerRuns(calls)).toEqual([movedArgv(NAME, false)]);
  });

  it.each([
    ["a running container", "agro-sbx-old\n"],
    ["a stopped container and another", "agro-sbx-old\nagro-hand-other\n"],
  ])("refuses a volume that %s uses and creates nothing", async (_, users) => {
    const { provider, calls } = setup(movedScript({ [VOLUME_USERS]: ok(users) }));
    const result = await provider.create({ name: NAME, dockerSocket: true, volume: VOLUME }, silent);
    expect(result).toEqual({
      ok: false,
      error: `refusing to mount volume ${VOLUME}: it is in use by ${users.trim().split("\n").join(", ")}; remove the container and keep the volume: docker rm -f <container> for a hand, or on the host, agro node destroy <name> --provider docker --keep-volume for a brain and agro node destroy <name> --keep-volume for a registered sandbox`,
    });
    expect(mutations(calls)).toEqual([]);
    expect(execs(calls)).toEqual([]);
  });

  it("refuses a volume that does not exist and creates nothing", async () => {
    const { provider, calls } = setup(movedScript({ [VOLUME_INSPECT]: noVolume(VOLUME) }));
    const result = await provider.create({ name: NAME, dockerSocket: true, volume: VOLUME }, silent);
    expect(result).toEqual({ ok: false, error: `no volume named ${VOLUME}; list the volumes with docker volume ls` });
    expect(mutations(calls)).toEqual([]);
  });

  it.each(["./home", "-v", "a"])("refuses %j, which is not a volume name and not an absolute path, and runs nothing", async (volume) => {
    const { provider, calls } = setup(movedScript());
    const result = await provider.create({ name: NAME, dockerSocket: true, volume }, silent);
    expect(result).toEqual({ ok: false, error: `--volume must be a Docker volume name or an absolute host path (got "${volume}")` });
    expect(calls).toEqual([]);
  });

  it("removes its container and keeps the volume when the start fails", async () => {
    const { provider, calls } = setup(movedScript({ ...CLEANUP_OK, [brainProbe(NAME)]: { status: 1, stderr: "" } }));
    const result = await provider.create({ name: NAME, dockerSocket: true, volume: VOLUME }, silent);
    expect(result).toEqual({ ok: false, error: `sshd did not start in hand ${NAME} within 180 s` });
    expect(mutations(calls)).toEqual([movedArgv(NAME, true).join(" "), `rm -f ${ID}`]);
  });

  it.each([
    ["a brain", true, `agro node destroy ${NAME} --provider docker --keep-volume`],
    ["a hand", false, `agro node destroy ${NAME} --provider docker`],
  ])("names a removal that keeps the mounted volume when the container of %s stays", async (_, socket, removal) => {
    const { provider } = setup(
      movedScript({
        [key(...movedArgv(NAME, socket))]: ok(`${ID}\n`),
        [seed(NAME)]: { status: 1, stderr: "sh: denied\n" },
        [key("rm", "-f", ID)]: { status: 1, stderr: "permission denied\n" },
      }),
    );
    expect(await provider.create({ name: NAME, dockerSocket: socket, volume: VOLUME }, silent)).toEqual({
      ok: false,
      error: `zshrc seed on hand ${NAME} failed: docker exec failed with status 1: sh: denied; cleanup failed: docker rm failed with status 1: permission denied; run ${removal}`,
    });
  });

  it.each([
    ["the agro probe", { [cliProbe(NAME)]: { status: 125, stderr: "daemon: timeout\n" } }],
    ["the agro install", { [install(NAME)]: { status: 1, stderr: "npm ERR! boom\n" } }],
  ])("names a destroy that keeps the mounted volume of a brain when %s fails", async (_, extra: Script) => {
    const { provider } = setup(movedScript(extra));
    const result = await provider.create({ name: NAME, dockerSocket: true, volume: VOLUME }, silent);
    if (result.ok) throw new Error("expected a failure");
    expect(result.error).toMatch(new RegExp(`; the hand container stays; run agro node destroy ${NAME} --provider docker --keep-volume$`));
  });

  it("mounts a kept volume of the same node name without a collision", async () => {
    const { provider, calls } = setup(movedScript({ [volumeLabels(NAME)]: ok(`1\t${NAME}\n`) }));
    expect((await provider.create({ name: NAME, dockerSocket: true, volume: VOLUME }, silent)).ok).toBe(true);
    expect(mutations(calls)).toEqual([movedArgv(NAME, true).join(" ")]);
  });

  it("mounts a kept legacy volume on a node of the same name", async () => {
    const legacy = `agro-hand-${NAME}`;
    const argv = onVolume(movedArgv(NAME, true), VOLUME, legacy);
    const { provider, calls } = setup(
      movedScript({
        [volumeNamed(legacy)]: ok(`${legacy}\n`),
        [labelsOf(legacy)]: ok(`1\t${NAME}\n`),
        [volumeLabels(NAME)]: noVolume(VOLUME),
        [key("ps", "-a", "--filter", `volume=${legacy}`, "--format", "{{.Names}}")]: ok(""),
        [key(...argv)]: ok(`${ID}\n`),
      }),
    );
    expect((await provider.create({ name: NAME, dockerSocket: true, volume: legacy }, silent)).ok).toBe(true);
    expect(mutations(calls)).toEqual([argv.join(" ")]);
  });

  it("refuses --volume when another volume form of the node name exists", async () => {
    const legacy = `agro-hand-${NAME}`;
    const { provider, calls } = setup(movedScript({ [labelsOf(legacy)]: ok(`1\t${NAME}\n`) }));
    expect(await provider.create({ name: NAME, dockerSocket: true, volume: VOLUME }, silent)).toEqual({
      ok: false,
      error: `a volume named ${legacy} already exists; ${volumeRemedy(legacy)}`,
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("names agro node destroy for a hand on a mounted volume when the install fails", async () => {
    const { provider } = setup(
      movedScript({ [key(...movedArgv(NAME, false))]: ok(`${ID}\n`), [install(NAME)]: { status: 1, stderr: "npm ERR! boom\n" } }),
    );
    const result = await provider.create({ name: NAME, volume: VOLUME }, silent);
    expect(!result.ok && result.error).toMatch(new RegExp(`; the hand container stays; run agro node destroy ${NAME} --provider docker$`));
  });

  it.each([VOLUME, "alpha_workspace", "agro-hand-alpha"])("destroy of a hand keeps the volume %s that --volume mounted, even with labels that name the hand", async (volume) => {
    const { provider, calls } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha", volume: "mounted" }),
      [mounts(ID)]: homeMounts(volume),
      [key("rm", "-f", ID)]: ok(),
      [labelsOf(volume)]: ok("1\talpha\n"),
      [key("volume", "rm", volume)]: ok(),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`]);
  });

  it.each([
    ["a hand", false],
    ["a graduated hand", true],
  ])("recreate of %s carries the mounted volume label on", async (_, toBrain) => {
    const backup = "alpha-recreate-old";
    const argv = movedArgv("alpha", toBrain);
    const { provider, calls } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha", mode: "host", volume: "mounted" }),
      [inspect(backup)]: noSuch(backup),
      [mounts(ID)]: homeMounts(VOLUME),
      [VOLUME_INSPECT]: ok(`${VOLUME}\n`),
      [key("diff", ID)]: ok(""),
      [key("stop", ID)]: ok(),
      [key("rename", ID, backup)]: ok(),
      [key(...argv)]: ok(`${ID2}\n`),
      [probe("alpha")]: ok(),
      [brainProbe("alpha")]: ok(),
      [seed("alpha")]: ok(),
      [key("rm", ID)]: ok(),
    });
    expect((await provider.recreate("alpha", false, toBrain)).ok).toBe(true);
    expect(argv).toContain("agro.hand.volume=mounted");
    expect(dockerRuns(calls)).toEqual([argv]);
  });

  it("fork of a node on that volume clears the label that the fork image inherits", async () => {
    const { provider, calls } = setup(forkScript({ [inspect("alpha")]: inspectLine({ name: "alpha", state: "exited", volume: "mounted" }) }));
    expect((await provider.fork("alpha", { name: "copy" }, silent)).ok).toBe(true);
    expect(dockerRuns(calls).at(-1)).toContain("agro.hand.volume=");
    expect(dockerRuns(calls).at(-1)).not.toContain("agro.hand.volume=mounted");
  });

  it("destroy of a hand on that volume removes the container and keeps the volume", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha" }),
      [mounts(ID)]: homeMounts(VOLUME),
      [key("rm", "-f", ID)]: ok(),
      [labelsOf(VOLUME)]: ok("\t\n"),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`]);
  });

  it("recreate of a brain on that volume mounts the same volume and keeps the socket", async () => {
    const BACKUP = "alpha-recreate-old";
    const argv = movedArgv("alpha", true);
    const { provider, calls } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha", mode: "host", volume: "mounted" }),
      [inspect(BACKUP)]: noSuch(BACKUP),
      [mounts(ID)]: homeMounts(VOLUME, SOCKET_MOUNT),
      [VOLUME_INSPECT]: ok(`${VOLUME}\n`),
      [key("diff", ID)]: ok(""),
      [key("stop", ID)]: ok(),
      [key("rename", ID, BACKUP)]: ok(),
      [key(...argv)]: ok(`${ID2}\n`),
      [brainProbe("alpha")]: ok(),
      [seed("alpha")]: ok(),
      [key("rm", ID)]: ok(),
      [port("alpha")]: ok("127.0.0.1:49300\n"),
    });
    expect(await provider.recreate("alpha", false)).toMatchObject({ ok: true, value: { kind: "recreated", dockerSocket: true } });
    expect(mutations(calls)).toEqual([`stop ${ID}`, `rename ${ID} ${BACKUP}`, argv.join(" "), `rm ${ID}`]);
  });
});

describe("docker provider profiles", () => {
  const HOST = ["-p", "127.0.0.1::22"];
  const NETWORK = ["--network", "agro-hands"];
  const BACKUP = "alpha-recreate-old";
  const execs = (calls: Call[]) => calls.filter((c) => c.args[0] === "exec").map((c) => ["docker", ...c.args].join(" "));
  const labelOf = (argv: string[]) => argv.filter((_, i) => argv[i - 1] === "--label").find((label) => label.startsWith("agro.hand.profile="));

  it("starts a hand on the current hand path with the label agro.hand.profile=hand", async () => {
    const argv = createdArgv("alpha", "n4", HOST);
    const { provider, calls } = setup(createScript("alpha", { [key(...argv)]: ok(`${ID}\n`) }));
    const result = await provider.create({ name: "alpha", dockerProfile: "hand" }, silent);
    expect(result).toMatchObject({ ok: true, value: { profile: "hand", sshDest: "sandbox@127.0.0.1", sshPort: 49153 } });
    expect(nodeRuns(calls)).toEqual([argv]);
    expect(labelOf(argv)).toBe("agro.hand.profile=hand");
    expect(argv.at(-1)).toBe(START_SCRIPT);
    expect(execs(calls)).toEqual([probe("alpha"), seed("alpha"), ...installs("alpha")]);
  });

  it("starts a brain on the --docker-socket path with the label agro.hand.profile=brain", async () => {
    const argv = createdArgv("alpha", "n4", HOST, IMAGE, "brain");
    const { provider, calls } = setup(createScript("alpha", { [key(...argv)]: ok(`${ID}\n`) }));
    const result = await provider.create({ name: "alpha", dockerProfile: "brain" }, silent);
    expect(result).toMatchObject({ ok: true, value: { profile: "brain", sshDest: "sandbox@127.0.0.1" } });
    expect(nodeRuns(calls)).toEqual([argv]);
    expect(labelOf(argv)).toBe("agro.hand.profile=brain");
    expect(argv).toEqual(expect.arrayContaining(["-v", "/var/run/docker.sock:/var/run/docker.sock", "-e", `AGRO_GUARD_SETTINGS=${GUARD_SETTINGS}`]));
    expect(argv.at(-1)).toBe(BRAIN_START_SCRIPT);
    expect(execs(calls)).toEqual([brainProbe("alpha"), seed("alpha"), ...installs("alpha")]);
  });

  it("starts a brain with the label brain when a caller passes only dockerSocket", async () => {
    const argv = createdArgv("alpha", "n4", HOST, IMAGE, "brain");
    const { provider, calls } = setup(createScript("alpha", { [key(...argv)]: ok(`${ID}\n`) }));
    expect(await provider.create({ name: "alpha", dockerSocket: true }, silent)).toMatchObject({ ok: true, value: { profile: "brain" } });
    expect(nodeRuns(calls)).toEqual([argv]);
  });

  it.each([
    ["host", HOST, {}],
    ["container", NETWORK, { inContainer: () => true }],
  ] as const)(
    "starts a base in %s mode with no socket, no published SSH port, no AGRO_HAND_PUBKEY, no sshd, no agro install, and no brain key",
    async (mode, network, over) => {
      const argv = (mode === "host" ? createdArgv : runArgv)("alpha", "n4", [...network], IMAGE, "base");
      const nets = mode === "container" ? brainNets("agro-sbx-local_default") : {};
      const { provider, calls } = setup(createScript("alpha", { ...nets, [key(...argv)]: ok(`${ID}\n`) }), {
        ...over,
        publicKey: () => undefined,
      });
      const result = await provider.create({ name: "alpha", dockerProfile: "base" }, silent);
      expect(result).toMatchObject({ ok: true, value: { profile: "base", sshHost: null, sshDest: null } });
      expect(result.ok && result.value.sshPort).toBeUndefined();
      const [run] = nodeRuns(calls);
      expect(run).toEqual(argv);
      expect(labelOf(run)).toBe("agro.hand.profile=base");
      expect(run.join(" ")).not.toContain("docker.sock");
      expect(run.join(" ")).not.toContain("AGRO_HAND_PUBKEY");
      expect(run).not.toContain("127.0.0.1::22");
      expect(run.slice(run.indexOf("--init") - 2, run.indexOf("--init") + 3)).toEqual(["--restart", "unless-stopped", "--init", "--user", "root"]);
      expect(run.at(-1)).toBe(BASE_START);
      expect(run.at(-1)).not.toContain("sshd");
      expect(execs(calls)).toEqual([seed("alpha")]);
      expect(calls.some((c) => c.args[0] === "port")).toBe(false);
    },
  );

  it("reads the profile from the label and derives hand or brain for an unlabeled node in docker ps", async () => {
    const line = (id: string, name: string, profile: string) => `${id}\t${name}\trunning\t${name}\tn2\thost\t${profile}`;
    const ids = ["1", "2", "3", "4"].map((d) => d.repeat(64));
    const { provider, calls } = setup({
      [LIST]: ok(
        [
          line(ids[0], "base", "base"),
          line(ids[1], "brain", "brain"),
          line(ids[2], "old", ""),
          line(ids[3], "plain", ""),
          "",
        ].join("\n"),
      ),
      [details(...ids)]: ok(
        [
          detailLine(ids[0], 2, 4, [homeMount("base_workspace")]),
          detailLine(ids[1], 2, 4, [homeMount("brain_workspace")]),
          detailLine(ids[2], 2, 4, [homeMount("old_workspace"), SOCKET_MOUNT]),
          detailLine(ids[3], 2, 4, [homeMount("plain_workspace")]),
        ].join(""),
      ),
      [port("brain")]: ok("127.0.0.1:49201\n"),
      [port("old")]: ok("127.0.0.1:49202\n"),
      [port("plain")]: ok("127.0.0.1:49203\n"),
    });
    const result = await provider.list();
    expect(result.ok && result.value.map((hand) => [hand.name, hand.profile, hand.sshDest])).toEqual([
      ["base", "base", null],
      ["brain", "brain", "sandbox@127.0.0.1"],
      ["old", "brain", "sandbox@127.0.0.1"],
      ["plain", "hand", "sandbox@127.0.0.1"],
    ]);
    expect(calls.some((c) => c.args.join(" ") === port("base").slice(7))).toBe(false);
    expect(containerInspects(calls)).toEqual([details(...ids)]);
  });

  it("lists an unlabeled node as a brain when the socket bind source differs but its destination is the socket", async () => {
    const id = "5".repeat(64);
    const rewritten = { ...SOCKET_MOUNT, Source: "/run/host-services/docker.proxy.sock" };
    const { provider } = setup({
      [LIST]: ok(`${id}\told\trunning\told\tn2\thost\t\n`),
      [details(id)]: ok(detailLine(id, 2, 4, [homeMount("old_workspace"), rewritten])),
      [port("old")]: ok("127.0.0.1:49202\n"),
    });
    const result = await provider.list();
    expect(result.ok && result.value.map((hand) => [hand.name, hand.profile])).toEqual([["old", "brain"]]);
  });

  it.each(["null", "{broken", ""])("lists an unlabeled node with the unreadable mounts %j with no profile and keeps the other rows", async (unreadable) => {
    const [broken, old] = ["6", "7"].map((d) => d.repeat(64));
    const { provider } = setup({
      [LIST]: ok(`${broken}\tbroken\trunning\tbroken\tn2\thost\t\n${old}\told\trunning\told\tn2\thost\t\n`),
      [details(broken, old)]: ok(
        `${broken}\t2000000000\t${4 * GIB}\t${unreadable}\n${detailLine(old, 2, 4, [homeMount("old_workspace"), SOCKET_MOUNT])}`,
      ),
      [port("broken")]: ok("127.0.0.1:49201\n"),
      [port("old")]: ok("127.0.0.1:49202\n"),
    });
    const result = await provider.list();
    expect(result.ok && result.value.map((hand) => [hand.name, hand.profile, hand.size, hand.sshDest])).toEqual([
      ["broken", null, "2c/4g", "sandbox@127.0.0.1"],
      ["old", "brain", "2c/4g", "sandbox@127.0.0.1"],
    ]);
  });

  it("uses the printed rows when the inspect call exits 1 because one node disappeared", async () => {
    const [gone, labeled, old] = ["6", "7", "8"].map((d) => d.repeat(64));
    const { provider, calls } = setup({
      [LIST]: ok(
        [
          `${gone}\tgone\texited\tgone\tn4\thost\t`,
          `${labeled}\tlabeled\texited\tlabeled\tn4\thost\tbase`,
          `${old}\told\texited\told\tn4\thost\t`,
          "",
        ].join("\n"),
      ),
      [details(gone, labeled, old)]: {
        ...noSuch(gone),
        stdout: detailLine(labeled, 2, 4, []) + detailLine(old, 2, 4, [SOCKET_MOUNT]),
      },
    });
    const result = await provider.list();
    expect(result.ok && result.value.map((hand) => [hand.name, hand.profile, hand.size])).toEqual([
      ["gone", null, null],
      ["labeled", "base", "n4"],
      ["old", "brain", "n4"],
    ]);
    expect(containerInspects(calls)).toEqual([details(gone, labeled, old)]);
  });

  it("keeps the SSH destination and the label profile when the inspect stalls and the runner refuses each later call", async () => {
    const { run } = fakeRunner({
      [CONTEXT]: ok(""),
      [LIST]: ok(`${ID}\talpha\trunning\talpha\tn4\thost\tbrain\n${ID2}\tbeta\trunning\tbeta\tn4\thost\t\n`),
      [port("alpha")]: ok("127.0.0.1:49201\n"),
      [port("beta")]: ok("127.0.0.1:49202\n"),
    });
    const timedOut: RunResult = { status: null, stdout: "", stderr: "", error: { code: "ETIMEDOUT", message: "spawnSync docker ETIMEDOUT" } };
    let stalled = false;
    const stallingRun: LifecycleRunner = (cmd, args, opts) => {
      stalled ||= args.includes(LIST_FORMAT);
      return stalled ? timedOut : run(cmd, args, opts);
    };
    const { provider } = setup({}, { run: stallingRun });
    const result = await provider.list();
    expect(stalled).toBe(true);
    expect(result.ok && result.value.map((hand) => [hand.name, hand.profile, hand.size, hand.sshDest, hand.sshPort])).toEqual([
      ["alpha", "brain", null, "sandbox@127.0.0.1", 49201],
      ["beta", null, null, "sandbox@127.0.0.1", 49202],
    ]);
  });

  it("reads every published port before the inspect call and limits only the inspect call to 5 seconds", async () => {
    const { provider, calls } = setup({
      [LIST]: ok(`${ID}\talpha\trunning\talpha\tn4\thost\thand\n${ID2}\tbeta\trunning\tbeta\tn4\thost\t\n`),
      [details(ID, ID2)]: ok(detailLine(ID, 2, 4, []) + detailLine(ID2, 2, 4, [])),
      [port("alpha")]: ok("127.0.0.1:49201\n"),
      [port("beta")]: ok("127.0.0.1:49202\n"),
    });
    expect((await provider.list()).ok).toBe(true);
    expect(calls.slice(-3).map((c) => [key(...c.args), c.timeoutMs])).toEqual([
      [port("alpha"), undefined],
      [port("beta"), undefined],
      [details(ID, ID2), 5_000],
    ]);
    expect(calls.filter((c) => c.timeoutMs !== undefined)).toHaveLength(1);
  });

  it("makes no inspect call when no node is listed", async () => {
    const { provider, calls } = setup({ [LIST]: ok("") });
    expect(await provider.list()).toEqual({ ok: true, value: [] });
    expect(containerInspects(calls)).toEqual([]);
  });

  it.each([
    ["the spec name for matching limits", "n4", 2e9, 4 * GIB, "n4"],
    ["the limits of an old nN node", "n2", 2e9, 4 * GIB, "2c/4g"],
    ["the limits of a node with overrides", "n4", 1.5e9, 1.5 * GIB, "1.5c/1536m"],
    ["the limits when only the CPUs match", "n4", 2e9, 8 * GIB, "2c/8g"],
    ["the limits when only the memory matches", "n4", 1e9, 4 * GIB, "1c/4g"],
    ["the limits of a node with no spec label", "", 2e9, 4 * GIB, "2c/4g"],
    ["the limits of a node with an invalid spec label", "toString", 2e9, 4 * GIB, "2c/4g"],
    ["no size without a CPU limit", "n4", 0, 4 * GIB, null],
    ["no size without a memory limit", "n4", 2e9, 0, null],
    ["no size for a negative limit", "n4", -1, 4 * GIB, null],
    ["no size for unreadable limits", "n4", "<no value>", "", null],
  ])("lists %s and keeps the size of the other row", async (_case, spec, nanoCpus, memory, size) => {
    const { provider } = setup({
      [LIST]: ok(`${ID}\talpha\texited\talpha\t${spec}\thost\thand\n${ID2}\tbeta\texited\tbeta\tn8\thost\thand\n`),
      [details(ID, ID2)]: ok(`${ID}\t${nanoCpus}\t${memory}\t[]\n${detailLine(ID2, 4, 8, [])}`),
    });
    const result = await provider.list();
    expect(result.ok && result.value.map((hand) => [hand.name, hand.size])).toEqual([
      ["alpha", size],
      ["beta", "n8"],
    ]);
  });

  it("sets no size on a resolved node", async () => {
    const { provider } = setup({ [inspect("alpha")]: inspectLine({ name: "alpha", state: "exited" }) });
    const result = await provider.resolve("alpha");
    expect(result.ok && Object.hasOwn(result.value, "size")).toBe(false);
    expect(result.ok).toBe(true);
  });

  it("resolves a labeled base with no SSH destination and an unlabeled socket node as a brain", async () => {
    const { provider } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha", mode: "host", profile: "base" }),
      [inspect("beta")]: inspectLine({ id: ID2, name: "beta", mode: "host", mounts: "/home/sandbox,/var/run/docker.sock," }),
      [port("beta")]: ok("127.0.0.1:49200\n"),
    });
    expect(await provider.resolve("alpha")).toMatchObject({ ok: true, value: { profile: "base", sshHost: null, sshDest: null } });
    expect(await provider.resolve("beta")).toMatchObject({ ok: true, value: { profile: "brain", sshDest: "sandbox@127.0.0.1" } });
  });

  it("resumes a base without an sshd wait", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha", state: "exited", profile: "base" }),
      [key("start", ID)]: ok(),
    });
    expect(await provider.resume("alpha")).toEqual({ ok: true, value: undefined });
    expect(execs(calls)).toEqual([]);
  });

  it("forks a base into a base with the fork image and no sshd wait", async () => {
    const argv = runArgv("copy", "n4", HOST, FORK_IMAGE, "base");
    const { provider, calls } = setup(
      forkScript({
        [inspect("alpha")]: inspectLine({ name: "alpha", state: "exited", profile: "base" }),
        [key(...argv)]: ok(`${ID2}\n`),
      }),
      { publicKey: () => undefined },
    );
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toMatchObject({ ok: true, value: { hand: { profile: "base", sshDest: null } } });
    expect(dockerRuns(calls).at(-1)).toEqual(argv);
    expect(execs(calls)).toEqual([seed("copy")]);
  });

  it.each([
    ["a labeled brain", { profile: "brain" }],
    ["an unlabeled socket node", { mounts: "/home/sandbox,/var/run/docker.sock," }],
  ])("forks %s into a hand with no socket, no gateway restore, and no socket endpoint check", async (_, source) => {
    const argv = runArgv("copy", "n4", HOST, FORK_IMAGE, "hand");
    const { provider, calls } = setup(
      forkScript({
        [inspect("alpha")]: inspectLine({ name: "alpha", state: "exited", ...source }),
        [key(...argv)]: ok(`${ID2}\n`),
      }),
      { env: { PATH: "/usr/bin", DOCKER_HOST: "unix:///run/user/1000/docker.sock" } },
    );
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toMatchObject({ ok: true, value: { hand: { profile: "hand" } } });
    const run = dockerRuns(calls).at(-1)!;
    expect(run).toEqual(argv);
    expect(run).toContain("agro.hand.profile=hand");
    expect(run.join(" ")).not.toContain("docker.sock");
    expect(run.join(" ")).not.toContain("AGRO_GUARD_SETTINGS");
    expect(run.at(-1)).toBe(START_SCRIPT);
    expect(run.at(-1)).not.toContain("gateway");
    expect(execs(calls)).toEqual([probe("copy"), seed("copy")]);
  });

  function baseRecreate(extra: Script = {}): Script {
    return {
      [inspect("alpha")]: inspectLine({ name: "alpha", spec: "n4", mode: "host", profile: "base" }),
      [inspect(BACKUP)]: noSuch(BACKUP),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [key("diff", ID)]: ok("C /home/sandbox\n"),
      [key("stop", ID)]: ok(),
      [key("rename", ID, BACKUP)]: ok(),
      [key(...runArgv("alpha", "n4", HOST, IMAGE, "base"))]: ok(`${ID2}\n`),
      [seed("alpha")]: ok(),
      [key("rm", ID)]: ok(),
      ...extra,
    };
  }

  it("recreates a base as a base without a brain key", async () => {
    const { provider, calls } = setup(baseRecreate(), { publicKey: () => undefined });
    expect(await provider.recreate("alpha", false)).toMatchObject({
      ok: true,
      value: { kind: "recreated", dockerSocket: false, hand: { profile: "base", sshDest: null } },
    });
    expect(dockerRuns(calls)).toEqual([runArgv("alpha", "n4", HOST, IMAGE, "base")]);
  });

  it("refuses recreate --profile brain of a base and changes nothing", async () => {
    const { provider, calls } = setup(baseRecreate());
    expect(await provider.recreate("alpha", false, true)).toEqual({
      ok: false,
      error: "recreate of a base cannot change its profile",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("recreates a labeled brain as a brain and a labeled hand with --docker-socket as a brain", async () => {
    const brainArgv = runArgv("alpha", "n4", HOST, IMAGE, "brain");
    const script = (profile: string): Script => ({
      ...baseRecreate({
        [inspect("alpha")]: inspectLine({ name: "alpha", spec: "n4", mode: "host", profile }),
        [key(...brainArgv)]: ok(`${ID2}\n`),
        [brainProbe("alpha")]: ok(),
        [port("alpha")]: ok("127.0.0.1:49300\n"),
      }),
      [mounts(ID)]: homeMounts("alpha_workspace", ...(profile === "brain" ? [SOCKET_MOUNT] : [])),
    });
    const brain = setup(script("brain"));
    expect(await brain.provider.recreate("alpha", false)).toMatchObject({ ok: true, value: { kind: "recreated", dockerSocket: true, hand: { profile: "brain" } } });
    expect(dockerRuns(brain.calls)).toEqual([brainArgv]);
    const hand = setup(script("hand"));
    expect(await hand.provider.recreate("alpha", false, true)).toMatchObject({ ok: true, value: { kind: "recreated", dockerSocket: true, hand: { profile: "brain" } } });
    expect(dockerRuns(hand.calls)).toEqual([brainArgv]);
  });
});

describe("node user", () => {
  it("names sandbox the legacy user and mifune the node user", () => {
    expect(LEGACY_NODE_USER).toBe("sandbox");
    expect(NODE_USER).toBe("mifune");
    expect(NODE_USER_LABEL).toBe("agro.node.user");
    expect(nodeHome(NODE_USER)).toBe("/home/mifune");
  });

  it.each([undefined, null, "", "\n", "  "])("maps the absent or empty label %j to sandbox", (label) => {
    expect(nodeUserOf(label)).toBe(LEGACY_NODE_USER);
  });

  it("maps a label value to its user", () => {
    expect(nodeUserOf("mifune\n")).toBe(NODE_USER);
    expect(nodeUserOf("sandbox")).toBe(LEGACY_NODE_USER);
  });
});

describe("docker provider node user", () => {
  const HOST = ["-p", "127.0.0.1::22"];
  const userSeed = (name: string, user: string) =>
    key("exec", "--user", user, "-e", `AGRO_ZSHRC=${agroZshrc}`, name, "sh", "-c", zshrcSeedScript(user));
  const userInstalls = (name: string, user: string) =>
    STEPS.map(({ step }) => key("exec", "--user", user, name, "bash", "-lc", scriptOf(step)));
  const mifuneArgv = runArgv("alpha", "n4", HOST, IMAGE, "hand", NODE_USER);
  const mifuneCreatedArgv = inDefaultFolder(mifuneArgv);
  const execs = (calls: Call[]) => calls.filter((c) => c.args[0] === "exec").map((c) => key(...c.args));
  const labelValues = (argv: string[]) => argv.filter((_, i) => argv[i - 1] === "--label");

  it("reads the image label at create, mounts the home at /home/mifune, and writes the label on the container", async () => {
    const [install, verify, link, record] = userInstalls("alpha", NODE_USER);
    const { provider, calls } = setup(
      createScript("alpha", {
        [IMAGE_USER]: ok(`${NODE_USER}\n`),
        [key(...mifuneCreatedArgv)]: ok(`${ID}\n`),
        [userSeed("alpha", NODE_USER)]: ok(),
        [install]: ok("added 1 package\n"),
        [verify]: ok(`${VERSION}\n`),
        [link]: ok(),
        [record]: ok(),
      }),
    );
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok && result.value.sshDest).toBe("mifune@127.0.0.1");
    expect(nodeRuns(calls)).toEqual([mifuneCreatedArgv]);
    expect(labelValues(mifuneCreatedArgv)).toEqual(expect.arrayContaining(["agro.node.user=mifune", 'devcontainer.metadata=[{"remoteUser":"mifune"}]']));
    expect(mifuneCreatedArgv).toEqual(expect.arrayContaining(["--mount", bindOf(defaultFolder("alpha"), "/home/mifune")]));
    expect(mifuneCreatedArgv.at(-1)).toContain("/etc/ssh/agro_authorized_keys/mifune");
    expect(mifuneCreatedArgv.at(-1)).not.toContain("sandbox");
    const keys = calls.map((c) => key(...c.args));
    expect(keys.indexOf(IMAGE_USER)).toBeGreaterThan(keys.indexOf(IMAGE_INSPECT));
    expect(keys.indexOf(IMAGE_USER)).toBeLessThan(keys.indexOf(key(...mifuneCreatedArgv)));
    expect(execs(calls)).toEqual([probe("alpha"), userSeed("alpha", NODE_USER), install, verify, link, record]);
    expect(zshrcSeedScript(NODE_USER)).toBe('test -s /home/mifune/.zshrc || printf "%s" "$AGRO_ZSHRC" > /home/mifune/.zshrc');
  });

  it("sets up a brain on a labeled image as mifune under /home/mifune", async () => {
    const argv = createdArgv("alpha", "n4", HOST, IMAGE, "brain", NODE_USER);
    const [install, verify, link, record] = userInstalls("alpha", NODE_USER);
    const workspace = key("exec", "--user", NODE_USER, "alpha", "bash", "-lc", "/home/mifune/.local/bin/agro workspace create");
    const harness = key(
      "exec",
      "--user",
      NODE_USER,
      "alpha",
      "bash",
      "-lc",
      "cd /home/mifune/.agro/workspaces/harness && /home/mifune/.local/bin/agro harness install pi",
    );
    const { provider, calls } = setup(
      createScript("alpha", {
        [IMAGE_USER]: ok(`${NODE_USER}\n`),
        [key(...argv)]: ok(`${ID}\n`),
        [userSeed("alpha", NODE_USER)]: ok(),
        [install]: ok("added 1 package\n"),
        [verify]: ok(`${VERSION}\n`),
        [link]: ok(),
        [record]: ok(),
        [workspace]: ok(),
        [harness]: ok(),
      }),
    );
    const result = await provider.create({ name: "alpha", dockerProfile: "brain", harness: "pi" }, silent);
    expect(result.ok && result.value.sshDest).toBe("mifune@127.0.0.1");
    expect(execs(calls).slice(-2)).toEqual([workspace, harness]);
    const start = argv.at(-1)!;
    expect(start).toContain("gosu mifune bash -lc");
    expect(start).toContain("/home/mifune/.pi/gateway/$b.state");
    expect(start).toContain('usermod -aG "$(getent group "$gid" | cut -d: -f1)" mifune');
    expect(start).not.toContain("sandbox");
  });

  it("reaches an old node whose inspect output lacks agro.node.user as sandbox under /home/sandbox", async () => {
    const { provider } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha" }),
      [port("alpha")]: ok("127.0.0.1:49200\n"),
    });
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value.sshDest).toBe("sandbox@127.0.0.1");
    const { run, calls } = fakeRunner({
      [key("container", "inspect", "--format", NODE_USER_FORMAT, ID)]: ok("\n"),
      [key("exec", "--user", "sandbox", ID, "cat", "/home/sandbox/.agro/install-set.json")]: ok(""),
    });
    handInstallSet(run, { ...(result.ok ? result.value : ({} as Hand)), status: "running" });
    expect(calls.map((c) => c.args)).toEqual([
      ["container", "inspect", "--format", NODE_USER_FORMAT, ID],
      ["exec", "--user", "sandbox", ID, "cat", "/home/sandbox/.agro/install-set.json"],
    ]);
  });

  it("reaches a labeled node as its label user", async () => {
    const { provider } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha", user: NODE_USER }),
      [port("alpha")]: ok("127.0.0.1:49200\n"),
    });
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value.sshDest).toBe("mifune@127.0.0.1");
    const { run, calls } = fakeRunner({
      [key("container", "inspect", "--format", NODE_USER_FORMAT, ID)]: ok("mifune\n"),
      [key("exec", "--user", "mifune", ID, "cat", "/home/mifune/.agro/install-set.json")]: ok(""),
    });
    handInstallSet(run, { ...(result.ok ? result.value : ({} as Hand)), status: "running" });
    expect(calls.at(-1)?.args).toEqual(["exec", "--user", "mifune", ID, "cat", "/home/mifune/.agro/install-set.json"]);
    expect(containerUser(run, ID)).toEqual({ ok: true, value: NODE_USER });
  });

  it("maps a successful inspect with an empty label to sandbox", () => {
    const { run } = fakeRunner({ [key("container", "inspect", "--format", NODE_USER_FORMAT, ID)]: ok("\n") });
    expect(containerUser(run, ID)).toEqual({ ok: true, value: LEGACY_NODE_USER });
  });

  it("fails a label read whose inspect fails, names the container and the docker error, and runs no exec", () => {
    const { run, calls } = fakeRunner({
      [key("container", "inspect", "--format", NODE_USER_FORMAT, ID)]: { status: 1, stdout: "", stderr: "Error response from daemon: i/o timeout\n" },
    });
    expect(containerUser(run, ID)).toEqual({
      ok: false,
      error: `could not read the agro.node.user label of container ${ID}: docker container inspect failed with status 1: Error response from daemon: i/o timeout`,
    });
    const hand: Hand = { id: ID, label: "alpha", index: null, alias: "alpha", name: "alpha", profile: "hand", status: "running", spec: "n4", sshHost: null, sshDest: null, hostKeyAlias: ID, remoteName: null };
    expect(handInstallSet(run, hand)).toBeNull();
    expect(calls.some((c) => c.args[0] === "exec")).toBe(false);
  });

  it("lists each node with the user of its label and sandbox for an unlabeled node", async () => {
    const { provider } = setup({
      [LIST]: ok(
        [
          [ID, "alpha", "running", "alpha", "n4", "host", "hand", "mifune"].join("\t"),
          [ID2, "beta", "running", "beta", "n4", "host", "hand"].join("\t"),
        ].join("\n") + "\n",
      ),
      [port("alpha")]: ok("127.0.0.1:49200\n"),
      [port("beta")]: ok("127.0.0.1:49201\n"),
      [details(ID, ID2)]: ok(""),
    });
    const listed = await provider.list();
    expect(listed.ok && listed.value.map((hand) => hand.sshDest)).toEqual(["mifune@127.0.0.1", "sandbox@127.0.0.1"]);
  });

  it("recreates an unlabeled node on an image labeled mifune at /home/mifune with the label mifune", async () => {
    const BACKUP = "alpha-recreate-old";
    const { provider, calls } = setup({
      [inspect("alpha")]: inspectLine({ name: "alpha", spec: "n4", mode: "host" }),
      [inspect(BACKUP)]: noSuch(BACKUP),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [key("diff", ID)]: ok("C /home/sandbox\nA /home/sandbox/.zshrc\n"),
      [IMAGE_USER]: ok(`${NODE_USER}\n`),
      [key("stop", ID)]: ok(),
      [key("rename", ID, BACKUP)]: ok(),
      [key(...mifuneArgv)]: ok(`${ID2}\n`),
      [probe("alpha")]: ok(),
      [userSeed("alpha", NODE_USER)]: ok(),
      [key("rm", ID)]: ok(),
      [port("alpha")]: ok("127.0.0.1:49300\n"),
    });
    const result = await provider.recreate("alpha", false);
    expect(result).toMatchObject({ ok: true, value: { kind: "recreated", discarded: [], hand: { sshDest: "mifune@127.0.0.1" } } });
    expect(dockerRuns(calls)).toEqual([mifuneArgv]);
    expect(labelValues(mifuneArgv)).toContain("agro.node.user=mifune");
    expect(mifuneArgv).toEqual(expect.arrayContaining(["-v", "alpha_workspace:/home/mifune"]));
  });

  const absentImageRecreate = (extra: Script = {}): Script => ({
    [inspect("alpha")]: inspectLine({ name: "alpha", spec: "n4", mode: "host" }),
    [inspect("alpha-recreate-old")]: noSuch("alpha-recreate-old"),
    [volumeLabels("alpha")]: ok("1\talpha\n"),
    [key("diff", ID)]: ok("C /home/sandbox\n"),
    [IMAGE_INSPECT]: { status: 1, stderr: "Error: No such image\n" },
    [PULL]: ok(),
    [IMAGE_USER]: ok(`${NODE_USER}\n`),
    [key("stop", ID)]: ok(),
    [key("rename", ID, "alpha-recreate-old")]: ok(),
    [key(...mifuneArgv)]: ok(`${ID2}\n`),
    [probe("alpha")]: ok(),
    [userSeed("alpha", NODE_USER)]: ok(),
    [key("rm", ID)]: ok(),
    [port("alpha")]: ok("127.0.0.1:49300\n"),
    ...extra,
  });

  it("pulls an absent image tag at recreate, then reads its label and mounts /home/<label user>", async () => {
    const { provider, calls, temps } = setup(absentImageRecreate());
    const result = await provider.recreate("alpha", false);
    expect(result).toMatchObject({ ok: true, value: { kind: "recreated", hand: { sshDest: "mifune@127.0.0.1" } } });
    const keys = calls.map((c) => key(...c.args));
    expect(keys.indexOf(IMAGE_INSPECT)).toBeLessThan(keys.indexOf(PULL));
    expect(keys.indexOf(PULL)).toBeLessThan(keys.indexOf(IMAGE_USER));
    expect(keys.indexOf(IMAGE_USER)).toBeLessThan(keys.indexOf(key(...mifuneArgv)));
    expect(calls.find((c) => c.args[0] === "pull")?.env).toMatchObject({ DOCKER_CONFIG: TMP });
    expect(temps.removed).toEqual([TMP]);
    expect(dockerRuns(calls)).toEqual([mifuneArgv]);
    expect(mifuneArgv).toEqual(expect.arrayContaining(["-v", "alpha_workspace:/home/mifune"]));
  });

  it("fails a recreate whose absent image does not pull and changes nothing", async () => {
    const { provider, calls } = setup(absentImageRecreate({ [PULL]: { status: 1, stderr: "Error: manifest unknown\n" } }));
    expect(await provider.recreate("alpha", false)).toEqual({ ok: false, error: "docker pull failed with status 1: Error: manifest unknown" });
    expect(calls.some((c) => ["stop", "rename", "run", "rm"].includes(c.args[0]))).toBe(false);
    expect(calls.some((c) => key(...c.args) === IMAGE_USER)).toBe(false);
  });

  it("forks a labeled source as its user", async () => {
    const argv = runArgv("copy", "n4", HOST, FORK_IMAGE, "hand", NODE_USER);
    const { provider, calls } = setup(
      forkScript({
        [inspect("alpha")]: inspectLine({ name: "alpha", spec: "n4", state: "exited", user: NODE_USER }),
        [mounts(ID)]: ok(`${JSON.stringify([{ ...homeMount("alpha_workspace"), Destination: "/home/mifune" }])}\n`),
        [key(...argv)]: ok(`${ID2}\n`),
        [userSeed("copy", NODE_USER)]: ok(),
      }),
    );
    const result = await provider.fork("alpha", { name: "copy" }, silent);
    expect(result.ok && result.value.hand?.sshDest).toBe("mifune@127.0.0.1");
    expect(dockerRuns(calls).at(-1)).toEqual(argv);
    expect(calls.some((c) => c.args[0] === "image" && c.args[3] === NODE_USER_FORMAT)).toBe(false);
  });
});

describe("docker provider container names", () => {
  const LEGACY = "agro-hand-alpha";
  const HOST = ["-p", "127.0.0.1::22"];
  const legacyLine = (fields: Partial<Parameters<typeof inspectLine>[0]> = {}) =>
    inspectLine({ name: LEGACY, handName: "alpha", mode: "host", ...fields });
  const AMBIGUOUS: RunResult = {
    status: 1,
    stdout: "",
    stderr: "Error response from daemon: multiple IDs found with provided prefix: alpha\n",
  };

  it.each<Profile>(["base", "hand", "brain"])("creates a %s whose container name and host name are the node name", async (profile) => {
    const name = "agro-sbx-local";
    const argv = createdArgv(name, "n4", HOST, IMAGE, profile);
    const { provider, calls } = setup(createScript(name, { [key(...argv)]: ok(`${ID}\n`) }));
    expect((await provider.create({ name, dockerProfile: profile }, silent)).ok).toBe(true);
    const [run] = nodeRuns(calls);
    expect(run[run.indexOf("--name") + 1]).toBe(name);
    expect(run[run.indexOf("--hostname") + 1]).toBe(name);
    expect(run).toContain(bindOf(defaultFolder(name)));
  });

  it.each<[string, RunResult]>([
    ["no container", noSuch("alpha")],
    ["a container id prefix", inspectLine({ id: ID2, name: "web" })],
    ["several container id prefixes", AMBIGUOUS],
    ["a node with the plain name of another node", inspectLine({ id: ID2, name: "alpha", handName: "other" })],
    ["an unlabeled container", inspectLine({ id: ID2, name: "alpha", label: "", handName: "", spec: "" })],
  ])("finds a legacy container when the node name gives %s", async (_, plain) => {
    const { provider, calls } = setup({
      [inspect("alpha")]: plain,
      [inspect(LEGACY)]: legacyLine({ state: "running" }),
      [port(LEGACY)]: ok("127.0.0.1:49200\n"),
      [key("stop", ID)]: ok(),
      [key("start", ID)]: ok(),
      [probeId]: ok(),
      [key("rm", "-f", ID)]: ok(),
      [mounts(ID)]: homeMounts(LEGACY),
      [labelsOf(LEGACY)]: ok("1\talpha\n"),
      [key("volume", "rm", LEGACY)]: ok(),
    });
    const resolved = await provider.resolve("alpha");
    expect(resolved.ok && resolved.value).toMatchObject({ id: ID, name: "alpha", sshPort: 49200 });
    expect(await provider.pause("alpha")).toEqual({ ok: true, value: undefined });
    expect(await provider.resume("alpha")).toEqual({ ok: true, value: undefined });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`stop ${ID}`, `start ${ID}`, `rm -f ${ID}`, `volume rm ${LEGACY}`]);
  });

  it("destroy of a legacy container keeps alpha_workspace that an older CLI mounted, even with labels that name the hand", async () => {
    const { provider, calls } = setup({
      [inspect("alpha")]: noSuch("alpha"),
      [inspect(LEGACY)]: legacyLine({ volume: "" }),
      [mounts(ID)]: homeMounts("alpha_workspace"),
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [key("volume", "rm", "alpha_workspace")]: ok(),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`]);
  });

  it("lists a plain and a legacy container and skips a container whose name matches neither form", async () => {
    const { provider } = setup({
      [LIST]: ok(
        [
          `${ID}\talpha\texited\talpha\tn4\thost`,
          `${ID2}\tagro-hand-beta\texited\tbeta\tn4\thost`,
          `${"d".repeat(64)}\talpha-recreate-old\texited\talpha\tn4\thost`,
        ].join("\n"),
      ),
    });
    const listed = await provider.list();
    expect(listed.ok && listed.value.map((hand) => [hand.name, hand.id])).toEqual([["alpha", ID], ["beta", ID2]]);
  });

  it("forks a legacy source into a plain container and removes the fork image of a legacy fork", async () => {
    const forked = setup(forkScript({ [inspect("alpha")]: noSuch("alpha"), [inspect(LEGACY)]: legacyLine({ state: "exited", mode: "" }) }));
    expect((await forked.provider.fork("alpha", { name: "copy" }, silent)).ok).toBe(true);
    expect(mutations(forked.calls)[0]).toBe(`commit ${ID} ${FORK_IMAGE}`);
    expect(handHostname(forked.calls)).toBe("copy");
    const destroyed = setup({
      [inspect("copy")]: noSuch("copy"),
      [inspect("agro-hand-copy")]: inspectLine({ name: "agro-hand-copy", image: FORK_IMAGE }),
      [mounts(ID)]: homeMounts("agro-hand-copy"),
      [key("rm", "-f", ID)]: ok(),
      [key("image", "rm", FORK_IMAGE)]: ok(),
      [labelsOf("agro-hand-copy")]: ok("1\tcopy\n"),
      [key("volume", "rm", "agro-hand-copy")]: ok(),
    });
    expect((await destroyed.provider.destroy("copy")).ok).toBe(true);
    expect(mutations(destroyed.calls)).toEqual([`rm -f ${ID}`, `image rm ${FORK_IMAGE}`, "volume rm agro-hand-copy"]);
  });

  it.each(VERBS)("%s with an absent node name never acts on the node agro-hand-<name>", async (verb) => {
    const { provider, calls } = setup({
      [inspect("foo")]: noSuch("foo"),
      [inspect("agro-hand-foo")]: inspectLine({ name: "agro-hand-foo", handName: "agro-hand-foo", state: "exited" }),
      [inspect("foo-recreate-old")]: noSuch("foo-recreate-old"),
      [volumeLabels("foo")]: noVolume("foo_workspace"),
      [imageTags("foo")]: ok(""),
    });
    expect(await act(provider, verb, "foo")).toEqual({ ok: false, error: "no docker hand named foo" });
    expect(mutations(calls)).toEqual([]);
  });

  it.each(VERBS)("%s refuses a container whose label matches neither form of its name", async (verb) => {
    const { provider, calls } = setup({
      [inspect("foo")]: inspectLine({ name: "foo", handName: "bar", state: "exited" }),
      [inspect("foo-recreate-old")]: noSuch("foo-recreate-old"),
    });
    expect(await act(provider, verb, "foo")).toEqual({
      ok: false,
      error: `refusing to ${verb} foo: its agro.hand.name label does not match the container name`,
    });
    expect(mutations(calls)).toEqual([]);
  });

  it.each(["alpha", LEGACY])("create and fork refuse a container named %s before any change", async (taken) => {
    const error = `a container named ${taken} already exists`;
    const created = setup(createScript("alpha", { [exists(taken)]: ok(`/${taken}\n`) }));
    expect(await created.provider.create({ name: "alpha" }, silent)).toEqual({ ok: false, error });
    expect(mutations(created.calls)).toEqual([]);
    const copy = taken.replace("alpha", "copy");
    const forked = setup(forkScript({ [exists(copy)]: ok(`/${copy}\n`) }));
    expect(await forked.provider.fork("alpha", { name: "copy" }, silent)).toEqual({ ok: false, error: `a container named ${copy} already exists` });
    expect(mutations(forked.calls)).toEqual([]);
  });

  it.each<[string, RunResult]>([
    ["one container id prefix", ok("/web\n")],
    ["several container id prefixes", AMBIGUOUS],
  ])("creates a node whose name is %s", async (_, reply) => {
    const { provider } = setup(createScript("alpha", { [exists("alpha")]: reply, [hostRun("alpha")]: ok(`${ID}\n`) }));
    expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(true);
  });

  describe("recreate", () => {
    const BACKUP = `${LEGACY}-recreate-old`;
    const legacyArgv = (profile: Profile) => onVolume(runArgv("alpha", "n4", HOST, IMAGE, profile), "alpha_workspace", LEGACY);
    const recreateScript = (extra: Script = {}, profile: Profile = "hand"): Script => ({
      [inspect("alpha")]: noSuch("alpha"),
      [exists("alpha")]: noSuch("alpha"),
      [inspect(LEGACY)]: legacyLine({ profile }),
      [inspect("alpha-recreate-old")]: noSuch("alpha-recreate-old"),
      [mounts(ID)]: homeMounts(LEGACY, ...(profile === "brain" ? [SOCKET_MOUNT] : [])),
      [volumeNamed(LEGACY)]: ok(`${LEGACY}\n`),
      [key("diff", ID)]: ok(""),
      [key("stop", ID)]: ok(),
      [key("rename", ID, BACKUP)]: ok(),
      [key(...legacyArgv(profile))]: ok(`${ID2}\n`),
      [probe("alpha")]: ok(),
      [brainProbe("alpha")]: ok(),
      [seed("alpha")]: ok(),
      [key("rm", ID)]: ok(),
      [port("alpha")]: ok("127.0.0.1:49300\n"),
      ...extra,
    });

    it.each<[Profile, boolean]>([
      ["base", false],
      ["hand", false],
      ["hand", true],
      ["brain", false],
    ])("labels alpha_workspace that an older CLI mounted in a legacy %s as mounted (to brain: %s)", async (profile, toBrain) => {
      const argv = withMountedLabel(runArgv("alpha", "n4", HOST, IMAGE, toBrain ? "brain" : profile));
      const { provider, calls } = setup(
        recreateScript(
          {
            [mounts(ID)]: homeMounts("alpha_workspace", ...(profile === "brain" ? [SOCKET_MOUNT] : [])),
            [key(...argv)]: ok(`${ID2}\n`),
          },
          profile,
        ),
      );
      await provider.recreate("alpha", false, toBrain);
      expect(dockerRuns(calls)).toEqual([argv]);
    });

    it.each<Profile>(["hand", "brain"])("renames a legacy %s to the node name and keeps its volume", async (profile) => {
      const { provider, calls } = setup(recreateScript({}, profile));
      expect(await provider.recreate("alpha", false)).toMatchObject({ ok: true, value: { kind: "recreated", renamed: true, hand: { id: ID2 } } });
      const argv = legacyArgv(profile);
      expect(argv).toContain(`${LEGACY}:/home/sandbox`);
      expect(mutations(calls)).toEqual([`stop ${ID}`, `rename ${ID} ${BACKUP}`, argv.join(" "), `rm ${ID}`]);
    });

    it.each<[Profile, boolean, string]>([
      ["hand", false, ""],
      ["hand", true, ", then agro node recreate <new name> --provider docker --profile brain on the host"],
      ["brain", false, ", then agro node recreate <new name> --provider docker --profile brain on the host"],
    ])("refuses a legacy %s with a name of one character before it stops the node (to brain: %s)", async (profile, toBrain, graduate) => {
      const { provider, calls } = setup({
        [inspect("a")]: noSuch("a"),
        [inspect("agro-hand-a")]: inspectLine({
          name: "agro-hand-a",
          mode: "host",
          profile,
          mounts: profile === "brain" ? "/home/sandbox,/var/run/docker.sock," : "/home/sandbox,",
        }),
        [inspect("a-recreate-old")]: noSuch("a-recreate-old"),
      });
      expect(await provider.recreate("a", true, toBrain)).toEqual({
        ok: false,
        error: `refusing to recreate a: a Docker container name needs 2 characters or more; copy the node to a longer name: run agro node pause a --provider docker, then agro node fork a --provider docker --name <new name>${graduate}`,
      });
      expect(mutations(calls)).toEqual([]);
    });

    it("refuses before it stops the node when another container has the node name", async () => {
      const { provider, calls } = setup(
        recreateScript({
          [inspect("alpha")]: inspectLine({ id: ID2, name: "alpha", label: "", handName: "", spec: "" }),
          [exists("alpha")]: ok("/alpha\n"),
        }),
      );
      expect(await provider.recreate("alpha", true)).toEqual({
        ok: false,
        error: `refusing to recreate alpha: the new container needs the name alpha, and another container has it; rename or remove that container, then run the command again`,
      });
      expect(mutations(calls)).toEqual([]);
    });

    it("restores the legacy name when the new container does not start", async () => {
      const { provider, calls } = setup(
        recreateScript({
          [probe("alpha")]: { status: 1, stdout: "", stderr: "" },
          [key("rm", "-f", ID2)]: ok(),
          [key("rename", ID, LEGACY)]: ok(),
          [key("start", ID)]: ok(),
        }),
      );
      expect((await provider.recreate("alpha", false)).ok).toBe(false);
      expect(mutations(calls).slice(-3)).toEqual([`rm -f ${ID2}`, `rename ${ID} ${LEGACY}`, `start ${ID}`]);
    });

    it.each(["alpha", LEGACY])("restores an interrupted backup to the original name %s", async (original) => {
      const backup = `${original}-recreate-old`;
      const { provider, calls } = setup({
        [inspect("alpha")]: original === "alpha" ? noSuch("alpha") : inspectLine({ id: ID2, name: "alpha", label: "", handName: "" }),
        [inspect("alpha-recreate-old")]: noSuch("alpha-recreate-old"),
        [inspect(backup)]: inspectLine({ name: backup, handName: "alpha", state: "exited" }),
        [key("rename", ID, original)]: ok(),
      });
      expect(await provider.recreate("alpha", true)).toEqual({ ok: true, value: { kind: "restored" } });
      expect(mutations(calls)).toEqual([`rename ${ID} ${original}`]);
    });
  });

  describe("brain identity", () => {
    const onHost = (host: string): Partial<DockerDeps> => ({ hostname: () => host, inContainer: () => true });
    const facts = (host: string) => key("container", "inspect", "--format", BRAIN_FORMAT, host);
    const LEGACY_BRAIN = "agro-hand-b1";

    it.each(VERBS)("%s refuses a legacy brain by its node name and by its container name", async (verb) => {
      for (const ref of ["b1", LEGACY_BRAIN]) {
        const { provider, calls } = setup({ [facts(LEGACY_BRAIN)]: brainFacts({ name: LEGACY_BRAIN }), ...handsNetwork(LEGACY_BRAIN), [internal("user_net")]: ok("false\n") }, onHost(LEGACY_BRAIN));
        expect(await act(provider, verb, ref)).toEqual({ ok: false, error: `refusing to ${verb} ${ref}: it is this brain` });
        expect(mutations(calls)).toEqual([]);
      }
    });

    it.each(["b1", LEGACY_BRAIN])("create refuses the name %s in a legacy brain", async (name) => {
      const { provider, calls } = setup({ [facts(LEGACY_BRAIN)]: brainFacts({ name: LEGACY_BRAIN }) }, onHost(LEGACY_BRAIN));
      expect(await provider.create({ name }, silent)).toEqual({ ok: false, error: `refusing to create ${name}: it is this brain` });
      expect(mutations(calls)).toEqual([]);
    });

    it("does not treat the brain node agro-hand-b1 as the node b1", async () => {
      const { provider, calls } = setup(
        {
          [facts(LEGACY_BRAIN)]: brainFacts({ name: LEGACY_BRAIN, handName: LEGACY_BRAIN }),
          [inspect("b1")]: noSuch("b1"),
          [inspect(LEGACY_BRAIN)]: inspectLine({ id: BRAIN_ID, name: LEGACY_BRAIN, handName: LEGACY_BRAIN }),
        },
        onHost(LEGACY_BRAIN),
      );
      expect(await provider.pause("b1")).toEqual({ ok: false, error: "no docker hand named b1" });
      expect(await provider.pause(LEGACY_BRAIN)).toEqual({ ok: false, error: `refusing to pause ${LEGACY_BRAIN}: it is this brain` });
      expect(mutations(calls)).toEqual([]);
    });

    it("identifies a brain node whose name has the shape of a short container id", async () => {
      const host = "abcdefabcdef";
      const { provider, calls } = setup(
        {
          [facts(host)]: brainFacts({ name: host, networks: ["bridge"] }),
          ...handsNetwork(host),
          [inspect("alpha")]: inspectLine({ name: "alpha", mode: "container" }),
        },
        onHost(host),
      );
      const resolved = await provider.resolve("alpha");
      expect(resolved.ok && resolved.value.sshDest).toBe("sandbox@alpha.agro-hands");
      expect(calls.filter((c) => c.args[3] === BRAIN_FORMAT)).toHaveLength(1);
    });

    it("refuses a host name whose container carries the label of another node", async () => {
      const { provider } = setup({ [facts("b1")]: brainFacts({ handName: "other" }) }, onHost("b1"));
      const result = await provider.pause("alpha");
      expect(!result.ok && result.error).toContain("does not know by its host name b1");
    });

    it("keeps the container name as the SSH host of a legacy container", async () => {
      const { provider } = setup(
        { ...brainNets("user_net"), [inspect("alpha")]: noSuch("alpha"), [inspect(LEGACY)]: legacyLine({ mode: "container" }) },
        { inContainer: () => true },
      );
      const resolved = await provider.resolve("alpha");
      expect(resolved.ok && resolved.value.sshDest).toBe(`sandbox@${LEGACY}`);
    });
  });
});

describe("docker provider host folder home", () => {
  const PATH_HOME = "/srv/alpha";
  const BACKUP = "alpha-recreate-old";
  const HOST_NET = ["-p", "127.0.0.1::22"];
  const REWRITTEN = "/run/desktop/mnt/host/wsl/docker-desktop-bind-mounts/Ubuntu/0f";
  const bound = (source = PATH_HOME) => ({ Type: "bind", Source: source, Destination: "/home/sandbox", RW: true });
  const FOLDER_USERS = key("ps", "-a", "--no-trunc", "--format", '{{.Names}}\t{{.Label "agro.hand.volume"}}\t{{.Mounts}}');
  const cliProbe = key("exec", "--user", "sandbox", "alpha", "test", "-x", "/home/sandbox/.local/bin/agro");
  const argvOf = (folder: string, network = HOST_NET, profile: Profile = "hand") =>
    withHomeFolder(runArgv("alpha", "n4", network, IMAGE, profile), "alpha_workspace", folder);
  const folderScript = (folder = PATH_HOME, extra: Script = {}): Script =>
    createScript("alpha", {
      [FOLDER_USERS]: ok("other\tmounted\tother_data\n"),
      [key(...prepareArgv(folder))]: ok(),
      [key(...argvOf(folder))]: ok(`${ID}\n`),
      [cliProbe]: ok(),
      ...extra,
    });
  const labeled = (fields: Partial<Parameters<typeof inspectLine>[0]> = {}) =>
    inspectLine({ name: "alpha", mode: "host", volume: PATH_HOME, ...fields });
  const keepsData = (calls: Call[]) => {
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "rm")).toBe(false);
    expect(dockerRuns(calls).some((argv) => /\brm -r|\brmdir\b/.test(argv.join(" ")) && argv[1] !== "-d")).toBe(false);
  };

  it.each<Profile>(["base", "hand", "brain"])("makes and mounts the default folder of a %s on the host and creates no volume", async (profile) => {
    const folder = defaultFolder("alpha");
    const argv = argvOf(folder, HOST_NET, profile);
    const { provider, calls, folders } = setup(createScript("alpha", { [key(...argv)]: ok(`${ID}\n`) }));
    const created = await provider.create({ name: "alpha", dockerProfile: profile }, silent);
    expect(created).toMatchObject({ ok: true, value: { hostFolder: folder } });
    expect(folders).toEqual([folder]);
    expect(mutations(calls)).toEqual([prepareArgv(folder).join(" "), argv.join(" ")]);
    expect(argv).toEqual(expect.arrayContaining([bindOf(folder), `SANDBOX_VOLUME=${folder}`, `agro.hand.volume=${folder}`]));
    expect(calls.some((c) => key(...c.args) === cliProbe)).toBe(false);
  });

  it("puts the default folder below AGRO_HOME", async () => {
    const folder = "/data/agro/nodes/alpha";
    const { provider, folders } = setup(folderScript(folder), { env: { AGRO_HOME: "/data/agro" } });
    expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(true);
    expect(folders).toEqual([folder]);
  });

  it("uses an empty default folder", async () => {
    const folder = defaultFolder("alpha");
    const { provider } = setup(folderScript(folder), {}, { [folder]: { folder: true, empty: true, realPath: folder } });
    expect(await provider.create({ name: "alpha" }, silent)).toMatchObject({ ok: true, value: { hostFolder: folder } });
  });

  it.each([
    [
      "has content",
      FOLDER,
      `the default home folder ${defaultFolder("alpha")} has content; mount it with --volume ${defaultFolder("alpha")}, or give another folder with --volume <folder>`,
    ],
    ["is a file", { ...FOLDER, folder: false }, `the default home folder ${defaultFolder("alpha")} is not a folder; give another folder with --volume <folder>`],
  ])("refuses a default folder that %s and changes nothing", async (_, found, error) => {
    const folder = defaultFolder("alpha");
    const { provider, calls, folders } = setup(folderScript(folder, { [IMAGE_INSPECT]: { status: 1 } }), {}, { [folder]: found });
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({ ok: false, error });
    expect([...folders, ...mutations(calls)]).toEqual([]);
    expect(calls.some((c) => c.args[0] === "pull")).toBe(false);
  });

  it.each([undefined, { ...FOLDER, empty: true }])("refuses a default folder that is a link and changes nothing", async (found) => {
    const folder = defaultFolder("alpha");
    const { provider, calls, folders } = setup(
      folderScript(folder, { [IMAGE_INSPECT]: { status: 1 } }),
      { isLink: (path) => path === folder },
      found === undefined ? {} : { [folder]: found },
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: `the default home folder ${folder} is a symbolic link; give the real path with --volume <folder>`,
    });
    expect([...folders, ...mutations(calls)]).toEqual([]);
    expect(calls.some((c) => c.args[0] === "pull")).toBe(false);
  });

  it("refuses a default folder with a character that a mount cannot hold", async () => {
    const { provider, calls, folders } = setup(createScript("alpha"), { home: () => "/home/a b" });
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error:
        "the default home folder /home/a b/.agro/nodes/alpha has a character outside A-Z a-z 0-9 . _ / @ + -; give another folder with --volume <folder>",
    });
    expect([...folders, ...mutations(calls)]).toEqual([]);
  });

  it("reports a default folder that it cannot make and starts no container", async () => {
    const { provider, calls } = setup(folderScript(defaultFolder("alpha")), {
      makeFolder: () => {
        throw new Error("EACCES: permission denied");
      },
    });
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: `could not make the home folder ${defaultFolder("alpha")}: EACCES: permission denied`,
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("keeps the named volume in a brain container and touches no folder", async () => {
    const argv = runArgv("alpha", "n4", ["--network", "agro-hands"]);
    const { provider, calls, folders } = setup(
      createScript("alpha", { ...brainNets("agro-sbx-local_default"), [key(...argv)]: ok(`${ID}\n`) }),
      { inContainer: () => true },
      { [defaultFolder("alpha")]: FOLDER },
    );
    const created = await provider.create({ name: "alpha" }, silent);
    expect(created.ok).toBe(true);
    expect(created.ok && "hostFolder" in created.value).toBe(false);
    expect(dockerRuns(calls)).toEqual([argv]);
    expect(argv).toEqual(expect.arrayContaining(["alpha_workspace:/home/sandbox", "SANDBOX_VOLUME=alpha_workspace", "agro.hand.volume="]));
    expect(folders).toEqual([]);
  });

  it.each([PATH_HOME, `${PATH_HOME}/`, "/srv/x/..//alpha/./"])("mounts the host folder %s on the host with the path in the label", async (volume) => {
    const { provider, calls, folders } = setup(folderScript(), {}, { [PATH_HOME]: FOLDER });
    const created = await provider.create({ name: "alpha", volume }, silent);
    expect(created).toMatchObject({ ok: true, value: { hostFolder: PATH_HOME } });
    expect(dockerRuns(calls)).toEqual([prepareArgv(PATH_HOME), argvOf(PATH_HOME)]);
    expect(calls.some((c) => key(...c.args) === cliProbe)).toBe(true);
    expect(calls.some((c) => c.args.at(-1) === scriptOf("install"))).toBe(false);
    expect(folders).toEqual([]);
  });

  it("probes the host folder through a read-only mount in a brain container and never reads its own files", async () => {
    const argv = argvOf(PATH_HOME, ["--network", "agro-hands"]);
    const { provider, calls } = setup(
      folderScript(PATH_HOME, {
        ...brainNets("agro-sbx-local_default"),
        [key(...folderProbeArgv(PATH_HOME))]: ok(),
        [key(...argv)]: ok(`${ID}\n`),
      }),
      {
        inContainer: () => true,
        readHostPath: () => {
          throw new Error("a brain container cannot see the host");
        },
      },
    );
    expect(await provider.create({ name: "alpha", volume: PATH_HOME }, silent)).toMatchObject({ ok: true, value: { hostFolder: PATH_HOME } });
    expect(dockerRuns(calls)).toEqual([folderProbeArgv(PATH_HOME), prepareArgv(PATH_HOME), argv]);
  });

  it.each([
    ["is missing", { status: 1, stderr: "" }, `no folder ${PATH_HOME} on the host; make the folder first`],
    ["cannot be probed", { status: 125, stderr: "docker: no space\n" }, "docker run failed with status 125: docker: no space"],
  ])("refuses a folder that %s in a brain container and starts no node", async (_, reply, error) => {
    const { provider, calls } = setup(
      folderScript(PATH_HOME, { ...brainNets("agro-sbx-local_default"), [key(...folderProbeArgv(PATH_HOME))]: reply }),
      { inContainer: () => true },
    );
    expect(await provider.create({ name: "alpha", volume: PATH_HOME }, silent)).toEqual({ ok: false, error });
    expect(mutations(calls)).toEqual([folderProbeArgv(PATH_HOME).join(" ")]);
  });

  it.each<[string, Record<string, HostPath>]>([
    ["a missing folder", {}],
    ["a file", { [PATH_HOME]: { ...FOLDER, folder: false } }],
  ])("refuses %s on the host and changes nothing", async (_, hostPaths) => {
    const { provider, calls, folders } = setup(folderScript(), {}, hostPaths);
    expect(await provider.create({ name: "alpha", volume: PATH_HOME }, silent)).toEqual({
      ok: false,
      error: `no folder ${PATH_HOME} on the host; make the folder first`,
    });
    expect([...folders, ...mutations(calls)]).toEqual([]);
  });

  it("reports a host folder that it cannot read", async () => {
    const { provider, calls } = setup(folderScript(), {
      readHostPath: () => {
        throw new Error("EACCES: permission denied");
      },
    });
    expect(await provider.create({ name: "alpha", volume: PATH_HOME }, silent)).toEqual({
      ok: false,
      error: `could not read ${PATH_HOME}: EACCES: permission denied`,
    });
    expect(mutations(calls)).toEqual([]);
  });

  const relative = (value: string) => `--volume must be a Docker volume name or an absolute host path (got "${value}")`;
  const ROOT_ERROR = "--volume cannot be /; give a folder for the home of the node";
  it.each<[string, string]>([
    ...["./home", "data/home", "~/home", "-v", "a"].map((value): [string, string] => [value, relative(value)]),
    ...["/srv/a b", "/srv/a:ro", "/srv/a,b", "/srv/$x", "/srv/\u00e9", "/srv/a\n"].map((value): [string, string] => [
      value,
      `a host path in --volume must have only the characters A-Z a-z 0-9 . _ / @ + - (got "${value}")`,
    ]),
    ...["/", "//", "/srv/.."].map((value): [string, string] => [value, ROOT_ERROR]),
  ])("refuses --volume %j also with --allow-host-home and runs nothing", async (volume, error) => {
    for (const allowHostHome of [false, true]) {
      const { provider, calls, folders } = setup(folderScript(), {}, { [volume]: FOLDER, "/": FOLDER });
      expect(await provider.create({ name: "alpha", volume, allowHostHome }, silent)).toEqual({ ok: false, error });
      expect([...folders, ...calls]).toEqual([]);
    }
  });

  const homeError = (folder: string) =>
    `refusing to mount ${folder}: it is a whole host home, and the node can change each file in it; give a folder inside the home, or add --allow-host-home`;
  it.each<[string, boolean]>([
    ["/data/users/me", false],
    ["/data/users", false],
    ["/data", false],
    ...["/root", "/home", "/home/x", "/home/x/", "/Users", "/Users/x"].flatMap((path): [string, boolean][] => [
      [path, false],
      [path, true],
    ]),
  ])("refuses the host home %s without --allow-host-home (in a container: %s)", async (volume, inside) => {
    const { provider, calls } = setup(folderScript(), { home: () => "/data/users/me", inContainer: () => inside }, { [volume]: FOLDER });
    expect(await provider.create({ name: "alpha", volume }, silent)).toEqual({ ok: false, error: homeError(volume.replace(/\/$/, "")) });
    expect(calls).toEqual([]);
  });

  it.each([
    ["a host home", "/home/x", homeError(PATH_HOME)],
    ["the host root", "/", ROOT_ERROR],
  ])("refuses a link to %s", async (_, realPath, error) => {
    const { provider, calls } = setup(folderScript(), {}, { [PATH_HOME]: { ...FOLDER, realPath } });
    expect(await provider.create({ name: "alpha", volume: PATH_HOME }, silent)).toEqual({ ok: false, error });
    expect(calls).toEqual([]);
  });

  it.each(["/var/home/brain", "/var/home"])("refuses %s when it holds the real path of the caller home", async (volume) => {
    const real = (realPath: string) => ({ ...FOLDER, realPath });
    const { provider, calls } = setup(folderScript(volume), {}, { [volume]: real(volume), "/home/brain": real("/var/home/brain") });
    expect(await provider.create({ name: "alpha", volume }, silent)).toEqual({ ok: false, error: homeError(volume) });
    expect(calls).toEqual([]);
  });

  it.each([
    ["the request is a link to the folder of a label", "/srv/link", `beta\t${PATH_HOME}\t${REWRITTEN}\n`],
    ["the request is a link to the folder of a mount", "/srv/link", `beta\t\t${PATH_HOME}\n`],
    ["the label is a link to the requested folder", PATH_HOME, `beta\t/srv/link\t${REWRITTEN}\n`],
  ])("refuses a folder in use when %s", async (_, volume, users) => {
    const { provider, calls } = setup(folderScript(volume, { [FOLDER_USERS]: ok(users) }), {}, { [PATH_HOME]: FOLDER, "/srv/link": FOLDER });
    const created = await provider.create({ name: "alpha", volume }, silent);
    expect(!created.ok && created.error).toContain(`refusing to mount host folder ${volume}: it is in use by beta;`);
    expect(mutations(calls)).toEqual([]);
  });

  it.each(["/root", "/data/link"])("gives no chown command for the whole host home %s", async (volume) => {
    const { provider } = setup(
      folderScript(volume, { [key(...prepareArgv(volume))]: { status: 3, stdout: "1000:1000\n", stderr: "" } }),
      {},
      { [volume]: { ...FOLDER, realPath: "/root" } },
    );
    const created = await provider.create({ name: "alpha", volume, allowHostHome: true }, silent);
    expect(!created.ok && created.error).toContain(
      `the node user sandbox does not own the host home ${volume} or cannot write to it; give a folder inside the host home`,
    );
    expect(!created.ok && created.error).not.toMatch(/chown|--volume/);
  });

  it.each([
    ["/home/brain", true],
    ["/home/brain/nodes/a", false],
  ])("mounts %s with allowHostHome %s", async (volume, allowHostHome) => {
    const { provider, calls } = setup(folderScript(volume), {}, { [volume]: { ...FOLDER, realPath: volume } });
    expect((await provider.create({ name: "alpha", volume, allowHostHome }, silent)).ok).toBe(true);
    expect(nodeRuns(calls)).toEqual([argvOf(volume)]);
  });

  it.each<[string, string, string]>([
    ["the label", `beta\t${PATH_HOME}\t${REWRITTEN}\n`, "beta"],
    ["the mount", `web\t\t/etc/web,${PATH_HOME}\n`, "web"],
    ["both", `web\t\t${PATH_HOME}\nbeta\t${PATH_HOME}\t${PATH_HOME}\nnear\t${PATH_HOME}2\t${PATH_HOME}/sub\n`, "beta, web"],
  ])("refuses a folder that a container uses by %s", async (_, users, names) => {
    const { provider, calls } = setup(folderScript(PATH_HOME, { [FOLDER_USERS]: ok(users) }), {}, { [PATH_HOME]: FOLDER });
    expect(await provider.create({ name: "alpha", volume: PATH_HOME }, silent)).toEqual({
      ok: false,
      error: `refusing to mount host folder ${PATH_HOME}: it is in use by ${names}; remove the container and keep the folder: docker rm -f <container> for a hand, or on the host, agro node destroy <name> --provider docker for a brain and agro node destroy <name> --keep-volume for a registered sandbox`,
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("ignores a container that mounts another source at the same path in the container", async () => {
    const { provider } = setup(folderScript(PATH_HOME, { [FOLDER_USERS]: ok("web\t\tweb_data\n") }), {}, { [PATH_HOME]: FOLDER });
    expect((await provider.create({ name: "alpha", volume: PATH_HOME }, silent)).ok).toBe(true);
  });

  it("names the chown command when the node user does not own the folder, and starts no node", async () => {
    const { provider, calls } = setup(
      folderScript(PATH_HOME, { [key(...prepareArgv(PATH_HOME))]: { status: 3, stdout: "1000:1001\n", stderr: "" } }),
      {},
      { [PATH_HOME]: FOLDER },
    );
    expect(await provider.create({ name: "alpha", volume: PATH_HOME }, silent)).toEqual({
      ok: false,
      error: `the node user sandbox does not own ${PATH_HOME} or cannot write to it; run sudo chown -R 1000:1001 ${PATH_HOME}, or give an empty folder; the host folder ${PATH_HOME} stays; mount it with --volume ${PATH_HOME}`,
    });
    expect(nodeRuns(calls)).toEqual([]);
    keepsData(calls);
  });

  it.each<[string, Script, string]>([
    ["the copy", { [key(...prepareArgv(defaultFolder("alpha")))]: { status: 1, stderr: "cp: no space\n" } }, "docker run failed with status 1: cp: no space"],
    ["sshd", { [probe("alpha")]: { status: 1, stderr: "" } }, "sshd did not start in hand alpha within 30 s"],
    [
      "the cleanup",
      { [probe("alpha")]: { status: 1, stderr: "" }, [key("rm", "-f", ID)]: { status: 1, stderr: "busy\n" } },
      "sshd did not start in hand alpha within 30 s; cleanup failed: docker rm failed with status 1: busy; run agro node destroy alpha --provider docker",
    ],
    [
      "the install",
      { [install("alpha")]: { status: 1, stderr: "npm: offline\n" } },
      "agro install on hand alpha failed at step install: docker exec failed with status 1: npm: offline; the hand container stays; run agro node destroy alpha --provider docker",
    ],
  ])("keeps the default folder and says so when %s fails", async (_, extra, error) => {
    const folder = defaultFolder("alpha");
    const { provider, calls } = setup(folderScript(folder, { ...CLEANUP_OK, ...extra }));
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: `${error}; the host folder ${folder} stays; mount it with --volume ${folder}`,
    });
    keepsData(calls);
  });

  it.each([PATH_HOME, REWRITTEN])("destroy of a hand keeps the folder with the mount source %s", async (source) => {
    const { provider, calls } = setup({
      [inspect("alpha")]: labeled(),
      [mounts(ID)]: ok(JSON.stringify([bound(source)])),
      [labelsOf(PATH_HOME)]: ok("1\talpha\n"),
      [key("rm", "-f", ID)]: ok(),
      [key("volume", "rm", PATH_HOME)]: ok(),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`]);
  });

  it.each([false, true])("destroy of a brain keeps the folder with keepVolume %s", async (keepVolume) => {
    const { provider, calls } = setup({
      [inspect("alpha")]: labeled({ profile: "brain" }),
      [mounts(ID)]: ok(JSON.stringify([bound(REWRITTEN), SOCKET_MOUNT])),
      [key("rm", "-f", ID)]: ok(),
      [key("volume", "rm", PATH_HOME)]: ok(),
    });
    const node = { name: "alpha", id: ID, container: "alpha", volume: PATH_HOME };
    expect(await provider.brain("alpha")).toEqual({ ok: true, value: node });
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error: `refusing to destroy alpha: it mounts the Docker socket, so it is a brain, and its host folder ${PATH_HOME} holds the operator history; run agro node destroy alpha --provider docker on the host to remove the brain; the host folder stays`,
    });
    expect(await provider.destroyBrain(node, keepVolume)).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`]);
  });

  const recreateScript = (extra: Script = {}): Script => ({
    [inspect("alpha")]: labeled(),
    [inspect(BACKUP)]: noSuch(BACKUP),
    [mounts(ID)]: ok(JSON.stringify([bound(REWRITTEN)])),
    [key("diff", ID)]: ok(""),
    [key("stop", ID)]: ok(),
    [key("rename", ID, BACKUP)]: ok(),
    [key(...argvOf(PATH_HOME))]: ok(`${ID2}\n`),
    [key(...argvOf(PATH_HOME, HOST_NET, "brain"))]: ok(`${ID2}\n`),
    [probe("alpha")]: ok(),
    [brainProbe("alpha")]: ok(),
    [seed("alpha")]: ok(),
    [key("rm", ID)]: ok(),
    ...extra,
  });

  it.each([false, true])("recreate mounts the path of the label and keeps the label when Docker rewrites the source (to a brain: %s)", async (toBrain) => {
    const argv = argvOf(PATH_HOME, HOST_NET, toBrain ? "brain" : "hand");
    const { provider, calls } = setup(recreateScript(), {}, { [PATH_HOME]: FOLDER });
    expect(await provider.recreate("alpha", false, toBrain)).toMatchObject({ ok: true, value: { kind: "recreated", hand: { hostFolder: PATH_HOME } } });
    expect(mutations(calls)).toEqual([`stop ${ID}`, `rename ${ID} ${BACKUP}`, argv.join(" "), `rm ${ID}`]);
    expect(argv).toContain(`agro.hand.volume=${PATH_HOME}`);
  });

  it("resume of a stopped node on the host checks the folder before the start", async () => {
    const script = (): Script => ({ [inspect("alpha")]: labeled({ state: "exited" }), [key("start", ID)]: ok(), [probe(ID)]: ok() });
    const present = setup(script(), {}, { [PATH_HOME]: FOLDER });
    expect(await present.provider.resume("alpha")).toEqual({ ok: true, value: undefined });
    const missing = setup(script());
    expect(await missing.provider.resume("alpha")).toEqual({ ok: false, error: `the home folder ${PATH_HOME} of hand alpha is missing on the host` });
    expect(missing.calls.some((c) => c.args[0] === "start")).toBe(false);
  });

  it("resume of a paused node on the host unpauses the node when the folder is missing", async () => {
    const { provider, calls } = setup({ [inspect("alpha")]: labeled({ state: "paused" }), [key("unpause", ID)]: ok(), [probe(ID)]: ok() });
    expect(await provider.resume("alpha")).toEqual({ ok: true, value: undefined });
    expect(calls.some((c) => key(...c.args) === key("unpause", ID))).toBe(true);
  });

  it("resume in a brain container starts the node and runs no helper container", async () => {
    const { provider, calls } = setup(
      {
        ...brainNets("agro-sbx-local_default"),
        [inspect("alpha")]: labeled({ state: "exited", mode: "container" }),
        [key(...folderProbeArgv(PATH_HOME))]: { status: 1 },
        [key("start", ID)]: ok(),
        [probe(ID)]: ok(),
      },
      { inContainer: () => true },
    );
    expect(await provider.resume("alpha")).toEqual({ ok: true, value: undefined });
    expect(dockerRuns(calls)).toEqual([]);
    expect(calls.some((c) => key(...c.args) === key("start", ID))).toBe(true);
  });

  it("recreate exits before it stops the node when the folder is missing", async () => {
    const { provider, calls } = setup(recreateScript());
    expect(await provider.recreate("alpha", false)).toEqual({ ok: false, error: `the home folder ${PATH_HOME} of hand alpha is missing on the host` });
    expect(mutations(calls)).toEqual([]);
  });

  it.each([true, false])("recreate in a brain container probes the folder before it stops the node (present: %s)", async (present) => {
    const argv = argvOf(PATH_HOME, ["--network", "agro-hands"]);
    const { provider, calls } = setup(
      recreateScript({
        ...brainNets("agro-sbx-local_default"),
        [inspect("alpha")]: labeled({ mode: "container" }),
        [key(...folderProbeArgv(PATH_HOME))]: present ? ok() : { status: 1 },
        [key(...argv)]: ok(`${ID2}\n`),
      }),
      { inContainer: () => true },
    );
    expect((await provider.recreate("alpha", false)).ok).toBe(present);
    expect(mutations(calls)[0]).toBe(folderProbeArgv(PATH_HOME).join(" "));
    expect(mutations(calls)).toHaveLength(present ? 5 : 1);
  });

  it("recreate restores the old container and keeps the folder when the new one fails", async () => {
    const { provider, calls } = setup(
      recreateScript({
        [probe("alpha")]: { status: 1, stderr: "" },
        [key("rm", "-f", ID2)]: ok(),
        [key("rename", ID, "alpha")]: ok(),
        [key("start", ID)]: ok(),
      }),
      {},
      { [PATH_HOME]: FOLDER },
    );
    expect((await provider.recreate("alpha", false)).ok).toBe(false);
    expect(mutations(calls).slice(-3)).toEqual([`rm -f ${ID2}`, `rename ${ID} alpha`, `start ${ID}`]);
    keepsData(calls);
  });

  it("fork copies the folder into the named volume of the copy", async () => {
    const copy = COPY_ARGV.map((arg) => (arg === "alpha_workspace:/from:ro" ? `${PATH_HOME}:/from:ro` : arg));
    const { provider, calls } = setup(
      forkScript({
        [inspect("alpha")]: labeled({ state: "exited" }),
        [mounts(ID)]: ok(JSON.stringify([bound(REWRITTEN)])),
        [key(...copy)]: ok(),
      }),
      {},
      { [PATH_HOME]: FOLDER },
    );
    const forked = await provider.fork("alpha", { name: "copy" }, silent);
    expect(forked.ok && forked.value.hand).toMatchObject({ name: "copy" });
    expect(forked.ok && forked.value.hand?.hostFolder).toBeUndefined();
    expect(dockerRuns(calls)).toEqual([copy, runArgv("copy", "n4", HOST_NET, FORK_IMAGE)]);
  });

  it("a failed fork removes only the volume of the copy", async () => {
    const { provider, calls } = setup(
      forkScript({ ...CLEANUP_OK, [inspect("alpha")]: labeled({ state: "exited" }), [mounts(ID)]: ok(JSON.stringify([bound()])) }),
      {},
      { [PATH_HOME]: FOLDER },
    );
    expect((await provider.fork("alpha", { name: "copy" }, silent)).ok).toBe(false);
    expect(mutations(calls).filter((line) => line.startsWith("volume rm"))).toEqual(["volume rm copy_workspace"]);
  });

  it("list and resolve show the folder of the label", async () => {
    const row = (id: string, name: string, label: string) => [id, name, "exited", name, "n4", "host", "hand", "sandbox", label].join("\t");
    const { provider } = setup({
      [LIST]: ok(`${row(ID, "alpha", PATH_HOME)}\n${row(ID2, "beta", "mounted")}\n`),
      [details(ID, ID2)]: ok(""),
      [inspect("alpha")]: labeled({ state: "exited" }),
    });
    const listed = await provider.list();
    expect(listed.ok && listed.value.map((hand) => hand.hostFolder)).toEqual([PATH_HOME, undefined]);
    expect(await provider.resolve("alpha")).toMatchObject({ ok: true, value: { hostFolder: PATH_HOME } });
    expect(PS_FORMAT).toContain('{{.Label "agro.hand.volume"}}');
  });

  describe("prepare script on local folders", () => {
    function prepare(entries: Record<string, string>, owned = true) {
      const root = mkdtempSync(join(tmpdir(), "agro-prepare-home-"));
      try {
        const [to, home, bin] = ["to", "home", "bin"].map((name) => join(root, name));
        for (const dir of [to, home, bin]) mkdirSync(dir);
        writeFileSync(join(home, ".bashrc"), "image\n");
        for (const [name, text] of Object.entries(entries)) writeFileSync(join(to, name), text);
        const log = join(root, "chown.log");
        const command = (name: string, body: string) => writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
        command("chown", `echo "$@" >> ${log}`);
        command("gosu", owned ? 'shift; exec "$@"' : "exit 3");
        command("id", '[ "$1" = -u ] && echo 1000 || echo 1001');
        const script = prepareHomeScript("mifune").replaceAll("/home/mifune", home).replace(/\/to\b/g, to);
        const result = spawnSync("sh", ["-c", script], { encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin` } });
        const bashrc = join(to, ".bashrc");
        return {
          status: result.status,
          stdout: result.stdout,
          chowned: existsSync(log) ? readFileSync(log, "utf8").replaceAll(root, "") : "",
          bashrc: existsSync(bashrc) ? readFileSync(bashrc, "utf8") : undefined,
        };
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }

    it("gives an empty folder to the node user and copies the image home into it", () => {
      expect(prepare({})).toEqual({ status: 0, stdout: "", chowned: "mifune: /to\n", bashrc: "image\n" });
    });

    it("changes nothing in a folder with only a hidden file", () => {
      expect(prepare({ ".keep": "" })).toEqual({ status: 0, stdout: "", chowned: "", bashrc: undefined });
    });

    it("prints the owner that the folder needs and exits 3 when the node user does not own it", () => {
      expect(prepare({ notes: "mine\n" }, false)).toEqual({ status: 3, stdout: "1000:1001\n", chowned: "", bashrc: undefined });
    });
  });
});
