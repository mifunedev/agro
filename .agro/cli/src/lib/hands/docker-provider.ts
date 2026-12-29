import agroZshrc from "agro-asset:.agro/install/.zshrc";
import { messageOf, type LifecycleRunner, type RunResult } from "../execution/runner.js";
import { mifunetuImageRef } from "../version.js";
import { dirname, join, posix } from "node:path";
import {
  BIN_LINK,
  BIN_TARGET,
  CLI_PACKAGE,
  CURRENT_LINK,
  GUARD_BIN_LINK,
  GUARD_BIN_TARGET,
  INSTALL_SET,
  isCliVersion,
  parseInstallSet,
  SAFETY_NET_VERSION,
  STAGED_GUARD_BIN,
  STAGED_GUARD_MANIFEST,
  stagedDir,
  type InstallSet,
} from "../install-set.js";
import {
  DOCKER_PROFILES,
  isHostFolder,
  shellQuote,
  type DockerProfile,
  type ForkOutcome,
  type Hand,
  type HandOutcome,
  type HandProvider,
  type HandRequest,
} from "./provider.js";
import { nodeHomePath, type HostPath } from "../host-config.js";
import { nodeHome, nodeUserOf, NODE_USER_LABEL } from "../node-user.js";

export const HAND_LABEL = "agro.hand=1";
export const HAND_PREFIX = "agro-hand-";
const VOLUME_LABEL = "agro.hand.volume";
const MOUNTED_VOLUME = "mounted";
const vscodeAttachLabel = (user: string) => `devcontainer.metadata=[{"remoteUser":"${user}"}]`;
export const NODE_USER_FORMAT =`{{ index .Config.Labels "${NODE_USER_LABEL}" }}`;
const DEFAULT_SPEC = "n4";
const ADMISSION_RATIO = 0.75;
const PUBLIC_KEY_PATH = "~/.ssh/id_ed25519.pub";
export const PS_FORMAT = [
  "{{.ID}}",
  "{{.Names}}",
  "{{.State}}",
  '{{.Label "agro.hand.name"}}',
  '{{.Label "agro.hand.spec"}}',
  '{{.Label "agro.hand.mode"}}',
  '{{.Label "agro.hand.profile"}}',
  `{{.Label "${NODE_USER_LABEL}"}}`,
  `{{.Label "${VOLUME_LABEL}"}}`,
].join("\t");
export const FOLDER_USERS_FORMAT = ["{{.Names}}", `{{.Label "${VOLUME_LABEL}"}}`, "{{.Mounts}}"].join("\t");
export const INSPECT_FORMAT = [
  "{{.Id}}",
  "{{.Name}}",
  "{{.State.Status}}",
  "{{.Config.Image}}",
  '{{index .Config.Labels "agro.hand"}}',
  '{{index .Config.Labels "agro.hand.name"}}',
  '{{index .Config.Labels "agro.hand.spec"}}',
  '{{index .Config.Labels "agro.hand.mode"}}',
  '{{index .Config.Labels "agro.hand.profile"}}',
  "{{range .Mounts}}{{.Destination}},{{end}}",
  `{{index .Config.Labels "${NODE_USER_LABEL}"}}`,
  `{{index .Config.Labels "${VOLUME_LABEL}"}}`,
].join("\t");
export const BRAIN_FORMAT = [
  "{{.Id}}",
  "{{.Name}}",
  "{{.Config.Hostname}}",
  '{{index .Config.Labels "agro.hand"}}',
  '{{index .Config.Labels "agro.hand.name"}}',
  "{{range .Mounts}}{{.Destination}},{{end}}",
  "{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}",
].join("\t");
export const MOUNTS_FORMAT = "{{json .Mounts}}";
export const LIST_FORMAT = ["{{.Id}}", "{{.HostConfig.NanoCpus}}", "{{.HostConfig.Memory}}", MOUNTS_FORMAT].join("\t");
export const DOCKER_SOCKET = "/var/run/docker.sock";
export const startScript = (user: string) => [
  "install -d -m 755 -o root -g root /etc/ssh/agro_authorized_keys",
  `printf "%s\\n" "$AGRO_HAND_PUBKEY" > /etc/ssh/agro_authorized_keys/${user}`,
  `chmod 644 /etc/ssh/agro_authorized_keys/${user}`,
  "mkdir -p /etc/ssh/sshd_config.d",
  'printf "PermitRootLogin no\\nPubkeyAuthentication yes\\nPasswordAuthentication no\\nAuthorizedKeysFile /etc/ssh/agro_authorized_keys/%%u .ssh/authorized_keys\\nSetEnv SANDBOX_NAME=%s SANDBOX_VOLUME=%s SANDBOX_NETWORK=%s\\n" "$SANDBOX_NAME" "$SANDBOX_VOLUME" "$SANDBOX_NETWORK" > /etc/ssh/sshd_config.d/agro.conf',
  "mkdir -p /run/sshd",
  'if [ "$(cat /etc/ssh/agro-host 2>/dev/null)" != "$(cat /etc/hostname)" ]; then rm -f /etc/ssh/ssh_host_*; cat /etc/hostname > /etc/ssh/agro-host; fi',
  "ssh-keygen -A",
  "exec /usr/sbin/sshd -D -e",
].join(" && ");
const SAFETY_NET_BIN = "/usr/local/bin/cc-safety-net";
const SAFETY_NET_DIR = "/usr/local/lib/node_modules/cc-safety-net";
const MANAGED_SETTINGS_DIR = "/etc/claude-code";
const MANAGED_SETTINGS = `${MANAGED_SETTINGS_DIR}/managed-settings.json`;
const GUARD_NPM_CACHE = "/tmp/agro-guard-npm";
export const GUARD_SETTINGS = JSON.stringify({
  hooks: {
    PreToolUse: [
      {
        matcher: "Bash",
        hooks: [{ type: "command", command: `sh -c '[ "$CC_SAFETY_NET_OFF" = "1" ] || exec ${SAFETY_NET_BIN} hook --claude-code'` }],
      },
    ],
  },
});
const guardScript = (user: string) => [
  `{ test "$(node -p "require('${SAFETY_NET_DIR}/package.json').version" 2>/dev/null)" = ${SAFETY_NET_VERSION} || { NODE_DISABLE_COMPILE_CACHE=1 npm install --global --prefix /usr/local --cache ${GUARD_NPM_CACHE} --no-update-notifier --no-fund --no-audit --ignore-scripts cc-safety-net@${SAFETY_NET_VERSION} && rm -rf ${GUARD_NPM_CACHE}; }; }`,
  `test -x ${SAFETY_NET_BIN}`,
  `install -d -m 755 -o root -g root ${MANAGED_SETTINGS_DIR}`,
  `printf "%s\\n" "$AGRO_GUARD_SETTINGS" > ${MANAGED_SETTINGS}`,
  `chmod 644 ${MANAGED_SETTINGS}`,
  `if [ -S ${DOCKER_SOCKET} ]; then gid=$(stat -c %g ${DOCKER_SOCKET}); if [ "$gid" != "$(getent group docker | cut -d: -f3)" ]; then if getent group "$gid" >/dev/null; then usermod -aG "$(getent group "$gid" | cut -d: -f1)" ${user}; else groupmod -g "$gid" docker; fi; fi; fi`,
].join(" && ");
const cachedAgro = (user: string) => `${nodeHome(user)}/${CURRENT_LINK}/node_modules/.bin/agro`;
const harnessFolder = (user: string) => `${nodeHome(user)}/.agro/workspaces/harness`;
export const gatewayRestoreScript = (user: string) => {
  const agro = cachedAgro(user);
  return `for b in hermes openclaw; do if [ -f ${nodeHome(user)}/.pi/gateway/$b.state ] && [ -x ${agro} ]; then (cd ${harnessFolder(user)} && gosu ${user} bash -lc "exec ${agro} gateway $b") || echo "[brain] gateway $b was not restored" >&2; fi; done`;
};
export const brainStartScript = (user: string) =>
  `${guardScript(user)} && { ( ${gatewayRestoreScript(user)} ) </dev/null & } && ${startScript(user)}`;
export const BASE_START_SCRIPT = "exec sleep infinity";
const startScriptOf = (profile: DockerProfile, user: string) =>
  profile === "base" ? BASE_START_SCRIPT : profile === "brain" ? brainStartScript(user) : startScript(user);
export const zshrcSeedScript = (user: string) =>
  `test -s ${nodeHome(user)}/.zshrc || printf "%s" "$AGRO_ZSHRC" > ${nodeHome(user)}/.zshrc`;

const NOT_OWNER_STATUS = 3;
export const prepareHomeScript = (user: string) =>
  [
    "set -e",
    "entries=$(ls -A /to)",
    `if [ -z "$entries" ]; then chown ${user}: /to; cp -a ${nodeHome(user)}/. /to/; fi`,
    "status=0",
    `gosu ${user} sh -c '{ test -O /to && test -w /to; } || exit ${NOT_OWNER_STATUS}' || status=$?`,
    `if [ "$status" -eq ${NOT_OWNER_STATUS} ]; then echo "$(id -u ${user}):$(id -g ${user})"; fi`,
    'exit "$status"',
  ].join("\n");

export type InstallStep = "install" | "verify" | "link" | "record";

export const PENDING_RECORD = ".install-set.pending";

const RECORD_JS = String.raw`const fs = require("fs");
const path = require("path");
const [dir, version, out, provenance] = process.argv.slice(1);
const fail = (reason) => { console.error("install-set: " + reason); process.exit(1); };
const lock = JSON.parse(fs.readFileSync(path.join(dir, "package-lock.json"), "utf8"));
const locked = (lock.packages || {})["node_modules/${CLI_PACKAGE}"] || {};
const manifest = JSON.parse(fs.readFileSync(path.join(dir, "node_modules/${CLI_PACKAGE}/package.json"), "utf8"));
const contract = (manifest.agro || {}).baselayerContract ?? 1;
if (locked.version !== version || manifest.version !== version) fail("the installed package is not ${CLI_PACKAGE}@" + version);
if (typeof locked.integrity !== "string" || !/^sha512-[A-Za-z0-9+/]+={0,2}$/.test(locked.integrity)) fail("package-lock.json has no sha512 integrity");
if (!/^https:\/\/slsa\.dev\/provenance\//.test(provenance)) fail("the package has no npm provenance attestation");
if (!Number.isSafeInteger(contract) || contract < 1) fail("agro.baselayerContract is not a positive integer");
const record = { version, integrity: locked.integrity, provenance, previous: null, baselayerContract: contract };
fs.writeFileSync(out + ".tmp", JSON.stringify(record, null, 2) + "\n");
fs.renameSync(out + ".tmp", out);`;

