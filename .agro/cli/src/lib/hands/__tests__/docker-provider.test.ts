import { describe, expect, it } from "vitest";
import type { LifecycleRunner, RunResult } from "../../execution/runner.js";
import {
  createDockerProvider,
  dockerPreflight,
  INSPECT_FORMAT,
  NETWORKS_FORMAT,
  PS_FORMAT,
  START_SCRIPT as START_SCRIPT_UNDER_TEST,
  SSHD_PROBE_SCRIPT,
  type DockerDeps,
} from "../docker-provider.js";
import type { Hand, HandProvider } from "../provider.js";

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
  'install -d -m 755 -o root -g root /etc/ssh/agro_authorized_keys && printf "%s\\n" "$AGRO_HAND_PUBKEY" > /etc/ssh/agro_authorized_keys/sandbox && chmod 644 /etc/ssh/agro_authorized_keys/sandbox && mkdir -p /etc/ssh/sshd_config.d && printf "PermitRootLogin no\\nPubkeyAuthentication yes\\nPasswordAuthentication no\\nAuthorizedKeysFile /etc/ssh/agro_authorized_keys/%%u .ssh/authorized_keys\\n" > /etc/ssh/sshd_config.d/agro.conf && mkdir -p /run/sshd && if [ "$(cat /etc/ssh/agro-host 2>/dev/null)" != "$(cat /etc/hostname)" ]; then rm -f /etc/ssh/ssh_host_*; cat /etc/hostname > /etc/ssh/agro-host; fi && ssh-keygen -A && exec /usr/sbin/sshd -D -e';
const INSTALL_SCRIPT = `NPM_CONFIG_PREFIX=$HOME/.local npm i -g @mifune/agro@${VERSION} && agro --version`;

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

function setup(script: Script, over: Partial<DockerDeps> = {}) {
  const { calls, run } = fakeRunner({ [CONTEXT]: ok(""), ...script });
  const temps = { made: [] as string[], removed: [] as string[] };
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
    now: () => NOW,
    ...over,
  };
  return { calls, temps, provider: createDockerProvider(deps) };
}

const ok = (stdout = ""): RunResult => ({ status: 0, stdout, stderr: "" });
const noSuch = (what: string): RunResult => ({ status: 1, stdout: "", stderr: `Error: No such container: ${what}\n` });

const INFO = key("info", "--format", "{{.MemTotal}} {{.NCPU}}");
const IDS = key("ps", "-a", "-q", "--no-trunc", "--filter", "label=agro.hand=1");
const IMAGE_INSPECT = key("image", "inspect", "--format", "{{.Id}}", IMAGE);
const PULL = key("pull", IMAGE);
const NETS = key("container", "inspect", "--format", NETWORKS_FORMAT, BRAIN_HOST);
const LIST = key("ps", "-a", "--no-trunc", "--filter", "label=agro.hand=1", "--format", PS_FORMAT);

const exists = (name: string) => key("container", "inspect", "--format", "{{.Id}}", `agro-hand-${name}`);
const inspect = (target: string) => key("container", "inspect", "--format", INSPECT_FORMAT, target);
const volumeCreate = (name: string) =>
  key("volume", "create", "--label", "agro.hand=1", "--label", `agro.hand.name=${name}`, "--label", "agro.hand.owner=c0ffee", `agro-hand-${name}`);
const owner = (name: string) => key("volume", "inspect", "--format", '{{index .Labels "agro.hand.owner"}}', `agro-hand-${name}`);
const volumeLabels = (name: string) =>
  key("volume", "inspect", "--format", '{{index .Labels "agro.hand"}}\t{{index .Labels "agro.hand.name"}}', `agro-hand-${name}`);
const install = (name: string) => key("exec", "--user", "sandbox", `agro-hand-${name}`, "bash", "-lc", INSTALL_SCRIPT);
const PROBE_SCRIPT =
  'i=0; while [ $i -lt 120 ]; do grep -Eqi ":0016 [0-9A-F]+:0000 0A" /proc/net/tcp /proc/net/tcp6 2>/dev/null && exit 0; i=$((i+1)); sleep 0.25; done; exit 1';
const probe = (name: string) => key("exec", "--user", "root", `agro-hand-${name}`, "sh", "-c", PROBE_SCRIPT);
const probeId = key("exec", "--user", "root", ID, "sh", "-c", PROBE_SCRIPT);
const port = (name: string) => key("port", `agro-hand-${name}`, "22/tcp");
const mems = (...ids: string[]) => key("container", "inspect", "--format", "{{.HostConfig.Memory}}", ...ids);
const volumeExists = (name: string) => key("volume", "inspect", "--format", "{{.Name}}", `agro-hand-${name}`);
const internal = (net: string) => key("network", "inspect", "--format", "{{.Internal}}", net);
const CONTEXT = key("context", "inspect", "--format", "{{.Endpoints.docker.Host}}");
const noVolume = (name: string): RunResult => ({ status: 1, stdout: "", stderr: `Error: No such volume: ${name}\n` });
const noObject = (what: string): RunResult => ({ status: 1, stdout: "", stderr: `Error: No such object: ${what}\n` });
const NET_LABEL = key("network", "inspect", "--format", '{{index .Labels "agro.hand.network"}}', "agro-hands");
const NET_CREATE = key("network", "create", "--label", "agro.hand.network=1", "agro-hands");
const NET_RM = key("network", "rm", "agro-hands");
const HANDS_LEFT = key("ps", "-a", "-q", "--filter", "label=agro.hand=1");
const brainConnect = (host = BRAIN_HOST) => key("network", "connect", "agro-hands", host);
const brainDisconnect = (host = BRAIN_HOST) => key("network", "disconnect", "agro-hands", host);
const volumeCreated = (name: string) => key("volume", "inspect", "--format", "{{.CreatedAt}}", `agro-hand-${name}`);
const imageTags = (name: string) => key("image", "ls", "--format", "{{.Tag}}", `agro-hand-${name}`);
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
const handsNetwork = (host = BRAIN_HOST): Script => ({ [NET_LABEL]: ok("1\n"), [brainConnect(host)]: ok() });
const brainNets = (...nets: string[]): Script => ({
  [NETS]: ok(`${BRAIN_ID} ${nets.join(" ")}\n`),
  ...Object.fromEntries(nets.map((net) => [internal(net), ok("false\n")])),
  ...handsNetwork(),
});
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
      fields.mode ?? "",
    ].join("\t") + "\n",
  );
}

function runArgv(name: string, n: number, network: string[], image = IMAGE): string[] {
  return [
    "run",
    "-d",
    "--name",
    `agro-hand-${name}`,
    "--label",
    "agro.hand=1",
    "--label",
    `agro.hand.name=${name}`,
    "--label",
    `agro.hand.spec=n${n}`,
    "--label",
    "agro.hand.owner=c0ffee",
    "--label",
    network[0] === "--network" ? "agro.hand.mode=container" : "agro.hand.mode=host",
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
    `AGRO_HAND_PUBKEY=${KEY}`,
    ...network,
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
    [install(name)]: ok(`added 1 package in 516ms\n${VERSION}\n`),
    [port(name)]: ok("127.0.0.1:49153\n"),
    ...extra,
  };
}

function dockerRuns(calls: Call[]): string[][] {
  return calls.filter((c) => c.cmd === "docker" && c.args[0] === "run").map((c) => c.args);
}

function silent(): void {}

