import { messageOf, type LifecycleRunner, type RunResult } from "../execution/runner.js";
import { microvmImageRef } from "../execution/microvm-target.js";
import { homedir } from "node:os";
import { join } from "node:path";
import { shellQuote, type ForkOutcome, type Hand, type HandOutcome, type HandProvider, type HandRequest } from "./provider.js";

export const HAND_LABEL = "agro.hand=1";
export const HAND_PREFIX = "agro-hand-";
export const DEFAULT_SPEC = "n2";
export const ADMISSION_RATIO = 0.75;
export const PUBLIC_KEY_PATH = "~/.ssh/id_ed25519.pub";
export const PS_FORMAT = [
  "{{.ID}}",
  "{{.Names}}",
  "{{.State}}",
  '{{.Label "agro.hand.name"}}',
  '{{.Label "agro.hand.spec"}}',
  '{{.Label "agro.hand.mode"}}',
].join("\t");
export const INSPECT_FORMAT = [
  "{{.Id}}",
  "{{.Name}}",
  "{{.State.Status}}",
  "{{.Config.Image}}",
  '{{index .Config.Labels "agro.hand"}}',
  '{{index .Config.Labels "agro.hand.name"}}',
  '{{index .Config.Labels "agro.hand.spec"}}',
  '{{index .Config.Labels "agro.hand.mode"}}',
].join("\t");
export const NETWORKS_FORMAT = "{{.Id}}{{range $k,$v := .NetworkSettings.Networks}} {{$k}}{{end}}";
export const START_SCRIPT = [
  "install -d -m 755 -o root -g root /etc/ssh/agro_authorized_keys",
  'printf "%s\\n" "$AGRO_HAND_PUBKEY" > /etc/ssh/agro_authorized_keys/sandbox',
  "chmod 644 /etc/ssh/agro_authorized_keys/sandbox",
  "mkdir -p /etc/ssh/sshd_config.d",
  'printf "PermitRootLogin no\\nPubkeyAuthentication yes\\nPasswordAuthentication no\\nAuthorizedKeysFile /etc/ssh/agro_authorized_keys/%%u .ssh/authorized_keys\\n" > /etc/ssh/sshd_config.d/agro.conf',
  "mkdir -p /run/sshd",
  'if [ "$(cat /etc/ssh/agro-host 2>/dev/null)" != "$(cat /etc/hostname)" ]; then rm -f /etc/ssh/ssh_host_*; cat /etc/hostname > /etc/ssh/agro-host; fi',
  "ssh-keygen -A",
  "exec /usr/sbin/sshd -D -e",
].join(" && ");

export const SSHD_PROBE_SCRIPT =
  'i=0; while [ $i -lt 120 ]; do grep -Eqi ":0016 [0-9A-F]+:0000 0A" /proc/net/tcp /proc/net/tcp6 2>/dev/null && exit 0; i=$((i+1)); sleep 0.25; done; exit 1';

const HAND_NAME = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const SPEC = /^n([1-9][0-9]*)$/;
const CONTAINER_ID = /^[0-9a-f]{12,64}$/;
const UNROUTABLE_NETWORKS = ["bridge", "host", "none"];
const HANDS_NETWORK = "agro-hands";
const HANDS_NETWORK_LABEL = "agro.hand.network=1";
const NETWORK_LABEL_FORMAT = '{{index .Labels "agro.hand.network"}}';
const YOUNG_VOLUME_MS = 10 * 60 * 1000;
const FULL_ID = /^[0-9a-f]{64}$/;
const SHORT_ID = /^[0-9a-f]{12}$/;
const STOPPED_STATES = ["exited", "created"];
const LOCAL_ENDPOINT = /^(?:(?:unix|npipe):\/\/|tcp:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::[0-9]+)?\/?$)/;
const VOLUME_LABELS_FORMAT = '{{index .Labels "agro.hand"}}\t{{index .Labels "agro.hand.name"}}';
const VOLUME_OWNER_FORMAT = '{{index .Labels "agro.hand.owner"}}';
const CONTAINER_OWNER_FORMAT = '{{index .Config.Labels "agro.hand.owner"}}';
const LOOPBACK_PORT = /^127\.0\.0\.1:([0-9]+)$/;
const GIB = 1024 ** 3;

export interface DockerDeps {
  run: LifecycleRunner;
  env: NodeJS.ProcessEnv;
  hostname: () => string;
  inContainer: () => boolean;
  version: string;
  publicKey: () => string | undefined;
  makeTempDir: () => string;
  removeTempDir: (path: string) => void;
  randomHex: () => string;
  now?: () => number;
  home?: () => string;
}