export function installSteps(version: string): { step: InstallStep; script: string }[] {
  if (!isCliVersion(version)) throw new Error(`cannot install agro version ${version}`);
  const staged = `"$HOME/${stagedDir(version)}"`;
  const current = `"$HOME/${CURRENT_LINK}"`;
  const bin = `"$HOME/${BIN_LINK}"`;
  const pkg = `${CLI_PACKAGE}@${version}`;
  const guard = `cc-safety-net@${SAFETY_NET_VERSION}`;
  const guardBin = `"$HOME/${GUARD_BIN_LINK}"`;
  const pending = `"$HOME/${stagedDir(version)}/${PENDING_RECORD}"`;
  const steps: [InstallStep, string[]][] = [
    ["install", [`mkdir -p ${staged}`, `npm i --prefix ${staged} --save-exact ${pkg} ${guard}`]],
    [
      "verify",
      [
        `cd ${staged}`,
        `guard=$(node -p "require('./${STAGED_GUARD_MANIFEST}').version" 2>/dev/null || true)`,
        `[ "$guard" = ${SAFETY_NET_VERSION} ] && [ -x ./${STAGED_GUARD_BIN} ] || { echo "the staged cc-safety-net is $guard, not ${SAFETY_NET_VERSION}" >&2; exit 1; }`,
        `if ! audit=$(npm audit signatures 2>&1); then printf '%s\\n' "$audit" >&2; exit 1; fi`,
        `grep -q 'verified attestation' <<<"$audit" || { echo 'npm audit signatures reported no verified attestation' >&2; exit 1; }`,
        `provenance=$(npm view ${pkg} dist.attestations.provenance.predicateType)`,
        `node -e ${shellQuote([RECORD_JS])} ${staged} ${version} ${pending} "$provenance"`,
        "./node_modules/.bin/agro --version",
      ],
    ],
    [
      "link",
      [
        `ln -sfn ${version} "$HOME/${CURRENT_LINK}.new"`,
        `mv -Tf "$HOME/${CURRENT_LINK}.new" ${current}`,
        `mkdir -p "$HOME/${dirname(BIN_LINK)}"`,
        `ln -sfn ${BIN_TARGET} "$HOME/${BIN_LINK}.new"`,
        `mv -Tf "$HOME/${BIN_LINK}.new" ${bin}`,
        `ln -sfn ${GUARD_BIN_TARGET} "$HOME/${GUARD_BIN_LINK}.new"`,
        `mv -Tf "$HOME/${GUARD_BIN_LINK}.new" ${guardBin}`,
      ],
    ],
    [
      "record",
      [`test -s ${pending}`, `mv -f ${pending} "$HOME/${INSTALL_SET}"`],
    ],
  ];
  return steps.map(([step, lines]) => ({ step, script: ["set -euo pipefail", ...lines].join("\n") }));
}

const HAND_SSHD_WAIT_S = 30;
const BRAIN_SSHD_WAIT_S = 180;
const sshdProbeScript = (seconds: number) =>
  `i=0; while [ $i -lt ${seconds * 4} ]; do grep -Eqi ":0016 [0-9A-F]+:0000 0A" /proc/net/tcp /proc/net/tcp6 2>/dev/null && exit 0; i=$((i+1)); sleep 0.25; done; exit 1`;

const HAND_NAME = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const NEW_HAND_NAME = /^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/;
const SPEC = /^n([1-9][0-9]*)$/;
const CONTAINER_ID = /^[0-9a-f]{12,64}$/;
const UNROUTABLE_NETWORKS = ["bridge", "host", "none"];
const HANDS_NETWORK = "agro-hands";
const HANDS_NETWORK_LABEL = "agro.hand.network=1";
const NETWORK_LABEL_FORMAT = '{{index .Labels "agro.hand.network"}}';
const LIST_INSPECT_TIMEOUT_MS = 5_000;
const VOLUME_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]+$/;
const HOST_PATH = /^\/[A-Za-z0-9._/@+-]*$/;
const HOST_PATH_CHARACTERS = "A-Z a-z 0-9 . _ / @ + -";
const HOST_HOMES = /^\/(?:root|(?:home|Users)(?:\/[^/]+)?)$/;
const SHORT_ID = /^[0-9a-f]{12}$/;
const STOPPED_STATES = ["exited", "created"];
const LOCAL_ENDPOINT = /^(?:(?:unix|npipe):\/\/|tcp:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::[0-9]+)?\/?$)/;
const VOLUME_LABELS_FORMAT = '{{index .Labels "agro.hand"}}\t{{index .Labels "agro.hand.name"}}';
const VOLUME_OWNER_FORMAT = '{{index .Labels "agro.hand.owner"}}';
const CONTAINER_OWNER_FORMAT = '{{index .Config.Labels "agro.hand.owner"}}';
const LOOPBACK_PORT = /^127\.0\.0\.1:([0-9]+)$/;
const MIB = 1024 ** 2;
const GIB = 1024 ** 3;
const SIZES: Readonly<Record<string, NodeSize>> = {
  n2: { cpus: 1, memoryMiB: 2 * 1024 },
  n4: { cpus: 2, memoryMiB: 4 * 1024 },
  n8: { cpus: 4, memoryMiB: 8 * 1024 },
  n16: { cpus: 4, memoryMiB: 16 * 1024 },
  n32: { cpus: 8, memoryMiB: 32 * 1024 },
  n64: { cpus: 8, memoryMiB: 64 * 1024 },
};
const DEFAULT_SIZE: SizedSpec = { spec: DEFAULT_SPEC, ...SIZES[DEFAULT_SPEC] };
const LIMITS_FORMAT = "{{.HostConfig.NanoCpus}} {{.HostConfig.Memory}}";
const SPEC_RULE = `--spec must be one of ${Object.keys(SIZES).join(", ")}`;
const MEMORY_FLAG = /^([1-9][0-9]*)([gm])$/;
const MIN_MEMORY_MIB = 512;
const MEMORY_RULE = "--memory must be <N>g or <N>m with a positive integer N, at least 512m";
const CPUS_FLAG = /^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?$/;
const MISSING_KEY = `the brain SSH public key ${PUBLIC_KEY_PATH} is missing; create it with ssh-keygen -t ed25519`;
const runWrites = (user: string) => [
  "/etc/ssh",
  "/run/sshd",
  "/run/sshd.pid",
  "/run/utmp",
  "/run/motd.dynamic",
  "/var/log/wtmp",
  "/var/log/wtmp.db",
  "/var/log/btmp",
  "/var/log/lastlog",
  "/usr/sbin/docker-init",
  nodeHome(user),
];
const brainRunWrites = (user: string) => [
  ...runWrites(user),
  SAFETY_NET_BIN,
  "/usr/local/bin/ccsn",
  SAFETY_NET_DIR,
  "/run/docker.sock",
  MANAGED_SETTINGS_DIR,
  GUARD_NPM_CACHE,
  "/etc/group",
  "/etc/group-",
  "/etc/gshadow",
  "/etc/gshadow-",
];
const DIFF_LINE = /^([ACD]) (\/.*)$/;
const RECREATE_SUFFIX = "-recreate-old";

export interface ContainerChange {
  kind: string;
  path: string;
}

export type Recreated =
  | { kind: "refused"; changes: ContainerChange[]; home: string }
  | { kind: "recreated"; hand: Hand; discarded: ContainerChange[]; home: string; dockerSocket: boolean; renamed: boolean }
  | { kind: "restored" };

export interface BrainNode {
  name: string;
  id: string;
  container: string;
  volume: string;
}

export interface DockerHandProvider extends HandProvider {
  recreate(ref: string, discardContainerChanges: boolean, toBrain?: boolean): Promise<HandOutcome<Recreated>>;
  brain(ref: string, verb?: string): Promise<HandOutcome<BrainNode | undefined>>;
  destroyBrain(brain: BrainNode, keepVolume?: boolean): Promise<HandOutcome<void>>;
  destroyTarget(ref: string): Promise<HandOutcome<DestroyTarget>>;
}

export type DestroyTarget = { kind: "self" } | { kind: "brain"; node: BrainNode } | { kind: "hand" } | { kind: "fork images" };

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
  home: () => string;
  readHostPath: (path: string) => HostPath | undefined;
  isLink: (path: string) => boolean;
  makeFolder: (path: string) => void;
}

type HandMode = "host" | "container";

interface HandContainer {
  id: string;
  name: string;
  state: string;
  image: string | null;
  handName: string;
  spec: string | null;
  mode: HandMode | null;
  profile: DockerProfile | null;
  socket: boolean;
  user: string;
  mountedVolume?: boolean;
  hostFolder?: string;
}

interface NodeSize {
  cpus: number;
  memoryMiB: number;
}

interface SizedSpec extends NodeSize {
  spec: string;
}

function sizeOf(spec: string): NodeSize | undefined {
  return Object.hasOwn(SIZES, spec) ? SIZES[spec] : undefined;
}

function cpuCount(cpus: number): string {
  return `${cpus} ${cpus === 1 ? "CPU" : "CPUs"}`;
}

export function specMeaningNotice(spec: string | undefined): string | undefined {
  const size = spec === undefined ? undefined : sizeOf(spec);
  if (spec === undefined || size === undefined) return undefined;
  const n = Number(spec.slice(1));
  return `--spec ${spec} on docker now means ${cpuCount(size.cpus)} and ${size.memoryMiB / 1024} GiB; it meant ${cpuCount(n)} and ${2 * n} GiB before this release`;
}

function memoryMiBOf(value: string): number | undefined {
  const parsed = MEMORY_FLAG.exec(value);
  if (parsed === null) return undefined;
  const memoryMiB = Number(parsed[1]) * (parsed[2] === "g" ? 1024 : 1);
  return Number.isSafeInteger(memoryMiB) && memoryMiB >= MIN_MEMORY_MIB ? memoryMiB : undefined;
}