describe("docker provider remoteCommand", () => {
  it("wraps the command in a login shell and escapes single quotes", () => {
    const { provider } = setup({});
    expect(provider.remoteCommand("echo 'hi' && agro --version")).toBe(`bash -lc 'echo '\\''hi'\\'' && agro --version'`);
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
          `${ID}\tagro-hand-alpha\trunning\talpha\tn2\t`,
          "garbage line without tabs",
          `${ID2}\tagro-hand-beta\texited\tbeta\tn4\t`,
          `${"d".repeat(64)}\tother\trunning\t\t\t`,
          "",
        ].join("\n"),
      ),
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
        profile: null,
        status: "running",
        spec: "n2",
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
        profile: null,
        status: "exited",
        spec: "n4",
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
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }),
      [port("alpha")]: ok("0.0.0.0:1\n127.0.0.1:49200\n"),
    });
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value).toMatchObject({ sshDest: "sandbox@127.0.0.1", sshPort: 49200, hostKeyAlias: ID });
  });

  it("uses the container name and no port inside a container", async () => {
    const { provider, calls } = setup(
      { [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }), ...brainNets("agro-sbx-local_default") },
      { inContainer: () => true },
    );
    const result = await provider.resolve("alpha");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.sshDest).toBe("sandbox@agro-hand-alpha");
    expect(result.value.sshPort).toBeUndefined();
    expect(calls.some((c) => c.args[0] === "port")).toBe(false);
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
      [inspect("agro-hand-web")]: inspectLine({ id: ID2, name: "agro-hand-web", label: "", handName: "", spec: "" }),
    });
    const result = await act(provider, verb, "web");
    expect(result).toEqual({ ok: false, error: `refusing to ${verb} agro-hand-web: it is not labeled agro.hand=1` });
    expect(mutations(calls)).toEqual([]);
  });

  it.each(VERBS)("%s refuses the brain container by its full id", async (verb) => {
    const { provider, calls } = setup(
      {
        [inspect(`agro-hand-${BRAIN_ID}`)]: noSuch(`agro-hand-${BRAIN_ID}`),
        [inspect(BRAIN_ID)]: inspectLine({ id: BRAIN_ID, name: "agro-sbx-local" }),
        ...brainNets("agro-sbx-local_default"),
      },
      { inContainer: () => true },
    );
    const result = await act(provider, verb, BRAIN_ID);
    expect(result).toEqual({ ok: false, error: `refusing to ${verb} ${BRAIN_ID}: it is this brain` });
    expect(mutations(calls)).toEqual([]);
  });

  it.each(VERBS)("%s refuses a labeled container that is the brain", async (verb) => {
    const { provider, calls } = setup(
      {
        [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }),
        [key("container", "inspect", "--format", NETWORKS_FORMAT, "agro-hand-alpha")]: ok(`${ID} agro-sbx-local_default\n`),
        [internal("agro-sbx-local_default")]: ok("false\n"),
        ...handsNetwork("agro-hand-alpha"),
      },
      { hostname: () => "agro-hand-alpha", inContainer: () => true },
    );
    const result = await act(provider, verb, "alpha");
    expect(result).toEqual({
      ok: false,
      error:
        verb !== "fork"
          ? "this brain runs in a container that Docker does not know by its host name agro-hand-alpha; run the brain container with its default host name"
          : `refusing to ${verb} alpha: it is this brain`,
    });
    expect(mutations(calls)).toEqual([]);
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
  it("runs the exact capped container for n2 with a published loopback port", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, { [key(...runArgv(name, 2, ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`) }),
    );
    const result = await provider.create({ name }, silent);
    expect(dockerRuns(calls)).toEqual([runArgv(name, 2, ["-p", "127.0.0.1::22"])]);
    expect(result).toEqual({
      ok: true,
      value: {
        id: ID,
        label: name,
        index: null,
        alias: name,
        name,
        profile: null,
        status: "running",
        spec: "n2",
        sshHost: "127.0.0.1",
        sshDest: "sandbox@127.0.0.1",
        sshPort: 49153,
        hostKeyAlias: ID,
        remoteName: "hand-alpha",
      },
    });
    expect(calls.map((c) => c.args[0])).toEqual(["info", "container", "volume", "ps", "context", "image", "volume", "volume", "run", "ps", "exec", "exec", "port"]);
  });

  it("runs the exact capped container for n4 on the agro-hands network inside a container", async () => {
    const name = "beta";
    const argv = runArgv(name, 4, ["--network", "agro-hands"]);
    const { provider, calls } = setup(
      createScript(name, {
        ...brainNets("agro-sbx-local_default", "extra_net"),
        [key(...argv)]: ok(`${ID}\n`),
      }),
      { inContainer: () => true },
    );
    const result = await provider.create({ name, spec: "n4" }, silent);
    expect(dockerRuns(calls)).toEqual([argv]);
    expect(networkCalls(calls)).toEqual([`network connect agro-hands ${BRAIN_HOST}`]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.sshDest).toBe("sandbox@agro-hand-beta");
    expect(result.value.sshPort).toBeUndefined();
    expect(result.value.spec).toBe("n4");
    expect(calls.some((c) => c.args[0] === "port")).toBe(false);
  });

  it("generates a default name", async () => {
    const name = "c0ffee";
    const { provider } = setup(createScript(name, { [key(...runArgv(name, 2, ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`) }));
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

  it.each(["Alpha", "-alpha", "a_b", "x".repeat(41)])("refuses name %j", async (name) => {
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
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "create")).toBe(false);
  });

  it("refuses a single spec larger than the limit", async () => {
    const { provider, calls } = setup(createScript("alpha"));
    const result = await provider.create({ name: "alpha", spec: "n10" }, silent);
    expect(result).toEqual({
      ok: false,
      error: "refusing n10: hand memory caps would total 20.0 GiB, above the 75% limit of 17.6 GiB of host memory",
    });
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("pulls a missing image with an empty DOCKER_CONFIG and removes it", async () => {
    const name = "alpha";
    const { provider, calls, temps } = setup(
      createScript(name, {
        [IMAGE_INSPECT]: { status: 1, stderr: "Error: No such image\n" },
        [PULL]: ok("pulled\n"),
        [key(...runArgv(name, 2, ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`),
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

  it("skips the pull when the image is present", async () => {
    const name = "alpha";
    const { provider, calls, temps } = setup(
      createScript(name, { [key(...runArgv(name, 2, ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`) }),
    );
    await provider.create({ name }, silent);
    expect(calls.some((c) => c.args[0] === "pull")).toBe(false);
    expect(temps.made).toEqual([]);
  });

  it.each<[string, RunResult]>([
    ["a failed install", { status: 1, stdout: "", stderr: "npm ERR! 404 Not Found\n" }],
    ["a wrong version", ok("added 1 package\n0.40.0\n")],
  ])("removes the container and volume after %s", async (_case, reply) => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [key(...runArgv(name, 2, ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`),
        [install(name)]: reply,
        [key("rm", "-f", ID)]: ok(),
        [key("volume", "rm", "agro-hand-alpha")]: ok(),
      }),
    );
    const result = await provider.create({ name }, silent);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/^agro install on hand alpha failed/);
    const tail = calls.slice(-2).map((c) => c.args.join(" "));
    expect(tail).toEqual([`rm -f ${ID}`, "volume rm agro-hand-alpha"]);
  });

  it("removes the volume when docker run fails", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        ...CLEANUP_OK,
        [key(...runArgv("alpha", 2, ["-p", "127.0.0.1::22"]))]: { status: 125, stderr: "docker: invalid\n" },
      }),
    );
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result).toEqual({ ok: false, error: "docker run failed with status 125: docker: invalid" });
    expect(calls.at(-1)?.args.join(" ")).toBe("volume rm agro-hand-alpha");
    expect(calls.some((c) => c.args[0] === "rm")).toBe(false);
  });
});

describe("docker provider failure environments", () => {
  it("passes no host key so a fresh known_hosts learns the container id alias", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, { [key(...runArgv(name, 2, ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`) }),
    );
    const result = await provider.create({ name }, silent);
    expect(result.ok && result.value.hostKeyAlias).toBe(ID);
    expect(calls.every((c) => c.cmd === "docker")).toBe(true);
    const passed = calls.flatMap((c) => c.args.filter((a) => a !== START_SCRIPT_UNDER_TEST));
    expect(passed.some((a) => a.includes("known_hosts") || a.includes("ssh_host_"))).toBe(false);
  });

  it("works from a container hostname", async () => {
    const name = "alpha";
    const argv = runArgv(name, 2, ["--network", "agro-hands"]);
    const { provider, calls } = setup(
      createScript(name, { ...brainNets("agro-sbx-local_default"), [key(...argv)]: ok(`${ID}\n`) }),
      { inContainer: () => true },
    );
    const result = await provider.create({ name }, silent);
    expect(calls.find((c) => c.args[0] === "container" && c.args[3] === NETWORKS_FORMAT)?.args.at(-1)).toBe(BRAIN_HOST);
    expect(result.ok && result.value.sshDest).toBe("sandbox@agro-hand-alpha");
  });

  it("refuses when the brain container has no networks", async () => {
    const { provider, calls } = setup(createScript("alpha", { [NETS]: ok(`${BRAIN_ID}\n`) }), { inContainer: () => true });
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("refuses to create without the brain public key and runs no docker command", async () => {
    const { provider, calls } = setup(createScript("alpha"), { publicKey: () => undefined });
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("~/.ssh/id_ed25519.pub");
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("treats a blank public key as missing", async () => {
    const { provider, calls } = setup(createScript("alpha"), { publicKey: () => "  \n" });
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
  });
});

describe("docker provider lifecycle verbs", () => {
  const SOURCE = inspectLine({ name: "agro-hand-alpha", spec: "n4", state: "exited" });

  it("pause stops the hand container", async () => {
    const { provider, calls } = setup({ [inspect("agro-hand-alpha")]: SOURCE, [key("stop", ID)]: ok() });
    expect(await provider.pause("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`stop ${ID}`]);
  });

  it("resume starts the hand container", async () => {
    const { provider, calls } = setup({ [inspect("agro-hand-alpha")]: SOURCE, [key("start", ID)]: ok(), [probeId]: ok() });
    expect(await provider.resume("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`start ${ID}`]);
  });

  it("treats a full container name as a hand name, not as the container", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-agro-hand-alpha")]: noSuch("agro-hand-agro-hand-alpha"),
      [inspect("agro-hand-alpha")]: SOURCE,
      [key("stop", ID)]: ok(),
    });
    expect(await provider.pause("agro-hand-alpha")).toEqual({ ok: false, error: "no docker hand named agro-hand-alpha" });
    expect(calls.filter((c) => c.args[0] === "container").map((c) => c.args.at(-1))).toEqual([
      "agro-hand-agro-hand-alpha",
    ]);
    expect(mutations(calls)).toEqual([]);
  });

  it("destroy removes the container and the labeled hand volume only", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: SOURCE,
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [key("volume", "rm", "agro-hand-alpha")]: ok(),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([
      `rm -f ${ID}`,
      "volume rm agro-hand-alpha",
    ]);
  });

  it("destroy keeps a volume without the hand label", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: SOURCE,
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels("alpha")]: ok("\t\n"),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(calls.some((c) => c.args.join(" ") === "volume rm agro-hand-alpha")).toBe(false);
  });

  it("destroy removes the fork image of a forked hand and ignores a missing image", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-copy")]: inspectLine({ name: "agro-hand-copy", image: "agro-hand-copy:fork-c0ffee" }),
      [key("rm", "-f", ID)]: ok(),
      [key("image", "rm", "agro-hand-copy:fork-c0ffee")]: { status: 1, stderr: "Error: No such image: agro-hand-copy:fork-c0ffee\n" },
      [volumeLabels("copy")]: ok("1\tcopy\n"),
      [key("volume", "rm", "agro-hand-copy")]: ok(),
    });
    expect(await provider.destroy("copy")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toContain("image rm agro-hand-copy:fork-c0ffee");
  });

  function forkScript(extra: Script = {}): Script {
    const copy = [
      "run",
      "--rm",
      "--network",
      "none",
      "--label", "agro.hand=", "--label", "agro.hand.name=", "--label", "agro.hand.spec=", "--label", "agro.hand.owner=",
      "--user",
      "root",
      "--memory", "1g", "--memory-swap", "1g", "--cpus", "1", "--pids-limit", "256",
      "-v",
      "agro-hand-alpha:/from",
      "-v",
      "agro-hand-copy:/to",
      "--entrypoint",
      "sh",
      "agro-hand-copy:fork-c0ffee",
      "-c",
      "cp -a /from/. /to/",
    ];
    return {
      [inspect("agro-hand-alpha")]: SOURCE,
      [INFO]: ok(`${MEM_TOTAL} 32\n`),
      [exists("copy")]: noSuch("agro-hand-copy"),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [volumeExists("copy")]: noVolume("agro-hand-copy"),
      [IDS]: ok(`${ID}\n`),
      [mems(ID)]: ok(`${8 * GIB}\n`),
      [key("commit", ID, "agro-hand-copy:fork-c0ffee")]: ok("sha256:fork\n"),
      [volumeCreate("copy")]: ok("agro-hand-copy\n"),
      [owner("copy")]: ok("c0ffee\n"),
      [key(...copy)]: ok(),
      [key(...runArgv("copy", 4, ["-p", "127.0.0.1::22"], "agro-hand-copy:fork-c0ffee"))]: ok(`${ID2}\n`),
      [port("copy")]: ok("127.0.0.1:49300\n"),
      [probe("copy")]: ok(),
      ...extra,
    };
  }

  it("fork commits, copies the volume, and runs the copy with the source caps", async () => {
    const { provider, calls } = setup(forkScript());
    const result = await provider.fork("alpha", { name: "copy" }, silent);
    expect(mutations(calls)).toEqual([
      `commit ${ID} agro-hand-copy:fork-c0ffee`,
      volumeCreate("copy").slice(7),
      "run --rm --network none --label agro.hand= --label agro.hand.name= --label agro.hand.spec= --label agro.hand.owner= --user root --memory 1g --memory-swap 1g --cpus 1 --pids-limit 256 -v agro-hand-alpha:/from -v agro-hand-copy:/to --entrypoint sh agro-hand-copy:fork-c0ffee -c cp -a /from/. /to/",
      runArgv("copy", 4, ["-p", "127.0.0.1::22"], "agro-hand-copy:fork-c0ffee").join(" "),
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.job).toBeNull();
    expect(result.value.hand).toMatchObject({ id: ID2, name: "copy", spec: "n4", sshPort: 49300, hostKeyAlias: ID2 });
    expect(calls.filter((c) => c.args[0] === "exec").map((c) => ["docker", ...c.args].join(" "))).toEqual([probe("copy")]);
  });

  it("fork refuses when admission fails and commits nothing", async () => {
    const { provider, calls } = setup(forkScript({ [mems(ID)]: ok(`${12 * GIB}\n`) }));
    const result = await provider.fork("alpha", { name: "copy" }, silent);
    expect(result).toEqual({
      ok: false,
      error: "refusing n4: hand memory caps would total 21.0 GiB, above the 75% limit of 17.6 GiB of host memory",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("fork cleans up the volume and image when the copy fails", async () => {
    const { provider, calls } = setup(
      forkScript({
        ...CLEANUP_OK,
        [key(
          "run",
          "--rm",
          "--network",
          "none",
      "--label", "agro.hand=", "--label", "agro.hand.name=", "--label", "agro.hand.spec=", "--label", "agro.hand.owner=",
          "--user",
          "root",
      "--memory", "1g", "--memory-swap", "1g", "--cpus", "1", "--pids-limit", "256",
          "-v",
          "agro-hand-alpha:/from",
          "-v",
          "agro-hand-copy:/to",
          "--entrypoint",
          "sh",
          "agro-hand-copy:fork-c0ffee",
          "-c",
          "cp -a /from/. /to/",
        )]: { status: 1, stderr: "cp: no space\n" },
      }),
    );
    const result = await provider.fork("alpha", { name: "copy" }, silent);
    expect(result.ok).toBe(false);
    expect(calls.slice(-2).map((c) => c.args.join(" "))).toEqual([
      "image rm agro-hand-copy:fork-c0ffee",
      "volume rm agro-hand-copy",
    ]);
  });
});

describe("docker provider review round 1", () => {
  const HOST_RUN = (name: string, n = 2) => key(...runArgv(name, n, ["-p", "127.0.0.1::22"]));

  it("uses host mode on an AGRO VM that is no Docker container", async () => {
    const name = "alpha";
    const { provider, calls } = setup(createScript(name, { [HOST_RUN(name)]: ok(`${ID}\n`) }));
    const result = await provider.create({ name }, silent);
    expect(dockerRuns(calls)).toEqual([runArgv(name, 2, ["-p", "127.0.0.1::22"])]);
    expect(result.ok && result.value).toMatchObject({ sshDest: "sandbox@127.0.0.1", sshPort: 49153 });
    expect(calls.some((c) => c.args[3] === NETWORKS_FORMAT)).toBe(false);
  });

  it("resolves through the published port on an AGRO VM", async () => {
    const { provider } = setup({
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }),
      [port("alpha")]: ok("127.0.0.1:49200\n"),
    });
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value).toMatchObject({ sshDest: "sandbox@127.0.0.1", sshPort: 49200 });
  });

  it("skips internal networks and the default bridge", async () => {
    const name = "alpha";
    const argv = runArgv(name, 2, ["--network", "agro-hands"]);
    const { provider, calls } = setup(
      createScript(name, {
        [NETS]: ok(`${BRAIN_ID} bridge locked user_net other_net\n`),
        [internal("locked")]: ok("true\n"),
        [internal("user_net")]: ok("false\n"),
        [internal("other_net")]: ok("false\n"),
        ...handsNetwork(),
        [key(...argv)]: ok(`${ID}\n`),
      }),
      { inContainer: () => true },
    );
    const result = await provider.create({ name }, silent);
    expect(result.ok).toBe(true);
    expect(dockerRuns(calls)).toEqual([argv]);
    expect(networkCalls(calls)).toEqual([`network connect agro-hands ${BRAIN_HOST}`]);
    expect(calls.some((c) => c.args.join(" ") === "network inspect --format {{.Internal}} bridge")).toBe(false);
  });

  it("refuses when no brain network is usable", async () => {
    const { provider, calls } = setup(
      createScript("alpha", { [NETS]: ok(`${BRAIN_ID} bridge locked\n`), [internal("locked")]: ok("true\n") }),
      { inContainer: () => true },
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error:
        "the brain networks (bridge, locked) give the hand no registry access or name resolution; run the brain on a user-defined network without internal: true",
    });
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("keeps an explicit DOCKER_HOST for the pull", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [IMAGE_INSPECT]: { status: 1, stderr: "Error: No such image\n" },
        [PULL]: ok(),
        [HOST_RUN(name)]: ok(`${ID}\n`),
      }),
      { env: { PATH: "/usr/bin", DOCKER_HOST: "unix:///var/run/docker.sock" } },
    );
    await provider.create({ name }, silent);
    expect(calls.find((c) => c.args[0] === "pull")?.env).toEqual({
      PATH: "/usr/bin",
      DOCKER_HOST: "unix:///var/run/docker.sock",
      DOCKER_CONFIG: TMP,
    });
    expect(calls.some((c) => c.args[0] === "context")).toBe(false);
  });

  it("pins the active docker context endpoint for the pull", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [IMAGE_INSPECT]: { status: 1, stderr: "Error: No such image\n" },
        [CONTEXT]: ok("unix:///home/sandbox/.colima/docker.sock\n"),
        [PULL]: ok(),
        [HOST_RUN(name)]: ok(`${ID}\n`),
      }),
      { env: { PATH: "/usr/bin", DOCKER_HOST: "" } },
    );
    await provider.create({ name }, silent);
    expect(calls.find((c) => c.args[0] === "pull")?.env).toEqual({
      PATH: "/usr/bin",
      DOCKER_HOST: "unix:///home/sandbox/.colima/docker.sock",
      DOCKER_CONFIG: TMP,
    });
  });

  it("refuses a name whose volume already exists", async () => {
    const { provider, calls } = setup(createScript("alpha", { [volumeExists("alpha")]: ok("agro-hand-alpha\n"), [volumeLabels("alpha")]: ok("1\talpha\n") }));
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "a volume named agro-hand-alpha already exists; run agro hands destroy alpha to remove a leftover volume",
    });
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "create")).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("does not remove a volume this call did not create", async () => {
    const SOURCE = inspectLine({ name: "agro-hand-alpha", spec: "n2", state: "exited" });
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: SOURCE,
      [INFO]: ok(`${MEM_TOTAL} 32\n`),
      [exists("copy")]: noSuch("agro-hand-copy"),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [volumeExists("copy")]: noVolume("agro-hand-copy"),
      [IDS]: ok(""),
      [key("commit", ID, "agro-hand-copy:fork-c0ffee")]: ok("sha256:fork\n"),
      [volumeCreate("copy")]: { status: 1, stderr: "volume create raced\n" },
    });
    const result = await provider.fork("alpha", { name: "copy" }, silent);
    expect(result.ok).toBe(false);
    expect(calls.some((c) => c.args.join(" ") === "volume rm agro-hand-copy")).toBe(false);
    expect(calls.filter((c) => c.args[0] === "image").map((c) => c.args.join(" "))).toEqual(["image rm agro-hand-copy:fork-c0ffee"]);
  });

  it("removes a new hand when the post-run admission sum exceeds the limit", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [IDS]: [ok(""), ok(`${ID}\n${ID2}\n`)],
        [mems(ID)]: ok(`${8 * GIB}\n`),
        [mems(ID2)]: ok(`${12 * GIB}\n`),
        [key(...runArgv(name, 4, ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`),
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
    const SOURCE = inspectLine({ name: "agro-hand-alpha", spec: "n4", state: "exited" });
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: SOURCE,
      ...CLEANUP_OK,
      [INFO]: ok(`${MEM_TOTAL} 32\n`),
      [exists("copy")]: noSuch("agro-hand-copy"),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [volumeExists("copy")]: noVolume("agro-hand-copy"),
      [IDS]: [ok(`${ID}\n`), ok(`${ID}\n${ID2}\n${"d".repeat(64)}\n`)],
      [mems(ID)]: ok(`${8 * GIB}\n`),
      [mems(ID2)]: ok(`${8 * GIB}\n`),
      [mems("d".repeat(64))]: ok(`${4 * GIB}\n`),
      [key("commit", ID, "agro-hand-copy:fork-c0ffee")]: ok("sha256:fork\n"),
      [volumeCreate("copy")]: ok("agro-hand-copy\n"),
      [owner("copy")]: ok("c0ffee\n"),
      [key(
        "run",
        "--rm",
        "--network",
        "none",
      "--label", "agro.hand=", "--label", "agro.hand.name=", "--label", "agro.hand.spec=", "--label", "agro.hand.owner=",
        "--user",
        "root",
      "--memory", "1g", "--memory-swap", "1g", "--cpus", "1", "--pids-limit", "256",
        "-v",
        "agro-hand-alpha:/from",
        "-v",
        "agro-hand-copy:/to",
        "--entrypoint",
        "sh",
        "agro-hand-copy:fork-c0ffee",
        "-c",
        "cp -a /from/. /to/",
      )]: ok(),
      [key(...runArgv("copy", 4, ["-p", "127.0.0.1::22"], "agro-hand-copy:fork-c0ffee"))]: ok(`${ID2}\n`),
    });
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "refusing n4: hand memory caps would total 20.0 GiB, above the 75% limit of 17.6 GiB of host memory",
    });
    expect(calls.slice(-3).map((c) => c.args.join(" "))).toEqual([
      `rm -f ${ID2}`,
      "image rm agro-hand-copy:fork-c0ffee",
      "volume rm agro-hand-copy",
    ]);
  });

  it("names the released-version need for a dev CLI", async () => {
    const { provider, calls } = setup({}, { version: "0.0.0-dev" });
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "docker hands need a released CLI version; this CLI is 0.0.0-dev",
    });
    expect(calls).toEqual([]);
  });

  it("matches the brain by id prefix only for a hex hostname", async () => {
    const { provider } = setup(
      { [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }), [port("alpha")]: ok("127.0.0.1:49153\n") },
      { hostname: () => "a1a1" },
    );
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value.id).toBe(ID);
  });

  it("regenerates sshd host keys only when the container hostname changes", () => {
    expect(START_SCRIPT_UNDER_TEST).toContain(
      'if [ "$(cat /etc/ssh/agro-host 2>/dev/null)" != "$(cat /etc/hostname)" ]; then rm -f /etc/ssh/ssh_host_*; cat /etc/hostname > /etc/ssh/agro-host; fi && ssh-keygen -A',
    );
  });
});

describe("docker provider sshd readiness", () => {
  it("waits for sshd before the agro install in create", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, { [key(...runArgv(name, 2, ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`) }),
    );
    expect((await provider.create({ name }, silent)).ok).toBe(true);
    const execs = calls.filter((c) => c.args[0] === "exec").map((c) => ["docker", ...c.args].join(" "));
    expect(execs).toEqual([probe(name), install(name)]);
  });

  it("removes the container and volume when sshd never listens in create", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [key(...runArgv(name, 2, ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`),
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

  it("waits for sshd before fork returns and cleans up when it never listens", async () => {
    const copy = [
      "run",
      "--rm",
      "--network",
      "none",
      "--label", "agro.hand=", "--label", "agro.hand.name=", "--label", "agro.hand.spec=", "--label", "agro.hand.owner=",
      "--user",
      "root",
      "--memory", "1g", "--memory-swap", "1g", "--cpus", "1", "--pids-limit", "256",
      "-v",
      "agro-hand-alpha:/from",
      "-v",
      "agro-hand-copy:/to",
      "--entrypoint",
      "sh",
      "agro-hand-copy:fork-c0ffee",
      "-c",
      "cp -a /from/. /to/",
    ];
    const { provider, calls } = setup({
      ...CLEANUP_OK,
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", spec: "n2", state: "exited" }),
      [INFO]: ok(`${MEM_TOTAL} 32\n`),
      [exists("copy")]: noSuch("agro-hand-copy"),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [volumeExists("copy")]: noVolume("agro-hand-copy"),
      [IDS]: ok(""),
      [key("commit", ID, "agro-hand-copy:fork-c0ffee")]: ok("sha256:fork\n"),
      [volumeCreate("copy")]: ok("agro-hand-copy\n"),
      [owner("copy")]: ok("c0ffee\n"),
      [key(...copy)]: ok(),
      [key(...runArgv("copy", 2, ["-p", "127.0.0.1::22"], "agro-hand-copy:fork-c0ffee"))]: ok(`${ID2}\n`),
      [probe("copy")]: { status: 1, stdout: "", stderr: "" },
    });
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "sshd did not start in hand copy within 30 s",
    });
    expect(calls.slice(-4).map((c) => c.args.join(" "))).toEqual([
      probe("copy").slice(7),
      `rm -f ${ID2}`,
      "image rm agro-hand-copy:fork-c0ffee",
      "volume rm agro-hand-copy",
    ]);
  });
});

describe("docker provider review pass 2", () => {
  const HOST_RUN = (name: string, n = 2) => key(...runArgv(name, n, ["-p", "127.0.0.1::22"]));
  const RACE_SOURCE = inspectLine({ name: "agro-hand-alpha", spec: "n2", state: "exited" });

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

  it("a losing fork leaves the winner's volume when the owner label names another call", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: RACE_SOURCE,
      [INFO]: ok(`${MEM_TOTAL} 32\n`),
      [exists("copy")]: noSuch("agro-hand-copy"),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [volumeExists("copy")]: noVolume("agro-hand-copy"),
      [IDS]: ok(""),
      [key("commit", ID, "agro-hand-copy:fork-c0ffee")]: ok("sha256:fork\n"),
      [volumeCreate("copy")]: ok("agro-hand-copy\n"),
      [owner("copy")]: ok("beef01\n"),
      [key("image", "rm", "agro-hand-copy:fork-c0ffee")]: ok(),
    });
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "a volume named agro-hand-copy already exists",
    });
    expect(calls.some((c) => c.args[0] === "rm")).toBe(false);
    expect(calls.some((c) => c.args.join(" ") === "volume rm agro-hand-copy")).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("a losing create removes no container by name when docker run reports the name in use", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        [HOST_RUN("alpha")]: {
          status: 125,
          stderr: 'docker: Error response from daemon: Conflict. The container name "/agro-hand-alpha" is already in use.\n',
        },
      }),
    );
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok).toBe(false);
    expect(calls.some((c) => c.args[0] === "rm")).toBe(false);
  });

  it.each(["host", "none", "bridge"])("rejects the %s network", async (net) => {
    const { provider, calls } = setup(createScript("alpha", { [NETS]: ok(`${BRAIN_ID} ${net}\n`) }), { inContainer: () => true });
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: `the brain networks (${net}) give the hand no registry access or name resolution; run the brain on a user-defined network without internal: true`,
    });
    expect(calls.some((c) => c.args[0] === "network")).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("refuses a brain container that Docker does not know by its host name", async () => {
    const { provider, calls } = setup(createScript("alpha", { [NETS]: noObject(BRAIN_HOST) }), {
      inContainer: () => true,
    });
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: `this brain runs in a container that Docker does not know by its host name ${BRAIN_HOST}; run the brain container with its default host name`,
    });
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "create")).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("refuses to resolve from a brain container that Docker does not know by its host name", async () => {
    const { provider } = setup(
      { [NETS]: noObject(BRAIN_HOST), [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }) },
      { inContainer: () => true },
    );
    const result = await provider.resolve("alpha");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("does not know by its host name");
  });

  it("finds a hand named with the agro-hand- prefix again by name", async () => {
    const name = "agro-hand-x";
    const container = "agro-hand-agro-hand-x";
    const { provider, calls } = setup(
      createScript(name, {
        [HOST_RUN(name)]: ok(`${ID}\n`),
        [inspect(container)]: inspectLine({ name: container }),
        [port(name)]: ok("127.0.0.1:49153\n"),
        [key("stop", ID)]: ok(),
        [key("rm", "-f", ID)]: ok(),
        [volumeLabels(name)]: ok(`1\t${name}\n`),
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

  it("destroy removes a leftover labeled volume and the name can be created again", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [inspect("agro-hand-alpha")]: noSuch("agro-hand-alpha"),
        [inspect("alpha")]: noSuch("alpha"),
        [volumeLabels(name)]: ok("1\talpha\n"),
        [volumeCreated(name)]: OLD_VOLUME,
        [imageTags("alpha")]: ok(""),
        [volumeUsers("alpha")]: ok(""),
        [key("volume", "rm", "agro-hand-alpha")]: ok(),
        [HOST_RUN(name)]: ok(`${ID}\n`),
      }),
    );
    expect(await provider.destroy(name)).toEqual({ ok: true, value: undefined });
    expect(calls.filter((c) => c.args[0] === "volume" && c.args[1] === "rm").map((c) => c.args[2])).toEqual([
      "agro-hand-alpha",
    ]);
    expect((await provider.create({ name }, silent)).ok).toBe(true);
  });

  it("destroy leaves a volume whose name label does not match", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: noSuch("agro-hand-alpha"),
      [inspect("alpha")]: noSuch("alpha"),
      [volumeLabels("alpha")]: ok("1\tother\n"),
      [imageTags("alpha")]: ok(""),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: false, error: "no docker hand named alpha" });
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "rm")).toBe(false);
  });

  it("destroy reports a failed volume removal after removing the container", async () => {
    const { provider } = setup({
      [inspect("agro-hand-alpha")]: RACE_SOURCE,
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [key("volume", "rm", "agro-hand-alpha")]: { status: 1, stderr: "volume is in use\n" },
    });
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error: "docker volume rm failed with status 1: volume is in use",
    });
  });

  it("admits a hand when another listed hand disappears during the sum", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [IDS]: ok(`${ID}\n${ID2}\n`),
        [mems(ID)]: ok(`${8 * GIB}\n`),
        [mems(ID2)]: noObject(ID2),
        [HOST_RUN(name)]: ok(`${ID}\n`),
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

  it("probes for an IPv4 or IPv6 sshd listener", () => {
    expect(SSHD_PROBE_SCRIPT).toBe(
      'i=0; while [ $i -lt 120 ]; do grep -Eqi ":0016 [0-9A-F]+:0000 0A" /proc/net/tcp /proc/net/tcp6 2>/dev/null && exit 0; i=$((i+1)); sleep 0.25; done; exit 1',
    );
  });
});

describe("docker provider review pass 3", () => {
  const HOST_RUN = (name: string, n = 2) => key(...runArgv(name, n, ["-p", "127.0.0.1::22"]));
  const containerOwner = (name: string) =>
    key("container", "inspect", "--format", '{{index .Config.Labels "agro.hand.owner"}}', `agro-hand-${name}`);
  const SOURCE = inspectLine({ name: "agro-hand-alpha", spec: "n2", state: "exited" });
  const forkBase: Script = {
    [key("image", "rm", "agro-hand-copy:fork-c0ffee")]: ok(),
    [inspect("agro-hand-alpha")]: SOURCE,
    [INFO]: ok(`${MEM_TOTAL} 32\n`),
    [exists("copy")]: noSuch("agro-hand-copy"),
    [volumeLabels("alpha")]: ok("1\talpha\n"),
    [volumeExists("copy")]: noVolume("agro-hand-copy"),
    [IDS]: ok(""),
    [key("commit", ID, "agro-hand-copy:fork-c0ffee")]: ok("sha256:fork\n"),
    [volumeCreate("copy")]: ok("agro-hand-copy\n"),
  };

  it("a fork that loses the volume claim removes only its own unique image", async () => {
    const { provider, calls } = setup({ ...forkBase, [owner("copy")]: ok("beef01\n") });
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "a volume named agro-hand-copy already exists",
    });
    expect(calls.filter((c) => c.args[0] === "image" && c.args[1] === "rm").map((c) => c.args[2])).toEqual(["agro-hand-copy:fork-c0ffee"]);
  });

  it("removes a container that docker run left behind with this call's owner label", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        [HOST_RUN("alpha")]: { status: 125, stderr: "docker: Error response from daemon: failed to start\n" },
        [containerOwner("alpha")]: ok("c0ffee\n"),
        [key("rm", "-f", "agro-hand-alpha")]: ok(),
        [key("volume", "rm", "agro-hand-alpha")]: ok(),
      }),
    );
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok).toBe(false);
    expect(calls.slice(-2).map((c) => c.args.join(" "))).toEqual(["rm -f agro-hand-alpha", "volume rm agro-hand-alpha"]);
  });

  it("leaves a container that docker run reports when another call owns it", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        [HOST_RUN("alpha")]: { status: 125, stderr: "docker: Conflict. The container name is already in use\n" },
        [containerOwner("alpha")]: ok("beef01\n"),
      }),
    );
    const result = await provider.create({ name: "alpha" }, silent);
    expect(result.ok).toBe(false);
    expect(calls.some((c) => c.args[0] === "rm")).toBe(false);
    expect(calls.filter((c) => c.args[0] === "volume" && c.args[1] === "rm").map((c) => c.args[2])).toEqual([
      "agro-hand-alpha",
    ]);
  });

  it("drops DOCKER_CONTEXT from the pull env and pins the resolved endpoint", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        [IMAGE_INSPECT]: { status: 1, stderr: "Error: No such image\n" },
        [CONTEXT]: ok("unix:///home/sandbox/.colima/default/docker.sock\n"),
        [PULL]: ok(),
        [HOST_RUN(name)]: ok(`${ID}\n`),
      }),
      { env: { PATH: "/usr/bin", DOCKER_CONTEXT: "colima" } },
    );
    expect((await provider.create({ name }, silent)).ok).toBe(true);
    expect(calls.find((c) => c.args[0] === "context")?.env).toEqual({ PATH: "/usr/bin", DOCKER_CONTEXT: "colima" });
    expect(calls.find((c) => c.args[0] === "pull")?.env).toEqual({
      PATH: "/usr/bin",
      DOCKER_HOST: "unix:///home/sandbox/.colima/default/docker.sock",
      DOCKER_CONFIG: TMP,
    });
  });

  it("drops DOCKER_CONTEXT from the pull env when the endpoint does not resolve", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        ...brainNets("agro-sbx-local_default"),
        [IMAGE_INSPECT]: { status: 1, stderr: "Error: No such image\n" },
        [CONTEXT]: { status: 1, stderr: "context not found\n" },
        [PULL]: ok(),
        [key(...runArgv(name, 2, ["--network", "agro-hands"]))]: ok(`${ID}\n`),
      }),
      { env: { PATH: "/usr/bin", DOCKER_CONTEXT: "colima" }, inContainer: () => true },
    );
    await provider.create({ name }, silent);
    expect(calls.find((c) => c.args[0] === "pull")?.env).toEqual({ PATH: "/usr/bin", DOCKER_CONFIG: TMP });
  });

  it("lets a host brain create a hand named like its host name", async () => {
    const { provider, calls } = setup(createScript("dev", { [HOST_RUN("dev")]: ok(`${ID}\n`) }), {
      hostname: () => "dev",
    });
    expect((await provider.create({ name: "dev" }, silent)).ok).toBe(true);
    expect(dockerRuns(calls)).toHaveLength(1);
  });

  it("destroy removes a labeled leftover volume next to an unrelated unlabeled container", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-web")]: noSuch("agro-hand-web"),
      [inspect("web")]: inspectLine({ id: ID2, name: "web", label: "", handName: "", spec: "" }),
      [volumeLabels("web")]: ok("1\tweb\n"),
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

  it("reports an unverifiable volume owner and keeps the volume", async () => {
    const { provider, calls } = setup(
      createScript("alpha", { [owner("alpha")]: { status: 1, stderr: "Error response from daemon: timeout\n" } }),
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error:
        "could not verify the owner of volume agro-hand-alpha: docker volume inspect failed with status 1: Error response from daemon: timeout; run agro hands destroy alpha to remove a leftover volume",
    });
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "rm")).toBe(false);
    expect(dockerRuns(calls)).toEqual([]);
  });
});

describe("docker provider review pass A", () => {
  const HOST_RUN = (name: string, n = 2) => key(...runArgv(name, n, ["-p", "127.0.0.1::22"]));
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
      [port("web")]: ok("127.0.0.1:49153\n"),
    });
    const result = await provider.resolve(CAFE_ID);
    expect(result.ok && result.value.name).toBe("web");
  });

  it("names docker volume rm for an existing volume that is not a hand volume", async () => {
    const { provider, calls } = setup(
      createScript("alpha", { [volumeExists("alpha")]: ok("agro-hand-alpha\n"), [volumeLabels("alpha")]: ok("\t\n") }),
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "a volume named agro-hand-alpha already exists and is not a hand volume; remove it with docker volume rm agro-hand-alpha",
    });
    expect(dockerRuns(calls)).toEqual([]);
  });

  it("lets a host brain with a hex host name create a hand of that name", async () => {
    const { provider, calls } = setup(createScript(BRAIN_HOST, { [HOST_RUN(BRAIN_HOST)]: ok(`${ID}\n`) }));
    expect((await provider.create({ name: BRAIN_HOST }, silent)).ok).toBe(true);
    expect(dockerRuns(calls)).toHaveLength(1);
  });
});

describe("docker provider review pass C1", () => {
  const SOURCE = inspectLine({ name: "agro-hand-alpha", spec: "n2", state: "exited" });

  it.each(["create", "fork"])("%s refuses a name with a trailing dash", async (verb) => {
    const { provider, calls } = setup({ [inspect("agro-hand-alpha")]: SOURCE, [volumeLabels("alpha")]: ok("1\talpha\n") });
    const result =
      verb === "create"
        ? await provider.create({ name: "foo-" }, silent)
        : await provider.fork("alpha", { name: "foo-" }, silent);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/^--name must match /);
    expect(mutations(calls)).toEqual([]);
  });

  it.each(["a", `a${"b".repeat(38)}c`])("accepts the name %s", async (name) => {
    const { provider, calls } = setup(
      createScript(name, { [key(...runArgv(name, 2, ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`) }),
    );
    expect((await provider.create({ name }, silent)).ok).toBe(true);
    expect(dockerRuns(calls)).toHaveLength(1);
  });

  it("refuses a 41-character name", async () => {
    const { provider, calls } = setup({});
    expect((await provider.create({ name: "a".repeat(41) }, silent)).ok).toBe(false);
    expect(calls).toEqual([]);
  });

  it("commits the fork source by its full container id", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: SOURCE,
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [INFO]: ok(`${MEM_TOTAL} 32\n`),
      [exists("copy")]: noSuch("agro-hand-copy"),
      [volumeExists("copy")]: noVolume("agro-hand-copy"),
      [IDS]: ok(""),
      [volumeCreate("copy")]: ok("agro-hand-copy\n"),
      [owner("copy")]: ok("c0ffee\n"),
    });
    await provider.fork("alpha", { name: "copy" }, silent);
    expect(calls.find((c) => c.args[0] === "commit")?.args).toEqual(["commit", ID, "agro-hand-copy:fork-c0ffee"]);
  });

  it.each(["\t\n", "1\tother\n"])("refuses to fork a hand whose volume is missing or foreign (%j)", async (labels) => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: SOURCE,
      [volumeLabels("alpha")]: ok(labels),
      [INFO]: ok(`${MEM_TOTAL} 32\n`),
      [exists("copy")]: noSuch("agro-hand-copy"),
      [volumeExists("copy")]: noVolume("agro-hand-copy"),
      [IDS]: ok(""),
    });
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "the volume agro-hand-alpha of hand alpha is missing or is not a hand volume",
    });
    expect(calls.some((c) => c.args[0] === "commit")).toBe(false);
    expect(calls.some((c) => c.args[0] === "volume" && c.args[1] === "create")).toBe(false);
  });
});

