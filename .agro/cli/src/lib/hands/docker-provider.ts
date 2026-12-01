import { messageOf, type LifecycleRunner, type RunResult } from "../execution/runner.js";
import { microvmImageRef } from "../execution/microvm-target.js";
import type { ForkOutcome, Hand, HandOutcome, HandProvider, HandRequest } from "./provider.js";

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
].join("\t");
export const INSPECT_FORMAT = [
  "{{.Id}}",
  "{{.Name}}",
  "{{.State.Status}}",
  "{{.Config.Image}}",
  '{{index .Config.Labels "agro.hand"}}',
  '{{index .Config.Labels "agro.hand.name"}}',
  '{{index .Config.Labels "agro.hand.spec"}}',
].join("\t");
export const NETWORKS_FORMAT = "{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}";
export const START_SCRIPT = [
  "install -d -m 700 -o 1000 -g 1000 /home/sandbox/.ssh",
  'printf "%s\\n" "$AGRO_HAND_PUBKEY" > /home/sandbox/.ssh/authorized_keys',
  "chown 1000:1000 /home/sandbox/.ssh/authorized_keys",
  "chmod 600 /home/sandbox/.ssh/authorized_keys",
  "mkdir -p /etc/ssh/sshd_config.d",
  'printf "PermitRootLogin no\\nPubkeyAuthentication yes\\nPasswordAuthentication no\\n" > /etc/ssh/sshd_config.d/agro.conf',
  "mkdir -p /run/sshd",
  "ssh-keygen -A",
  "exec /usr/sbin/sshd -D -e",
].join(" && ");

const HAND_NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;
const SPEC = /^n([1-9][0-9]*)$/;
const CONTAINER_ID = /^[0-9a-f]{12,64}$/;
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
}

interface HandContainer {
  id: string;
  name: string;
  state: string;
  image: string | null;
  handName: string;
  spec: string | null;
}

interface InspectedContainer extends HandContainer {
  labeled: boolean;
}

interface Placement {
  args: string[];
  extraNetworks: string[];
}

interface Plan {
  name: string;
  spec: string;
  cpus: number;
  publicKey: string;
  placement: Placement;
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
  return result.error === undefined && /No such (container|object)/.test(result.stderr ?? "");
}

function gib(bytes: number): string {
  return (bytes / GIB).toFixed(1);
}

function containerName(name: string): string {
  return `${HAND_PREFIX}${name}`;
}

function forkImage(name: string): string {
  return `${containerName(name)}:fork`;
}

function specOf(value: string): string | null {
  return SPEC.test(value) ? value : null;
}

function parsePsLine(line: string): HandContainer | undefined {
  const fields = line.split("\t");
  if (fields.length !== 5) return undefined;
  const [id, name, state, handName, spec] = fields.map((field) => field.trim());
  if (!CONTAINER_ID.test(id) || !HAND_NAME.test(handName) || name !== containerName(handName) || state === "") {
    return undefined;
  }
  return { id, name, state, image: null, handName, spec: specOf(spec) };
}