function cpusOf(value: string, host: number): number | undefined {
  const cpus = Number(value);
  return CPUS_FLAG.test(value) && cpus > 0 && cpus <= host ? cpus : undefined;
}

function cpusRule(host: number): string {
  return `--cpus must be a positive number up to the host CPU count of ${host}, with at most two decimals`;
}

function dockerMemory(memoryMiB: number): string {
  return memoryMiB % 1024 === 0 ? `${memoryMiB / 1024}g` : `${memoryMiB}m`;
}

function parseLimits(nanoCpusField: string | undefined, memoryField: string | undefined): NodeSize | undefined {
  const nanoCpus = Number(nanoCpusField);
  const memory = Number(memoryField);
  if (!Number.isSafeInteger(nanoCpus) || !Number.isSafeInteger(memory) || nanoCpus <= 0 || memory <= 0 || memory % MIB !== 0) {
    return undefined;
  }
  return { cpus: nanoCpus / 1e9, memoryMiB: memory / MIB };
}

function sizeLabel(spec: string | null, limits: NodeSize): string {
  const named = spec === null ? undefined : sizeOf(spec);
  return spec !== null && named?.cpus === limits.cpus && named.memoryMiB === limits.memoryMiB
    ? spec
    : `${limits.cpus}c/${dockerMemory(limits.memoryMiB)}`;
}

interface NodeMounts {
  socket: boolean;
  home?: string;
}

function parseMounts(json: string, user: string): NodeMounts | undefined {
  let mounts: unknown;
  try {
    mounts = JSON.parse(json);
  } catch {
    return undefined;
  }
  if (!Array.isArray(mounts)) return undefined;
  const records = mounts.filter((mount): mount is Record<string, unknown> => mount !== null && typeof mount === "object");
  const socket = records.some((mount) => mount.Destination === DOCKER_SOCKET);
  const home = records.find(
    (mount) => mount.Destination === nodeHome(user) && mount.Type === "volume" && typeof mount.Name === "string" && mount.Name !== "",
  )?.Name;
  return typeof home === "string" ? { socket, home } : { socket };
}

interface NodeDetails {
  limits?: NodeSize;
  mounts?: NodeMounts;
}

interface StartPlan extends NodeSize {
  name: string;
  spec: string;
  publicKey?: string;
  owner: string;
  mode: HandMode;
  profile: DockerProfile;
  user: string;
  volume?: string;
  mountedVolume?: boolean;
}

interface Plan extends StartPlan {
  memTotal: number;
}

type Found = { kind: "hand"; container: HandContainer } | { kind: "none" } | { kind: "refused" | "self"; error: string };

interface Brain {
  id: string;
  node: string | null;
  networks: string[];
}

interface NodeVolume {
  volume: string;
  labeled: boolean;
}

interface Created {
  containerId?: string;
  volume?: string;
  image?: string;
}

type Failure = { ok: false; error: string };

const OK: HandOutcome<void> = { ok: true, value: undefined };

function fail(error: string): Failure {
  return { ok: false, error };
}

function hostFolderField(home: string): { hostFolder?: string } {
  return isHostFolder(home) ? { hostFolder: home } : {};
}

function volumeRemoval(volume: string): string {
  return `docker volume rm ${volume}`;
}

function volumeRemedy(volume: string, node: string, existing: NodeVolume[] = []): string {
  const target = existing.length > 1 ? "that has another name" : `named ${node}`;
  return `it can hold kept data; mount it on a new node ${target} with --volume ${volume}, or delete it with ${volumeRemoval(volume)}`;
}

function destroyCommand({ name, profile, volume }: StartPlan): string {
  return `agro node destroy ${name} --provider docker${profile === "brain" && volume !== undefined && !isHostFolder(volume) ? " --keep-volume" : ""}`;
}

function voided<T>(outcome: HandOutcome<T>): HandOutcome<void> {
  return outcome.ok ? OK : outcome;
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

function helperRun(mounts: string[], image: string, script: string, args: string[] = []): string[] {
  return [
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
    ...mounts,
    "--entrypoint",
    "sh",
    image,
    "-c",
    script,
    ...args,
  ];
}

function notFound(result: RunResult): boolean {
  return (
    result.error === undefined &&
    /No such (container|object|network|volume)|network \S+ not found/i.test(result.stderr ?? "")
  );
}

function noSuchContainerName(result: RunResult): boolean {
  return notFound(result) || (result.error === undefined && /multiple IDs found with provided prefix/i.test(result.stderr ?? ""));
}

function alreadyExists(result: RunResult): boolean {
  return result.error === undefined && /already exists/.test(result.stderr ?? "");
}

function gib(bytes: number): string {
  return (bytes / GIB).toFixed(1);
}

function forkRepository(name: string): string {
  return `${HAND_PREFIX}${name}`;
}

function defaultVolume(name: string): string {
  return `${name}_workspace`;
}

function legacyName(name: string): string {
  return `${HAND_PREFIX}${name}`;
}

function volumeNames(name: string): [current: string, legacy: string] {
  return [defaultVolume(name), legacyName(name)];
}

function containerNames(name: string): [current: string, legacy: string] {
  return [name, legacyName(name)];
}

function namesNode(containerName: string, node: string): boolean {
  return HAND_NAME.test(node) && containerNames(node).includes(containerName);
}

function hasMountedVolume({ name, handName, mountedVolume }: HandContainer, home: string): boolean {
  const legacy = legacyName(handName);
  return mountedVolume === true || (name === legacy && home !== legacy);
}

function isNodeContainerName(name: string): boolean {
  return HAND_NAME.test(name) || (name.startsWith(HAND_PREFIX) && HAND_NAME.test(name.slice(HAND_PREFIX.length)));
}

function parseBrain(host: string, facts: string): Brain | undefined {
  const [id, name, hostname, label, node = "", mounts = "", networks = ""] = facts.trim().split("\t");
  const brain = { id, networks: networks.split(/\s+/).filter((network) => network !== "") };
  if (name === `/${host}` && hostname === host && label === "1" && namesNode(host, node) && mountsSocket(mounts)) {
    return { ...brain, node };
  }
  return SHORT_ID.test(host) && id.startsWith(host) ? { ...brain, node: null } : undefined;
}

function modeOf(value: string): HandMode | null {
  return value === "host" || value === "container" ? value : null;
}

function specOf(value: string): string | null {
  return SPEC.test(value) ? value : null;
}

function profileLabelOf(value: string): DockerProfile | null {
  return DOCKER_PROFILES.find((profile) => profile === value) ?? null;
}

function mountsSocket(value: string): boolean {
  return value.split(",").some((mount) => mount.trim() === DOCKER_SOCKET);
}

function profileOf(container: { profile: DockerProfile | null; socket: boolean }): DockerProfile {
  return container.profile ?? (container.socket ? "brain" : "hand");
}

function parsePsLine(line: string): HandContainer | undefined {
  const fields = line.split("\t");
  if (fields.length < 6 || fields.length > 9) return undefined;
  const [id, name, state, handName, spec, mode, profile = "", user = "", volume = ""] = fields.map((field) => field.trim());
  if (!CONTAINER_ID.test(id) || !namesNode(name, handName) || state === "") {
    return undefined;
  }
  return {
    id,
    name,
    state,
    image: null,
    handName,
    spec: specOf(spec),
    mode: modeOf(mode),
    profile: profileLabelOf(profile),
    socket: false,
    user: nodeUserOf(user),
    ...hostFolderField(volume),
  };
}

function parseInspect(stdout: string | undefined): (HandContainer & { labeled: boolean }) | undefined {
  const fields = (stdout ?? "").replace(/\r?\n$/, "").split("\t");
  if (fields.length < 8 || fields.length > 12) return undefined;
  const [id, rawName, state, image, label, handName, spec, mode, profile = "", mounts = "", user = "", volume = ""] = fields.map((field) =>
    field.trim(),
  );
  if (!CONTAINER_ID.test(id) || rawName === "") return undefined;
  return {
    id,
    name: rawName.replace(/^\//, ""),
    state,
    image: image === "" ? null : image,
    handName,
    spec: specOf(spec),
    mode: modeOf(mode),
    profile: profileLabelOf(profile),
    socket: mountsSocket(mounts),
    user: nodeUserOf(user),
    mountedVolume: volume === MOUNTED_VOLUME,
    ...hostFolderField(volume),
    labeled: label === "1",
  };
}

function within(path: string, root: string): boolean {
  return path === root || path.startsWith(`${root}/`);
}

function containerChanges(diff: string, runWrites: string[]): HandOutcome<ContainerChange[]> {
  const changes: ContainerChange[] = [];
  for (const line of diff.split(/\r?\n/)) {
    if (line.trim() === "") continue;
    const match = DIFF_LINE.exec(line);
    if (match === null) return fail(`docker diff returned an unreadable line: ${line}`);
    changes.push({ kind: match[1], path: match[2] });
  }
  const kept = changes.filter((change) => !runWrites.some((root) => within(change.path, root)));
  const runParent = (change: ContainerChange) =>
    change.kind === "C" && runWrites.some((root) => root.startsWith(`${change.path}/`));
  const real = kept.filter((change) => !runParent(change));
  const listed = kept.filter(
    (change) => !runParent(change) || real.some((other) => other.path.startsWith(`${change.path}/`)),
  );
  return { ok: true, value: listed.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)) };
}

export function brainDestroyRefusal({ name, volume }: BrainNode): string {
  if (isHostFolder(volume)) {
    return `refusing to destroy ${name}: it mounts the Docker socket, so it is a brain, and its host folder ${volume} holds the operator history; run agro node destroy ${name} --provider docker on the host to remove the brain; the host folder stays`;
  }
  return `refusing to destroy ${name}: it mounts the Docker socket, so it is a brain, and its home volume ${volume} holds the operator history; run agro node destroy ${name} --provider docker on the host to remove the brain and its volume`;
}

export function isDockerHandProvider(provider: HandProvider): provider is DockerHandProvider {
  return "brain" in provider && "destroyBrain" in provider;
}

export function containerUser(run: LifecycleRunner, id: string): HandOutcome<string> {
  const read = docker(run, ["container", "inspect", "--format", NODE_USER_FORMAT, id]);
  if (succeeded(read)) return { ok: true, value: nodeUserOf(read.stdout) };
  return fail(`could not read the ${NODE_USER_LABEL} label of container ${id}: ${failure("container inspect", read)}`);
}