interface HandContainer {
  id: string;
  name: string;
  state: string;
  image: string | null;
  handName: string;
  spec: string | null;
  mode: HandMode | null;
}

interface InspectedContainer extends HandContainer {
  labeled: boolean;
}

interface Placement {
  args: string[];
  mode: HandMode;
}

interface Plan {
  name: string;
  spec: string;
  cpus: number;
  publicKey: string;
  memTotal: number;
  owner: string;
  placement: Placement;
}

type Found = { kind: "hand"; container: HandContainer } | { kind: "none" } | { kind: "unlabeled"; error: string };

interface Created {
  containerId?: string;
  volume: boolean;
  image?: string;
}

type Failure = { ok: false; error: string };

function fail(error: string): Failure {
  return { ok: false, error };
}

function firstLine(text: string | undefined): string {
  return text?.split(/\r?\n/).find((line) => line.trim() !== "")?.trim() ?? "";
}

function stepOf(args: string[]): string {
  return ["container", "image", "volume", "network"].includes(args[0]) ? args.slice(0, 2).join(" ") : args[0];
}

function failure(step: string, result: RunResult): string {
  const detail = firstLine(result.stderr) || (result.error === undefined ? "" : messageOf(result.error));
  return `docker ${step} failed with status ${result.status ?? "none"}${detail === "" ? "" : `: ${detail}`}`;
}

function succeeded(result: RunResult): boolean {
  return result.status === 0 && result.error === undefined;
}

function docker(run: LifecycleRunner, args: string[], env?: NodeJS.ProcessEnv): RunResult {
  return run("docker", args, { stdio: "capture", ...(env === undefined ? {} : { env }) });
}

function notFound(result: RunResult): boolean {
  return (
    result.error === undefined &&
    /No such (container|object|network|volume)|network \S+ not found/.test(result.stderr ?? "")
  );
}

function alreadyExists(result: RunResult): boolean {
  return result.error === undefined && /already exists/.test(result.stderr ?? "");
}

function sshdTimeout(name: string, probed: RunResult): string {
  const base = `sshd did not start in hand ${name} within 30 s`;
  return firstLine(probed.stderr) === "" && probed.error === undefined ? base : `${base}: ${failure("exec", probed)}`;
}

function gib(bytes: number): string {
  return (bytes / GIB).toFixed(1);
}

function containerName(name: string): string {
  return `${HAND_PREFIX}${name}`;
}

function forkImage(name: string, owner: string): string {
  return `${containerName(name)}:fork-${owner}`;
}

function isForkImage(name: string, image: string | null): image is string {
  return image !== null && image.startsWith(`${containerName(name)}:fork`);
}

type HandMode = "host" | "container";

function modeOf(value: string): HandMode | null {
  return value === "host" || value === "container" ? value : null;
}

function specOf(value: string): string | null {
  return SPEC.test(value) ? value : null;
}

function parsePsLine(line: string): HandContainer | undefined {
  const fields = line.split("\t");
  if (fields.length !== 6) return undefined;
  const [id, name, state, handName, spec, mode] = fields.map((field) => field.trim());
  if (!CONTAINER_ID.test(id) || !HAND_NAME.test(handName) || name !== containerName(handName) || state === "") {
    return undefined;
  }
  return { id, name, state, image: null, handName, spec: specOf(spec), mode: modeOf(mode) };
}

