import { messageOf, type LifecycleRunner, type RunResult } from "../execution/runner.js";
import { microvmImageRef } from "../execution/microvm-target.js";
import { join } from "node:path";
import { NODE_ID, SERVICE_NAME } from "../agro-config.js";
import { installAgroScript } from "../install-agro.js";
import projectsGuide from "agro-asset:projects/AGENTS.md";
import {
  HAND_PROFILES,
  shellQuote,
  type ForkOutcome,
  type Hand,
  type HandOutcome,
  type HandProfile,
  type HandProvider,
  type HandRequest,
} from "./provider.js";

export const HAND_LABEL = "agro.hand=1";
export const HAND_PREFIX = "agro-hand-";
export const BRAIN_LABEL = "agro.brain";
export const PROFILE_LABEL = "agro.hand.profile";
export const BRAIN_NETWORK_PREFIX = "agro-net-";
const DEFAULT_SPEC = "n2";
const ADMISSION_RATIO = 0.75;
const PUBLIC_KEY_PATH = "~/.ssh/id_ed25519.pub";
const BRAIN_PUBLIC_KEY = "/home/sandbox/.ssh/id_ed25519.pub";
export const PS_FORMAT = [
  "{{.ID}}",
  "{{.Names}}",
  "{{.State}}",
  '{{.Label "agro.hand.name"}}',
  '{{.Label "agro.hand.spec"}}',
  `{{.Label "${PROFILE_LABEL}"}}`,
].join("\t");
export const INSPECT_FORMAT = [
  "{{.Id}}",
  "{{.Name}}",
  "{{.State.Status}}",
  "{{.Config.Image}}",
  '{{index .Config.Labels "agro.hand"}}',
  '{{index .Config.Labels "agro.hand.name"}}',
  '{{index .Config.Labels "agro.hand.spec"}}',
  `{{index .Config.Labels "${BRAIN_LABEL}"}}`,
  `{{index .Config.Labels "${PROFILE_LABEL}"}}`,
].join("\t");
export const BRAINS_FORMAT = ["{{.ID}}", '{{.Label "agro.name"}}', '{{.Label "agro.node.id"}}', "{{.Networks}}"].join("\t");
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

const SSHD_PROBE_SCRIPT =
  'i=0; while [ $i -lt 120 ]; do grep -Eqi ":0016 [0-9A-F]+:0000 0A" /proc/net/tcp /proc/net/tcp6 2>/dev/null && exit 0; i=$((i+1)); sleep 0.25; done; exit 1';
export const PROJECTS_GUIDE_SCRIPT =
  'f="$HOME/projects/AGENTS.md"; mkdir -p "$HOME/projects" && { [ -e "$f" ] || [ -L "$f" ] || printf "%s" "$1" > "$f"; }';

const SPEC = /^n([1-9][0-9]*)$/;
const CONTAINER_ID = /^[0-9a-f]{12,64}$/;
const UNROUTABLE_NETWORKS = ["bridge", "host", "none"];
const YOUNG_VOLUME_MS = 10 * 60 * 1000;
const FULL_ID = /^[0-9a-f]{64}$/;
const STOPPED_STATES = ["exited", "created"];
const VOLUME_LABELS_FORMAT = `{{index .Labels "agro.hand"}}\t{{index .Labels "agro.hand.name"}}\t{{index .Labels "${BRAIN_LABEL}"}}`;
const VOLUME_OWNER_FORMAT = '{{index .Labels "agro.hand.owner"}}';
const CONTAINER_OWNER_FORMAT = '{{index .Config.Labels "agro.hand.owner"}}';
const GIB = 1024 ** 3;
const HAND_NAME_RULE = `--name must make ${HAND_PREFIX}<name> 1-63 lowercase letters, digits and dashes, and the name must start and end with a letter or digit`;
const NODE_LABEL = "agro.node=1";
const NODE_ID_LABEL = "agro.node.id";
const NAME_LABEL = "agro.name";
const ROLE_LABEL = "agro.role";
const PROVIDER_LABEL = "agro.provider=docker";
const RECREATE_BRAIN =
  "recreate the brain with the current agro: run agro sandbox install docker --name <name> on the host";
const BRAIN_FORMAT = `{{.ID}}\t{{.Networks}}\t{{.Label "${NODE_ID_LABEL}"}}`;
const SPEC_RULE = "--spec must be nN with N from 1 to the host CPU count";
export const INSIDE_BRAIN_ONLY =
  "docker hands are reachable only on the network of their brain; run this verb inside the brain";