export function handInstallSet(run: LifecycleRunner, hand: Hand): InstallSet | null {
  if (hand.status !== "running") return null;
  const labeled = containerUser(run, hand.id);
  if (!labeled.ok) return null;
  const user = labeled.value;
  const read = docker(run, ["exec", "--user", user, hand.id, "cat", `${nodeHome(user)}/${INSTALL_SET}`]);
  if (!succeeded(read)) return null;
  const parsed = parseInstallSet(read.stdout ?? "");
  return parsed.ok ? parsed.value : null;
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

export function createDockerProvider(deps: DockerDeps): DockerHandProvider {
  const { run } = deps;

  function call(args: string[], env?: NodeJS.ProcessEnv): HandOutcome<string> {
    const result = docker(run, args, env);
    if (succeeded(result)) return { ok: true, value: result.stdout ?? "" };
    const step = ["container", "image", "volume", "network"].includes(args[0]) ? args.slice(0, 2).join(" ") : args[0];
    return fail(failure(step, result));
  }

  function brainHost(): string {
    return deps.hostname().trim();
  }

  function brainRefusal(verb: string, ref: string): Failure {
    return fail(`refusing to ${verb} ${ref}: it is this brain`);
  }

  let brainMemo: HandOutcome<Brain | null> | undefined;

  function thisBrain(): HandOutcome<Brain | null> {
    brainMemo ??= readBrain();
    return brainMemo;
  }

  function readBrain(): HandOutcome<Brain | null> {
    if (!deps.inContainer()) return { ok: true, value: null };
    const host = brainHost();
    const unknownBrain = fail(
      `this brain runs in a container that Docker does not know by its host name ${host}; run the brain container with its default host name on a user-defined network, not the host network`,
    );
    if (!isNodeContainerName(host)) return unknownBrain;
    const result = docker(run, ["container", "inspect", "--format", BRAIN_FORMAT, host]);
    if (!succeeded(result)) return noSuchContainerName(result) ? unknownBrain : fail(failure("container inspect", result));
    const value = parseBrain(host, result.stdout ?? "");
    return value === undefined ? unknownBrain : { ok: true, value };
  }

  function namesBrain(brain: Brain | null, ref: string): boolean {
    return brain !== null && (ref === brainHost() || ref === brain.node);
  }

  function containerMode(): boolean {
    const brain = thisBrain();
    return brain.ok && brain.value !== null;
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

  function requireLocalEndpoint(): HandOutcome<void> {
    const resolved = endpoint();
    if (!resolved.ok) return resolved;
    if (resolved.value === "" || LOCAL_ENDPOINT.test(resolved.value)) return OK;
    return fail(`docker hands need a local Docker endpoint in host mode; ${resolved.value} is remote`);
  }

  function requireSocketEndpoint(): HandOutcome<void> {
    const resolved = endpoint();
    if (!resolved.ok) return resolved;
    const { value } = resolved;
    if (!value.startsWith("unix://") || value === `unix://${DOCKER_SOCKET}`) return OK;
    return fail(
      `a brain mounts ${DOCKER_SOCKET}, but the Docker endpoint is ${value}; run Docker at unix://${DOCKER_SOCKET}, or create the node without --profile brain`,
    );
  }

  function requireUsableBrainNetwork({ node, networks }: Brain): HandOutcome<void> {
    const identifiedNode = node !== null;
    const onlyHands = identifiedNode && networks.every((network) => network === HANDS_NETWORK);
    const own = onlyHands ? networks : networks.filter((network) => network !== HANDS_NETWORK);
    for (const network of own) {
      if (identifiedNode && network === "bridge") return OK;
      if (UNROUTABLE_NETWORKS.includes(network)) continue;
      const internal = call(["network", "inspect", "--format", "{{.Internal}}", network]);
      if (!internal.ok) return internal;
      if (internal.value.trim() !== "true") return OK;
    }
    return fail(
      `the brain networks (${own.join(", ")}) give the hand no registry access or name resolution; run the brain on a user-defined network without internal: true`,
    );
  }

  function acceptHandsNetwork(label: RunResult): HandOutcome<void> {
    if (!succeeded(label)) return fail(failure("network inspect", label));
    if ((label.stdout ?? "").trim() === "1") return OK;
    return fail(`a network named ${HANDS_NETWORK} exists without the label ${HANDS_NETWORK_LABEL}; remove or rename it`);
  }

  function ensureHandsNetwork(): HandOutcome<void> {
    const inspectLabel = () => docker(run, ["network", "inspect", "--format", NETWORK_LABEL_FORMAT, HANDS_NETWORK]);
    const label = inspectLabel();
    if (succeeded(label) || !notFound(label)) return acceptHandsNetwork(label);
    const created = docker(run, ["network", "create", "--label", HANDS_NETWORK_LABEL, HANDS_NETWORK]);
    if (succeeded(created)) return OK;
    if (alreadyExists(created)) return acceptHandsNetwork(inspectLabel());
    return fail(failure("network create", created));
  }

  let handsNetworkJoined = false;

  function joinHandsNetwork(brain: Brain): HandOutcome<void> {
    if (handsNetworkJoined) return OK;
    const usable = requireUsableBrainNetwork(brain);
    if (!usable.ok) return usable;
    const ensured = ensureHandsNetwork();
    if (!ensured.ok) return ensured;
    if (!brain.networks.includes(HANDS_NETWORK)) {
      const connected = docker(run, ["network", "connect", HANDS_NETWORK, brainHost()]);
      if (!succeeded(connected) && !alreadyExists(connected)) return fail(failure("network connect", connected));
    }
    handsNetworkJoined = true;
    return OK;
  }

  function ready(join: boolean): HandOutcome<HandMode> {
    const brain = thisBrain();
    if (!brain.ok) return brain;
    if (brain.value === null) {
      const local = requireLocalEndpoint();
      return local.ok ? { ok: true, value: "host" } : local;
    }
    const joined = join ? joinHandsNetwork(brain.value) : OK;
    return joined.ok ? { ok: true, value: "container" } : joined;
  }

  function publishedPort(container: HandContainer): number | undefined {
    if (containerMode()) return undefined;
    const result = docker(run, ["port", container.name, "22/tcp"]);
    if (!succeeded(result)) return undefined;
    for (const line of (result.stdout ?? "").split(/\r?\n/)) {
      const match = LOOPBACK_PORT.exec(line.trim());
      if (match !== null) return Number(match[1]);
    }
    return undefined;
  }

  function mismatched(container: HandContainer): boolean {
    return container.mode !== null && container.mode !== (containerMode() ? "container" : "host");
  }

  function modeRefusal({ handName, mode }: HandContainer, alternative = ""): Failure {
    return fail(`hand ${handName} was created by a brain in ${mode} mode; run this verb from a brain in ${mode} mode${alternative}`);
  }

  function networkHost({ name, handName }: HandContainer): string {
    return name === handName ? `${name}.${HANDS_NETWORK}` : name;
  }

  function describe(container: HandContainer): Hand {
    const profile = profileOf(container);
    const reachable = profile !== "base" && container.state === "running" && !mismatched(container);
    const port = reachable ? publishedPort(container) : undefined;
    const host = !reachable ? null : containerMode() ? networkHost(container) : port === undefined ? null : "127.0.0.1";
    return {
      id: container.id,
      label: container.handName,
      index: null,
      alias: container.handName,
      name: container.handName,
      profile,
      status: container.state,
      spec: container.spec,
      sshHost: host,
      sshDest: host === null ? null : `${container.user}@${host}`,
      ...(port === undefined ? {} : { sshPort: port }),
      hostKeyAlias: container.id,
      remoteName: `hand-${container.handName}`,
      ...(container.hostFolder === undefined ? {} : { hostFolder: container.hostFolder }),
    };
  }

  function absent(found: Exclude<Found, { kind: "hand" }>, ref: string): Failure {
    return fail(found.kind === "none" ? `no docker hand named ${ref}` : found.error);
  }

  function lookup(verb: string, ref: string): HandOutcome<HandContainer> {
    const found = findContainer(verb, ref);
    if (!found.ok) return found;
    return found.value.kind === "hand" ? { ok: true, value: found.value.container } : absent(found.value, ref);
  }

  function itself(verb: string, ref: string): HandOutcome<Found> {
    return { ok: true, value: { kind: "self", error: brainRefusal(verb, ref).error } };
  }

  function findContainer(verb: string, ref: string): HandOutcome<Found> {
    const brain = thisBrain();
    if (!brain.ok) return brain;
    if (namesBrain(brain.value, ref)) return itself(verb, ref);
    let refusal: string | undefined;
    for (const target of containerNames(ref)) {
      const result = docker(run, ["container", "inspect", "--format", INSPECT_FORMAT, target]);
      if (!succeeded(result)) {
        if (noSuchContainerName(result)) continue;
        return fail(failure("container inspect", result));
      }
      const container = parseInspect(result.stdout);
      if (container === undefined) return fail(`docker container inspect returned malformed output for ${target}`);
      const byId = container.id === ref;
      if (container.name !== target && !byId) continue;
      const { labeled, ...hand } = container;
      const identified = labeled && namesNode(hand.name, hand.handName);
      if (identified && hand.handName !== ref && !byId) continue;
      if (hand.id === brain.value?.id) return itself(verb, ref);
      if (identified) return { ok: true, value: { kind: "hand", container: hand } };
      refusal ??= labeled
        ? `refusing to ${verb} ${hand.name}: its agro.hand.name label does not match the container name`
        : `refusing to ${verb} ${hand.name}: it is not labeled ${HAND_LABEL}`;
    }
    return { ok: true, value: refusal === undefined ? { kind: "none" } : { kind: "refused", error: refusal } };
  }

  function containerNameTaken(name: string): HandOutcome<boolean> {
    const found = docker(run, ["container", "inspect", "--format", "{{.Name}}", name]);
    if (succeeded(found)) return { ok: true, value: (found.stdout ?? "").trim() === `/${name}` };
    return noSuchContainerName(found) ? { ok: true, value: false } : fail(failure("container inspect", found));
  }

  function volumeExists(volume: string): HandOutcome<boolean> {
    const found = docker(run, ["volume", "inspect", "--format", "{{.Name}}", volume]);
    if (succeeded(found)) return { ok: true, value: true };
    return notFound(found) ? { ok: true, value: false } : fail(failure("volume inspect", found));
  }

  function readVolume(volume: string, node: string): HandOutcome<NodeVolume | undefined> {
    const labels = docker(run, ["volume", "inspect", "--format", VOLUME_LABELS_FORMAT, volume]);
    if (succeeded(labels)) {
      return { ok: true, value: { volume, labeled: (labels.stdout ?? "").replace(/\r?\n$/, "") === `1\t${node}` } };
    }
    return notFound(labels) ? { ok: true, value: undefined } : fail(failure("volume inspect", labels));
  }

  function volumesNamedFor(node: string): HandOutcome<NodeVolume[]> {
    const existing: NodeVolume[] = [];
    for (const volume of volumeNames(node)) {
      const read = readVolume(volume, node);
      if (!read.ok) return read;
      if (read.value !== undefined) existing.push(read.value);
    }
    return { ok: true, value: existing };
  }

  function readHostFolder(path: string): HandOutcome<HostPath | undefined> {
    try {
      return { ok: true, value: deps.readHostPath(path) };
    } catch (error) {
      return fail(`could not read ${path}: ${messageOf(error)}`);
    }
  }

  function realPathOf(path: string): string {
    const found = deps.inContainer() ? undefined : readHostFolder(path);
    return found?.ok && found.value !== undefined ? found.value.realPath : path;
  }

  function hostFolderExists(path: string, image: string): HandOutcome<boolean> {
    if (!deps.inContainer()) {
      const found = readHostFolder(path);
      return found.ok ? { ok: true, value: found.value?.folder === true } : found;
    }
    const pulled = ensureImage(image);
    if (!pulled.ok) return pulled;
    const hostRoot = ["--mount", "type=bind,source=/,target=/host,readonly"];
    const probed = docker(run, helperRun(hostRoot, image, 'test -d "/host$1"', ["sh", path]));
    if (succeeded(probed)) return { ok: true, value: true };
    return probed.status === 1 && probed.error === undefined ? { ok: true, value: false } : fail(failure("run", probed));
  }

  function requireHome({ handName, user, image }: HandContainer, { home }: NodeMounts): HandOutcome<string> {
    if (home === undefined) return fail(`hand ${handName} mounts no volume at ${nodeHome(user)}`);
    if (isHostFolder(home)) {
      if (image === null) return fail(`the image of hand ${handName} is missing`);
      const exists = hostFolderExists(home, image);
      if (!exists.ok) return exists;
      return exists.value ? { ok: true, value: home } : fail(`the home folder ${home} of hand ${handName} is missing on the host`);
    }
    const exists = volumeExists(home);
    if (!exists.ok) return exists;
    return exists.value ? { ok: true, value: home } : fail(`the home volume ${home} of hand ${handName} is missing`);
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

  function measuredSize(container: HandContainer): HandOutcome<NodeSize> {
    const read = docker(run, ["container", "inspect", "--format", LIMITS_FORMAT, container.id]);
    if (!succeeded(read)) return fail(`could not read the CPU and memory limits of ${container.name}: ${failure("container inspect", read)}`);
    const line = (read.stdout ?? "").trim();
    const [nanoCpus, memory] = line.split(/\s+/);
    const size = parseLimits(nanoCpus, memory);
    if (size === undefined) {
      return fail(`could not read the CPU and memory limits of ${container.name}: docker container inspect returned "${line}"`);
    }
    return { ok: true, value: size };
  }

  function plan(
    verb: string,
    request: HandRequest,
    fallback: SizedSpec,
    profile: DockerProfile,
  ): HandOutcome<Omit<Plan, "user">> {
    const name = request.name ?? deps.randomHex();
    if (!NEW_HAND_NAME.test(name)) return fail(`--name must have 2 to 40 characters and match ${NEW_HAND_NAME.source}`);
    const brain = thisBrain();
    if (!brain.ok) return brain;
    if (namesBrain(brain.value, name)) return brainRefusal(verb, name);
    const owner = deps.randomHex();
    const spec = request.spec ?? fallback.spec;
    const size = request.spec === undefined ? fallback : sizeOf(spec);
    if (size === undefined) return fail(`${SPEC_RULE} (got "${spec}")`);
    const memoryMiB = request.memory === undefined ? size.memoryMiB : memoryMiBOf(request.memory);
    if (memoryMiB === undefined) return fail(`${MEMORY_RULE} (got "${request.memory}")`);
    const publicKey = keyFor(profile);
    if (!publicKey.ok) return publicKey;
    const facts = hostFacts();
    if (!facts.ok) return facts;
    const host = facts.value.cpus;
    if (request.cpus === undefined && size.cpus > host) {
      return fail(`--spec ${spec} needs ${size.cpus} CPUs, above the host CPU count of ${host}`);
    }
    const cpus = request.cpus === undefined ? size.cpus : cpusOf(request.cpus, host);
    if (cpus === undefined) return fail(`${cpusRule(host)} (got "${request.cpus}")`);
    for (const containerName of containerNames(name)) {
      const taken = containerNameTaken(containerName);
      if (!taken.ok) return taken;
      if (taken.value) return fail(`a container named ${containerName} already exists`);
    }
    const existing = volumesNamedFor(name);
    if (!existing.ok) return existing;
    const collision = existing.value.find(({ volume }) => volume !== request.volume);
    if (collision !== undefined) {
      const kind = collision.labeled ? "" : " and is not a hand volume";
      return fail(`a volume named ${collision.volume} already exists${kind}; ${volumeRemedy(collision.volume, name, existing.value)}`);
    }
    const { memTotal } = facts.value;
    const admitted = admit(spec, memoryMiB * MIB + (verb === "fork" ? GIB : 0), memTotal);
    if (!admitted.ok) return admitted;
    const mode = ready(true);
    if (!mode.ok) return mode;
    return { ok: true, value: { name, spec, cpus, memoryMiB, ...publicKey.value, memTotal, owner, mode: mode.value, profile } };
  }

  function keyFor(profile: DockerProfile): HandOutcome<{ publicKey?: string }> {
    if (profile === "base") return { ok: true, value: {} };
    const publicKey = deps.publicKey()?.trim() ?? "";
    return publicKey === "" ? fail(MISSING_KEY) : { ok: true, value: { publicKey } };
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

  function imageUser(image: string): HandOutcome<string> {
    const read = call(["image", "inspect", "--format", NODE_USER_FORMAT, image]);
    return read.ok ? { ok: true, value: nodeUserOf(read.value) } : read;
  }

  function claimVolume(planned: Plan, created: Created): HandOutcome<void> {
    const { name, owner: nonce } = planned;
    const volume = defaultVolume(name);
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
        `could not verify the owner of volume ${volume}: ${failure("volume inspect", owner)}; the volume stays; ${volumeRemedy(volume, name)}`,
      );
    }
    if ((owner.stdout ?? "").trim() !== nonce) return fail(`a volume named ${volume} already exists`);
    created.volume = volume;
    return OK;
  }

  function cleanup(created: Created): { failures: string[]; left: Set<string> } {
    const steps: [string, string[]][] = [];
    if (created.containerId !== undefined) steps.push(["rm", ["rm", "-f", created.containerId]]);
    if (created.image !== undefined) steps.push(["image rm", ["image", "rm", created.image]]);
    if (created.volume !== undefined) steps.push(["volume rm", ["volume", "rm", created.volume]]);
    const failures: string[] = [];
    const left = new Set(steps.map(([step]) => step));
    for (const [step, args] of steps) {
      if (step === "volume rm" && failures.length > 0) break;
      const result = docker(run, args);
      if (succeeded(result) || /No such/i.test(result.stderr ?? "")) left.delete(step);
      else failures.push(failure(step, result));
    }
    return { failures, left };
  }

  function abandon(planned: StartPlan, created: Created, error: string): Failure {
    const { failures, left } = cleanup(created);
    if (failures.length === 0) return fail(error);
    return fail(`${error}; cleanup failed: ${failures.join("; ")}; run ${cleanupRemedy(planned, created, left)}`);
  }

  function cleanupRemedy(planned: StartPlan, created: Created, left: Set<string>): string {
    if (left.has("rm")) return destroyCommand(planned);
    if (created.volume === undefined || !left.has("volume rm")) return `docker image rm ${created.image}`;
    const removal = volumeRemoval(created.volume);
    return left.has("image rm") ? `${removal}, then ${destroyCommand(planned)}` : removal;
  }

  function waitForSshd(target: string, name: string, seconds = HAND_SSHD_WAIT_S): HandOutcome<void> {
    const probed = docker(run, ["exec", "--user", "root", target, "sh", "-c", sshdProbeScript(seconds)]);
    if (succeeded(probed)) return OK;
    const base = `sshd did not start in hand ${name} within ${seconds} s`;
    return fail(firstLine(probed.stderr) === "" && probed.error === undefined ? base : `${base}: ${failure("exec", probed)}`);
  }

  function sshdReady(profile: DockerProfile, name: string): HandOutcome<void> {
    if (profile === "base") return OK;
    return waitForSshd(name, name, profile === "brain" ? BRAIN_SSHD_WAIT_S : HAND_SSHD_WAIT_S);
  }

  function startAdmitted(planned: Plan, image: string, created: Created): HandOutcome<HandContainer> {
    const started = launch(planned, image, created, () => admit(planned.spec, 0, planned.memTotal));
    return started.ok ? started : abandon(planned, created, started.error);
  }

  function launch(
    planned: StartPlan,
    image: string,
    created: Created,
    admitted: () => HandOutcome<void> = () => OK,
  ): HandOutcome<HandContainer> {
    const started = start(planned, image, created);
    if (!started.ok) return started;
    const checked = admitted();
    if (!checked.ok) return checked;
    const sshd = sshdReady(planned.profile, planned.name);
    if (!sshd.ok) return sshd;
    const seeded = seedZshrc(planned);
    return seeded.ok ? started : seeded;
  }

  function seedZshrc({ name, user }: StartPlan): HandOutcome<void> {
    const args = ["exec", "--user", user, "-e", `AGRO_ZSHRC=${agroZshrc}`, name, "sh", "-c", zshrcSeedScript(user)];
    const result = docker(run, args);
    return succeeded(result) ? OK : fail(`zshrc seed on hand ${name} failed: ${failure("exec", result)}`);
  }

  function start(planned: StartPlan, image: string, created: Created): HandOutcome<HandContainer> {
    const { name, spec, cpus, memoryMiB, publicKey, owner, mode, profile, user, mountedVolume } = planned;
    const socket = profile === "brain";
    const home = planned.volume ?? defaultVolume(name);
    const memory = dockerMemory(memoryMiB);
    const started = call([
      "run",
      "-d",
      "--name",
      name,
      "--hostname",
      name,
      "--label",
      HAND_LABEL,
      "--label",
      `agro.hand.name=${name}`,
      "--label",
      `agro.hand.spec=${spec}`,
      "--label",
      `agro.hand.owner=${owner}`,
      "--label",
      `agro.hand.mode=${mode}`,
      "--label",
      `agro.hand.profile=${profile}`,
      "--label",
      `${VOLUME_LABEL}=${isHostFolder(home) ? home : mountedVolume ? MOUNTED_VOLUME : ""}`,
      "--label",
      vscodeAttachLabel(user),
      "--label",
      `${NODE_USER_LABEL}=${user}`,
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
      ...(isHostFolder(home) ? ["--mount", `type=bind,source=${home},target=${nodeHome(user)}`] : ["-v", `${home}:${nodeHome(user)}`]),
      ...(socket ? ["-v", `${DOCKER_SOCKET}:${DOCKER_SOCKET}`, "-e", `AGRO_GUARD_SETTINGS=${GUARD_SETTINGS}`] : []),
      ...(publicKey === undefined ? [] : ["-e", `AGRO_HAND_PUBKEY=${publicKey}`]),
      "-e",
      `SANDBOX_NAME=${name}`,
      "-e",
      `SANDBOX_VOLUME=${home}`,
      ...(mode === "container"
        ? ["-e", `SANDBOX_NETWORK=${HANDS_NETWORK}`, "--network", HANDS_NETWORK, "--network-alias", `${name}.${HANDS_NETWORK}`]
        : profile === "base"
          ? []
          : ["-p", "127.0.0.1::22"]),
      "--entrypoint",
      "sh",
      image,
      "-c",
      startScriptOf(profile, user),
    ]);
    const id = started.ok ? started.value.trim() : "";
    if (!started.ok || !CONTAINER_ID.test(id)) {
      const labeled = docker(run, ["container", "inspect", "--format", CONTAINER_OWNER_FORMAT, name]);
      if (succeeded(labeled) && (labeled.stdout ?? "").trim() === owner) created.containerId = name;
      return started.ok ? fail(`docker run returned no container id for ${name}`) : started;
    }
    created.containerId = id;
    return { ok: true, value: { id, name, state: "running", image, handName: name, spec, mode, profile, socket, user, ...hostFolderField(home) } };
  }

  function installAgro(planned: StartPlan): HandOutcome<void> {
    const { name, user } = planned;
    for (const { step, script } of installSteps(deps.version)) {
      const stepFailure = (detail: string) =>
        fail(`agro install on hand ${name} failed at step ${step}: ${detail}; the hand container stays; run ${destroyCommand(planned)}`);
      const result = docker(run, ["exec", "--user", user, name, "bash", "-lc", script]);
      if (!succeeded(result)) return stepFailure(failure("exec", result));
      const printed = (result.stdout ?? "").replace(/\r?\n$/, "").split(/\r?\n/).at(-1) ?? "";
      if (step === "verify" && printed !== deps.version) {
        return stepFailure(`the staged agro --version printed ${JSON.stringify(printed)}, not ${deps.version}`);
      }
    }
    return OK;
  }

  function setUpBrain({ name, user }: StartPlan, harness: string): HandOutcome<void> {
    const agro = `${nodeHome(user)}/${BIN_LINK}`;
    const steps = [
      { step: "workspace", script: `${agro} workspace create` },
      { step: "harness", script: `cd ${harnessFolder(user)} && ${shellQuote([agro, "harness", "install", harness])}` },
    ];
    for (const { step, script } of steps) {
      const result = docker(run, ["exec", "--user", user, name, "bash", "-lc", script]);
      if (!succeeded(result)) {
        return fail(
          `brain setup on ${name} failed at step ${step}: ${failure("exec", result)}; the brain container stays; ` +
            `run agro node shell ${name} --provider docker, then agro workspace create, then cd ~/.agro/workspaces/harness and agro harness install ${harness}`,
        );
      }
    }
    return OK;
  }

  function installMissingAgro(planned: StartPlan): HandOutcome<void> {
    const { name, user } = planned;
    const probed = docker(run, ["exec", "--user", user, name, "test", "-x", `${nodeHome(user)}/${BIN_LINK}`]);
    if (succeeded(probed)) return OK;
    if (probed.status !== 1 || probed.error !== undefined) {
      return fail(`agro probe on hand ${name} failed: ${failure("exec", probed)}; the hand container stays; run ${destroyCommand(planned)}`);
    }
    return installAgro(planned);
  }

  function freeVolume(volume: string): HandOutcome<void> {
    const exists = volumeExists(volume);
    if (!exists.ok) return exists;
    if (!exists.value) return fail(`no volume named ${volume}; list the volumes with docker volume ls`);
    const users = call(["ps", "-a", "--filter", `volume=${volume}`, "--format", "{{.Names}}"]);
    if (!users.ok) return users;
    const names = users.value.split(/\s+/).filter((user) => user !== "");
    if (names.length === 0) return OK;
    return fail(
      `refusing to mount volume ${volume}: it is in use by ${names.join(", ")}; remove the container and keep the volume: docker rm -f <container> for a hand, or on the host, agro node destroy <name> --provider docker --keep-volume for a brain and agro node destroy <name> --keep-volume for a registered sandbox`,
    );
  }

  function freeHostFolder(path: string): HandOutcome<void> {
    const listed = call(["ps", "-a", "--no-trunc", "--format", FOLDER_USERS_FORMAT]);
    if (!listed.ok) return listed;
    const containers = listed.value.split(/\r?\n/).map((line) => line.split("\t"));
    const wanted = [path, realPathOf(path)];
    const labeled = containers.filter(([, home = ""]) => isHostFolder(home) && [home, realPathOf(home)].some((folder) => wanted.includes(folder)));
    const mounting = containers.filter(([, , sources = ""]) => sources.split(",").some((source) => wanted.includes(source)));
    const names = [...new Set([...labeled, ...mounting].map(([name]) => name))];
    if (names.length === 0) return OK;
    return fail(
      `refusing to mount host folder ${path}: it is in use by ${names.join(", ")}; remove the container and keep the folder: docker rm -f <container> for a hand, or on the host, agro node destroy <name> --provider docker for a brain and agro node destroy <name> --keep-volume for a registered sandbox`,
    );
  }

  function requestedHome({ volume, allowHostHome }: HandRequest): HandOutcome<string | undefined> {
    if (volume === undefined || VOLUME_NAME.test(volume)) return { ok: true, value: volume };
    if (!isHostFolder(volume)) return fail(`--volume must be a Docker volume name or an absolute host path (got "${volume}")`);
    if (!HOST_PATH.test(volume)) return fail(`a host path in --volume must have only the characters ${HOST_PATH_CHARACTERS} (got "${volume}")`);
    const path = posix.resolve(volume);
    const found = deps.inContainer() ? { ok: true as const, value: undefined } : readHostFolder(path);
    if (!found.ok) return found;
    const targets = [path, found.value?.realPath ?? path];
    if (targets.includes("/")) return fail("--volume cannot be /; give a folder for the home of the node");
    if (allowHostHome !== true && isWholeHostHome(path)) {
      return fail(
        `refusing to mount ${path}: it is a whole host home, and the node can change each file in it; give a folder inside the home, or add --allow-host-home`,
      );
    }
    return { ok: true, value: path };
  }

  function isWholeHostHome(path: string): boolean {
    const callerHomes = deps.inContainer() ? [] : [deps.home(), realPathOf(deps.home())];
    return [path, realPathOf(path)].some((folder) => HOST_HOMES.test(folder) || callerHomes.some((home) => within(home, folder)));
  }

  function defaultHomeFolder(name: string): HandOutcome<string> {
    const path = nodeHomePath(name, deps.env, deps.home());
    const refuse = (reason: string) => fail(`the default home folder ${path} ${reason} --volume <folder>`);
    if (!HOST_PATH.test(path)) return refuse(`has a character outside ${HOST_PATH_CHARACTERS}; give another folder with`);
    const found = readHostFolder(path);
    if (!found.ok) return found;
    if (deps.isLink(path)) return refuse("is a symbolic link; give the real path with");
    if (found.value?.folder === false) return refuse("is not a folder; give another folder with");
    if (found.value?.empty === false) return refuse(`has content; mount it with --volume ${path}, or give another folder with`);
    return { ok: true, value: path };
  }

  function homeOfNewNode(name: string, requested: string | undefined, image: string): HandOutcome<string | undefined> {
    if (requested === undefined) return deps.inContainer() ? { ok: true, value: undefined } : defaultHomeFolder(name);
    if (!isHostFolder(requested)) return { ok: true, value: requested };
    const exists = hostFolderExists(requested, image);
    if (!exists.ok) return exists;
    return exists.value ? { ok: true, value: requested } : fail(`no folder ${requested} on the host; make the folder first`);
  }

  function makeHomeFolder(path: string): HandOutcome<void> {
    try {
      deps.makeFolder(path);
      return OK;
    } catch (error) {
      return fail(`could not make the home folder ${path}: ${messageOf(error)}`);
    }
  }

  function prepareHomeFolder(path: string, image: string, user: string, hostHome: boolean): HandOutcome<void> {
    const mount = ["--mount", `type=bind,source=${path},target=/to`];
    const prepared = docker(run, helperRun(mount, image, prepareHomeScript(user)));
    if (succeeded(prepared)) return OK;
    if (prepared.status !== NOT_OWNER_STATUS) return fail(failure("run", prepared));
    if (hostHome) {
      return fail(`the node user ${user} does not own the host home ${path} or cannot write to it; give a folder inside the host home`);
    }
    return fail(
      `the node user ${user} does not own ${path} or cannot write to it; run sudo chown -R ${firstLine(prepared.stdout)} ${path}, or give an empty folder`,
    );
  }

  async function create(request: HandRequest): Promise<HandOutcome<Hand>> {
    const requested = requestedHome(request);
    if (!requested.ok) return requested;
    const volume = requested.value;
    let image: string;
    try {
      image = mifunetuImageRef(deps.version);
    } catch {
      return fail(`docker hands need a released CLI version; this CLI is ${deps.version}`);
    }
    const profile = request.dockerProfile ?? (request.dockerSocket === true ? "brain" : "hand");
    if (profile === "brain") {
      const socket = requireSocketEndpoint();
      if (!socket.ok) return socket;
    }
    if (volume !== undefined) {
      const free = isHostFolder(volume) ? freeHostFolder(volume) : freeVolume(volume);
      if (!free.ok) return free;
    }
    const planned = plan("create", request, DEFAULT_SIZE, profile);
    if (!planned.ok) return planned;
    const home = homeOfNewNode(planned.value.name, volume, image);
    if (!home.ok) return home;
    const pulled = ensureImage(image);
    if (!pulled.ok) return pulled;
    const user = imageUser(image);
    if (!user.ok) return user;
    const startPlan: Plan = {
      ...planned.value,
      user: user.value,
      ...(home.value === undefined ? {} : { volume: home.value, mountedVolume: true }),
    };
    const install = volume === undefined ? installAgro : installMissingAgro;
    if (home.value === undefined || !isHostFolder(home.value)) return startCreated(startPlan, image, request, install);
    if (volume === undefined) {
      const made = makeHomeFolder(home.value);
      if (!made.ok) return made;
    }
    const hostHome = isWholeHostHome(home.value);
    const prepared = prepareHomeFolder(home.value, image, user.value, hostHome);
    const started = prepared.ok ? startCreated(startPlan, image, request, install) : prepared;
    return started.ok || hostHome ? started : fail(`${started.error}; the host folder ${home.value} stays; mount it with --volume ${home.value}`);
  }

  function startCreated(
    startPlan: Plan,
    image: string,
    { harness }: HandRequest,
    install: (planned: StartPlan) => HandOutcome<void>,
  ): HandOutcome<Hand> {
    const { profile } = startPlan;
    const created: Created = {};
    if (startPlan.volume === undefined) {
      const claimed = claimVolume(startPlan, created);
      if (!claimed.ok) return claimed;
    }
    const started = startAdmitted(startPlan, image, created);
    if (!started.ok) return started;
    const size = sizeLabel(startPlan.spec, startPlan);
    if (profile === "base") return { ok: true, value: { ...describe(started.value), size } };
    const installed = install(startPlan);
    if (!installed.ok) return installed;
    if (profile === "brain" && harness !== undefined) {
      const setUp = setUpBrain(startPlan, harness);
      if (!setUp.ok) return setUp;
    }
    return { ok: true, value: { ...describe(started.value), size } };
  }

  async function fork(ref: string, request: HandRequest): Promise<HandOutcome<ForkOutcome>> {
    const source = lookup("fork", ref);
    if (!source.ok) return source;
    const { id, handName, state, spec } = source.value;
    if (!STOPPED_STATES.includes(state)) return fail(`fork needs a stopped source; run agro node pause ${handName} --provider docker first`);
    const mounted = mountsOf(source.value);
    if (!mounted.ok) return mounted;
    const sourceHome = requireHome(source.value, mounted.value);
    if (!sourceHome.ok) return sourceHome;
    const profile = profileOf(source.value) === "base" ? "base" : "hand";
    const measured = request.spec === undefined ? measuredSize(source.value) : { ok: true as const, value: DEFAULT_SIZE };
    if (!measured.ok) return measured;
    const planned = plan("fork", request, { ...measured.value, spec: spec ?? DEFAULT_SPEC }, profile);
    if (!planned.ok) return planned;
    const forkPlan: Plan = { ...planned.value, user: source.value.user };
    const { name, owner } = forkPlan;
    const image = `${forkRepository(name)}:fork-${owner}`;
    const created: Created = {};
    const committed = call(["commit", id, image]);
    if (!committed.ok) return committed;
    created.image = image;
    const volume = claimVolume(forkPlan, created);
    if (!volume.ok) return abandon(forkPlan, created, volume.error);
    const copyMounts = ["-v", `${sourceHome.value}:/from:ro`, "-v", `${defaultVolume(name)}:/to`];
    const copied = call(helperRun(copyMounts, image, "cp -a /from/. /to/"));
    if (!copied.ok) return abandon(forkPlan, created, copied.error);
    const started = startAdmitted(forkPlan, image, created);
    if (!started.ok) return started;
    const hand = { ...describe(started.value), size: sizeLabel(forkPlan.spec, forkPlan) };
    return { ok: true, value: { hand, job: null } };
  }

  async function recreate(
    ref: string,
    discardContainerChanges: boolean,
    toBrain = false,
  ): Promise<HandOutcome<Recreated>> {
    const mode = ready(true);
    if (!mode.ok) return mode;
    const found = findContainer("recreate", ref);
    if (!found.ok) return found;
    if (found.value.kind === "self") return absent(found.value, ref);
    const backup = HAND_NAME.test(ref) ? findBackup(ref) : { ok: true as const, value: undefined };
    if (!backup.ok) return backup;
    if (backup.value !== undefined) return restoreBackup(ref, backup.value, found.value);
    if (found.value.kind !== "hand") return absent(found.value, ref);
    const old = found.value.container;
    const { handName: name, spec, image } = old;
    if (!NEW_HAND_NAME.test(name)) return shortNameRefusal(name, toBrain || profileOf(old) === "brain");
    if (old.state === "paused") {
      return fail(`refusing to recreate ${name}: it is paused; run agro node pause ${name} --provider docker to stop it first`);
    }
    const fromHost = mode.value === "host";
    if (!fromHost && mismatched(old)) return modeRefusal(old, " or run it from the host");
    if (spec === null || image === null) return fail(`refusing to recreate ${name}: its spec label or its image is missing`);
    const renamed = old.name !== name;
    if (renamed) {
      const taken = containerNameTaken(name);
      if (!taken.ok) return taken;
      if (taken.value) {
        return fail(
          `refusing to recreate ${name}: the new container needs the name ${name}, and another container has it; rename or remove that container, then run the command again`,
        );
      }
    }
    const mounted = mountsOf(old);
    if (!mounted.ok) return mounted;
    const home = requireHome(old, mounted.value);
    if (!home.ok) return home;
    const source = profileOf({ profile: old.profile, socket: mounted.value.socket });
    if (toBrain && source === "base") return fail("recreate of a base cannot change its profile");
    const profile = toBrain ? "brain" : source;
    const publicKey = keyFor(profile);
    if (!publicKey.ok) return publicKey;
    const diff = call(["diff", old.id]);
    if (!diff.ok) return diff;
    const changes = containerChanges(diff.value, source === "brain" ? brainRunWrites(old.user) : runWrites(old.user));
    if (!changes.ok) return changes;
    if (changes.value.length > 0 && !discardContainerChanges) {
      return { ok: true, value: { kind: "refused", changes: changes.value, home: nodeHome(old.user) } };
    }
    const size = measuredSize(old);
    if (!size.ok) return size;
    const pulled = ensureImage(image);
    if (!pulled.ok) return pulled;
    const user = imageUser(image);
    if (!user.ok) return user;
    const dockerSocket = profile === "brain";
    if (dockerSocket) {
      const socket = requireSocketEndpoint();
      if (!socket.ok) return socket;
    }
    const planned: StartPlan = {
      name,
      spec,
      ...size.value,
      ...publicKey.value,
      owner: deps.randomHex(),
      mode: fromHost ? (old.mode ?? mode.value) : mode.value,
      profile,
      user: user.value,
      volume: home.value,
      mountedVolume: hasMountedVolume(old, home.value),
    };
    const swapped = swap(old, planned, image);
    if (!swapped.ok) return swapped;
    const hand = { ...describe(swapped.value), size: sizeLabel(spec, size.value) };
    return {
      ok: true,
      value: { kind: "recreated", hand, discarded: changes.value, home: nodeHome(old.user), dockerSocket, renamed },
    };
  }

  function shortNameRefusal(name: string, brain: boolean): Failure {
    const graduate = brain ? ", then agro node recreate <new name> --provider docker --profile brain on the host" : "";
    return fail(
      `refusing to recreate ${name}: a Docker container name needs 2 characters or more; copy the node to a longer name: ` +
        `run agro node pause ${name} --provider docker, then agro node fork ${name} --provider docker --name <new name>${graduate}`,
    );
  }

  function findBackup(name: string): HandOutcome<HandContainer | undefined> {
    for (const containerName of containerNames(name)) {
      const target = `${containerName}${RECREATE_SUFFIX}`;
      const result = docker(run, ["container", "inspect", "--format", INSPECT_FORMAT, target]);
      if (!succeeded(result)) {
        if (notFound(result)) continue;
        return fail(failure("container inspect", result));
      }
      const container = parseInspect(result.stdout);
      if (container === undefined) return fail(`docker container inspect returned malformed output for ${target}`);
      const { labeled, ...backup } = container;
      if (labeled && backup.handName === name && backup.name === target) return { ok: true, value: backup };
    }
    return { ok: true, value: undefined };
  }

  function restoreBackup(name: string, backup: HandContainer, found: Found): HandOutcome<Recreated> {
    if (found.kind === "hand") {
      const { container } = found;
      return fail(
        `hand ${name} has an interrupted recreate: ${container.name} (${container.id}) and ${backup.name} (${backup.id}) both exist; check ${container.name}, then run docker rm ${backup.name}`,
      );
    }
    const renamed = call(["rename", backup.id, backup.name.slice(0, -RECREATE_SUFFIX.length)]);
    return renamed.ok ? { ok: true, value: { kind: "restored" } } : renamed;
  }

  function swap(old: HandContainer, planned: StartPlan, image: string): HandOutcome<HandContainer> {
    const running = old.state === "running";
    const backup = `${old.name}${RECREATE_SUFFIX}`;
    if (running) {
      const stopped = call(["stop", old.id]);
      if (!stopped.ok) return stopped;
    }
    const created: Created = {};
    const renamed = call(["rename", old.id, backup]);
    if (!renamed.ok) return rollback(old, backup, { running, renamed: false, created }, renamed.error);
    const launched = launch(planned, image, created);
    const started = running || !launched.ok ? launched : stopNew(launched.value);
    if (!started.ok) return rollback(old, backup, { running, renamed: true, created }, started.error);
    const removed = call(["rm", old.id]);
    if (!removed.ok) {
      return fail(
        `hand ${old.handName} runs in a new container, but ${removed.error}; remove the old container with docker rm ${backup}`,
      );
    }
    return started;
  }

  function stopNew(container: HandContainer): HandOutcome<HandContainer> {
    const stopped = call(["stop", container.id]);
    return stopped.ok ? { ok: true, value: { ...container, state: "exited" } } : stopped;
  }

  function rollback(
    old: HandContainer,
    backup: string,
    done: { running: boolean; renamed: boolean; created: Created },
    error: string,
  ): Failure {
    let current = done.renamed ? backup : old.name;
    const steps: string[][] = [];
    const { containerId } = done.created;
    if (containerId !== undefined) steps.push(["rm", "-f", containerId]);
    if (done.renamed) steps.push(["rename", old.id, old.name]);
    if (done.running) steps.push(["start", old.id]);
    for (const args of steps) {
      const step = args[0];
      const result = docker(run, args);
      if (!succeeded(result) && !(step === "rm" && notFound(result))) {
        return fail(`${error}; rollback failed: ${failure(step, result)}; the old container is ${current} (${old.id})`);
      }
      if (step === "rename") current = old.name;
    }
    return fail(`${error}; the old container of hand ${old.handName} is back`);
  }

  function act(
    verb: string,
    ref: string,
    steps: (container: HandContainer) => string[][],
    check: (container: HandContainer) => HandOutcome<unknown> = () => OK,
  ): HandOutcome<HandContainer> {
    const mode = ready(false);
    if (!mode.ok) return mode;
    const found = lookup(verb, ref);
    if (!found.ok) return found;
    const checked = check(found.value);
    if (!checked.ok) return checked;
    for (const args of steps(found.value)) {
      const done = call(args);
      if (!done.ok) return done;
    }
    return found;
  }

  async function destroy(ref: string): Promise<HandOutcome<void>> {
    const mode = ready(false);
    if (!mode.ok) return mode;
    const found = findContainer("destroy", ref);
    if (!found.ok) return found;
    if (found.value.kind !== "hand") {
      const forks = leftForks(found.value, ref);
      return forks.ok ? removeForkImages(ref, forks.value) : forks;
    }
    const { container } = found.value;
    const mounted = mountsOf(container);
    if (!mounted.ok) return mounted;
    const brain = brainOf(container, mounted);
    if (!brain.ok) return brain;
    if (brain.value !== undefined) return fail(brainDestroyRefusal(brain.value));
    const { home } = mounted.value;
    const keepsHome = home === undefined || isHostFolder(home) || hasMountedVolume(container, home);
    const homeVolume = keepsHome ? { ok: true as const, value: undefined } : readVolume(home, container.handName);
    if (!homeVolume.ok) return homeVolume;
    const removed = call(["rm", "-f", container.id]);
    if (!removed.ok) return removed;
    if (container.image?.startsWith(`${forkRepository(container.handName)}:fork`)) {
      const image = removeImage(container.image);
      if (!image.ok) return image;
    }
    return homeVolume.value?.labeled ? removeVolume(homeVolume.value.volume) : OK;
  }

  function mountsOf(container: HandContainer): HandOutcome<NodeMounts> {
    const read = call(["container", "inspect", "--format", MOUNTS_FORMAT, container.id]);
    if (!read.ok) return read;
    const mounts = parseMounts(read.value, container.user);
    if (mounts === undefined) return fail(`docker container inspect returned unreadable mounts for ${container.name}`);
    return { ok: true, value: { ...mounts, home: container.hostFolder ?? mounts.home } };
  }

  function detailsOf(containers: HandContainer[]): Map<string, NodeDetails> {
    if (containers.length === 0) return new Map();
    const read = run("docker", ["container", "inspect", "--format", LIST_FORMAT, ...containers.map((container) => container.id)], {
      stdio: "capture",
      timeoutMs: LIST_INSPECT_TIMEOUT_MS,
    });
    const users = new Map(containers.map((container) => [container.id, container.user]));
    return new Map(
      (read.stdout ?? "").split(/\r?\n/).map((line) => {
        const [id, nanoCpus, memory, mounts = ""] = line.split("\t");
        return [id, { limits: parseLimits(nanoCpus, memory), mounts: parseMounts(mounts, nodeUserOf(users.get(id))) }];
      }),
    );
  }

  function listedFacts({ profile, spec }: HandContainer, { limits, mounts }: NodeDetails = {}): Pick<Hand, "profile" | "size"> {
    return {
      profile: mounts === undefined ? profile : profileOf({ profile, socket: mounts.socket }),
      size: limits === undefined ? null : sizeLabel(spec, limits),
    };
  }

  function brainOf(container: HandContainer, mounted = mountsOf(container)): HandOutcome<BrainNode | undefined> {
    if (!mounted.ok) return mounted;
    if (!mounted.value.socket) return { ok: true, value: undefined };
    const { home } = mounted.value;
    if (home === undefined) {
      return fail(
        `brain ${container.handName} mounts no volume at ${nodeHome(container.user)}; inspect it, then remove the container on the host with docker rm -f ${container.name}`,
      );
    }
    return { ok: true, value: { name: container.handName, id: container.id, container: container.name, volume: home } };
  }

  async function brain(ref: string, verb = "destroy"): Promise<HandOutcome<BrainNode | undefined>> {
    const mode = ready(false);
    if (!mode.ok) return mode;
    const found = findContainer(verb, ref);
    if (!found.ok) return found;
    if (found.value.kind === "self") return fail(found.value.error);
    return found.value.kind === "hand" ? brainOf(found.value.container) : { ok: true, value: undefined };
  }

  async function destroyBrain(node: BrainNode, keepVolume = false): Promise<HandOutcome<void>> {
    const removed = call(["rm", "-f", node.id]);
    if (!removed.ok) return removed;
    return keepVolume || isHostFolder(node.volume) ? OK : removeVolume(node.volume);
  }

  function forkTags(name: string): HandOutcome<string[]> {
    const tags = call(["image", "ls", "--format", "{{.Tag}}", forkRepository(name)]);
    if (!tags.ok) return tags;
    return { ok: true, value: tags.value.split(/\s+/).filter((value) => value.startsWith("fork")) };
  }

  function leftForks(found: Exclude<Found, { kind: "hand" }>, ref: string): HandOutcome<string[]> {
    const missing = absent(found, ref);
    if (found.kind !== "none" || !HAND_NAME.test(ref)) return missing;
    const existing = volumesNamedFor(ref);
    if (!existing.ok) return existing;
    const kept = existing.value.find(({ labeled }) => labeled);
    if (kept !== undefined) {
      return fail(`${missing.error}; volume ${kept.volume} stays; ${volumeRemedy(kept.volume, ref, existing.value)}`);
    }
    const forks = forkTags(ref);
    if (!forks.ok) return forks;
    return forks.value.length > 0 ? forks : missing;
  }

  function removeForkImages(name: string, tags: string[]): HandOutcome<void> {
    for (const tag of tags) {
      const removed = removeImage(`${forkRepository(name)}:${tag}`);
      if (!removed.ok) return removed;
    }
    return OK;
  }

  async function destroyTarget(ref: string): Promise<HandOutcome<DestroyTarget>> {
    const mode = ready(false);
    if (!mode.ok) return mode;
    const found = findContainer("destroy", ref);
    if (!found.ok) return found;
    if (found.value.kind === "self") return { ok: true, value: { kind: "self" } };
    if (found.value.kind === "hand") {
      const node = brainOf(found.value.container);
      if (!node.ok) return node;
      return { ok: true, value: node.value === undefined ? { kind: "hand" } : { kind: "brain", node: node.value } };
    }
    const forks = leftForks(found.value, ref);
    return forks.ok ? { ok: true, value: { kind: "fork images" } } : forks;
  }

  function removeImage(image: string): HandOutcome<void> {
    const removed = docker(run, ["image", "rm", image]);
    if (succeeded(removed) || /No such image/i.test(removed.stderr ?? "")) return OK;
    return fail(failure("image rm", removed));
  }

  function removeVolume(volume: string): HandOutcome<void> {
    return voided(call(["volume", "rm", volume]));
  }

  return {
    remoteCommand: (command) => `bash -lc ${shellQuote([command])}`,
    async list() {
      const mode = ready(false);
      if (!mode.ok) return mode;
      const listed = call(["ps", "-a", "--no-trunc", "--filter", `label=${HAND_LABEL}`, "--format", PS_FORMAT]);
      if (!listed.ok) return listed;
      const containers = listed.value
        .split(/\r?\n/)
        .map(parsePsLine)
        .filter((container): container is HandContainer => container !== undefined);
      const hands = containers.map(describe);
      const details = detailsOf(containers);
      return { ok: true, value: hands.map((hand, i) => ({ ...hand, ...listedFacts(containers[i], details.get(hand.id)) })) };
    },
    async resolve(ref) {
      const mode = ready(true);
      if (!mode.ok) return mode;
      const found = lookup("resolve", ref);
      if (!found.ok) return found;
      if (mismatched(found.value)) return modeRefusal(found.value);
      return { ok: true, value: describe(found.value) };
    },
    create,
    fork,
    recreate,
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
      const resumed = act(
        "resume",
        ref,
        (container) => [container.state === "paused" ? ["unpause", container.id] : ["start", container.id]],
        (container) =>
          container.hostFolder === undefined || container.state === "paused" || deps.inContainer()
            ? OK
            : requireHome(container, { socket: container.socket, home: container.hostFolder }),
      );
      if (!resumed.ok) return resumed;
      return profileOf(resumed.value) === "base" ? OK : waitForSshd(resumed.value.id, resumed.value.handName);
    },
    destroy,
    brain,
    destroyBrain,
    destroyTarget,
  };
}