function parseInspect(stdout: string | undefined): InspectedContainer | undefined {
  const fields = (stdout ?? "").replace(/\r?\n$/, "").split("\t");
  if (fields.length !== 7) return undefined;
  const [id, rawName, state, image, label, handName, spec] = fields.map((field) => field.trim());
  if (!CONTAINER_ID.test(id) || rawName === "") return undefined;
  return {
    id,
    name: rawName.replace(/^\//, ""),
    state,
    image: image === "" ? null : image,
    handName,
    spec: specOf(spec),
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
    return host !== "" && (container.id.startsWith(host) || container.name === host);
  }

  function brainRefusal(verb: string, ref: string): Failure {
    return fail(`refusing to ${verb} ${ref}: it is this brain`);
  }

  function publishedPort(container: HandContainer): number | undefined {
    if (deps.inContainer() || container.state !== "running") return undefined;
    const result = docker(run, ["port", container.name, "22/tcp"]);
    if (!succeeded(result)) return undefined;
    for (const line of (result.stdout ?? "").split(/\r?\n/)) {
      const match = LOOPBACK_PORT.exec(line.trim());
      if (match !== null) return Number(match[1]);
    }
    return undefined;
  }

  function describe(container: HandContainer): Hand {
    const port = publishedPort(container);
    const running = container.state === "running";
    const host = !running ? null : deps.inContainer() ? container.name : port === undefined ? null : "127.0.0.1";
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
    const host = brainHost();
    if (host !== "" && ref === host) return brainRefusal(verb, ref);
    const targets = ref.startsWith(HAND_PREFIX) ? [ref] : [containerName(ref), ref];
    for (const target of targets) {
      const result = docker(run, ["container", "inspect", "--format", INSPECT_FORMAT, target]);
      if (!succeeded(result)) {
        if (notFound(result)) continue;
        return fail(failure("container inspect", result));
      }
      const container = parseInspect(result.stdout);
      if (container === undefined) return fail(`docker container inspect returned malformed output for ${target}`);
      if (isBrain(container)) return brainRefusal(verb, ref);
      if (!container.labeled) return fail(`refusing to ${verb} ${container.name}: it is not labeled ${HAND_LABEL}`);
      if (!HAND_NAME.test(container.handName) || container.name !== containerName(container.handName)) {
        return fail(`refusing to ${verb} ${container.name}: its agro.hand.name label does not match the container name`);
      }
      const { labeled: _labeled, ...hand } = container;
      return { ok: true, value: hand };
    }
    return fail(`no docker hand named ${ref}`);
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

  function admit(spec: string, cpus: number, memTotal: number): HandOutcome<void> {
    const ids = call(["ps", "-a", "-q", "--no-trunc", "--filter", `label=${HAND_LABEL}`]);
    if (!ids.ok) return ids;
    const list = ids.value.split(/\s+/).filter((id) => id !== "");
    let total = 2 * cpus * GIB;
    if (list.length > 0) {
      const caps = call(["inspect", "--format", "{{.HostConfig.Memory}}", ...list]);
      if (!caps.ok) return caps;
      for (const line of caps.value.split(/\s+/).filter((value) => value !== "")) {
        const bytes = Number(line);
        if (!Number.isSafeInteger(bytes)) return fail(`docker inspect returned an unreadable memory cap: ${line}`);
        total += bytes;
      }
    }
    const limit = ADMISSION_RATIO * memTotal;
    if (total > limit) {
      return fail(
        `refusing ${spec}: hand memory caps would total ${gib(total)} GiB, above the 75% limit of ${gib(limit)} GiB of host memory`,
      );
    }
    return { ok: true, value: undefined };
  }

  function placement(): HandOutcome<Placement> {
    if (!deps.inContainer()) return { ok: true, value: { args: ["-p", "127.0.0.1::22"], extraNetworks: [] } };
    const nets = call(["inspect", "--format", NETWORKS_FORMAT, brainHost()]);
    if (!nets.ok) return nets;
    const [first, ...rest] = nets.value.split(/\s+/).filter((net) => net !== "");
    if (first === undefined) return fail(`brain container ${brainHost()} has no Docker network for the hand to join`);
    return { ok: true, value: { args: ["--network", first], extraNetworks: rest } };
  }

  function plan(verb: string, request: HandRequest, fallbackSpec: string): HandOutcome<Plan> {
    const name = request.name ?? `hand-${deps.randomHex()}`;
    if (!HAND_NAME.test(name)) return fail(`--name must match ${HAND_NAME.source}`);
    const host = brainHost();
    if (host !== "" && (name === host || containerName(name) === host)) return brainRefusal(verb, name);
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
    const admitted = admit(spec, cpus, facts.value.memTotal);
    if (!admitted.ok) return admitted;
    const placed = placement();
    if (!placed.ok) return placed;
    return { ok: true, value: { name, spec, cpus, publicKey, placement: placed.value } };
  }

  function ensureImage(image: string): HandOutcome<void> {
    if (succeeded(docker(run, ["image", "inspect", "--format", "{{.Id}}", image]))) return { ok: true, value: undefined };
    const config = deps.makeTempDir();
    try {
      const pulled = call(["pull", image], { ...deps.env, DOCKER_CONFIG: config });
      return pulled.ok ? { ok: true, value: undefined } : pulled;
    } finally {
      deps.removeTempDir(config);
    }
  }

  function createVolume(name: string): HandOutcome<string> {
    return call(["volume", "create", "--label", HAND_LABEL, "--label", `agro.hand.name=${name}`, containerName(name)]);
  }

  function cleanup(name: string, image?: string): void {
    docker(run, ["rm", "-f", containerName(name)]);
    docker(run, ["volume", "rm", containerName(name)]);
    if (image !== undefined) docker(run, ["image", "rm", image]);
  }

  function start(planned: Plan, image: string): HandOutcome<HandContainer> {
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
    if (!started.ok) return started;
    const id = started.value.trim();
    if (!CONTAINER_ID.test(id)) return fail(`docker run returned no container id for ${containerName(name)}`);
    for (const network of placed.extraNetworks) {
      const connected = call(["network", "connect", network, containerName(name)]);
      if (!connected.ok) return connected;
    }
    return { ok: true, value: { id, name: containerName(name), state: "running", image, handName: name, spec } };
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
    } catch (error) {
      return fail(messageOf(error));
    }
    const planned = plan("create", request, DEFAULT_SPEC);
    if (!planned.ok) return planned;
    const { name } = planned.value;
    const pulled = ensureImage(image);
    if (!pulled.ok) return pulled;
    const volume = createVolume(name);
    if (!volume.ok) return volume;
    const started = start(planned.value, image);
    if (!started.ok) {
      cleanup(name);
      return started;
    }
    const installed = installAgro(name);
    if (!installed.ok) {
      cleanup(name);
      return installed;
    }
    return { ok: true, value: describe(started.value) };
  }

  async function fork(ref: string, request: HandRequest): Promise<HandOutcome<ForkOutcome>> {
    const source = lookup("fork", ref);
    if (!source.ok) return source;
    const planned = plan("fork", request, source.value.spec ?? DEFAULT_SPEC);
    if (!planned.ok) return planned;
    const { name } = planned.value;
    const image = forkImage(name);
    const committed = call(["commit", source.value.id, image]);
    if (!committed.ok) return committed;
    const volume = createVolume(name);
    if (!volume.ok) {
      docker(run, ["image", "rm", image]);
      return volume;
    }
    const copied = call([
      "run",
      "--rm",
      "--user",
      "root",
      "-v",
      `${containerName(source.value.handName)}:/from`,
      "-v",
      `${containerName(name)}:/to`,
      "--entrypoint",
      "sh",
      image,
      "-c",
      "cp -a /from/. /to/",
    ]);
    if (!copied.ok) {
      cleanup(name, image);
      return copied;
    }
    const started = start(planned.value, image);
    if (!started.ok) {
      cleanup(name, image);
      return started;
    }
    return { ok: true, value: { hand: describe(started.value), job: null } };
  }

  async function act(verb: string, args: (container: HandContainer) => string[], ref: string): Promise<HandOutcome<void>> {
    const found = lookup(verb, ref);
    if (!found.ok) return found;
    const done = call(args(found.value));
    return done.ok ? { ok: true, value: undefined } : done;
  }

  async function destroy(ref: string): Promise<HandOutcome<void>> {
    const found = lookup("destroy", ref);
    if (!found.ok) return found;
    const container = found.value;
    const removed = call(["rm", "-f", container.name]);
    if (!removed.ok) return removed;
    if (container.image === forkImage(container.handName)) docker(run, ["image", "rm", container.image]);
    const volume = containerName(container.handName);
    const label = docker(run, ["volume", "inspect", "--format", '{{index .Labels "agro.hand"}}', volume]);
    if (!succeeded(label) || (label.stdout ?? "").trim() !== "1") return { ok: true, value: undefined };
    const dropped = call(["volume", "rm", volume]);
    return dropped.ok ? { ok: true, value: undefined } : dropped;
  }

  return {
    remoteCommand: (command) => `bash -lc '${command.replaceAll("'", "'\\''")}'`,
    async list() {
      const listed = call(["ps", "-a", "--no-trunc", "--filter", `label=${HAND_LABEL}`, "--format", PS_FORMAT]);
      if (!listed.ok) return listed;
      const containers = listed.value
        .split(/\r?\n/)
        .map(parsePsLine)
        .filter((container): container is HandContainer => container !== undefined);
      return { ok: true, value: containers.map(describe) };
    },
    async resolve(ref) {
      const found = lookup("resolve", ref);
      return found.ok ? { ok: true, value: describe(found.value) } : found;
    },
    create: (request) => create(request),
    fork: (ref, request) => fork(ref, request),
    pause: (ref) => act("pause", (container) => ["stop", container.name], ref),
    resume: (ref) => act("resume", (container) => ["start", container.name], ref),
    destroy,
  };
}