export interface DockerDeps {
  run: LifecycleRunner;
  env: NodeJS.ProcessEnv;
  hostname: () => string;
  inContainer: () => boolean;
  brainName?: string;
  version: string;
  publicKey: () => string | undefined;
  makeTempDir: () => string;
  removeTempDir: (path: string) => void;
  randomHex: () => string;
  home: () => string;
  now?: () => number;
}

interface HandContainer {
  id: string;
  name: string;
  state: string;
  image: string | null;
  handName: string;
  spec: string | null;
  profile: HandProfile | null;
}

interface Plan {
  name: string;
  spec: string;
  profile: HandProfile | null;
  cpus: number;
  publicKey: string;
  memTotal: number;
  owner: string;
  nodeId: string;
}

interface Brain {
  id: string;
  name: string;
  nodeId: string;
  networks: string[];
}

export function brainNetwork(nodeId: string): string {
  return `${BRAIN_NETWORK_PREFIX}${nodeId}`;
}

export function brainHandFilters(nodeId: string): string[] {
  return ["--filter", `label=${HAND_LABEL}`, "--filter", `label=${BRAIN_LABEL}=${nodeId}`];
}

type Found = { kind: "hand"; container: HandContainer } | { kind: "none" } | { kind: "unlabeled"; error: string };

type VolumeOwner = "mine" | "legacy" | "other";

interface Created {
  containerId?: string;
  volume: boolean;
  image?: string;
}

type Failure = { ok: false; error: string };

const OK: HandOutcome<void> = { ok: true, value: undefined };

function fail(error: string): Failure {
  return { ok: false, error };
}

function voided<T>(outcome: HandOutcome<T>): HandOutcome<void> {
  return outcome.ok ? OK : outcome;
}

function legacyHand(container: string): string {
  return `${container} has no ${BRAIN_LABEL} label: hands from before brain networks must be recreated; remove it with docker rm -f ${container}, docker volume rm ${container}, and docker image rm for each ${container}:fork-* image that docker image ls ${container} lists, then run agro hands create`;
}