function parseInspect(stdout: string | undefined): InspectedContainer | undefined {
  const fields = (stdout ?? "").replace(/\r?\n$/, "").split("\t");
  if (fields.length !== 8) return undefined;
  const [id, rawName, state, image, label, handName, spec, mode] = fields.map((field) => field.trim());
  if (!CONTAINER_ID.test(id) || rawName === "") return undefined;
  return {
    id,
    name: rawName.replace(/^\//, ""),
    state,
    image: image === "" ? null : image,
    handName,
    spec: specOf(spec),
    mode: modeOf(mode),
    labeled: label === "1",
  };
}

const SPEC_RULE = "--spec must be nN with N from 1 to the host CPU count";

export function dockerPreflight(run: LifecycleRunner): HandOutcome<void> {
  const result = docker(run, ["version", "--format", "{{.Server.Version}}"]);
  if (succeeded(result)) return { ok: true, value: undefined };
  const detail =
    result.error?.code === "ENOENT"
      ? "the docker CLI is not installed"
      : firstLine(result.stderr) ||
        (result.error === undefined ? `status ${result.status ?? "none"}` : messageOf(result.error));
  return fail(`docker is not reachable: ${detail}; start Docker or mount the Docker socket into this brain`);
}

export function createDockerProvider(deps: DockerDeps): HandProvider {
  const { run } = deps;

  function call(args: string[], env?: NodeJS.ProcessEnv): HandOutcome<string> {
    const result = docker(run, args, env);
    return succeeded(result) ? { ok: true, value: result.stdout ?? "" } : fail(failure(stepOf(args), result));
  }

  function brainHost(): string {
    return deps.hostname().trim();
  }

  function isBrain(container: { id: string; name: string }): boolean {
    const host = brainHost();
    if (host === "" || !deps.inContainer()) return false;
    return container.name === host || (CONTAINER_ID.test(host) && container.id.startsWith(host));
  }

  function isBrainName(name: string): boolean {
    const host = brainHost();
    return deps.inContainer() && host !== "" && name === host;
  }

  let brainNetworksMemo: HandOutcome<string[] | null> | undefined;

  function brainNetworks(): HandOutcome<string[] | null> {
    brainNetworksMemo ??= readBrainNetworks();
    return brainNetworksMemo;
  }

  function readBrainNetworks(): HandOutcome<string[] | null> {
    if (!deps.inContainer()) return { ok: true, value: null };
    const host = brainHost();
    const unknownBrain = fail(
      `this brain runs in a container that Docker does not know by its host name ${host}; run the brain container with its default host name`,
    );
    if (!SHORT_ID.test(host)) return unknownBrain;
    const result = docker(run, ["container", "inspect", "--format", NETWORKS_FORMAT, host]);
    if (!succeeded(result)) return notFound(result) ? unknownBrain : fail(failure("container inspect", result));
    const [id = "", ...networks] = (result.stdout ?? "").split(/\s+/).filter((field) => field !== "");
    if (!id.startsWith(host)) return unknownBrain;
    return { ok: true, value: networks };
  }

  let endpointMemo: HandOutcome<string> | undefined;

  function readEndpoint(): HandOutcome<string> {
    const explicit = deps.env.DOCKER_HOST ?? "";
    if (explicit !== "") return { ok: true, value: explicit };
    const endpoint = docker(run, ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], deps.env);
    if (succeeded(endpoint)) return { ok: true, value: (endpoint.stdout ?? "").trim() };
    return fail(`could not read the Docker endpoint: ${failure("context inspect", endpoint)}`);
  }

  function dockerEndpoint(): string {
    endpointMemo ??= readEndpoint();
    return endpointMemo.ok ? endpointMemo.value : "";
  }

  function requireLocalEndpoint(): HandOutcome<void> {
    endpointMemo ??= readEndpoint();
    if (!endpointMemo.ok) return endpointMemo;
    const endpoint = endpointMemo.value;
    if (endpoint === "" || LOCAL_ENDPOINT.test(endpoint)) return { ok: true, value: undefined };
    return fail(`docker hands need a local Docker endpoint in host mode; ${endpoint} is remote`);
  }

  function containerMode(): boolean {
    const networks = brainNetworks();
    return networks.ok && networks.value !== null;
  }

  function brainRefusal(verb: string, ref: string): Failure {
    return fail(`refusing to ${verb} ${ref}: it is this brain`);
  }

  function publishedPort(container: HandContainer): number | undefined {
    if (containerMode() || container.state !== "running") return undefined;
    const result = docker(run, ["port", container.name, "22/tcp"]);
    if (!succeeded(result)) return undefined;
    for (const line of (result.stdout ?? "").split(/\r?\n/)) {
      const match = LOOPBACK_PORT.exec(line.trim());
      if (match !== null) return Number(match[1]);
    }
    return undefined;
  }

  function callerMode(): HandMode {
    return containerMode() ? "container" : "host";
  }

  function mismatched(container: HandContainer): boolean {
    return container.mode !== null && container.mode !== callerMode();
  }

  function describe(container: HandContainer): Hand {
    const reachable = container.state === "running" && !mismatched(container);
    const port = reachable ? publishedPort(container) : undefined;
    const host = !reachable ? null : containerMode() ? container.name : port === undefined ? null : "127.0.0.1";
    return {
      id: container.id,
      label: container.handName,
      index: null,
      alias: container.handName,
      name: container.handName,
      profile: null,
      status: container.state,
      spec: container.spec,
      sshHost: host,
      sshDest: host === null ? null : `sandbox@${host}`,
      ...(host !== null && port !== undefined ? { sshPort: port } : {}),
      hostKeyAlias: container.id,
      remoteName: `hand-${container.handName}`,
    };
  }

  function lookup(verb: string, ref: string): HandOutcome<HandContainer> {
    const found = findContainer(verb, ref);
    if (!found.ok) return found;
    if (found.value.kind === "hand") return { ok: true, value: found.value.container };
    return fail(found.value.kind === "none" ? `no docker hand named ${ref}` : found.value.error);
  }

  function findContainer(verb: string, ref: string): HandOutcome<Found> {
    if (isBrainName(ref)) return brainRefusal(verb, ref);
    const targets = FULL_ID.test(ref) ? [containerName(ref), ref] : [containerName(ref)];
    for (const target of targets) {
      const result = docker(run, ["container", "inspect", "--format", INSPECT_FORMAT, target]);
      if (!succeeded(result)) {
        if (notFound(result)) continue;
        return fail(failure("container inspect", result));
      }
      const container = parseInspect(result.stdout);
      if (container === undefined) return fail(`docker container inspect returned malformed output for ${target}`);
      const exact =
        target === containerName(ref) ? container.name === target : container.id === ref;
      if (!exact) continue;
      if (isBrain(container)) return brainRefusal(verb, ref);
      if (!container.labeled) {
        const error = `refusing to ${verb} ${container.name}: it is not labeled ${HAND_LABEL}`;
        return target === containerName(ref) ? fail(error) : { ok: true, value: { kind: "unlabeled", error } };
      }
      if (!HAND_NAME.test(container.handName) || container.name !== containerName(container.handName)) {
        return fail(`refusing to ${verb} ${container.name}: its agro.hand.name label does not match the container name`);
      }
      const { labeled: _labeled, ...hand } = container;
      return { ok: true, value: { kind: "hand", container: hand } };
    }
    return { ok: true, value: { kind: "none" } };
  }

  function handVolume(name: string): HandOutcome<boolean> {
    const labels = docker(run, ["volume", "inspect", "--format", VOLUME_LABELS_FORMAT, containerName(name)]);
    if (succeeded(labels)) return { ok: true, value: (labels.stdout ?? "").replace(/\r?\n$/, "") === `1\t${name}` };
    if (notFound(labels)) return { ok: true, value: false };
    return fail(failure("volume inspect", labels));
  }

  function hostFacts(): HandOutcome<{ memTotal: number; cpus: number }> {
    const info = call(["info", "--format", "{{.MemTotal}} {{.NCPU}}"]);
    if (!info.ok) return info;
    const [memTotal, cpus] = info.value.trim().split(/\s+/).map(Number);
    if (!Number.isSafeInteger(memTotal) || !Number.isSafeInteger(cpus) || memTotal <= 0 || cpus <= 0) {
      return fail(`docker info returned unreadable host facts: ${firstLine(info.value)}`);
    }
    return { ok: true, value: { memTotal, cpus } };
  }

  function labeledCaps(): HandOutcome<number> {
    const ids = call(["ps", "-a", "-q", "--no-trunc", "--filter", `label=${HAND_LABEL}`]);
    if (!ids.ok) return ids;
    const list = ids.value.split(/\s+/).filter((id) => id !== "");
    let total = 0;
    for (const id of list) {
      const cap = docker(run, ["container", "inspect", "--format", "{{.HostConfig.Memory}}", id]);
      if (!succeeded(cap)) {
        if (notFound(cap)) continue;
        return fail(failure("container inspect", cap));
      }
      const line = (cap.stdout ?? "").trim();
      const bytes = Number(line);
      if (line === "" || !Number.isSafeInteger(bytes)) {
        return fail(`docker container inspect returned an unreadable memory cap: ${line}`);
      }
      total += bytes;
    }
    return { ok: true, value: total };
  }

  function admit(spec: string, extra: number, memTotal: number): HandOutcome<void> {
    const caps = labeledCaps();
    if (!caps.ok) return caps;
    const total = caps.value + extra;
    const limit = ADMISSION_RATIO * memTotal;
    if (total > limit) {
      return fail(
        `refusing ${spec}: hand memory caps would total ${gib(total)} GiB, above the 75% limit of ${gib(limit)} GiB of host memory`,
      );
    }
    return { ok: true, value: undefined };
  }

  function usableNetwork(network: string): HandOutcome<boolean> {
    if (UNROUTABLE_NETWORKS.includes(network)) return { ok: true, value: false };
    const internal = call(["network", "inspect", "--format", "{{.Internal}}", network]);
    if (!internal.ok) return internal;
    return { ok: true, value: internal.value.trim() !== "true" };
  }

  let handsNetworkJoined = false;

  function requireUsableBrainNetwork(networks: string[]): HandOutcome<void> {
    const own = networks.filter((network) => network !== HANDS_NETWORK);
    for (const network of own) {
      const checked = usableNetwork(network);
      if (!checked.ok) return checked;
      if (checked.value) return { ok: true, value: undefined };
    }
    return fail(
      `the brain networks (${own.join(", ")}) give the hand no registry access or name resolution; run the brain on a user-defined network without internal: true`,
    );
  }

  function handsNetworkLabel(): RunResult {
    return docker(run, ["network", "inspect", "--format", NETWORK_LABEL_FORMAT, HANDS_NETWORK]);
  }

  function acceptHandsNetwork(label: RunResult): HandOutcome<void> {
    if (!succeeded(label)) return fail(failure("network inspect", label));
    if ((label.stdout ?? "").trim() === "1") return { ok: true, value: undefined };
    return fail(`a network named ${HANDS_NETWORK} exists without the label ${HANDS_NETWORK_LABEL}; remove or rename it`);
  }

  function ensureHandsNetwork(): HandOutcome<void> {
    const label = handsNetworkLabel();
    if (succeeded(label) || !notFound(label)) return acceptHandsNetwork(label);
    const created = docker(run, ["network", "create", "--label", HANDS_NETWORK_LABEL, HANDS_NETWORK]);
    if (succeeded(created)) return { ok: true, value: undefined };
    if (alreadyExists(created)) return acceptHandsNetwork(handsNetworkLabel());
    return fail(failure("network create", created));
  }

  function joinHandsNetwork(): HandOutcome<void> {
    const networks = brainNetworks();
    if (!networks.ok) return networks;
    if (networks.value === null || handsNetworkJoined) return { ok: true, value: undefined };
    const usable = requireUsableBrainNetwork(networks.value);
    if (!usable.ok) return usable;
    const ensured = ensureHandsNetwork();
    if (!ensured.ok) return ensured;
    if (!networks.value.includes(HANDS_NETWORK)) {
      const connected = docker(run, ["network", "connect", HANDS_NETWORK, brainHost()]);
      if (!succeeded(connected) && !alreadyExists(connected)) return fail(failure("network connect", connected));
      brainNetworksMemo = { ok: true, value: [...networks.value, HANDS_NETWORK] };
    }
    handsNetworkJoined = true;
    return { ok: true, value: undefined };
  }


  function readyForHands(): HandOutcome<"host" | "container"> {
    const networks = brainNetworks();
    if (!networks.ok) return networks;
    const ready = networks.value === null ? requireLocalEndpoint() : joinHandsNetwork();
    if (!ready.ok) return ready;
    return { ok: true, value: networks.value === null ? "host" : "container" };
  }

  function placement(): HandOutcome<Placement> {
    const mode = readyForHands();
    if (!mode.ok) return mode;
    const args = mode.value === "host" ? ["-p", "127.0.0.1::22"] : ["--network", HANDS_NETWORK];
    return { ok: true, value: { args, mode: mode.value } };
  }

  function plan(verb: string, request: HandRequest, fallbackSpec: string): HandOutcome<Plan> {
    const name = request.name ?? deps.randomHex();
    if (!HAND_NAME.test(name)) return fail(`--name must match ${HAND_NAME.source}`);
    if (isBrainName(name) || (deps.inContainer() && containerName(name) === brainHost())) {
      return brainRefusal(verb, name);
    }
    const owner = deps.randomHex();
    const spec = request.spec ?? fallbackSpec;
    const parsed = SPEC.exec(spec);
    if (parsed === null) return fail(`${SPEC_RULE} (got "${spec}")`);
    const publicKey = deps.publicKey()?.trim() ?? "";
    if (publicKey === "") {
      return fail(`the brain SSH public key ${PUBLIC_KEY_PATH} is missing; create it with ssh-keygen -t ed25519`);
    }
    const facts = hostFacts();
    if (!facts.ok) return facts;
    const cpus = Number(parsed[1]);
    if (cpus > facts.value.cpus) return fail(`${SPEC_RULE} (${facts.value.cpus}; got "${spec}")`);
    const existing = docker(run, ["container", "inspect", "--format", "{{.Id}}", containerName(name)]);
    if (succeeded(existing)) return fail(`a container named ${containerName(name)} already exists`);
    if (!notFound(existing)) return fail(failure("container inspect", existing));
    if (succeeded(docker(run, ["volume", "inspect", "--format", "{{.Name}}", containerName(name)]))) {
      const existing = handVolume(name);
      if (!existing.ok) return existing;
      return fail(
        existing.value
          ? `a volume named ${containerName(name)} already exists; run agro hands destroy ${name} to remove a leftover volume`
          : `a volume named ${containerName(name)} already exists and is not a hand volume; remove it with docker volume rm ${containerName(name)}`,
      );
    }
    const { memTotal } = facts.value;
    const admitted = admit(spec, (2 * cpus + (verb === "fork" ? 1 : 0)) * GIB, memTotal);
    if (!admitted.ok) return admitted;
    const placed = placement();
    if (!placed.ok) return placed;
    return { ok: true, value: { name, spec, cpus, publicKey, memTotal, owner, placement: placed.value } };
  }

  function pullEnv(config: string): NodeJS.ProcessEnv {
    const { DOCKER_CONTEXT: _context, ...callerEnv } = deps.env;
    const env: NodeJS.ProcessEnv = { ...callerEnv, DOCKER_CONFIG: config };
    const host = dockerEndpoint();
    if (host === "") return env;
    env.DOCKER_HOST = host;
    if (!host.startsWith("tcp://") || (deps.env.DOCKER_TLS_VERIFY ?? "") === "") return env;
    if ((deps.env.DOCKER_CERT_PATH ?? "") !== "") return env;
    env.DOCKER_CERT_PATH = deps.env.DOCKER_CONFIG || join((deps.home ?? homedir)(), ".docker");
    return env;
  }

  function hostModeReady(): HandOutcome<void> {
    const brain = brainNetworks();
    if (!brain.ok) return brain;
    return brain.value === null ? requireLocalEndpoint() : { ok: true, value: undefined };
  }

  function ensureImage(image: string): HandOutcome<void> {
    if (succeeded(docker(run, ["image", "inspect", "--format", "{{.Id}}", image]))) return { ok: true, value: undefined };
    const config = deps.makeTempDir();
    try {
      const pulled = call(["pull", image], pullEnv(config));
      return pulled.ok ? { ok: true, value: undefined } : pulled;
    } finally {
      deps.removeTempDir(config);
    }
  }

  function claimVolume(planned: Plan, created: Created): HandOutcome<void> {
    const { name, owner: nonce } = planned;
    const volume = containerName(name);
    const made = call([
      "volume",
      "create",
      "--label",
      HAND_LABEL,
      "--label",
      `agro.hand.name=${name}`,
      "--label",
      `agro.hand.owner=${nonce}`,
      volume,
    ]);
    if (!made.ok) return made;
    const owner = docker(run, ["volume", "inspect", "--format", VOLUME_OWNER_FORMAT, volume]);
    if (!succeeded(owner)) {
      return fail(
        `could not verify the owner of volume ${volume}: ${failure("volume inspect", owner)}; run agro hands destroy ${name} to remove a leftover volume`,
      );
    }
    if ((owner.stdout ?? "").trim() !== nonce) return fail(`a volume named ${volume} already exists`);
    created.volume = true;
    return { ok: true, value: undefined };
  }

  function cleanup(name: string, created: Created): string[] {
    const steps: [string, string[]][] = [];
    if (created.containerId !== undefined) steps.push(["rm", ["rm", "-f", created.containerId]]);
    if (created.image !== undefined) steps.push(["image rm", ["image", "rm", created.image]]);
    if (created.volume) steps.push(["volume rm", ["volume", "rm", containerName(name)]]);
    const failures: string[] = [];
    for (const [step, args] of steps) {
      if (step === "volume rm" && failures.length > 0) break;
      const result = docker(run, args);
      if (!succeeded(result) && !/No such/.test(result.stderr ?? "")) failures.push(failure(step, result));
    }
    return failures;
  }

  function abandon(name: string, created: Created, error: string): Failure {
    const failures = cleanup(name, created);
    if (failures.length === 0) return fail(error);
    return fail(`${error}; cleanup failed: ${failures.join("; ")}; run agro hands destroy ${name}`);
  }

  function startAdmitted(planned: Plan, image: string, created: Created): HandOutcome<HandContainer> {
    const started = start(planned, image, created);
    if (!started.ok) return abandon(planned.name, created, started.error);
    const admitted = admit(planned.spec, 0, planned.memTotal);
    if (!admitted.ok) return abandon(planned.name, created, admitted.error);
    const probed = docker(run, ["exec", "--user", "root", containerName(planned.name), "sh", "-c", SSHD_PROBE_SCRIPT]);
    if (!succeeded(probed)) {
      return abandon(planned.name, created, sshdTimeout(planned.name, probed));
    }
    return started;
  }

  function start(planned: Plan, image: string, created: Created): HandOutcome<HandContainer> {
    const { name, spec, cpus, publicKey, placement: placed } = planned;
    const memory = `${2 * cpus}g`;
    const started = call([
      "run",
      "-d",
      "--name",
      containerName(name),
      "--label",
      HAND_LABEL,
      "--label",
      `agro.hand.name=${name}`,
      "--label",
      `agro.hand.spec=${spec}`,
      "--label",
      `agro.hand.owner=${planned.owner}`,
      "--label",
      `agro.hand.mode=${placed.mode}`,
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
      `${cpus}`,
      "--pids-limit",
      "1024",
      "--oom-score-adj",
      "1000",
      "-v",
      `${containerName(name)}:/home/sandbox`,
      "-e",
      `AGRO_HAND_PUBKEY=${publicKey}`,
      ...placed.args,
      "--entrypoint",
      "sh",
      image,
      "-c",
      START_SCRIPT,
    ]);
    const id = started.ok ? started.value.trim() : "";
    if (!started.ok || !CONTAINER_ID.test(id)) {
      const owner = docker(run, ["container", "inspect", "--format", CONTAINER_OWNER_FORMAT, containerName(name)]);
      if (succeeded(owner) && (owner.stdout ?? "").trim() === planned.owner) created.containerId = containerName(name);
      return started.ok ? fail(`docker run returned no container id for ${containerName(name)}`) : started;
    }
    created.containerId = id;
    return {
      ok: true,
      value: { id, name: containerName(name), state: "running", image, handName: name, spec, mode: placed.mode },
    };
  }

  function installAgro(name: string): HandOutcome<void> {
    const script = `NPM_CONFIG_PREFIX=$HOME/.local npm i -g @mifune/agro@${deps.version} && agro --version`;
    const result = docker(run, ["exec", "--user", "sandbox", containerName(name), "bash", "-lc", script]);
    if (!succeeded(result)) return fail(`agro install on hand ${name} failed: ${failure("exec", result)}`);
    if (!(result.stdout ?? "").split(/\s+/).includes(deps.version)) {
      return fail(`agro install on hand ${name} failed: agro --version did not report ${deps.version}`);
    }
    return { ok: true, value: undefined };
  }

  async function create(request: HandRequest): Promise<HandOutcome<Hand>> {
    let image: string;
    try {
      image = microvmImageRef(deps.version);
    } catch {
      return fail(`docker hands need a released CLI version; this CLI is ${deps.version}`);
    }
    const planned = plan("create", request, DEFAULT_SPEC);
    if (!planned.ok) return planned;
    const { name } = planned.value;
    const pulled = ensureImage(image);
    if (!pulled.ok) return pulled;
    const created: Created = { volume: false };
    const volume = claimVolume(planned.value, created);
    if (!volume.ok) return volume;
    const started = startAdmitted(planned.value, image, created);
    if (!started.ok) return started;
    const installed = installAgro(name);
    if (!installed.ok) return abandon(name, created, installed.error);
    return { ok: true, value: describe(started.value) };
  }

  async function fork(ref: string, request: HandRequest): Promise<HandOutcome<ForkOutcome>> {
    const source = lookup("fork", ref);
    if (!source.ok) return source;
    if (!STOPPED_STATES.includes(source.value.state)) {
      return fail(`fork needs a stopped source; run agro hands pause ${source.value.handName} first`);
    }
    const sourceVolume = handVolume(source.value.handName);
    if (!sourceVolume.ok) return sourceVolume;
    if (!sourceVolume.value) {
      return fail(
        `the volume ${containerName(source.value.handName)} of hand ${source.value.handName} is missing or is not a hand volume`,
      );
    }
    const planned = plan("fork", request, source.value.spec ?? DEFAULT_SPEC);
    if (!planned.ok) return planned;
    const { name } = planned.value;
    const image = forkImage(name, planned.value.owner);
    const created: Created = { volume: false };
    const committed = call(["commit", source.value.id, image]);
    if (!committed.ok) return committed;
    created.image = image;
    const volume = claimVolume(planned.value, created);
    if (!volume.ok) return abandon(name, created, volume.error);
    const copied = copyVolume(source.value, name, image);
    if (!copied.ok) return abandon(name, created, copied.error);
    const started = startAdmitted(planned.value, image, created);
    if (!started.ok) return started;
    return { ok: true, value: { hand: describe(started.value), job: null } };
  }

  function copyVolume(source: HandContainer, name: string, image: string): HandOutcome<string> {
    return call([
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
      `${containerName(source.handName)}:/from`,
      "-v",
      `${containerName(name)}:/to`,
      "--entrypoint",
      "sh",
      image,
      "-c",
      "cp -a /from/. /to/",
    ]);
  }

  async function act(
    verb: string,
    steps: (container: HandContainer) => string[][],
    ref: string,
    waitForSshd = false,
  ): Promise<HandOutcome<void>> {
    const ready = hostModeReady();
    if (!ready.ok) return ready;
    const found = lookup(verb, ref);
    if (!found.ok) return found;
    for (const args of steps(found.value)) {
      const done = call(args);
      if (!done.ok) return done;
    }
    if (waitForSshd) {
      const probed = docker(run, ["exec", "--user", "root", found.value.id, "sh", "-c", SSHD_PROBE_SCRIPT]);
      if (!succeeded(probed)) return fail(sshdTimeout(found.value.handName, probed));
    }
    return { ok: true, value: undefined };
  }

  async function destroy(ref: string): Promise<HandOutcome<void>> {
    const ready = hostModeReady();
    if (!ready.ok) return ready;
    const found = findContainer("destroy", ref);
    if (!found.ok) return found;
    if (found.value.kind !== "hand") {
      const missing = fail(found.value.kind === "none" ? `no docker hand named ${ref}` : found.value.error);
      if (!HAND_NAME.test(ref)) return missing;
      const leftover = handVolume(ref);
      if (!leftover.ok) return leftover;
      if (leftover.value) return removeLeftover(ref);
      const images = removeForkImages(ref);
      if (!images.ok) return images;
      return images.value > 0 ? { ok: true, value: undefined } : missing;
    }
    const { container } = found.value;
    const removed = call(["rm", "-f", container.id]);
    if (!removed.ok) return removed;
    if (isForkImage(container.handName, container.image)) {
      const image = removeImage(container.image);
      if (!image.ok) return image;
    }
    const volume = handVolume(container.handName);
    if (!volume.ok) return volume;
    return volume.value ? removeVolume(container.handName) : { ok: true, value: undefined };
  }

  function removeForkImages(name: string): HandOutcome<number> {
    const tags = call(["image", "ls", "--format", "{{.Tag}}", containerName(name)]);
    if (!tags.ok) return tags;
    const forks = tags.value.split(/\s+/).filter((value) => value.startsWith("fork"));
    for (const tag of forks) {
      const removed = removeImage(`${containerName(name)}:${tag}`);
      if (!removed.ok) return removed;
    }
    return { ok: true, value: forks.length };
  }

  function removeLeftover(name: string): HandOutcome<void> {
    const volume = containerName(name);
    const created = docker(run, ["volume", "inspect", "--format", "{{.CreatedAt}}", volume]);
    if (!succeeded(created)) return fail(failure("volume inspect", created));
    const createdAt = Date.parse((created.stdout ?? "").trim());
    if (Number.isNaN(createdAt)) return fail(`could not read the creation time of volume ${volume}`);
    if ((deps.now ?? Date.now)() - createdAt < YOUNG_VOLUME_MS) {
      return fail(`volume ${volume} is less than 10 minutes old and may belong to a create in progress; retry later`);
    }
    const users = call(["ps", "-a", "-q", "--filter", `volume=${volume}`]);
    if (!users.ok) return users;
    if (users.value.trim() !== "") return fail(`volume ${volume} is in use by a container; retry later`);
    const images = removeForkImages(name);
    if (!images.ok) return images;
    return removeVolume(name);
  }

  function removeImage(image: string): HandOutcome<void> {
    const removed = docker(run, ["image", "rm", image]);
    if (succeeded(removed) || /No such image/.test(removed.stderr ?? "")) return { ok: true, value: undefined };
    return fail(failure("image rm", removed));
  }

  function removeVolume(name: string): HandOutcome<void> {
    const dropped = call(["volume", "rm", containerName(name)]);
    return dropped.ok ? { ok: true, value: undefined } : dropped;
  }

  return {
    remoteCommand: (command) => `bash -lc ${shellQuote([command])}`,
    async list() {
      const ready = readyForHands();
      if (!ready.ok) return ready;
      const listed = call(["ps", "-a", "--no-trunc", "--filter", `label=${HAND_LABEL}`, "--format", PS_FORMAT]);
      if (!listed.ok) return listed;
      const containers = listed.value
        .split(/\r?\n/)
        .map(parsePsLine)
        .filter((container): container is HandContainer => container !== undefined);
      return { ok: true, value: containers.map(describe) };
    },
    async resolve(ref) {
      const ready = readyForHands();
      if (!ready.ok) return ready;
      const found = lookup("resolve", ref);
      if (!found.ok) return found;
      const { mode, handName } = found.value;
      if (mode !== null && mismatched(found.value)) {
        return fail(`hand ${handName} was created by a brain in ${mode} mode; run this verb from a brain in ${mode} mode`);
      }
      return { ok: true, value: describe(found.value) };
    },
    create: (request) => create(request),
    fork: (ref, request) => fork(ref, request),
    pause: (ref) =>
      act(
        "pause",
        (container) =>
          container.state === "paused"
            ? [
                ["unpause", container.id],
                ["stop", container.id],
              ]
            : [["stop", container.id]],
        ref,
      ),
    resume: (ref) =>
      act(
        "resume",
        (container) => [container.state === "paused" ? ["unpause", container.id] : ["start", container.id]],
        ref,
        true,
      ),
    destroy,
  };
}