describe("docker provider agro-hands network and review pass C2", () => {
  const HAND = inspectLine({ name: "agro-hand-alpha" });
  const containerOwner = (name: string) =>
    key("container", "inspect", "--format", '{{index .Config.Labels "agro.hand.owner"}}', `agro-hand-${name}`);
  const inContainer = { inContainer: () => true };

  it("creates the labeled agro-hands network when it is missing", async () => {
    const name = "alpha";
    const { provider, calls } = setup(
      createScript(name, {
        ...brainNets("agro-sbx-local_default"),
        [NET_LABEL]: { status: 1, stderr: "Error response from daemon: network agro-hands not found\n" },
        [NET_CREATE]: ok("netid\n"),
        [key(...runArgv(name, 2, ["--network", "agro-hands"]))]: ok(`${ID}\n`),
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

  it("never connects an egress-mode brain on an internal network to agro-hands", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        [NETS]: ok(`${BRAIN_ID} egress_internal\n`),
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

  it("connects a brain that is not on agro-hands when it resolves a hand", async () => {
    const { provider, calls } = setup(
      { ...brainNets("agro-sbx-local_default"), [inspect("agro-hand-alpha")]: HAND },
      inContainer,
    );
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value.sshDest).toBe("sandbox@agro-hand-alpha");
    expect(networkCalls(calls)).toEqual([`network connect agro-hands ${BRAIN_HOST}`]);
  });

  it("makes no connect call for a brain that is already on agro-hands", async () => {
    const { provider, calls } = setup(
      { ...brainNets("agro-sbx-local_default", "agro-hands"), [inspect("agro-hand-alpha")]: HAND },
      inContainer,
    );
    expect((await provider.resolve("alpha")).ok).toBe(true);
    expect(networkCalls(calls)).toEqual([]);
  });

  it("connects a recreated brain to agro-hands when it lists hands", async () => {
    const { provider, calls } = setup(
      { ...brainNets("agro-sbx-local_default"), [LIST]: ok(`${ID}\tagro-hand-alpha\trunning\talpha\tn2\tcontainer\n`) },
      inContainer,
    );
    expect((await provider.list()).ok).toBe(true);
    expect(networkCalls(calls)).toEqual([`network connect agro-hands ${BRAIN_HOST}`]);
    const listed = await provider.list();
    expect(listed.ok && listed.value[0].sshHost).toBe("agro-hand-alpha");
  });

  const destroyScript = (left: string): Script => ({
    ...brainNets("agro-sbx-local_default", "agro-hands"),
    [inspect("agro-hand-alpha")]: HAND,
    [key("rm", "-f", ID)]: ok(),
    [volumeLabels("alpha")]: ok("1\talpha\n"),
    [key("volume", "rm", "agro-hand-alpha")]: ok(),
    [HANDS_LEFT]: ok(left),
    [brainDisconnect()]: ok(),
    [NET_RM]: ok(),
  });

  it("keeps agro-hands and the brain connection after the last hand is destroyed", async () => {
    const { provider, calls } = setup(destroyScript(""), inContainer);
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(networkCalls(calls)).toEqual([]);
  });

  it("keeps the brain on agro-hands while other hands remain", async () => {
    const { provider, calls } = setup(destroyScript(`${ID2}\n`), inContainer);
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(networkCalls(calls)).toEqual([]);
  });

  it("does not touch networks when a host brain destroys its last hand", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: HAND,
      [key("rm", "-f", ID)]: ok(),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [key("volume", "rm", "agro-hand-alpha")]: ok(),
      [HANDS_LEFT]: ok(""),
    });
    expect(await provider.destroy("alpha")).toEqual({ ok: true, value: undefined });
    expect(calls.some((c) => c.args[0] === "network")).toBe(false);
  });

  const leftover = (extra: Script = {}): Script => ({
    [inspect("agro-hand-alpha")]: noSuch("agro-hand-alpha"),
    [volumeLabels("alpha")]: ok("1\talpha\n"),
    [volumeCreated("alpha")]: OLD_VOLUME,
    [key("volume", "rm", "agro-hand-alpha")]: ok(),
    [imageTags("alpha")]: ok("fork-c0ffee\nfork-beef01\nlatest\n"),
    [volumeUsers("alpha")]: ok(""),
    [key("image", "rm", "agro-hand-alpha:fork-c0ffee")]: ok(),
    [key("image", "rm", "agro-hand-alpha:fork-beef01")]: ok(),
    ...extra,
  });

  it("removes the fork image of a leftover volume", async () => {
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

  it("reports a fork image removal failure after removing the container and keeps the volume", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-copy")]: inspectLine({ name: "agro-hand-copy", image: "agro-hand-copy:fork-c0ffee" }),
      [key("rm", "-f", ID)]: ok(),
      [key("image", "rm", "agro-hand-copy:fork-c0ffee")]: { status: 1, stderr: "Error: conflict: image has dependent child images\n" },
      [volumeLabels("copy")]: ok("1\tcopy\n"),
      [key("volume", "rm", "agro-hand-copy")]: ok(),
    });
    expect(await provider.destroy("copy")).toEqual({
      ok: false,
      error: "docker image rm failed with status 1: Error: conflict: image has dependent child images",
    });
    expect(mutations(calls)).toEqual([`rm -f ${ID}`, "image rm agro-hand-copy:fork-c0ffee"]);
  });

  it("refuses to remove a leftover volume younger than 10 minutes", async () => {
    const { provider, calls } = setup(leftover({ [volumeCreated("alpha")]: ok("2026-12-01T11:55:00Z\n") }));
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error: "volume agro-hand-alpha is less than 10 minutes old and may belong to a create in progress; retry later",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("removes the container it created when docker run prints more than an id", async () => {
    const { provider, calls } = setup(
      createScript("alpha", {
        [key(...runArgv("alpha", 2, ["-p", "127.0.0.1::22"]))]: ok(`WARNING: memory limited\n${ID}\n`),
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

  it("looks up a plain hand name only as agro-hand-<name>", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-a1b2c3")]: noSuch("agro-hand-a1b2c3"),
      [volumeLabels("a1b2c3")]: noVolume("agro-hand-a1b2c3"),
      [imageTags("a1b2c3")]: ok(""),
    });
    expect(await provider.destroy("a1b2c3")).toEqual({ ok: false, error: "no docker hand named a1b2c3" });
    expect(calls.some((c) => c.args[0] === "container" && c.args.at(-1) === "a1b2c3")).toBe(false);
  });
});

describe("docker provider review pass E1", () => {
  const HAND = inspectLine({ name: "agro-hand-alpha" });
  const inContainer = { inContainer: () => true };
  const MISSING = { status: 1, stdout: "", stderr: "Error response from daemon: network agro-hands not found\n" };
  const RACED_CREATE = {
    status: 1,
    stdout: "",
    stderr: "Error response from daemon: network with name agro-hands already exists\n",
  };

  it("accepts agro-hands created by a racing call when it carries the label", async () => {
    const { provider, calls } = setup(
      {
        ...brainNets("agro-sbx-local_default"),
        [NET_LABEL]: [MISSING, ok("1\n")],
        [NET_CREATE]: RACED_CREATE,
        [inspect("agro-hand-alpha")]: HAND,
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
        [inspect("agro-hand-alpha")]: HAND,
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
        [inspect("agro-hand-alpha")]: HAND,
      },
      inContainer,
    );
    const result = await provider.resolve("alpha");
    expect(result.ok && result.value.sshDest).toBe("sandbox@agro-hand-alpha");
  });

  const COPY = [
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
    "agro-hand-copy:fork-c0ffee",
    "-c",
    "cp -a /from/. /to/",
  ];
  const forkCalls = (state: string, extra: Script = {}): Script => ({
    [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", spec: "n2", state }),
    [volumeLabels("alpha")]: ok("1\talpha\n"),
    [INFO]: ok(`${MEM_TOTAL} 32\n`),
    [exists("copy")]: noSuch("agro-hand-copy"),
    [volumeExists("copy")]: noVolume("agro-hand-copy"),
    [IDS]: ok(""),
    [volumeCreate("copy")]: ok("agro-hand-copy\n"),
    [owner("copy")]: ok("c0ffee\n"),
    [key("commit", ID, "agro-hand-copy:fork-c0ffee")]: ok("sha256:fork\n"),
    [key(...COPY)]: ok(),
    [key(...runArgv("copy", 2, ["-p", "127.0.0.1::22"], "agro-hand-copy:fork-c0ffee"))]: ok(`${ID2}\n`),
    [probe("copy")]: ok(),
    [port("copy")]: ok("127.0.0.1:49300\n"),
    ...extra,
  });
  const snapshot = (calls: Call[]) =>
    calls.filter((c) => ["pause", "unpause", "commit"].includes(c.args[0]) || c.args.includes("cp -a /from/. /to/")).map((c) => c.args[0] === "run" ? "copy" : c.args.join(" "));

});

describe("docker provider review pass F1", () => {
  const PAUSED = inspectLine({ name: "agro-hand-alpha", state: "paused" });

  it("resume unpauses a paused hand", async () => {
    const { provider, calls } = setup({ [inspect("agro-hand-alpha")]: PAUSED, [key("unpause", ID)]: ok(), [probeId]: ok() });
    expect(await provider.resume("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`unpause ${ID}`]);
  });

  it("pause of a paused hand unpauses and then stops it", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: PAUSED,
      [key("unpause", ID)]: ok(),
      [key("stop", ID)]: ok(),
    });
    expect(await provider.pause("alpha")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual([`unpause ${ID}`, `stop ${ID}`]);
  });

  it("destroy agro-hand-foo never touches the container or volume of hand foo", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-agro-hand-foo")]: noSuch("agro-hand-agro-hand-foo"),
      [inspect("agro-hand-foo")]: inspectLine({ id: ID2, name: "agro-hand-foo" }),
      [volumeLabels("foo")]: ok("1\tfoo\n"),
      [volumeLabels("agro-hand-foo")]: ok("1\tagro-hand-foo\n"),
      [volumeCreated("agro-hand-foo")]: OLD_VOLUME,
      [key("volume", "rm", "agro-hand-agro-hand-foo")]: ok(),
      [imageTags("agro-hand-foo")]: ok(""),
      [volumeUsers("agro-hand-foo")]: ok(""),
    });
    expect(await provider.destroy("agro-hand-foo")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual(["volume rm agro-hand-agro-hand-foo"]);
    expect(calls.some((c) => c.args.at(-1) === "agro-hand-foo" || c.args.at(-1) === ID2)).toBe(false);
  });

  it("quotes remote commands with the shared shellQuote", () => {
    const { provider } = setup({});
    expect(provider.remoteCommand("true")).toBe("bash -lc true");
  });
});

describe("docker provider review pass G1", () => {
  const HOST_RUN = (name: string) => key(...runArgv(name, 2, ["-p", "127.0.0.1::22"]));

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
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }),
      [port("alpha")]: ok("127.0.0.1:49153\n"),
    });
    expect(await provider.resolve("alpha")).toEqual({
      ok: false,
      error: "docker hands need a local Docker endpoint in host mode; tcp://10.0.0.5:2376 is remote",
    });
  });

  it("accepts a unix socket docker context endpoint in host mode", async () => {
    const { provider } = setup(
      createScript("alpha", { [CONTEXT]: ok("unix:///var/run/docker.sock\n"), [HOST_RUN("alpha")]: ok(`${ID}\n`) }),
    );
    expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(true);
  });

  it("refuses a brain host name that is not its container id prefix", async () => {
    const { provider, calls } = setup(
      {
        [key("container", "inspect", "--format", NETWORKS_FORMAT, "web")]: ok(`${ID2} agro-sbx-local_default\n`),
        [internal("agro-sbx-local_default")]: ok("false\n"),
        ...handsNetwork("web"),
        [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }),
      },
      { hostname: () => "web", inContainer: () => true },
    );
    expect(await provider.resolve("alpha")).toEqual({
      ok: false,
      error:
        "this brain runs in a container that Docker does not know by its host name web; run the brain container with its default host name",
    });
    expect(networkCalls(calls)).toEqual([]);
  });

  it("refuses a hex brain host name whose container id does not start with it", async () => {
    const { provider, calls } = setup(
      { [NETS]: ok(`${ID2} agro-sbx-local_default\n`), [internal("agro-sbx-local_default")]: ok("false\n"), ...handsNetwork() },
      { inContainer: () => true },
    );
    const result = await provider.resolve("alpha");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("does not know by its host name");
    expect(networkCalls(calls)).toEqual([]);
  });

  it("names cleanup failures and the destroy remedy", async () => {
    const { provider } = setup(
      createScript("alpha", {
        [HOST_RUN("alpha")]: ok(`${ID}\n`),
        [install("alpha")]: { status: 1, stdout: "", stderr: "npm ERR! 404\n" },
        [key("rm", "-f", ID)]: { status: 1, stderr: "permission denied\n" },
        [key("volume", "rm", "agro-hand-alpha")]: { status: 1, stderr: "Error: No such volume: agro-hand-alpha\n" },
      }),
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error:
        "agro install on hand alpha failed: docker exec failed with status 1: npm ERR! 404; cleanup failed: docker rm failed with status 1: permission denied; run agro hands destroy alpha",
    });
  });

  it("counts the 1 GiB copy container in fork admission", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", spec: "n4", state: "exited" }),
      [volumeLabels("alpha")]: ok("1\talpha\n"),
      [INFO]: ok(`${MEM_TOTAL} 32\n`),
      [exists("copy")]: noSuch("agro-hand-copy"),
      [volumeExists("copy")]: noVolume("agro-hand-copy"),
      [IDS]: ok(`${ID}\n`),
      [mems(ID)]: ok(`${9 * GIB}\n`),
    });
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "refusing n4: hand memory caps would total 18.0 GiB, above the 75% limit of 17.6 GiB of host memory",
    });
    expect(mutations(calls)).toEqual([]);
  });
});