function firstLine(text: string | undefined): string {
  return text?.split(/\r?\n/).find((line) => line.trim() !== "")?.trim() ?? "";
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

export function dockerCall(run: LifecycleRunner, args: string[], env?: NodeJS.ProcessEnv): HandOutcome<string> {
  const result = docker(run, args, env);
  if (succeeded(result)) return { ok: true, value: result.stdout ?? "" };
  const step = ["container", "image", "volume", "network"].includes(args[0]) ? args.slice(0, 2).join(" ") : args[0];
  return fail(failure(step, result));
}

function notFound(result: RunResult): boolean {
  return result.error === undefined && /No such (container|object|volume)/i.test(result.stderr ?? "");
}

function gib(bytes: number): string {
  return (bytes / GIB).toFixed(1);
}

function containerName(name: string): string {
  return `${HAND_PREFIX}${name}`;
}

function validHandName(name: string): boolean {
  return SERVICE_NAME.test(name) && SERVICE_NAME.test(containerName(name));
}

function specOf(value: string): string | null {
  return SPEC.test(value) ? value : null;
}

function profileOf(value: string): HandProfile | null {
  return HAND_PROFILES.find((profile) => profile === value) ?? null;
}

function parsePsLine(line: string): HandContainer | undefined {
  const fields = line.split("\t");
  if (fields.length !== 6) return undefined;
  const [id, name, state, handName, spec, profile] = fields.map((field) => field.trim());
  if (!CONTAINER_ID.test(id) || !validHandName(handName) || name !== containerName(handName) || state === "") {
    return undefined;
  }
  return { id, name, state, image: null, handName, spec: specOf(spec), profile: profileOf(profile) };
}

function parseInspect(stdout: string | undefined): (HandContainer & { labeled: boolean; brain: string }) | undefined {
  const fields = (stdout ?? "").replace(/\r?\n$/, "").split("\t");
  if (fields.length !== 9) return undefined;
  const [id, rawName, state, image, label, handName, spec, brain, profile] = fields.map((field) => field.trim());
  if (!CONTAINER_ID.test(id) || rawName === "") return undefined;
  return {
    id,
    name: rawName.replace(/^\//, ""),
    state,
    image: image === "" ? null : image,
    handName,
    spec: specOf(spec),
    profile: profileOf(profile),
    labeled: label === "1",
    brain,
  };
}

function brainPsArgs(filter: string): string[] {
  return ["ps", "--no-trunc", "--filter", filter, "--filter", `label=${ROLE_LABEL}=brain`, "--format", BRAIN_FORMAT];
}

export function dockerBrainNamed(run: LifecycleRunner, host: string): HandOutcome<boolean> {
  if (!SERVICE_NAME.test(host)) return { ok: true, value: false };
  const result = docker(run, brainPsArgs(`name=^/${host}$`));
  if (!succeeded(result)) return fail(failure("ps", result));
  return { ok: true, value: (result.stdout ?? "").split("\n").some((row) => row.trim() !== "") };
}

function networkList(networks: string): string[] {
  return networks.split(",").filter((network) => network !== "");
}

function parseBrainLine(line: string): Brain | undefined {
  const [id = "", name = "", nodeId = "", networks = ""] = line.split("\t").map((field) => field.trim());
  return CONTAINER_ID.test(id) ? { id, name: name === "" ? id.slice(0, 12) : name, nodeId, networks: networkList(networks) } : undefined;
}

export function dockerPreflight(run: LifecycleRunner): HandOutcome<void> {
  const result = docker(run, ["version", "--format", "{{.Server.Version}}"]);
  if (succeeded(result)) return OK;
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
    return dockerCall(run, args, env);
  }

  function isBrainName(name: string): boolean {
    const host = deps.hostname().trim();
    return deps.inContainer() && host !== "" && name === host;
  }

  function isBrain(container: { id: string; name: string }): boolean {
    if (isBrainName(container.name)) return true;
    const found = brain();
    return found.ok && container.id === found.value.id;
  }

  function brainRefusal(verb: string, ref: string): Failure {
    return fail(`refusing to ${verb} ${ref}: it is this brain`);
  }

  let brainMemo: HandOutcome<Brain> | undefined;

  function brain(): HandOutcome<Brain> {
    brainMemo ??= deps.inContainer() ? readOwnBrain() : readHostBrain();
    return brainMemo;
  }

  function readOwnBrain(): HandOutcome<Brain> {
    if (deps.brainName !== undefined) {
      return fail("--brain applies only on the host; inside a brain, agro hands uses the AGRO_NODE_ID of the brain");
    }
    const nodeId = (deps.env.AGRO_NODE_ID ?? "").trim();
    return NODE_ID.test(nodeId) ? brainByNodeId(nodeId) : brainByHostname();
  }

  function listBrains(filter: string): HandOutcome<string[][]> {
    const listed = call(brainPsArgs(filter));
    if (!listed.ok) return listed;
    const rows = listed.value.split("\n").filter((row) => row.trim() !== "");
    return { ok: true, value: rows.map((row) => row.trim().split("\t")) };
  }

  function toBrain([id = "", networks = "", label = ""]: string[]): HandOutcome<Brain> {
    return { ok: true, value: { id, name: deps.hostname().trim(), nodeId: label.trim(), networks: networkList(networks) } };
  }

  function brainByNodeId(nodeId: string): HandOutcome<Brain> {
    const listed = listBrains(`label=${NODE_ID_LABEL}=${nodeId}`);
    if (!listed.ok) return listed;
    const rows = listed.value;
    if (rows.length === 0) return fail(`no running container carries the label ${NODE_ID_LABEL}=${nodeId}; ${RECREATE_BRAIN}`);
    if (rows.length > 1) {
      return fail(`${rows.length} running containers carry the label ${NODE_ID_LABEL}=${nodeId}; remove every copy but this brain`);
    }
    return toBrain(rows[0]);
  }

  function brainByHostname(): HandOutcome<Brain> {
    const host = deps.hostname().trim();
    const missing = "this brain runs in a container without AGRO_NODE_ID";
    if (!SERVICE_NAME.test(host)) return fail(`${missing} and its hostname is not a valid name; ${RECREATE_BRAIN}`);
    const listed = listBrains(`name=^/${host}$`);
    if (!listed.ok) return listed;
    const rows = listed.value;
    if (rows.length !== 1) return fail(`${missing} and no single running brain container is named ${host}; ${RECREATE_BRAIN}`);
    const label = (rows[0][2] ?? "").trim();
    if (!NODE_ID.test(label)) return fail(`the brain container ${host} carries no valid ${NODE_ID_LABEL} label; ${RECREATE_BRAIN}`);
    return toBrain(rows[0]);
  }

  function readHostBrain(): HandOutcome<Brain> {
    const listed = call(["ps", "--no-trunc", "--filter", `label=${ROLE_LABEL}=brain`, "--format", BRAINS_FORMAT]);
    if (!listed.ok) return listed;
    const brains = listed.value
      .split(/\r?\n/)
      .map(parseBrainLine)
      .filter((entry): entry is Brain => entry !== undefined);
    const names = brains.map((entry) => entry.name).join(", ");
    const wanted = deps.brainName;
    const chosen = wanted === undefined ? brains : brains.filter((entry) => entry.name === wanted);
    if (brains.length === 0) return fail(`no running brain container carries the label ${ROLE_LABEL}=brain; start a brain first`);
    if (chosen.length === 0) return fail(`no running brain is named ${wanted}; brains: ${names}`);
    if (chosen.length > 1) {
      return fail(
        wanted === undefined
          ? `${chosen.length} brains run on this host; select one with --brain <name>; brains: ${names}`
          : `${chosen.length} running brains are named ${wanted}; remove every copy but one`,
      );
    }
    const [selected] = chosen;
    if (!NODE_ID.test(selected.nodeId)) {
      return fail(`brain ${selected.name} has no valid ${NODE_ID_LABEL} label; ${RECREATE_BRAIN}`);
    }
    return { ok: true, value: selected };
  }

  function brainPublicKey(found: Brain): HandOutcome<string> {
    if (deps.inContainer()) {
      const key = deps.publicKey()?.trim() ?? "";
      if (key !== "") return { ok: true, value: key };
      return fail(`the brain SSH public key ${PUBLIC_KEY_PATH} is missing; create it with ssh-keygen -t ed25519`);
    }
    const read = docker(run, ["exec", "--user", "sandbox", found.id, "cat", BRAIN_PUBLIC_KEY]);
    const key = succeeded(read) ? (read.stdout ?? "").trim() : "";
    if (key !== "") return { ok: true, value: key };
    const detail = succeeded(read) ? "" : `: ${failure("exec", read)}`;
    return fail(
      `could not read the SSH public key ${BRAIN_PUBLIC_KEY} of brain ${found.name}${detail}; create it in the brain with ssh-keygen -t ed25519`,
    );
  }

  let endpointMemo: HandOutcome<string> | undefined;

  function endpoint(): HandOutcome<string> {
    endpointMemo ??= readEndpoint();
    return endpointMemo;
  }

  function readEndpoint(): HandOutcome<string> {
    const explicit = deps.env.DOCKER_HOST ?? "";
    if (explicit !== "") return { ok: true, value: explicit };
    const resolved = docker(run, ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], deps.env);
    if (succeeded(resolved)) return { ok: true, value: (resolved.stdout ?? "").trim() };
    return fail(`could not read the Docker endpoint: ${failure("context inspect", resolved)}`);
  }

  function isOpen(network: string): HandOutcome<boolean> {
    if (UNROUTABLE_NETWORKS.includes(network)) return { ok: true, value: false };
    const internal = call(["network", "inspect", "--format", "{{.Internal}}", network]);
    if (!internal.ok) return internal;
    return { ok: true, value: internal.value.trim() !== "true" };
  }

  function hasOpenNetwork(networks: string[]): HandOutcome<boolean> {
    for (const network of networks) {
      const open = isOpen(network);
      if (!open.ok || open.value) return open;
    }
    return { ok: true, value: false };
  }

  function requireUsableBrainNetwork({ nodeId, networks }: Brain): HandOutcome<void> {
    const own = brainNetwork(nodeId);
    const open = networks.includes(own) ? isOpen(own) : hasOpenNetwork(networks);
    if (!open.ok) return open;
    if (!open.value) {
      return fail(
        `the brain networks (${networks.join(", ")}) give the hand no registry access or name resolution; run the brain on a user-defined network without internal: true`,
      );
    }
    if (networks.includes(own)) return OK;
    return fail(`the brain is not attached to its network ${own}; ${RECREATE_BRAIN}`);
  }

  function describe(container: HandContainer): Hand {
    const host = container.state === "running" && deps.inContainer() ? container.name : null;
    return {
      id: container.id,
      label: container.handName,
      index: null,
      alias: container.handName,
      name: container.handName,
      profile: container.profile,
      status: container.state,
      spec: container.spec,
      sshHost: host,
      sshDest: host === null ? null : `sandbox@${host}`,
      hostKeyAlias: container.id,
      remoteName: `hand-${container.handName}`,
    };
  }

  function absent(found: Exclude<Found, { kind: "hand" }>, ref: string): Failure {
    return fail(found.kind === "none" ? `no docker hand named ${ref}` : found.error);
  }

  function lookup(verb: string, ref: string, nodeId: string): HandOutcome<HandContainer> {
    const found = findContainer(verb, ref, nodeId);
    if (!found.ok) return found;
    return found.value.kind === "hand" ? { ok: true, value: found.value.container } : absent(found.value, ref);
  }

  function findContainer(verb: string, ref: string, nodeId: string): HandOutcome<Found> {
    if (isBrainName(containerName(ref))) return brainRefusal(verb, ref);
    const byName = containerName(ref);
    for (const target of FULL_ID.test(ref) ? [byName, ref] : [byName]) {
      const result = docker(run, ["container", "inspect", "--format", INSPECT_FORMAT, target]);
      if (!succeeded(result)) {
        if (notFound(result)) continue;
        return fail(failure("container inspect", result));
      }
      const container = parseInspect(result.stdout);
      if (container === undefined) return fail(`docker container inspect returned malformed output for ${target}`);
      if (target === byName ? container.name !== target : container.id !== ref) continue;
      if (isBrain(container)) return brainRefusal(verb, ref);
      const { labeled, brain: owner, ...hand } = container;
      if (!labeled) {
        const error = `refusing to ${verb} ${container.name}: it is not labeled ${HAND_LABEL}`;
        return target === byName ? fail(error) : { ok: true, value: { kind: "unlabeled", error } };
      }
      if (owner === "") return fail(legacyHand(hand.name));
      if (owner !== nodeId) continue;
      if (!validHandName(hand.handName) || hand.name !== containerName(hand.handName)) {
        return fail(`refusing to ${verb} ${hand.name}: its agro.hand.name label does not match the container name`);
      }
      return { ok: true, value: { kind: "hand", container: hand } };
    }
    return { ok: true, value: { kind: "none" } };
  }

  function handVolume(name: string, nodeId: string): HandOutcome<VolumeOwner> {
    const labels = docker(run, ["volume", "inspect", "--format", VOLUME_LABELS_FORMAT, containerName(name)]);
    if (succeeded(labels)) {
      const fields = (labels.stdout ?? "").replace(/\r?\n$/, "");
      if (fields === `1\t${name}\t${nodeId}`) return { ok: true, value: "mine" };
      return { ok: true, value: fields === `1\t${name}\t` ? "legacy" : "other" };
    }
    if (notFound(labels)) return { ok: true, value: "other" };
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
    let total = 0;
    for (const id of ids.value.split(/\s+/).filter((value) => value !== "")) {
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
    if (total <= limit) return OK;
    return fail(
      `refusing ${spec}: hand memory caps would total ${gib(total)} GiB, above the 75% limit of ${gib(limit)} GiB of host memory`,
    );
  }

  function plan(verb: string, request: HandRequest, fallbackSpec: string, profile: HandProfile | null): HandOutcome<Plan> {
    const name = request.name ?? deps.randomHex();
    if (!validHandName(name)) return fail(HAND_NAME_RULE);
    if (isBrainName(containerName(name))) return brainRefusal(verb, name);
    const owner = deps.randomHex();
    const spec = request.spec ?? fallbackSpec;
    const parsed = SPEC.exec(spec);
    if (parsed === null) return fail(`${SPEC_RULE} (got "${spec}")`);
    const found = brain();
    if (!found.ok) return found;
    const { nodeId } = found.value;
    const publicKey = brainPublicKey(found.value);
    if (!publicKey.ok) return publicKey;
    const facts = hostFacts();
    if (!facts.ok) return facts;
    const cpus = Number(parsed[1]);
    if (cpus > facts.value.cpus) return fail(`${SPEC_RULE} (${facts.value.cpus}; got "${spec}")`);
    const named = containerName(name);
    const existing = docker(run, ["container", "inspect", "--format", "{{.Id}}", named]);
    if (succeeded(existing)) return fail(`a container named ${named} already exists`);
    if (!notFound(existing)) return fail(failure("container inspect", existing));
    if (succeeded(docker(run, ["volume", "inspect", "--format", "{{.Name}}", named]))) {
      const labeled = handVolume(name, nodeId);
      if (!labeled.ok) return labeled;
      if (labeled.value === "legacy") return fail(legacyHand(named));
      return fail(
        labeled.value === "mine"
          ? `a volume named ${named} already exists; run agro hands destroy ${name} to remove a leftover volume after the volume is 10 minutes old`
          : `a volume named ${named} already exists and is not a hand volume of this brain`,
      );
    }
    const { memTotal } = facts.value;
    const admitted = admit(spec, (2 * cpus + (verb === "fork" ? 1 : 0)) * GIB, memTotal);
    if (!admitted.ok) return admitted;
    const usable = requireUsableBrainNetwork(found.value);
    if (!usable.ok) return usable;
    return { ok: true, value: { name, spec, profile, cpus, publicKey: publicKey.value, memTotal, owner, nodeId } };
  }

  function pullEnv(config: string, host: string): NodeJS.ProcessEnv {
    const { DOCKER_CONTEXT: _context, ...callerEnv } = deps.env;
    const env: NodeJS.ProcessEnv = { ...callerEnv, DOCKER_CONFIG: config };
    if (host === "") return env;
    env.DOCKER_HOST = host;
    if (!host.startsWith("tcp://") || (deps.env.DOCKER_TLS_VERIFY ?? "") === "") return env;
    if ((deps.env.DOCKER_CERT_PATH ?? "") !== "") return env;
    env.DOCKER_CERT_PATH = deps.env.DOCKER_CONFIG || join(deps.home(), ".docker");
    return env;
  }

  function ensureImage(image: string): HandOutcome<void> {
    if (succeeded(docker(run, ["image", "inspect", "--format", "{{.Id}}", image]))) return OK;
    const host = endpoint();
    if (!host.ok) return host;
    const config = deps.makeTempDir();
    try {
      return voided(call(["pull", image], pullEnv(config, host.value)));
    } finally {
      deps.removeTempDir(config);
    }
  }

  function claimVolume(planned: Plan, created: Created): HandOutcome<void> {
    const { name, owner: nonce, nodeId } = planned;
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
      "--label",
      `${BRAIN_LABEL}=${nodeId}`,
      volume,
    ]);
    if (!made.ok) return made;
    const owner = docker(run, ["volume", "inspect", "--format", VOLUME_OWNER_FORMAT, volume]);
    if (!succeeded(owner)) {
      return fail(
        `could not verify the owner of volume ${volume}: ${failure("volume inspect", owner)}; run agro hands destroy ${name} to remove a leftover volume after the volume is 10 minutes old`,
      );
    }
    if ((owner.stdout ?? "").trim() !== nonce) return fail(`a volume named ${volume} already exists`);
    created.volume = true;
    return OK;
  }

  function cleanup(name: string, created: Created): { failures: string[]; containerLeft: boolean } {
    const steps: [string, string[]][] = [];
    if (created.containerId !== undefined) steps.push(["rm", ["rm", "-f", created.containerId]]);
    if (created.image !== undefined) steps.push(["image rm", ["image", "rm", created.image]]);
    if (created.volume) steps.push(["volume rm", ["volume", "rm", containerName(name)]]);
    const failures: string[] = [];
    let containerLeft = false;
    for (const [step, args] of steps) {
      if (step === "volume rm" && failures.length > 0) break;
      const result = docker(run, args);
      if (succeeded(result) || /No such/i.test(result.stderr ?? "")) continue;
      failures.push(failure(step, result));
      if (step === "rm") containerLeft = true;
    }
    return { failures, containerLeft };
  }

  function abandon(name: string, created: Created, error: string): Failure {
    const { failures, containerLeft } = cleanup(name, created);
    if (failures.length === 0) return fail(error);
    const wait = created.volume && !containerLeft ? " after the volume is 10 minutes old" : "";
    return fail(`${error}; cleanup failed: ${failures.join("; ")}; run agro hands destroy ${name}${wait}`);
  }

  function waitForSshd(target: string, name: string): HandOutcome<void> {
    const probed = docker(run, ["exec", "--user", "root", target, "sh", "-c", SSHD_PROBE_SCRIPT]);
    if (succeeded(probed)) return OK;
    const base = `sshd did not start in hand ${name} within 30 s`;
    return fail(firstLine(probed.stderr) === "" && probed.error === undefined ? base : `${base}: ${failure("exec", probed)}`);
  }

  function startAdmitted(planned: Plan, image: string, created: Created): HandOutcome<HandContainer> {
    const started = start(planned, image, created);
    if (!started.ok) return abandon(planned.name, created, started.error);
    const admitted = admit(planned.spec, 0, planned.memTotal);
    if (!admitted.ok) return abandon(planned.name, created, admitted.error);
    const sshd = waitForSshd(containerName(planned.name), planned.name);
    if (!sshd.ok) return abandon(planned.name, created, sshd.error);
    return started;
  }

  function start(planned: Plan, image: string, created: Created): HandOutcome<HandContainer> {
    const { name, spec, profile, cpus, publicKey, owner, nodeId } = planned;
    const container = containerName(name);
    const memory = `${2 * cpus}g`;
    const started = call([
      "run",
      "-d",
      "--name",
      container,
      "--hostname",
      container,
      ...[
        HAND_LABEL,
        `agro.hand.name=${name}`,
        `agro.hand.spec=${spec}`,
        ...(profile === null ? [] : [`${PROFILE_LABEL}=${profile}`]),
        `agro.hand.owner=${owner}`,
        `${BRAIN_LABEL}=${nodeId}`,
        NODE_LABEL,
        `${NODE_ID_LABEL}=${owner}`,
        `${NAME_LABEL}=${container}`,
        `${ROLE_LABEL}=hand`,
        PROVIDER_LABEL,
      ].flatMap((label) => ["--label", label]),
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
      `${container}:/home/sandbox`,
      "-e",
      `AGRO_HAND_PUBKEY=${publicKey}`,
      "--network",
      brainNetwork(nodeId),
      "--entrypoint",
      "sh",
      image,
      "-c",
      START_SCRIPT,
    ]);
    const id = started.ok ? started.value.trim() : "";
    if (!started.ok || !CONTAINER_ID.test(id)) {
      const labeled = docker(run, ["container", "inspect", "--format", CONTAINER_OWNER_FORMAT, container]);
      if (succeeded(labeled) && (labeled.stdout ?? "").trim() === owner) created.containerId = container;
      return started.ok ? fail(`docker run returned no container id for ${container}`) : started;
    }
    created.containerId = id;
    return { ok: true, value: { id, name: container, state: "running", image, handName: name, spec, profile } };
  }

  function writeProjectsGuide(name: string): HandOutcome<void> {
    const result = docker(run, ["exec", "--user", "sandbox", containerName(name), "sh", "-c", PROJECTS_GUIDE_SCRIPT, "sh", projectsGuide]);
    if (!succeeded(result)) return fail(`writing ~/projects/AGENTS.md on hand ${name} failed: ${failure("exec", result)}`);
    return OK;
  }

  function installAgro(name: string, script: string): HandOutcome<void> {
    const result = docker(run, ["exec", "--user", "sandbox", containerName(name), "bash", "-lc", script]);
    if (!succeeded(result)) return fail(`agro install on hand ${name} failed: ${failure("exec", result)}`);
    return OK;
  }

  async function create(request: HandRequest): Promise<HandOutcome<Hand>> {
    if (request.placesProject === true && !deps.inContainer()) return fail(INSIDE_BRAIN_ONLY);
    let image: string;
    let installScript: string;
    try {
      image = microvmImageRef(deps.version);
      installScript = installAgroScript(deps.version);
    } catch {
      return fail(`docker hands need a released CLI version; this CLI is ${deps.version}`);
    }
    const planned = plan("create", request, DEFAULT_SPEC, request.profile ?? "sandbox");
    if (!planned.ok) return planned;
    const { name } = planned.value;
    const pulled = ensureImage(image);
    if (!pulled.ok) return pulled;
    const created: Created = { volume: false };
    const volume = claimVolume(planned.value, created);
    if (!volume.ok) return volume;
    const started = startAdmitted(planned.value, image, created);
    if (!started.ok) return started;
    const guided = writeProjectsGuide(name);
    if (!guided.ok) return abandon(name, created, guided.error);
    if (planned.value.profile === "agro") {
      const installed = installAgro(name, installScript);
      if (!installed.ok) return abandon(name, created, installed.error);
    }
    return { ok: true, value: describe(started.value) };
  }

  async function fork(ref: string, request: HandRequest): Promise<HandOutcome<ForkOutcome>> {
    const found = brain();
    if (!found.ok) return found;
    const { nodeId } = found.value;
    const source = lookup("fork", ref, nodeId);
    if (!source.ok) return source;
    const { id, handName, state, spec, profile } = source.value;
    if (!STOPPED_STATES.includes(state)) return fail(`fork needs a stopped source; run agro hands pause ${handName} first`);
    const sourceVolume = handVolume(handName, nodeId);
    if (!sourceVolume.ok) return sourceVolume;
    if (sourceVolume.value !== "mine") {
      return fail(`the volume ${containerName(handName)} of hand ${handName} is missing or is not a hand volume`);
    }
    const planned = plan("fork", request, spec ?? DEFAULT_SPEC, profile);
    if (!planned.ok) return planned;
    const { name, owner } = planned.value;
    const image = `${containerName(name)}:fork-${owner}`;
    const created: Created = { volume: false };
    const committed = call(["commit", id, image]);
    if (!committed.ok) return committed;
    created.image = image;
    const volume = claimVolume(planned.value, created);
    if (!volume.ok) return abandon(name, created, volume.error);
    const copied = call([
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
      `${containerName(handName)}:/from`,
      "-v",
      `${containerName(name)}:/to`,
      "--entrypoint",
      "sh",
      image,
      "-c",
      "cp -a /from/. /to/",
    ]);
    if (!copied.ok) return abandon(name, created, copied.error);
    const started = startAdmitted(planned.value, image, created);
    if (!started.ok) return started;
    const guided = writeProjectsGuide(name);
    if (!guided.ok) return abandon(name, created, guided.error);
    return { ok: true, value: { hand: describe(started.value), job: null } };
  }

  function act(verb: string, ref: string, steps: (container: HandContainer) => string[][]): HandOutcome<HandContainer> {
    const current = brain();
    if (!current.ok) return current;
    const found = lookup(verb, ref, current.value.nodeId);
    if (!found.ok) return found;
    for (const args of steps(found.value)) {
      const done = call(args);
      if (!done.ok) return done;
    }
    return found;
  }

  async function destroy(ref: string): Promise<HandOutcome<void>> {
    const current = brain();
    if (!current.ok) return current;
    const { nodeId } = current.value;
    const found = findContainer("destroy", ref, nodeId);
    if (!found.ok) return found;
    if (found.value.kind !== "hand") {
      const missing = absent(found.value, ref);
      if (!validHandName(ref)) return missing;
      const leftover = handVolume(ref, nodeId);
      if (!leftover.ok) return leftover;
      if (leftover.value === "mine") return removeLeftover(ref, nodeId);
      if (leftover.value === "legacy") return fail(legacyHand(containerName(ref)));
      const images = removeForkImages(ref, nodeId);
      if (!images.ok) return images;
      return images.value > 0 ? OK : missing;
    }
    const { container } = found.value;
    const removed = call(["rm", "-f", container.id]);
    if (!removed.ok) return removed;
    if (container.image?.startsWith(`${container.name}:fork`)) {
      const image = removeImage(container.image);
      if (!image.ok) return image;
    }
    const volume = handVolume(container.handName, nodeId);
    if (!volume.ok) return volume;
    return volume.value === "mine" ? removeVolume(container.handName) : OK;
  }

  function removeForkImages(name: string, nodeId: string): HandOutcome<number> {
    const tags = call(["image", "ls", "--filter", `label=${BRAIN_LABEL}=${nodeId}`, "--format", "{{.Tag}}", containerName(name)]);
    if (!tags.ok) return tags;
    const forks = tags.value.split(/\s+/).filter((value) => value.startsWith("fork"));
    for (const tag of forks) {
      const removed = removeImage(`${containerName(name)}:${tag}`);
      if (!removed.ok) return removed;
    }
    return { ok: true, value: forks.length };
  }

  function removeLeftover(name: string, nodeId: string): HandOutcome<void> {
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
    const images = removeForkImages(name, nodeId);
    if (!images.ok) return images;
    return removeVolume(name);
  }

  function removeImage(image: string): HandOutcome<void> {
    const removed = docker(run, ["image", "rm", image]);
    if (succeeded(removed) || /No such image/i.test(removed.stderr ?? "")) return OK;
    return fail(failure("image rm", removed));
  }

  function removeVolume(name: string): HandOutcome<void> {
    return voided(call(["volume", "rm", containerName(name)]));
  }

  return {
    remoteCommand: (command) => `bash -lc ${shellQuote([command])}`,
    async list() {
      const current = brain();
      if (!current.ok) return current;
      const listed = call(["ps", "-a", "--no-trunc", ...brainHandFilters(current.value.nodeId), "--format", PS_FORMAT]);
      if (!listed.ok) return listed;
      const containers = listed.value
        .split(/\r?\n/)
        .map(parsePsLine)
        .filter((container): container is HandContainer => container !== undefined);
      return { ok: true, value: containers.map(describe) };
    },
    async resolve(ref) {
      if (!deps.inContainer()) return fail(INSIDE_BRAIN_ONLY);
      const current = brain();
      if (!current.ok) return current;
      const found = lookup("resolve", ref, current.value.nodeId);
      if (!found.ok) return found;
      const usable = requireUsableBrainNetwork(current.value);
      return usable.ok ? { ok: true, value: describe(found.value) } : usable;
    },
    create,
    fork,
    async pause(ref) {
      return voided(
        act("pause", ref, (container) =>
          container.state === "paused"
            ? [
                ["unpause", container.id],
                ["stop", container.id],
              ]
            : [["stop", container.id]],
        ),
      );
    },
    async resume(ref) {
      const resumed = act("resume", ref, (container) => [
        container.state === "paused" ? ["unpause", container.id] : ["start", container.id],
      ]);
      return resumed.ok ? waitForSshd(resumed.value.id, resumed.value.handName) : resumed;
    },
    destroy,
  };
}