describe("docker provider stopped-source fork and placement mode", () => {
  const forkSource = (state: string): Script => ({
    [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", spec: "n2", state }),
    [volumeLabels("alpha")]: ok("1\talpha\n"),
    [INFO]: ok(`${MEM_TOTAL} 32\n`),
    [exists("copy")]: noSuch("agro-hand-copy"),
    [volumeExists("copy")]: noVolume("agro-hand-copy"),
    [IDS]: ok(""),
    [volumeCreate("copy")]: ok("agro-hand-copy\n"),
    [owner("copy")]: ok("c0ffee\n"),
    [key("commit", ID, "agro-hand-copy:fork-c0ffee")]: ok("sha256:fork\n"),
    [key(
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
      "agro-hand-copy:fork-c0ffee",
      "-c",
      "cp -a /from/. /to/",
    )]: ok(),
    [key(...runArgv("copy", 2, ["-p", "127.0.0.1::22"], "agro-hand-copy:fork-c0ffee"))]: ok(`${ID2}\n`),
    [probe("copy")]: ok(),
    [port("copy")]: ok("127.0.0.1:49300\n"),
  });

  it.each(["running", "paused", "restarting"])("refuses to fork a %s source with no call after the lookup", async (state) => {
    const { provider, calls } = setup(forkSource(state));
    expect(await provider.fork("alpha", { name: "copy" }, silent)).toEqual({
      ok: false,
      error: "fork needs a stopped source; run agro hands pause alpha first",
    });
    expect(calls.map((c) => c.args.join(" "))).toEqual([inspect("agro-hand-alpha").slice(7)]);
  });

  it.each(["exited", "created"])("forks a %s source with a plain commit and no pause", async (state) => {
    const { provider, calls } = setup(forkSource(state));
    expect((await provider.fork("alpha", { name: "copy" }, silent)).ok).toBe(true);
    expect(calls.find((c) => c.args[0] === "commit")?.args).toEqual(["commit", ID, "agro-hand-copy:fork-c0ffee"]);
    expect(calls.some((c) => c.args[0] === "pause" || c.args[0] === "unpause")).toBe(false);
  });

  it("labels a hand created in host mode and returns it with a host destination", async () => {
    const { provider, calls } = setup(createScript("alpha", { [key(...runArgv("alpha", 2, ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`) }));
    expect((await provider.create({ name: "alpha" }, silent)).ok).toBe(true);
    expect(dockerRuns(calls)[0]).toContain("agro.hand.mode=host");
  });

  it("refuses to resolve a host-made hand from a brain in container mode", async () => {
    const { provider } = setup(
      { ...brainNets("agro-sbx-local_default"), [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", mode: "host" }) },
      { inContainer: () => true },
    );
    expect(await provider.resolve("alpha")).toEqual({
      ok: false,
      error: "hand alpha was created by a brain in host mode; run this verb from a brain in host mode",
    });
  });

  it("refuses to resolve a container-made hand from a brain in host mode", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", mode: "container" }),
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
      [LIST]: ok(`${ID}\tagro-hand-alpha\trunning\talpha\tn2\tcontainer\n${ID2}\tagro-hand-beta\trunning\tbeta\tn2\thost\n`),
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

  it("refuses to list hands through a remote endpoint in host mode", async () => {
    const { provider, calls } = setup({ [LIST]: ok("") }, { env: { PATH: "/usr/bin", DOCKER_HOST: "tcp://10.0.0.5:2376" } });
    expect(await provider.list()).toEqual({
      ok: false,
      error: "docker hands need a local Docker endpoint in host mode; tcp://10.0.0.5:2376 is remote",
    });
    expect(calls.some((c) => c.args[0] === "ps")).toBe(false);
  });
});

describe("docker provider review pass I1", () => {
  const forkRace = (claimOwner: string): Script => ({
    [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", spec: "n2", state: "exited" }),
    [volumeLabels("alpha")]: ok("1\talpha\n"),
    [INFO]: ok(`${MEM_TOTAL} 32\n`),
    [exists("copy")]: noSuch("agro-hand-copy"),
    [volumeExists("copy")]: noVolume("agro-hand-copy"),
    [IDS]: ok(""),
    [key("commit", ID, "agro-hand-copy:fork-c0ffee")]: ok("sha256:mine\n"),
    [volumeCreate("copy")]: ok("agro-hand-copy\n"),
    [owner("copy")]: ok(`${claimOwner}\n`),
    [key("image", "rm", "agro-hand-copy:fork-c0ffee")]: ok(),
  });

  it("commits each fork to a unique tag before it claims the volume", async () => {
    const { provider, calls } = setup(forkRace("c0ffee"));
    await provider.fork("alpha", { name: "copy" }, silent);
    const order = calls.filter((c) => c.args[0] === "commit" || (c.args[0] === "volume" && c.args[1] === "create"));
    expect(order.map((c) => c.args.slice(0, 2).join(" "))).toEqual([`commit ${ID}`, "volume create"]);
    expect(order[0].args).toEqual(["commit", ID, "agro-hand-copy:fork-c0ffee"]);
  });

  it("a racing fork loser never removes the winner's image", async () => {
    const { provider, calls } = setup(forkRace("beef01"));
    expect((await provider.fork("alpha", { name: "copy" }, silent)).ok).toBe(false);
    const removed = calls.filter((c) => c.args[0] === "image" && c.args[1] === "rm").map((c) => c.args[2]);
    expect(removed).toEqual(["agro-hand-copy:fork-c0ffee"]);
    expect(calls.some((c) => c.args.includes("agro-hand-copy:fork-beef01"))).toBe(false);
  });

  it("refuses a leftover destroy while a container uses the volume", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-copy")]: noSuch("agro-hand-copy"),
      [volumeLabels("copy")]: ok("1\tcopy\n"),
      [volumeCreated("copy")]: OLD_VOLUME,
      [volumeUsers("copy")]: ok(`${ID2}\n`),
    });
    expect(await provider.destroy("copy")).toEqual({
      ok: false,
      error: "volume agro-hand-copy is in use by a container; retry later",
    });
    expect(mutations(calls)).toEqual([]);
  });

  it("refuses to destroy from a brain container with a custom host name", async () => {
    const { provider, calls } = setup(
      { [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }), [key("rm", "-f", ID)]: ok() },
      { hostname: () => "web", inContainer: () => true },
    );
    expect(await provider.destroy("alpha")).toEqual({
      ok: false,
      error:
        "this brain runs in a container that Docker does not know by its host name web; run the brain container with its default host name",
    });
    expect(mutations(calls)).toEqual([]);
    expect(calls.some((c) => c.args[0] === "network")).toBe(false);
  });

  it.each(["tcp://127.0.0.1:2375", "tcp://localhost:2375", "tcp://[::1]:2375", "tcp://localhost"])(
    "accepts the local tcp endpoint %s in host mode",
    async (endpoint) => {
      const { provider } = setup(
        { [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }), [port("alpha")]: ok("127.0.0.1:49153\n") },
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
});

describe("docker provider review pass J1", () => {
  const pullScript = (extra: Script = {}): Script =>
    createScript("alpha", {
      [IMAGE_INSPECT]: { status: 1, stderr: "Error: No such image\n" },
      [PULL]: ok(),
      [key(...runArgv("alpha", 2, ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`),
      ...extra,
    });
  const pullEnvOf = (calls: Call[]) => calls.find((c) => c.args[0] === "pull")?.env;

  it("points DOCKER_CERT_PATH at the original config dir for a TLS tcp pull", async () => {
    const { provider, calls } = setup(pullScript(), {
      env: { PATH: "/usr/bin", DOCKER_HOST: "tcp://127.0.0.1:2376", DOCKER_TLS_VERIFY: "1" },
      home: () => "/home/brain",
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
      home: () => "/home/brain",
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
      home: () => "/home/brain",
    });
    await provider.create({ name: "alpha" }, silent);
    expect(pullEnvOf(calls)).toMatchObject({ DOCKER_CERT_PATH: "/etc/docker-certs", DOCKER_TLS_VERIFY: "1" });
  });

  it("adds no TLS variables for a unix endpoint", async () => {
    const { provider, calls } = setup(pullScript({ [CONTEXT]: ok("unix:///var/run/docker.sock\n") }), {
      home: () => "/home/brain",
    });
    await provider.create({ name: "alpha" }, silent);
    expect(pullEnvOf(calls)).toEqual({ PATH: "/usr/bin", DOCKER_HOST: "unix:///var/run/docker.sock", DOCKER_CONFIG: TMP });
  });

  it.each(["destroy", "pause", "resume"] as const)("refuses to %s through a remote endpoint in host mode", async (verb) => {
    const { provider, calls } = setup(
      { [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha" }), [key("rm", "-f", ID)]: ok() },
      { env: { PATH: "/usr/bin", DOCKER_HOST: "ssh://ops@build-box" } },
    );
    expect(await provider[verb]("alpha")).toEqual({
      ok: false,
      error: "docker hands need a local Docker endpoint in host mode; ssh://ops@build-box is remote",
    });
    expect(calls).toEqual([]);
  });
});

describe("docker provider resume readiness", () => {
  const order = (calls: Call[]) =>
    calls.filter((c) => ["start", "unpause", "exec"].includes(c.args[0])).map((c) => ["docker", ...c.args].join(" "));

  it("starts an exited hand and then waits for sshd", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", state: "exited" }),
      [key("start", ID)]: ok(),
      [probeId]: ok(),
    });
    expect(await provider.resume("alpha")).toEqual({ ok: true, value: undefined });
    expect(order(calls)).toEqual([key("start", ID), probeId]);
  });

  it("unpauses a paused hand and then waits for sshd", async () => {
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
});

describe("docker provider review pass L1", () => {
  it("never lets root touch the hand volume in the start script", () => {
    expect(START_SCRIPT_UNDER_TEST).not.toContain("/home/sandbox");
    expect(START_SCRIPT_UNDER_TEST).toContain(
      "install -d -m 755 -o root -g root /etc/ssh/agro_authorized_keys && printf \"%s\\n\" \"$AGRO_HAND_PUBKEY\" > /etc/ssh/agro_authorized_keys/sandbox && chmod 644 /etc/ssh/agro_authorized_keys/sandbox",
    );
    expect(START_SCRIPT_UNDER_TEST).toContain("AuthorizedKeysFile /etc/ssh/agro_authorized_keys/%%u .ssh/authorized_keys");
  });

  it("destroy removes a leftover fork image when no container or volume remains", async () => {
    const { provider, calls } = setup({
      [inspect("agro-hand-copy")]: noSuch("agro-hand-copy"),
      [volumeLabels("copy")]: noVolume("agro-hand-copy"),
      [imageTags("copy")]: ok("fork-c0ffee\n"),
      [key("image", "rm", "agro-hand-copy:fork-c0ffee")]: ok(),
    });
    expect(await provider.destroy("copy")).toEqual({ ok: true, value: undefined });
    expect(mutations(calls)).toEqual(["image rm agro-hand-copy:fork-c0ffee"]);
  });

  it("reports a volume inspect daemon error during destroy", async () => {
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

  it("names the probe failure detail when create cannot reach sshd", async () => {
    const { provider } = setup(
      createScript("alpha", {
        ...CLEANUP_OK,
        [key(...runArgv("alpha", 2, ["-p", "127.0.0.1::22"]))]: ok(`${ID}\n`),
        [probe("alpha")]: { status: 126, stdout: "", stderr: "Error: container is not running\n" },
      }),
    );
    expect(await provider.create({ name: "alpha" }, silent)).toEqual({
      ok: false,
      error: "sshd did not start in hand alpha within 30 s: docker exec failed with status 126: Error: container is not running",
    });
  });

  it("names the probe failure detail when resume cannot reach sshd", async () => {
    const { provider } = setup({
      [inspect("agro-hand-alpha")]: inspectLine({ name: "agro-hand-alpha", state: "exited" }),
      [key("start", ID)]: ok(),
      [probeId]: { status: 126, stdout: "", stderr: "Error: container is restarting\n" },
    });
    expect(await provider.resume("alpha")).toEqual({
      ok: false,
      error: "sshd did not start in hand alpha within 30 s: docker exec failed with status 126: Error: container is restarting",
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
