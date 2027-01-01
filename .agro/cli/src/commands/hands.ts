import { randomBytes } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { HANDS_VERBS, NODE_VERBS, isOneOf } from "../command-table.js";
import {
  brainConsoleUrlPath,
  brainTokenPath,
  confirmDestroy,
  DEFAULT_CONSOLE_URL,
  formatTable,
  NODE_READY_TIMEOUT_MS,
  nodePollDelayMs,
  type ConsoleAuthority,
  type ConsoleConfig,
  type ConsoleIO,
  type ConsolePollDeps,
} from "../lib/console-api.js";
import {
  consoleSessionDeps,
  openConsoleSession,
  type ConsoleSession as SharedConsoleSession,
  type ConsoleSessionDeps,
} from "../lib/console-session.js";
import { nodeHome } from "../lib/node-user.js";
import { consoleCheckLines, parseCheck } from "../lib/hands/console-check.js";
import {
  createConsoleProvider,
  type ConsoleHandProvider,
  type ConsoleHandRequest,
  type DesktopState,
  type DesktopWait,
  type HandColdPause,
  type HandLifecycle,
  type IdleTimeoutSetting,
  type LocalSshKey,
} from "../lib/hands/console-provider.js";
import {
  createDockerProvider,
  DOCKER_SOCKET,
  dockerPreflight,
  isDockerHandProvider,
  HAND_LABEL,
  HAND_PREFIX,
  containerUser,
  handInstallSet,
  specMeaningNotice,
  type ContainerChange,
  type DockerDeps,
  type DockerHandProvider,
} from "../lib/hands/docker-provider.js";
import { createExedevProvider, exedevPreflight, HAND_TAG } from "../lib/hands/exedev-provider.js";
import {
  descriptionKey,
  prune,
  readDescriptions,
  setDescription,
  staleKey,
  type DescriptionStoreOptions,
  type Descriptions,
  type StaleName,
} from "../lib/hands/descriptions.js";
import {
  brainHarnessRoot,
  DOCKER_PROFILES,
  HAND_PROFILES,
  handName,
  type DockerProfile,
  type HandProfile,
  resolveHandProviderId,
  retiredHandsNotice,
  shellQuote,
  type Hand,
  type HandOutcome,
  type HandProvider,
} from "../lib/hands/provider.js";
import { harnessIds } from "../lib/harnesses/catalog.js";
import { DOCKERENV_FILE, MIFUNETU_CONTRACT_FILE, SANDBOX_MARKER_FILE } from "../lib/execution/detect.js";
import { messageOf, spawnRunner, type LifecycleRunner, type RunResult } from "../lib/execution/runner.js";
import * as prompt from "../lib/prompt.js";
import { AGRO_VERSION } from "../lib/version.js";
import { consoleBrainImageRoute, dockerBrainImageRoute, handFolderImageRoute } from "./self-upgrade.js";
import { isInNodesTree, isReadableFolder, nodesTreeRefusal, readHostPath, type HandProviderId } from "../lib/host-config.js";

export { normalizeHandRef } from "../lib/hands/console-provider.js";
export { resolveHandsConsoleConfig } from "../lib/console-api.js";
export { shellQuote } from "../lib/hands/provider.js";
export { brainHome } from "../lib/console-session.js";

export function consoleTokenMissing(home: string): string {
  return `no console token: ${brainTokenPath(home)} not found and no agro auth login credentials; run agro auth login`;
}

const CONSOLE_ONLY_CREATE_FLAGS = [
  "--spec",
  "--disposable",
  "--profile",
  "--docker",
  "--t3",
  "--code-server",
  "--desktop",
  "--ssh-key",
  "--json",
  "--count",
  "--idle-timeout",
] as const;
const APP_FLAGS = ["--docker", "--t3", "--code-server"] as const;
const RENAMED_PROFILES = new Map<string, HandProfile>([
  ["agro", "brain"],
  ["sandbox", "hand"],
]);
const DOCKER_ONLY_SIZE_FLAGS = ["--cpus", "--memory"] as const;

export const HAND_MISSING =
  "no <hand> given — an unquoted #<index> starts a shell comment; write the bare index (4) or quote '#4'";

export type HandsIO = ConsoleIO;

const RDP_PORT = 3389;
const DESKTOP_READY_TIMEOUT_MS = 120 * 1000;
const DESKTOP_POLL_INTERVAL_MS = 5000;
export const PREFLIGHT_TIMEOUT_MS = 5_000;
export const LIST_TIMEOUT_MS = 15_000;
const MAX_COUNT = 10;
const POSITIVE_INTEGER = /^[1-9]\d*$/;
const COUNT_RANGE_ERROR = `--count must be an integer from 1 to ${MAX_COUNT}`;
const IDLE_TIMEOUT_ERROR = "--idle-timeout must be a whole number of minutes, off, or default";

type AwaitDesktop = (id: string, wait: DesktopWait) => Promise<DesktopState>;

export interface HandsDeps extends ConsolePollDeps, ConsoleSessionDeps {
  userHome: () => string;
  confirm: (question: string) => Promise<boolean>;
  ask: (question: string) => Promise<string>;
  interactive: () => boolean;
  run: LifecycleRunner;
  exists: (path: string) => boolean;
  hostname: () => string;
  inContainer: () => boolean;
  desktopPollMs: number;
  desktopTimeoutMs: number;
  version: string;
  makeTempDir: () => string;
  removeTempDir: (path: string) => void;
  randomHex: () => string;
  readHostPath: DockerDeps["readHostPath"];
  isLink: DockerDeps["isLink"];
  makeFolder: DockerDeps["makeFolder"];
  isReadableFolder: (path: string) => boolean;
}

export interface ProjectSlug {
  owner: string;
  repo: string;
}

const SLUG_PART = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export function parseProjectSlug(value: string): ProjectSlug | undefined {
  const parts = value.split("/");
  if (parts.length !== 2 || !parts.every((part) => SLUG_PART.test(part))) return undefined;
  return { owner: parts[0], repo: parts[1] };
}

function handProjectPath(slug: ProjectSlug): string {
  return `projects/${slug.owner}/${slug.repo}`;
}

const SSH_URL = /^ssh:\/\/(?:[^@/]+@)?([^@:/[]+)(?::\d+)?\//;
const SCP_URL = /^(?:[^@/:]+@)?([^@/:[]+):(?!\/\/)/;

function remoteUrlHost(url: string): string | undefined {
  return (SSH_URL.exec(url) ?? SCP_URL.exec(url))?.[1];
}

const URL_USER = /^(?:ssh:\/\/)?([^@/:]+)@/;

function otherUser(url: string, sshDest: string): boolean {
  const found = URL_USER.exec(url)?.[1];
  const expected = URL_USER.exec(sshDest)?.[1];
  return found !== undefined && expected !== undefined && found !== expected;
}

function staleRemote(path: string, remote: string, url: string, sshDest: string, expected: string): string {
  return `remote ${remote} points at ${url}, not ${sshDest}; run: git -C ${path} remote set-url ${remote} ${expected}`;
}

function onlyUserDiffers(previous: string, url: string): boolean {
  return otherUser(previous, url) && previous.replace(URL_USER, "") === url.replace(URL_USER, "");
}

function sameHost(host: string, sshHost: string): boolean {
  const found = host.toLowerCase();
  const expected = sshHost.toLowerCase();
  return found === expected || found.startsWith(`${expected}.`);
}

export function sshOptions(hand: Hand): string[] {
  const port = hand.sshPort === undefined ? [] : ["-o", `Port=${hand.sshPort}`];
  return ["-o", "StrictHostKeyChecking=accept-new", "-o", `HostKeyAlias=${hand.hostKeyAlias}`, ...port];
}

function gitEnv(deps: HandsDeps, hand: Hand): NodeJS.ProcessEnv {
  return { ...deps.env, GIT_SSH_COMMAND: ["ssh", ...sshOptions(hand)].join(" ") };
}

function runSsh(deps: HandsDeps, provider: HandProvider, hand: Hand, sshDest: string, command: string): number {
  const remote = provider.remoteCommand(command);
  const result = deps.run("ssh", [...sshOptions(hand), "--", sshDest, remote], { stdio: "inherit" });
  return result.status ?? 255;
}

function defaultDeps(): HandsDeps {
  return {
    fetch: (input, init) => globalThis.fetch(input, init),
    ...consoleSessionDeps(),
    userHome: homedir,
    sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
    now: () => Date.now(),
    pollDelayMs: nodePollDelayMs,
    timeoutMs: NODE_READY_TIMEOUT_MS,
    confirm: (question) => prompt.confirm(question, false),
    ask: prompt.ask,
    interactive: () => process.stdin.isTTY === true,
    run: spawnRunner,
    exists: (path) => existsSync(path),
    hostname: () => hostname(),
    inContainer: () => existsSync(DOCKERENV_FILE) || existsSync(SANDBOX_MARKER_FILE),
    desktopPollMs: DESKTOP_POLL_INTERVAL_MS,
    desktopTimeoutMs: DESKTOP_READY_TIMEOUT_MS,
    version: AGRO_VERSION,
    makeTempDir: () => mkdtempSync(join(tmpdir(), "agro-docker-config-")),
    removeTempDir: (path) => rmSync(path, { recursive: true, force: true }),
    readHostPath,
    isLink: (path) => lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() === true,
    makeFolder: (path) => void mkdirSync(path, { recursive: true }),
    isReadableFolder,
    randomHex: () => randomBytes(3).toString("hex"),
  };
}

export function handsHelp(bin: string): string {
  return `${bin} node — Create and manage hands and console VMs from a brain or an operator host

Usage:
  ${bin} node list [--provider console|exedev|docker] [--all] [--json]
  ${bin} node create [--name <name>] [--spec <spec>] [--profile base|hand|brain] [--docker] [--t3] [--code-server] [--disposable] [--desktop] [--ssh-key <uuid>]... [--count <N>] [--idle-timeout <minutes|off|default>] [--json] [--project <owner>/<repo> | --clone <owner>/<repo>] [--desc "<text>"]
  ${bin} node create --provider docker [--name <name>] [--spec <spec>] [--profile base|hand|brain] [--cpus <n>] [--memory <size>] [--project <owner>/<repo> | --clone <owner>/<repo>] [--desc "<text>"] [--volume <volume|absolute path>] [--allow-host-home] [--harness <id>]
  ${bin} node fork <hand> [--spec <spec>] [--name <name>]
  ${bin} node fork <hand> --provider docker [--spec <spec>] [--cpus <n>] [--memory <size>] [--name <name>]
  ${bin} node recreate <hand> [--discard-container-changes] [--profile brain]
  ${bin} node update <hand> [--json]
  ${bin} node pause <hand>
  ${bin} node resume <hand>
  ${bin} node cold-pause <hand> [--status] [--json]
  ${bin} node destroy <name> [--yes] [--keep-volume]
  ${bin} node describe <hand> "<text>"
  ${bin} node exec <hand> [--project <owner>/<repo>] -- <command...>
  ${bin} node fetch <hand> --project <owner>/<repo>
  ${bin} node check [--ssh-key <uuid>]...
  ${bin} node lifecycle <hand> [--idle-timeout <minutes|off|default>] [--json]
  ${bin} node shell [name]

Providers:
  \`hands.provider\` in the host config \${AGRO_HOME:-~/.agro}/config.json
  selects the provider: \`console\` (the default), \`exedev\`, or \`docker\`.
  Run \`${bin} config set hands.provider exedev\` to select exe.dev hands.
  \`--provider console|exedev|docker\` selects the provider for one call and
  overrides \`hands.provider\`. Put it before or after the verb.

Listing:
  \`list\` without \`--provider\` ignores \`hands.provider\`. It runs the
  preflight and the list of console, exedev, and docker, in that order.
  Each preflight stops after ${PREFLIGHT_TIMEOUT_MS / 1000} seconds and each list after
  ${LIST_TIMEOUT_MS / 1000} seconds. Console fails without a sign-in. A failed provider
  prints \`skipped <provider>: <reason>\` on stderr. \`list\` exits 0 when at
  least one provider answers, else 1. With \`--provider <p>\`, \`list\` shows
  only provider <p> and exits 2 when its preflight fails.
  \`list\` prints one table with NAME, PROVIDER, PROFILE, SIZE, and STATUS.
  A - marks a value that the provider does not supply or that agro cannot
  read. An exe.dev row has no PROFILE and no SIZE. SIZE is the spec name. For
  a docker hand whose container limits differ from the \`--spec\` table, SIZE
  is the limits, for example 2c/4g for 2 CPUs and 4 GiB.
  \`list --json\` prints the keys of each provider plus provider, profile,
  size, and desc. An absent value is null. desc is the description of the
  hand in \${AGRO_HOME:-~/.agro}/hands.json.
  \`list\` removes the descriptions of the hands that an answering provider
  no longer lists.

Descriptions:
  \`create --desc "<text>"\` stores <text> as the description of each created
  hand. \`describe <hand> "<text>"\` finds <hand> and stores <text> as its
  description. \`describe\` without \`--provider\` finds <hand> on any provider,
  like \`list\`. With \`--provider <p>\`, it finds <hand> with provider <p>
  only. Both verbs write \${AGRO_HOME:-~/.agro}/hands.json. \`describe\` exits
  1 and writes nothing when it does not find <hand> or when hands with the
  name exist on two or more providers. When the write fails, \`create\`
  still prints the created hands, and both verbs exit 1.

Updates:
  \`update <hand>\` finds <hand> like \`describe\` and runs
  \`agro update --version <brain version>\` on it over SSH. It prints
  \`<hand>: <old> -> <new>\`, or \`<hand>: already at <version>\`, and exits 0.
  When the hand needs a new image, it prints the NEEDS-IMAGE line and
  \`next: ${bin} node fetch <hand> --provider <provider> --project
  <owner>/<repo> for each project; destroy deletes the hand home, so push
  or fetch any other work first; copy the flags of the hand (spec, profile,
  desc, and app options) from ${bin} node list --json; then ${bin} node
  destroy <hand> --provider <provider>, then ${bin} node create --provider
  <provider> --name <hand> --project <owner>/<repo>; ${bin} node recreate
  keeps the image of the node\`, and exits 1. For a docker brain, next is
  \`on the host: ${bin} update --version <version>, then copy the flags of the
  brain (spec, cpus, memory, and desc) from ${bin} node list --json; then
  ${bin} node destroy <brain> --provider docker --keep-volume, then
  ${bin} node create --provider docker --name <brain> --profile brain
  --volume <volume>; ${bin} node recreate keeps the image of the node\`. For
  a console brain, next is \`<brain> is a console brain and keeps its image;
  a new image means moving the work off the brain and replacing the brain,
  with operator approval\`.
  With \`--operator\`, the fetch, the destroy, and the create of a console
  hand carry \`--operator\`. When the home of a docker node is a host
  folder, next names the folder in --volume and says that destroy keeps the
  home of a hand. For that hand, the create has no --project, and next adds
  \`then ${bin} node update <hand> --provider docker\`. When the update on the
  hand fails, it prints the hand error and exits 1; the hand keeps its old
  version. \`--json\` prints one JSON line with hand, from, to, status
  (updated, current, needs-image, or failed), error, and next.

Authority:
  Console hands run with brain authority or operator authority.
  \`--operator\` selects operator authority. Put it before or after the verb.
  \`--operator\` applies only to console hands.

  With \`--operator\`, the verbs read the token and the URL like
  \`${bin} auth\`: AGRO_CONSOLE_TOKEN, then the credentials that
  \`${bin} auth login\` writes. The URL is AGRO_CONSOLE_URL with the env
  token, else the credentials URL, else ${DEFAULT_CONSOLE_URL}. The verbs
  ignore the brain token. Without a token, the verbs exit 2.

  Without \`--operator\`, AGRO_CONSOLE_TOKEN gives brain authority. Else the
  brain token ${brainTokenPath("~")} gives brain authority. With brain
  authority, the URL is AGRO_CONSOLE_URL, else
  ${brainConsoleUrlPath("~")}. Else the credentials that
  \`${bin} auth login\` writes give operator authority. The URL is the
  credentials URL, else ${DEFAULT_CONSOLE_URL}. Without a token, the verbs
  exit 2.

Console hands:
<hand> is an index (4), an alias, or a uuid.
Quote '#4' if you write the # sign: an unquoted #4 starts a shell comment.

\`create\` requests a hand with the profile \`hand\`, waits up to 15 minutes
for it to reach \`running\`, then prints its index, alias, and SSH host. When the free tier
does not offer the requested spec, \`create\` creates \`n4\` and says so.
\`destroy\` asks for confirmation unless --yes is given. \`destroy\` needs the
admin role in agro-console.

For a console node, \`--profile base|hand|brain\` sets the node profile. The
profile defaults to hand. A docker base has no sshd and no agro CLI. A
console base is a hand without the agro CLI; it keeps sshd and Docker.
\`shell\`, \`exec\`, \`fetch\`, \`create --project\`, and \`create --clone\` reach
a console base over SSH. \`update\` refuses a console base.
On both providers, \`--profile agro\` and \`--profile sandbox\` exit 1 and
name the new profile.
\`--docker\` turns on Docker. \`--t3\` turns on T3. \`--code-server\` turns on
code-server. Each app flag requires \`--profile brain\`. A brain token cannot
create \`--profile brain\`; use \`--operator\`. \`--ssh-key <uuid>\`
adds a console SSH key to the hand. Repeat it for more keys. Without
\`--ssh-key\` and with operator authority, \`create\` finds
~/.ssh/id_ed25519.pub in the console SSH keys, or registers it as
agro-cli@<host name>, and sends its id. When the file does not exist,
\`create\` exits 1 and creates no hand. With brain authority, \`create\`
sends only the \`--ssh-key\` ids.

\`--desktop\` adds the desktop tool to the hand. It applies to a hand and a
brain. A base refuses \`--desktop\` and \`--disposable\` before a request.
\`create\` sends the console role tools: agro, docker, and desktop for the
profile hand, and docker and desktop for the profile brain. With brain
authority, \`create\` always sends the hand tools, because the console
forces the profile hand for brain authority. \`--docker\` adds nothing to
\`--desktop\`. The desktop needs at least \`n4\`. With \`--spec n2\`, \`create\`
exits 1 before it sends a request. Without \`--spec\`, the console default
\`n4\` fits. The console refuses a smaller spec with HTTP 422
SPEC_TOO_SMALL_FOR_TOOL, and HTTP 503 DESKTOP_IMAGE_UNAVAILABLE when the
region has no desktop image. After \`running\`, \`create\` waits up to 120
seconds for rdpListening. If xrdp does not listen or the hand leaves
running, \`create\` prints a warning and exits 0. \`create\` then prints a
desktop line and the next steps, also when the project placement fails, and
exits with the placement status. The next steps: \`tailscale up\` and
\`sudo passwd <user>\` on the hand, where <user> is the login user of the hand,
then the .rdp file from the Connect card of the hand in the console. With \`--json\`,
the line adds desktop with rdpListening, tailnetName, and rdpAddress
(<tailnet name or address>:${RDP_PORT} when xrdp listens, else null).

\`--json\` prints one JSON line with id, index, alias, name, status, spec,
sshHost, and ssh. The ssh field is null unless the status is running.
When the console returns a hand id and the wait then fails,
\`create --json\` prints the line with the last status and exits 1.
\`--json\` excludes --project and --clone.

\`--count <N>\` requests N hands. N is an integer from 1 to 10. The default
is 1. Another value exits 1 with \`--count must be an integer from 1 to 10\`.
With N greater than 1, \`--count\` excludes --project and --clone, and
\`--name <name>\` gives the names <name>-1 to <name>-N. \`create\` sends one
request at a time. It sends the next request after the console returns the
node id of the previous hand. A refusal without a node id stops the later
requests. The waits run at the same time. Then \`create\` prints one line for
each hand with a node id, in request order:
\`hand <index> alias <alias> status <status> ssh <user@host or ->\`. With
\`--desktop\`, each line adds \`desktop <rdpAddress>\` or
\`desktop not listening\`, and the next steps follow once. With \`--json\`,
\`create\` prints one JSON line for each hand in request order. A hand whose
wait failed gets its last status. Each failure prints
\`hand <k> of <N>: <error>\` on stderr. \`create\` exits 0 only when all N
hands reach \`running\`, else 1. With N equal to 1, the output does not change.

\`create --disposable\` requests a disposable hand with no data volume.
--disposable applies only to console hands. Only a hand can be
disposable: the console refuses \`--profile brain --disposable\` with
HTTP 422 DISPOSABLE_PROFILE_UNSUPPORTED. On a disposable hand, \`pause\`,
\`resume\`, and \`fork\` exit 1 when the console returns
HTTP 409 NODE_DISPOSABLE. Delete the hand with \`${bin} node destroy <hand>\`.
The platform deletes a running disposable hand at the end of the
credit grace window after the low-balance email, or at the end of the
free-tier allowance.

\`fork\` copies a hand with its credentials. The fork takes the spec of the
source unless --spec is given. When the console names the fork, \`fork\`
waits for it like \`create\`. Otherwise, run \`${bin} node list\` to find it.

\`lifecycle\` prints the auto-pause setting of a console hand: the effective
idle timeout, the stored value, the range of the tier, and the last
auto-pause. \`--idle-timeout <minutes>\` sets the idle timeout. \`off\` turns
auto-pause off. \`default\` removes the stored value, so the console default
applies. The console checks the range for the tier and refuses a value
outside it. \`lifecycle\` needs operator authority.

\`lifecycle\` prints five lines: hand, tier, auto-pause, range, and last
auto-pause. With \`--json\`, it prints one JSON line with id, index, alias,
tier, autoPauseApplies, idleTimeoutMinutes, storedIdleTimeoutMinutes,
idleMinutes, and lastAutoPauseAt. \`create --idle-timeout\` sets the idle
timeout of the new hand with brain or operator authority. With \`default\`,
\`create\` sends no value. The \`create --json\` line does not change. A
value other than a whole number of minutes greater than 0, \`off\`, or
\`default\` exits 1 and sends no request. \`lifecycle\` and
\`--idle-timeout\` apply only to console hands.

\`cold-pause\` requests the move of a paused hand to cold storage before its
cold delay ends. It reads the pause id first, then sends the request for
that pause. \`--status\` sends only GET requests and prints four lines: hand,
move to cold, pause id, and requested at. The move starts at a later
console check and can wait with no time limit. A resume before the move
starts ends the request. With \`--json\`, \`cold-pause\` prints one JSON line
with id, index, alias, status, and requestedAt. With \`--status --json\`, the
keys are id, index, alias, moveToCold, pauseId, and requestedAt.
\`cold-pause\` needs operator authority and applies only to console hands.

\`check\` applies only to console hands. It sends only GET requests and
creates nothing. \`check\` prints one line for each check and exits 0 only
when no line starts with \`fail \`.

With brain authority, \`check\` reads /api/nodes for the console line. It
finds each \`--ssh-key\` id in the console SSH keys.

With operator authority, \`check\` finds each \`--ssh-key\` id in the console
SSH keys. Without \`--ssh-key\`, it finds ~/.ssh/id_ed25519.pub there. It
reads the free tier eligibility. It reads the org credit from
/api/billing/balance for the credit line. An account outside the free tier
gets a warn line. The credit line is ok or warn and never changes the exit
status.

exe.dev hands:
<hand> is an exe.dev VM name. A hand is a VM with the tag ${HAND_TAG}.
\`list\` shows only tagged VMs. Enroll an existing VM with
\`ssh exe.dev tag <vm> ${HAND_TAG}\`. The verbs run \`ssh exe.dev\` with the
brain SSH key and exit 2 when \`ssh exe.dev whoami\` fails.

\`create\` runs \`ssh exe.dev new --json --name <name> --tag ${HAND_TAG}\`,
waits up to 15 minutes for the VM to reach \`running\`, then prints its name
and SSH host. \`fork\` runs \`ssh exe.dev cp <hand> [<name>] --copy-tags\`.
\`pause\`, \`resume\`, and \`destroy\` run \`ssh exe.dev pause\`, \`resume\`,
and \`rm\`. \`destroy\` asks for confirmation unless --yes is given.
--spec and --profile apply only to console and docker hands.
--disposable, --docker, --t3, --code-server, --desktop,
--ssh-key, --count, and --json apply only to console hands.

Guards: \`fork\`, \`pause\`, \`resume\`, and \`destroy\` exit 1 without a
change when the VM lacks the ${HAND_TAG} tag. Each write verb exits 1 without a
change when <hand>, the fork name, or the create name names this brain. The
brain is the VM whose name or SSH host label equals the host name. Inside a
container, \`fork\`, \`pause\`, \`resume\`, and \`destroy\` exit 1 when the host
name matches no VM; run them from the brain host.

docker hands:
<hand> is a hand name. A new name has 2 to 40 characters.
A hand is the container <name> with the labels ${HAND_LABEL} and
agro.hand.name=<name> on the Docker host of the brain. The container name and
the host name equal the hand name. On the host, the default home of
\`create\` is the folder \${AGRO_HOME:-~/.agro}/nodes/<name>. \`create\`
makes the folder and exits 1 when it has content. In a brain container and
for \`fork\`, the home is a volume. The default home volume is
<name>_workspace. An older CLI named the container and the volume
${HAND_PREFIX}<name>. The verbs find that legacy container by <name>, and
\`recreate\` renames it to <name>. The volume keeps its name. \`list\` shows
only labeled containers. The verbs need no console token. They exit 2 when
\`docker version\` fails. Without --volume, \`create\` and \`fork\` exit 1 when
the volume <name>_workspace or ${HAND_PREFIX}<name> exists. \`create --volume\`
exits 1 when one of these volumes exists and --volume does not name it.

\`create\` runs the mifunetu image of this CLI version, installs agro in the
hand, and prints its name, status, spec, and SSH host. The brain public key
goes to /etc/ssh/agro_authorized_keys/<user> in the hand. The user is the
agro.node.user label of the image, or sandbox for an image without the
label. \`create\` writes the user to the agro.node.user label of the
container. \`--spec\` takes
n2 (1 CPU, 2 GiB), n4 (2 CPUs, 4 GiB), n8 (4 CPUs, 8 GiB), n16 (4 CPUs,
16 GiB), n32 (8 CPUs, 32 GiB), or n64 (8 CPUs, 64 GiB). The default is n4.
\`--cpus <n>\` sets the CPUs: a positive number up to the host CPU count,
with at most two decimals. \`--memory <size>\` sets the memory: <N>g or <N>m,
at least 512m. Each flag replaces the value of the spec. The label keeps the
spec name. Swap is off. \`create\` and \`fork\` exit 1 when the memory
caps of all hands would pass 75% of the host memory.
\`fork\` needs a stopped source; run \`${bin} node pause\`
first. It runs \`docker commit\` and copies the home volume or the host folder
of the source into the new volume <new>_workspace. The fork keeps the CPU
and memory limits of the source unless --spec, --cpus, or --memory is given.
\`pause\` runs \`docker stop\`.
\`resume\` runs \`docker start\`, or \`docker unpause\` for a paused container.
For a stopped node on the host, it exits 1 first when the host folder of the
home is missing.
\`destroy\` runs \`docker rm -f\` and asks for confirmation unless --yes is
given. It also removes the mounted home volume when the volume labels
${HAND_LABEL} and agro.hand.name=<name> name the hand and --volume did
not mount it. Without a container, \`destroy\` keeps the hand volume and
exits 1.
For a brain, \`destroy\` asks for the typed brain name instead, and
\`docker volume rm\` removes its home volume. No verb deletes a host folder.
Without a terminal, it exits 1 unless --yes is given.
--keep-volume keeps the home volume of a brain and applies to
no other node. --disposable, --docker, --t3, --code-server, --desktop, --ssh-key, --count, and --json apply only
to \`create\` for console hands. \`--profile\` applies to \`create\` for the
console and docker providers. \`list --json\` prints name, provider,
profile, size, status, spec, sshHost, sshPort, desc, and installSet. spec is
the spec label. installSet is the parsed
/home/<user>/.agro/install-set.json of a running hand, else null.

\`recreate\` replaces the container of a docker hand with a container from
the current \`docker run\` spec. The hand keeps its name, image, home,
spec, CPU and memory limits, network mode, and run state. First it runs \`docker diff\` on the old
container and lists each changed path outside /home/<user>, except the paths
that the start script, the --init mount point, and SSH login records write.
With such paths, \`recreate\` exits 1 and changes nothing.
\`--discard-container-changes\` lists the paths and then recreates the hand.
\`recreate\` exits 1 before it stops the node when the host folder of its home
is missing.
\`recreate\` exits 1 before it stops a legacy container when another container
has the name <name>, or when <name> has 1 character. Docker needs 2. The error
names the \`fork\` command that copies the hand to a longer name.
\`recreate\` adds -recreate-old to the name of the old container,
starts the new container, and waits for sshd. On success it removes the old
container. On failure it removes the new container and restores the old one.
After an interrupted recreate, \`recreate <name>\` renames that backup to its
original name. It never removes the hand volume. It refuses a paused hand.
\`recreate\` and \`--discard-container-changes\` apply only to docker hands.
The host recreates a hand of either mode, and the new container keeps the
mode of the old one. A brain in a container recreates only a hand of its
own mode.

\`recreate --profile brain\` graduates a hand to a brain: the new container
mounts the host Docker socket and keeps the name and the volume. The
recreate runs first; when it refuses, nothing changes and no socket mounts.
At each start, the container installs cc-safety-net in /usr/local and the
Claude Code managed settings in /etc/claude-code as root, then gives the
docker group the socket, then starts sshd. A later \`recreate\` of a brain
keeps the socket. The socket is host root: the guards reduce accidents only.
\`recreate\` accepts only --profile brain: a plain \`recreate\` keeps the
profile of the node.
\`${bin} workspace create\` and \`${bin} harness install\` add their versions
to the install set.

For a docker node, \`--profile\` sets the role. The profile defaults to hand.
A hand serves the dev environment: sshd and the pinned agro install. A base
runs build and test: it has no sshd and no agro, and \`${bin} node shell\` and
\`${bin} node exec\` reach it through docker exec from the host or a brain.
\`fetch\`, \`update\`, \`create --project\`, and \`create --clone\` refuse a base.
\`exec --project\` accepts a base. A brain holds
the host Docker socket.

\`create --profile brain\` creates a brain: on the host,
\`${bin} node create --provider docker --name <brain> --profile brain\` starts
mifunetu with the host Docker socket, the same start script as a graduated
brain, and the pinned agro install. Then create runs \`${bin} workspace create\`
and \`${bin} harness install <id>\` in the brain. \`--harness <id>\` selects the
harness; the default is \`claude\`. --harness applies only to docker brains.
After a graduation with \`recreate --profile brain\`, run \`${bin} node shell <brain>\`,
\`${bin} workspace create\`, and \`${bin} harness install <harness>\` in the brain.
\`--docker-socket\` is removed: use \`--profile brain\`.

\`create --volume <volume>\` mounts an existing home volume at /home/<user>
instead of a new hand volume. It refuses a volume that does not exist and a
volume that any container uses, running or stopped. When the home has no
~/.local/bin/agro, create runs the pinned agro install into it. Other home
files stay. To move an agro-sbx brain to mifunetu, run on the host:
\`${bin} node destroy <old> --keep-volume\`, then
\`${bin} node create --provider docker --name <old> --profile brain --volume <old>_workspace\`,
then \`${bin} node shell <old>\`. The container is <old>.
For a brain on an existing volume, for a brain that \`recreate\` renamed, and
for each \`recreate --profile brain\`, the command prints a \`next:\` line.
Run its \`agro update\` command in the brain, because an older agro in the
home volume rejects the new host name.
\`${bin} node destroy\` of a hand keeps a volume that --volume mounted, also
after a recreate and with matching volume labels. \`${bin} node destroy\` of a
brain removes its mounted home volume, <old>_workspace included, unless
--keep-volume is given.
\`create --volume <absolute path>\` mounts that host folder at /home/<user>.
The path names a folder on the Docker host and has only the characters
A-Z a-z 0-9 . _ / @ + -. \`create\` exits 1 for a missing folder, for a file,
for /, and for a folder that a container uses. It exits 1 for a whole host
home, for example /root or /home/<user>, unless --allow-host-home is given.
When the folder is empty, \`create\` gives it to the node user and copies the
home files of the image into it. When the folder has content, \`create\`
changes no file, and it exits 1 when the node user does not own the folder.
--volume and --allow-host-home apply only to docker hands.

Guards: no verb touches a container without the ${HAND_LABEL} label or the
brain container. A brain in a container reaches the hand at
<name>.agro-hands on the agro-hands network, or at ${HAND_PREFIX}<name> for a
legacy container. The provider connects the brain container to that network.
Another brain reaches the hand on a port of 127.0.0.1 and
needs a local Docker endpoint. \`exec\` and \`fetch\` refuse a hand that a brain in
the other mode created.
A brain container needs one of two host names: the first 12 characters of the
container id, or the container name, which \`create --profile brain\` and
\`recreate --profile brain\` set. The container name is <name>, or
${HAND_PREFIX}<name> for a legacy brain. For a container name, the provider checks
the container name, the configured host name, the labels ${HAND_LABEL} and
agro.hand.name, and the Docker socket mount. The verbs refuse each other host
name. Only a brain container whose host name is its container name can use the
default bridge network, or agro-hands as its only network, for example after
\`recreate --profile brain\` of a hand. Each other brain container needs a
user-defined network other than agro-hands that is not internal. The provider
refuses host, none, and a brain with only internal networks (egress mode) for
each host name.
Only the host creates, recreates to, or destroys a docker brain. Inside a
brain, where /etc/mifunetu-contract and the Docker socket exist,
\`create --profile brain\`, \`recreate --profile brain\`, \`recreate\` of a brain,
and \`destroy\` of a brain exit 1 before any change. Inside any other container,
\`recreate --profile brain\` exits 1 before any change too.

For a brain on the host, the remote hand-<name> has no port, and the port
changes after \`pause\` and \`resume\`. Use \`${bin} node fetch\` or
\`${bin} node exec\` for the remote. A plain \`git fetch hand-<name>\` does
not know the published port.

Projects:
A project lives at ~/projects/<owner>/<repo> on the hand and at
<harness-root>/projects/<owner>/<repo> on the brain. The harness root is
\`harnessRoot\` in ~/.agro/config.json, else ~/.agro/workspaces/harness.
\`create --project\` prepares the hand folder, adds the remote hand-<index>
(hand-<name> for exe.dev and docker hands) to the brain project, and pushes
the current branch. \`create --clone\` clones
https://github.com/<owner>/<repo>.git on the hand with the hand's own git
credential. \`exec\` runs the command over SSH,
in the project folder with --project, and exits with its status. \`fetch\`
runs \`git fetch hand-<index>\` in the brain project. For console hands, SSH
connects to <user>@<alias> over Tailscale. The user is loginUser from the
console, else sshUser, else sandbox. The alias is the tailnet name of the
hand. If the hand has no alias, SSH connects to <user>@<sshHost>, the console
SSH host. The brain must be in the same tailnet as the hand. The first
connection can ask for a one-time Tailscale SSH check in a browser. SSH waits
until the check completes. For exe.dev hands, SSH connects to <vm>.exe.xyz in a login shell.
For docker hands, it connects to <user>@<name>.agro-hands, to
<user>@${HAND_PREFIX}<name> for a legacy container, or to <user>@127.0.0.1 on the
published port in a login shell. The user is the agro.node.user label
of the container, or sandbox for an older node without the label. SSH uses the
default brain key. The brain pins a console hand host key under
<uuid>.tailscale over Tailscale and under <uuid> at the console SSH host. It
pins an exe.dev hand host key by its VM name and a docker hand host key by
its container id. \`fetch\` refuses a remote that points at another host or
another user and prints the \`git remote set-url\` command that fixes it.
`;
}

function failed(io: HandsIO, prefix: string, error: string): number {
  io.stderr(`${prefix}: ${error}\n`);
  return 1;
}

function statusReporter(io: HandsIO, prefix: string): (hand: Hand) => void {
  return (hand) => io.stderr(`${prefix}: hand ${hand.id} ${hand.status}\n`);
}

function printRunning(io: HandsIO, hand: Hand, providerId: HandProviderId): void {
  if (providerId === "docker") {
    io.stdout(
      `name: ${hand.name ?? hand.label}\nstatus: ${hand.status}\nsize: ${hand.size ?? hand.spec ?? "-"}\nssh host: ${hand.sshHost ?? "-"}\n` +
        (hand.sshPort === undefined ? "" : `ssh port: ${hand.sshPort}\n`),
    );
    return;
  }
  if (providerId === "exedev") {
    io.stdout(`name: ${hand.id}\nssh host: ${hand.sshHost ?? "-"}\n`);
    return;
  }
  io.stdout(
    `index: ${hand.index ?? "-"}\nalias: ${hand.alias ?? "-"}\nssh host: ${hand.sshHost ?? "-"}\n` +
      (hand.sshPort === undefined ? "" : `ssh port: ${hand.sshPort}\n`),
  );
}

function oneHand(tokens: string[], allowed: string[]): { ok: true; ref: string } | { ok: false; error: string } {
  const flag = tokens.find((token) => token.startsWith("-") && !allowed.includes(token));
  if (flag !== undefined) return { ok: false, error: `unknown flag "${flag}"` };
  const refs = tokens.filter((token) => !token.startsWith("-"));
  if (refs.length === 0) return { ok: false, error: HAND_MISSING };
  if (refs.length !== 1) return { ok: false, error: "takes exactly one hand" };
  return { ok: true, ref: refs[0] };
}

export interface HandSource {
  provider: HandProviderId;
  preflight(timeoutMs: number): Promise<HandOutcome<void>>;
  list(timeoutMs: number): Promise<HandOutcome<Hand[]>>;
}

export interface ListedHand {
  provider: HandProviderId;
  hand: Hand;
}

export interface ProviderFailure {
  provider: HandProviderId;
  reason: string;
}

export interface HandFanOut {
  rows: ListedHand[];
  failures: ProviderFailure[];
  answered: HandProviderId[];
}

export interface FanOutRequest {
  sources: HandSource[];
  stderr: (line: string) => void;
  preflightMs?: number;
  listMs?: number;
}

function withinLimit<T>(step: string, ms: number, work: () => Promise<HandOutcome<T>>): Promise<HandOutcome<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<HandOutcome<T>>((resolve) => {
    timer = setTimeout(() => resolve({ ok: false, error: `${step} timed out after ${ms} ms` }), ms);
  });
  const settled = Promise.resolve()
    .then(work)
    .catch((error: unknown): HandOutcome<T> => ({ ok: false, error: messageOf(error) }));
  return Promise.race([settled, expired]).finally(() => clearTimeout(timer));
}

export function handsNamed(fanOut: HandFanOut, name: string): ListedHand[] {
  return fanOut.rows.filter((row) => handName(row.hand) === name);
}

export function providersOf(rows: ListedHand[]): string {
  return [...new Set(rows.map((row) => row.provider))].join(", ");
}

export async function listAllHands(request: FanOutRequest): Promise<HandFanOut> {
  const preflightMs = request.preflightMs ?? PREFLIGHT_TIMEOUT_MS;
  const listMs = request.listMs ?? LIST_TIMEOUT_MS;
  const fanOut: HandFanOut = { rows: [], failures: [], answered: [] };
  for (const source of request.sources) {
    const ready = await withinLimit("preflight", preflightMs, () => source.preflight(preflightMs));
    const listed = ready.ok ? await withinLimit("list", listMs, () => source.list(listMs)) : ready;
    if (!listed.ok) {
      fanOut.failures.push({ provider: source.provider, reason: listed.error });
      request.stderr(`skipped ${source.provider}: ${listed.error}\n`);
      continue;
    }
    fanOut.answered.push(source.provider);
    fanOut.rows.push(...listed.value.map((hand) => ({ provider: source.provider, hand })));
  }
  return fanOut;
}

function boundedRun(run: LifecycleRunner, ms: number): LifecycleRunner {
  const deadline = Date.now() + ms;
  return (cmd, args, opts) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return { status: null, error: { code: "ETIMEDOUT", message: `${cmd} not started: ${ms} ms limit passed` } };
    return run(cmd, args, { ...opts, timeoutMs: Math.min(opts.timeoutMs ?? remaining, remaining) });
  };
}

type CommandProviderId = Exclude<HandProviderId, "console">;

function commandPreflight(provider: CommandProviderId, run: LifecycleRunner): HandOutcome<void> {
  return provider === "docker" ? dockerPreflight(run) : exedevPreflight(run);
}

function commandProvider(provider: CommandProviderId, deps: HandsDeps): HandProvider {
  return provider === "docker" ? createDockerProvider(dockerDeps(deps)) : createExedevProvider(deps);
}

function commandSource(deps: HandsDeps, provider: CommandProviderId): HandSource {
  return {
    provider,
    preflight: async (ms) => commandPreflight(provider, boundedRun(deps.run, ms)),
    list: (ms) => commandProvider(provider, { ...deps, run: boundedRun(deps.run, ms) }).list(),
  };
}

function consoleSource(io: HandsIO, deps: HandsDeps, operator: boolean, prefix: string): HandSource {
  let listMs = LIST_TIMEOUT_MS;
  let session: ConsoleSession | undefined;
  const timed: HandsDeps = {
    ...deps,
    fetch: (input, init) => deps.fetch(input, { ...init, signal: AbortSignal.timeout(listMs) }),
  };
  return {
    provider: "console",
    preflight: async () => {
      session = openConsole(io, timed, operator, prefix);
      return session.ok ? { ok: true, value: undefined } : { ok: false, error: session.error };
    },
    list: async (ms) => {
      if (session?.ok !== true) return { ok: false, error: "console is not open" };
      listMs = ms;
      const listed = await session.provider.list();
      return listed.ok ? listed : { ok: false, error: session.redact(listed.error) };
    },
  };
}

function handSources(io: HandsIO, deps: HandsDeps, operator: boolean, prefix: string): HandSource[] {
  return [consoleSource(io, deps, operator, prefix), commandSource(deps, "exedev"), commandSource(deps, "docker")];
}

export function allHandSources(io: HandsIO, overrides: Partial<HandsDeps> = {}, prefix = "agro", operator = false): HandSource[] {
  return handSources(io, { ...defaultDeps(), ...overrides }, operator, prefix);
}

interface ListFlags {
  json: boolean;
  all: boolean;
}

function listFlags(tokens: string[], io: HandsIO, prefix: string): ListFlags | undefined {
  const extra = tokens.find((token) => token !== "--json" && token !== "--all");
  if (extra === undefined) return { json: tokens.includes("--json"), all: tokens.includes("--all") };
  io.stderr(`${prefix}: ${extra.startsWith("-") ? "unknown flag" : "unexpected argument"} "${extra}"\n`);
  return undefined;
}

function providerRow(provider: HandProviderId, hand: Hand, run: LifecycleRunner): Record<string, unknown> {
  if (provider === "exedev") return { name: hand.id, status: hand.status, sshHost: hand.sshHost };
  if (provider === "docker") {
    const { status, spec, sshHost } = hand;
    return { name: handName(hand), status, spec, sshHost, sshPort: hand.sshPort ?? null, installSet: handInstallSet(run, hand) };
  }
  const { id, index, alias, name, profile, status, spec, sshHost } = hand;
  return {
    id,
    index: index === null ? null : Number(index),
    alias,
    name,
    profile,
    status,
    spec,
    sshHost,
    ...(hand.sshPort === undefined ? {} : { sshPort: hand.sshPort }),
  };
}

function rowSize({ provider, hand }: ListedHand): string | null {
  return (provider === "console" ? hand.spec : hand.size) ?? null;
}

function descriptionStore(deps: HandsDeps): DescriptionStoreOptions {
  return { env: deps.env, home: deps.userHome() };
}

function staleName(provider: HandProviderId, rows: ListedHand[]): StaleName {
  const hands = rows.filter((row) => row.provider === provider).map((row) => row.hand);
  if (provider !== "console") {
    const live = new Set(hands.map(handName));
    return (name) => !live.has(name);
  }
  const kept = new Set(hands.filter((hand) => hand.status !== "destroyed").map(handName));
  const destroyed = new Set(hands.filter((hand) => hand.status === "destroyed").map(handName));
  return (name) => destroyed.has(name) && !kept.has(name);
}

async function storedDescriptions(io: HandsIO, deps: HandsDeps, prefix: string, fanOut: HandFanOut): Promise<Descriptions> {
  const store = descriptionStore(deps);
  let descriptions: Descriptions;
  try {
    descriptions = readDescriptions(store);
  } catch (error) {
    io.stderr(`${prefix}: ${messageOf(error)}\n`);
    return {};
  }
  for (const provider of fanOut.answered) {
    const stale = staleName(provider, fanOut.rows);
    if (!Object.keys(descriptions).some(staleKey(provider, stale))) continue;
    try {
      await prune(provider, stale, store);
    } catch (error) {
      io.stderr(`${prefix}: ${messageOf(error)}\n`);
    }
  }
  return descriptions;
}

async function printHands(io: HandsIO, deps: HandsDeps, prefix: string, fanOut: HandFanOut, flags: ListFlags): Promise<void> {
  const descriptions = await storedDescriptions(io, deps, prefix, fanOut);
  const shown = flags.all ? fanOut.rows : fanOut.rows.filter((row) => row.hand.status !== "destroyed");
  if (flags.json) {
    const rows = shown.map((row) => ({
      ...providerRow(row.provider, row.hand, deps.run),
      provider: row.provider,
      profile: row.hand.profile,
      size: rowSize(row),
      desc: descriptions[descriptionKey(row.provider, handName(row.hand))] ?? null,
    }));
    io.stdout(`${JSON.stringify(rows)}\n`);
    return;
  }
  io.stdout(
    shown.length === 0
      ? "no hands\n"
      : formatTable(
          ["NAME", "PROVIDER", "PROFILE", "SIZE", "STATUS"],
          shown.map((row) => [handName(row.hand), row.provider, row.hand.profile ?? "-", rowSize(row) ?? "-", row.hand.status]),
        ),
  );
}

async function runList(
  tokens: string[],
  io: HandsIO,
  deps: HandsDeps,
  providerId: HandProviderId,
  provider: HandProvider,
  prefix: string,
) {
  const flags = listFlags(tokens, io, prefix);
  if (flags === undefined) return 1;
  const listed = await provider.list();
  if (!listed.ok) return failed(io, prefix, listed.error);
  const rows = listed.value.map((hand) => ({ provider: providerId, hand }));
  await printHands(io, deps, prefix, { rows, failures: [], answered: [providerId] }, flags);
  return 0;
}

async function runListAll(tokens: string[], io: HandsIO, deps: HandsDeps, operator: boolean, prefix: string) {
  const flags = listFlags(tokens, io, prefix);
  if (flags === undefined) return 1;
  const fanOut = await listAllHands({ sources: handSources(io, deps, operator, prefix), stderr: io.stderr });
  if (fanOut.answered.length === 0) return 1;
  await printHands(io, deps, prefix, fanOut, flags);
  return 0;
}

interface CreateArgs {
  name?: string;
  spec?: string;
  cpus?: string;
  memory?: string;
  project?: ProjectSlug;
  clone?: ProjectSlug;
  disposable?: boolean;
  desktop: boolean;
  profile?: HandProfile;
  dockerProfile?: DockerProfile;
  apps: Set<(typeof APP_FLAGS)[number]>;
  sshKeyIds: string[];
  json: boolean;
  count: number;
  idleTimeoutMinutes?: number;
  desc?: string;
  dockerSocket: boolean;
  volume?: string;
  allowHostHome: boolean;
  harness?: string;
}

const ALLOW_HOST_HOME_FLAG = "--allow-host-home";
const DEFAULT_BRAIN_HARNESS = "claude";

const VALUE_FLAGS = [
  "--volume",
  "--harness",
  "--name",
  "--spec",
  "--cpus",
  "--memory",
  "--project",
  "--clone",
  "--profile",
  "--ssh-key",
  "--count",
  "--idle-timeout",
  "--desc",
] as const;

function parseIdleTimeout(value: string | undefined): IdleTimeoutSetting | undefined {
  if (value === "off") return 0;
  if (value === "default") return null;
  return value !== undefined && POSITIVE_INTEGER.test(value) ? Number(value) : undefined;
}

function parseCount(value: string | undefined): number | undefined {
  if (value === undefined || !POSITIVE_INTEGER.test(value)) return undefined;
  const count = Number(value);
  return count <= MAX_COUNT ? count : undefined;
}

function parseCreate(
  tokens: string[],
  providerId: HandProviderId,
): { ok: true; args: CreateArgs } | { ok: false; error: string } {
  const args: CreateArgs = { apps: new Set(), sshKeyIds: [], json: false, desktop: false, count: 1, dockerSocket: false, allowHostHome: false };
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token === "--disposable") {
      args.disposable = true;
      continue;
    }
    if (token === "--json") {
      args.json = true;
      continue;
    }
    if (token === ALLOW_HOST_HOME_FLAG) {
      args.allowHostHome = true;
      continue;
    }
    if (token === "--desktop") {
      args.desktop = true;
      continue;
    }
    if (isOneOf(APP_FLAGS, token)) {
      args.apps.add(token);
      continue;
    }
    const [flag, inline] = token.startsWith("--") && token.includes("=")
      ? [token.slice(0, token.indexOf("=")), token.slice(token.indexOf("=") + 1)]
      : [token, undefined];
    if (!isOneOf(VALUE_FLAGS, flag)) {
      return { ok: false, error: token.startsWith("-") ? `unknown flag "${token}"` : `unexpected argument "${token}"` };
    }
    const value = inline ?? tokens[++i];
    if (flag === "--count") {
      const count = parseCount(value);
      if (count === undefined) return { ok: false, error: COUNT_RANGE_ERROR };
      args.count = count;
      continue;
    }
    if (flag === "--idle-timeout") {
      const idle = parseIdleTimeout(value);
      if (idle === undefined) return { ok: false, error: IDLE_TIMEOUT_ERROR };
      args.idleTimeoutMinutes = idle ?? undefined;
      continue;
    }
    if (value === undefined || value === "") return { ok: false, error: `${flag} requires a value` };
    if (flag === "--name") args.name = value;
    else if (flag === "--volume") args.volume = value;
    else if (flag === "--harness") args.harness = value;
    else if (flag === "--desc") args.desc = value;
    else if (flag === "--spec") args.spec = value;
    else if (flag === "--cpus") args.cpus = value;
    else if (flag === "--memory") args.memory = value;
    else if (flag === "--ssh-key") args.sshKeyIds.push(value);
    else if (flag === "--profile" && RENAMED_PROFILES.has(value)) {
      return { ok: false, error: `--profile ${value} is now --profile ${RENAMED_PROFILES.get(value)}` };
    } else if (flag === "--profile" && providerId === "docker") {
      if (!isOneOf(DOCKER_PROFILES, value)) return { ok: false, error: "--profile must be base, hand, or brain" };
      args.dockerProfile = value;
    } else if (flag === "--profile") {
      if (!isOneOf(HAND_PROFILES, value)) return { ok: false, error: "--profile must be base, hand, or brain" };
      args.profile = value;
    } else {
      const slug = parseProjectSlug(value);
      if (slug === undefined) return { ok: false, error: `${flag} must be <owner>/<repo>` };
      args[flag === "--project" ? "project" : "clone"] = slug;
    }
  }
  if (args.project !== undefined && args.clone !== undefined) {
    return { ok: false, error: "--project and --clone exclude each other" };
  }
  if (args.json && (args.project !== undefined || args.clone !== undefined)) {
    return { ok: false, error: "--json excludes --project and --clone" };
  }
  if (args.count > 1 && (args.project !== undefined || args.clone !== undefined)) {
    return { ok: false, error: "--count excludes --project and --clone" };
  }
  const appFlag = APP_FLAGS.find((flag) => args.profile !== "brain" && args.apps.has(flag));
  if (appFlag !== undefined) return { ok: false, error: `${appFlag} requires --profile brain` };
  if (args.profile === "base" && (args.desktop || args.disposable === true)) {
    const flag = args.desktop ? "--desktop" : "--disposable";
    return { ok: false, error: `${flag} excludes --profile base; use --profile hand` };
  }
  if (providerId !== "docker") return { ok: true, args };
  if (args.dockerProfile === "base" && (args.project !== undefined || args.clone !== undefined)) {
    const flag = args.project !== undefined ? "--project" : "--clone";
    return { ok: false, error: `${flag} needs sshd and agro, and a base has no sshd and no agro CLI; use --profile hand` };
  }
  args.dockerProfile ??= "hand";
  args.dockerSocket = args.dockerProfile === "brain";
  if (args.harness !== undefined && args.dockerProfile !== "brain") {
    return { ok: false, error: "--harness applies only to --profile brain" };
  }
  if (args.harness !== undefined && !harnessIds().includes(args.harness)) {
    return { ok: false, error: `unknown harness "${args.harness}"; valid ids: ${harnessIds().join(", ")}` };
  }
  if (args.dockerProfile === "brain") args.harness ??= DEFAULT_BRAIN_HARNESS;
  return { ok: true, args };
}

function rdpAddress(state: DesktopState): string | null {
  const host = state.tailnetName ?? state.tailnetAddress;
  return !state.rdpListening || host === null ? null : `${host}:${RDP_PORT}`;
}

function desktopNextSteps(loginUser: string | undefined): string {
  return (
    "next: tailscale up\n" +
    `next: sudo passwd ${loginUser ?? '"$USER"'}\n` +
    "next: open the Connect card of the hand in the console and download the .rdp file\n"
  );
}

function sshCommand(hand: Hand): string | null {
  if (hand.sshDest === null) return null;
  return hand.sshPort === undefined ? `ssh ${hand.sshDest}` : `ssh -p ${hand.sshPort} ${hand.sshDest}`;
}

function printDesktop(io: HandsIO, hand: Hand, state: DesktopState): void {
  const address = rdpAddress(state);
  const ssh = sshCommand(hand);
  io.stdout(
    `desktop: ${state.rdpListening ? `xrdp listening${address === null ? "" : ` on ${address}`}` : "xrdp not listening"}\n` +
      (ssh === null ? "" : `next: ${ssh}\n`) +
      desktopNextSteps(hand.loginUser),
  );
}

function createdLine(hand: Hand, desktop?: DesktopState): string {
  return `${JSON.stringify({
    id: hand.id,
    index: hand.index === null ? null : Number(hand.index),
    alias: hand.alias,
    name: hand.name,
    status: hand.status,
    spec: hand.spec,
    sshHost: hand.sshHost,
    ssh: hand.status === "running" ? sshCommand(hand) : null,
    ...(desktop === undefined
      ? {}
      : { desktop: { rdpListening: desktop.rdpListening, tailnetName: desktop.tailnetName, rdpAddress: rdpAddress(desktop) } }),
  })}\n`;
}

function brainProjectPath(root: string, slug: ProjectSlug): string {
  return join(root, "projects", slug.owner, slug.repo);
}

function brainProject(deps: HandsDeps, slug: ProjectSlug): { ok: true; path: string } | { ok: false; error: string } {
  const home = deps.userHome();
  const root = brainHarnessRoot(deps.env, home);
  if (root === undefined) return { ok: false, error: nodesTreeRefusal("the harness root", deps.env, home) };
  const path = brainProjectPath(root, slug);
  if (isInNodesTree(path, deps.env, home)) return { ok: false, error: nodesTreeRefusal(path, deps.env, home) };
  return deps.exists(join(path, ".git"))
    ? { ok: true, path }
    : { ok: false, error: `brain project ${path} not found` };
}

function currentBranch(deps: HandsDeps, path: string): string | undefined {
  const result = deps.run("git", ["-C", path, "symbolic-ref", "--short", "-q", "HEAD"], { stdio: "capture" });
  const branch = result.stdout?.trim();
  return result.status === 0 && branch !== undefined && branch !== "" ? branch : undefined;
}

const DOCKER_REMOTE_MARK = "docker";

function remoteMarkKey(remote: string): string {
  return `remote.${remote}.agroHand`;
}

function pointRemote(
  deps: HandsDeps,
  path: string,
  remote: string,
  url: string,
  retarget: boolean,
): { action: "add" | "set-url" | "keep" | "stale"; result: RunResult; previous?: string } {
  const git = (args: string[]) => deps.run("git", ["-C", path, ...args], { stdio: "capture" });
  const added = git(["remote", "add", remote, url]);
  if (added.status === 0) return { action: "add", result: added };
  const current = git(["remote", "get-url", remote]);
  if (current.status !== 0) return { action: "add", result: added };
  const previous = current.stdout?.trim() ?? "";
  const mark = retarget ? git(["config", "--get", remoteMarkKey(remote)]) : undefined;
  if (mark?.status !== 0 || mark.stdout?.trim() !== DOCKER_REMOTE_MARK) {
    return onlyUserDiffers(previous, url) ? { action: "stale", result: added, previous } : { action: "add", result: added };
  }
  if (previous === url) return { action: "keep", result: current };
  return { action: "set-url", result: git(["remote", "set-url", remote, url]), previous };
}

function pushProject(
  io: HandsIO,
  deps: HandsDeps,
  provider: HandProvider,
  prefix: string,
  hand: Hand,
  sshDest: string,
  remote: string,
  slug: ProjectSlug,
  local: { path: string; branch: string },
  retarget: boolean,
  createdHint: string,
): number {
  const folder = handProjectPath(slug);
  const prepared = runSsh(
    deps,
    provider,
    hand,
    sshDest,
    `mkdir -p projects/${slug.owner} && git init -q -b ${shellQuote([local.branch])} ${folder} && git -C ${folder} config receive.denyCurrentBranch updateInstead`,
  );
  if (prepared !== 0) {
    io.stderr(`${prefix}: preparing ~/${folder} on hand ${hand.label} failed with status ${prepared}\n`);
    return prepared;
  }
  const url = `${sshDest}:${folder}`;
  const added = pointRemote(deps, local.path, remote, url, retarget);
  if (added.action === "stale") {
    return failed(io, prefix, `${staleRemote(local.path, remote, added.previous ?? "", sshDest, url)}; ${createdHint}`);
  }
  if (added.result.status !== 0) {
    io.stderr(
      `${prefix}: git remote ${added.action} ${remote} failed: ${added.result.stderr?.trim() || messageOf(added.result.error)}\n`,
    );
    return added.result.status ?? 1;
  }
  if (added.previous !== undefined) io.stderr(`${prefix}: remote ${remote} pointed ${added.previous} -> ${url}\n`);
  if (retarget) {
    const marked = deps.run("git", ["-C", local.path, "config", remoteMarkKey(remote), DOCKER_REMOTE_MARK], {
      stdio: "capture",
    });
    if (marked.status !== 0) {
      io.stderr(
        `${prefix}: git config ${remoteMarkKey(remote)} failed: ${marked.stderr?.trim() || messageOf(marked.error)}\n`,
      );
      return marked.status ?? 1;
    }
  }
  const pushed = deps.run("git", ["-C", local.path, "push", remote, local.branch], {
    stdio: "inherit",
    env: gitEnv(deps, hand),
  });
  if (pushed.status !== 0) {
    io.stderr(`${prefix}: git push ${remote} ${local.branch} failed with status ${pushed.status ?? "none"}\n`);
    return pushed.status ?? 1;
  }
  io.stdout(`remote: ${remote}\n`);
  return 0;
}

function brainUpdateStep(brain: Hand, version: string): string {
  const home = brain.hostFolder === undefined ? "home volume" : "home folder";
  return `next: run ${REMOTE_BIN} update --version ${version} in the brain ${handName(brain)}, because an older ${REMOTE_BIN} in its ${home} rejects the new host name\n`;
}

async function runCreate(
  args: CreateArgs,
  io: HandsIO,
  deps: HandsDeps,
  providerId: HandProviderId,
  provider: HandProvider,
  prefix: string,
  awaitDesktop: AwaitDesktop | undefined,
  bin: string,
) {
  const { name, spec, cpus, memory, project, clone, disposable, desktop, profile, dockerProfile, apps, sshKeyIds, json, count, idleTimeoutMinutes, desc, dockerSocket, volume, allowHostHome, harness } = args;
  let local: { path: string; branch: string } | undefined;
  if (project !== undefined) {
    const found = brainProject(deps, project);
    if (!found.ok) {
      io.stderr(`${prefix}: ${found.error}\n`);
      return 1;
    }
    const branch = currentBranch(deps, found.path);
    if (branch === undefined) {
      io.stderr(`${prefix}: brain project ${found.path} has no current branch\n`);
      return 1;
    }
    local = { path: found.path, branch };
  }
  const report = statusReporter(io, prefix);
  let last: Hand | undefined;
  const request = {
    name,
    spec,
    disposable,
    profile,
    docker: apps.has("--docker"),
    t3: apps.has("--t3"),
    codeServer: apps.has("--code-server"),
    desktop,
    sshKeyIds,
    ...(idleTimeoutMinutes === undefined ? {} : { idleTimeoutMinutes }),
    ...(dockerProfile === undefined ? {} : { dockerProfile }),
    ...(dockerSocket ? { dockerSocket } : {}),
    ...(volume === undefined ? {} : { volume }),
    ...(allowHostHome ? { allowHostHome } : {}),
    ...(harness === undefined ? {} : { harness }),
    ...(cpus === undefined ? {} : { cpus }),
    ...(memory === undefined ? {} : { memory }),
  };
  const describeCreated = (hands: Hand[]) =>
    desc === undefined ? Promise.resolve(0) : storeDescriptions(io, deps, prefix, providerId, hands, desc);
  if (count > 1) {
    const desktopWait = desktop ? awaitDesktop : undefined;
    return createMany(io, deps, provider, prefix, request, count, desktopWait, json, describeCreated);
  }
  const created = await provider.create(request, (hand) => {
    last = hand;
    report(hand);
  });
  if (!created.ok) {
    if (json && last !== undefined) io.stdout(createdLine(last));
    return failed(io, prefix, created.error);
  }
  const running = created.value;
  const folder = running.hostFolder;
  if (folder !== undefined && !dockerDeps(deps).inContainer() && !deps.isReadableFolder(folder)) {
    io.stderr(`${prefix}: note: you cannot read the home folder ${folder}: the node user owns the folder, and its mode gives you no access\n`);
  }
  const waitForDesktop = () =>
    desktop && awaitDesktop !== undefined ? waitDesktop(io, deps, prefix, running, awaitDesktop) : Promise.resolve(undefined);
  if (json) {
    io.stdout(createdLine(running, await waitForDesktop()));
    return describeCreated([running]);
  }
  printRunning(io, running, providerId);
  if (dockerSocket) io.stdout("docker socket: mounted\n");
  if (harness !== undefined) io.stdout(`harness: ${harness}\n`);
  if (running.hostFolder !== undefined) io.stdout(`home folder: ${running.hostFolder}\n`);
  else if (volume !== undefined) io.stdout(`home volume: ${volume}\n`);
  if (dockerSocket && volume !== undefined) io.stdout(brainUpdateStep(running, deps.version));
  const described = await describeCreated([running]);
  const placed = placeProject(io, deps, provider, prefix, running, project ?? clone, local, providerId, bin);
  const desktopState = await waitForDesktop();
  if (desktopState !== undefined) printDesktop(io, running, desktopState);
  return placed !== 0 ? placed : described;
}

async function storeDescriptions(
  io: HandsIO,
  deps: HandsDeps,
  prefix: string,
  providerId: HandProviderId,
  hands: Hand[],
  text: string,
): Promise<number> {
  try {
    for (const hand of hands) await setDescription(providerId, handName(hand), text, descriptionStore(deps));
    return 0;
  } catch (error) {
    return failed(io, prefix, messageOf(error));
  }
}

interface CreatedHand {
  index: number;
  last: Hand | undefined;
  outcome: HandOutcome<Hand>;
  desktop: DesktopState | undefined;
}

function launchInSequence(
  io: HandsIO,
  deps: HandsDeps,
  provider: HandProvider,
  prefix: string,
  request: ConsoleHandRequest,
  count: number,
  awaitDesktop: AwaitDesktop | undefined,
): Promise<CreatedHand>[] {
  const report = statusReporter(io, prefix);
  const launched: Promise<CreatedHand>[] = [];
  const launch = (index: number): void => {
    let last: Hand | undefined;
    const named = request.name === undefined ? request : { ...request, name: `${request.name}-${index}` };
    const settle = async (): Promise<CreatedHand> => {
      const outcome = await provider.create(named, (hand) => {
        if (last === undefined && index < count) launch(index + 1);
        last = hand;
        report(hand);
      });
      if (outcome.ok) last = outcome.value;
      const desktop =
        outcome.ok && awaitDesktop !== undefined
          ? await waitDesktop(io, deps, prefix, outcome.value, awaitDesktop).catch((error: unknown) =>
              desktopUnknown(io, prefix, outcome.value, error),
            )
          : undefined;
      return { index, last, outcome, desktop };
    };
    launched[index - 1] = settle().catch((error: unknown) => ({
      index,
      last,
      outcome: { ok: false, error: messageOf(error) },
      desktop: undefined,
    }));
  };
  launch(1);
  return launched;
}

function desktopUnknown(io: HandsIO, prefix: string, hand: Hand, error: unknown): DesktopState {
  const apiError = messageOf(error);
  io.stderr(`${prefix}: warning: hand ${hand.id} desktop state unknown: ${apiError}\n`);
  return { status: null, rdpListening: false, tailnetName: null, tailnetAddress: null, apiError };
}

function handLine(created: CreatedHand, hand: Hand, desktop: boolean): string {
  const address = created.desktop === undefined ? null : rdpAddress(created.desktop);
  const desktopField = !desktop ? "" : ` desktop ${created.outcome.ok ? (address ?? "not listening") : "-"}`;
  return `hand ${hand.index ?? "-"} alias ${hand.alias ?? "-"} status ${hand.status} ssh ${hand.status === "running" ? (hand.sshDest ?? "-") : "-"}${desktopField}\n`;
}

export async function createMany(
  io: HandsIO,
  deps: HandsDeps,
  provider: HandProvider,
  prefix: string,
  request: ConsoleHandRequest,
  count: number,
  awaitDesktop: AwaitDesktop | undefined,
  json: boolean,
  describeCreated: (hands: Hand[]) => Promise<number> = async () => 0,
): Promise<number> {
  const launched = launchInSequence(io, deps, provider, prefix, request, count, awaitDesktop);
  const settled: CreatedHand[] = [];
  for (let i = 0; i < launched.length; i += 1) settled.push(await launched[i]);
  for (const created of settled) {
    const hand = created.outcome.ok ? created.outcome.value : created.last;
    if (hand === undefined) continue;
    io.stdout(json ? createdLine(hand, created.desktop) : handLine(created, hand, request.desktop === true));
  }
  const desktops = settled.filter((created) => created.desktop !== undefined);
  if (!json && desktops.length > 0) {
    const users = new Set(desktops.map((created) => (created.outcome.ok ? created.outcome.value : created.last)?.loginUser));
    io.stdout(desktopNextSteps(users.size === 1 ? [...users][0] : undefined));
  }
  for (const created of settled) {
    if (!created.outcome.ok) io.stderr(`${prefix}: hand ${created.index} of ${count}: ${created.outcome.error}\n`);
  }
  const firstSkipped = settled.length + 1;
  if (firstSkipped === count) io.stderr(`${prefix}: hand ${count} not requested\n`);
  else if (firstSkipped < count) io.stderr(`${prefix}: hands ${firstSkipped} to ${count} not requested\n`);
  const described = await describeCreated(settled.flatMap((created) => (created.outcome.ok ? [created.outcome.value] : [])));
  return settled.length === count && settled.every((created) => created.outcome.ok) && described === 0 ? 0 : 1;
}

async function waitDesktop(
  io: HandsIO,
  deps: HandsDeps,
  prefix: string,
  hand: Hand,
  awaitDesktop: AwaitDesktop,
): Promise<DesktopState> {
  const startedAt = deps.now();
  const state = await awaitDesktop(hand.id, { intervalMs: deps.desktopPollMs, timeoutMs: deps.desktopTimeoutMs });
  const waitedSeconds = Math.round((deps.now() - startedAt) / 1000);
  if (state.rdpListening) return state;
  io.stderr(
    state.apiError !== null
      ? `${prefix}: warning: hand ${hand.id} desktop state unknown: ${state.apiError}\n`
      : state.status !== null && state.status !== "running"
        ? `${prefix}: warning: hand ${hand.id} is ${state.status}; the desktop is not reachable\n`
        : `${prefix}: warning: hand ${hand.id} is running but xrdp is not listening after ${waitedSeconds} s; check with agro node exec ${hand.id} -- systemctl status xrdp\n`,
  );
  return state;
}

function placeProject(
  io: HandsIO,
  deps: HandsDeps,
  provider: HandProvider,
  prefix: string,
  hand: Hand,
  slug: ProjectSlug | undefined,
  local: { path: string; branch: string } | undefined,
  providerId: HandProviderId,
  bin: string,
): number {
  if (slug === undefined) return 0;
  const name = handName(hand);
  const createdHint = `the hand exists: delete it with ${bin} node destroy ${name} --provider ${providerId}`;
  const refusal = sshRefusal(hand, name);
  if (refusal !== undefined) return failed(io, prefix, `${refusal}; ${createdHint}`);
  const { sshDest, remoteName } = hand;
  if (sshDest === null || remoteName === null) {
    io.stderr(`${prefix}: hand ${hand.id} has no SSH host or index\n`);
    return 1;
  }
  io.stdout(`project: ~/${handProjectPath(slug)}\n`);
  if (local !== undefined) {
    return pushProject(io, deps, provider, prefix, hand, sshDest, remoteName, slug, local, providerId === "docker", createdHint);
  }
  const cloned = runSsh(
    deps,
    provider,
    hand,
    sshDest,
    `mkdir -p projects/${slug.owner} && git clone -q https://github.com/${slug.owner}/${slug.repo}.git ${handProjectPath(slug)}`,
  );
  if (cloned !== 0) io.stderr(`${prefix}: git clone on hand ${hand.label} failed with status ${cloned}\n`);
  return cloned;
}

async function resolveHand(
  provider: HandProvider,
  ref: string,
): Promise<{ ok: true; hand: Hand; sshDest: string } | { ok: false; error: string }> {
  const resolved = await provider.resolve(ref);
  if (!resolved.ok) return resolved;
  const target = handSsh(provider, resolved.value, ref);
  return target.ok ? { ok: true, hand: resolved.value, sshDest: target.sshDest } : target;
}

export function isBase(hand: Hand): boolean {
  return hand.profile === "base";
}

export function stoppedBase(hand: Hand, bin: string): string | undefined {
  if (hand.status === "running") return undefined;
  const name = handName(hand);
  return `base \`${name}\` on docker is ${hand.status}; start it with \`${bin} node resume ${name} --provider docker\``;
}

export function execOnBase(
  run: LifecycleRunner,
  hand: Hand,
  argv: string[],
  tty: boolean,
): { ok: true; status: number } | { ok: false; error: string } {
  const reachable = dockerPreflight(run);
  if (!reachable.ok) {
    return {
      ok: false,
      error: `hand ${handName(hand)} is a base; run shell and exec on a base from the host or a brain, where Docker is reachable: ${reachable.error}`,
    };
  }
  const labeled = containerUser(run, hand.id);
  if (!labeled.ok) return labeled;
  const user = labeled.value;
  const result = run("docker", ["exec", tty ? "-it" : "-i", "--user", user, "-w", nodeHome(user), hand.id, ...argv], {
    stdio: "inherit",
  });
  return { ok: true, status: result.status ?? 255 };
}

export function sshRefusal(hand: Hand, ref: string): string | undefined {
  return hand.sshError === undefined ? undefined : `hand ${ref}: ${hand.sshError}`;
}

function handSsh(
  provider: HandProvider,
  hand: Hand,
  ref = handName(hand),
): { ok: true; sshDest: string } | { ok: false; error: string } {
  const refusal = sshRefusal(hand, ref);
  if (refusal !== undefined) return { ok: false, error: refusal };
  if (isDockerHandProvider(provider) && isBase(hand)) return { ok: false, error: `hand ${ref} is a base; a base has no sshd and no agro CLI` };
  if (hand.sshDest === null) return { ok: false, error: `hand ${ref} has no SSH host (status ${hand.status})` };
  return { ok: true, sshDest: hand.sshDest };
}

function parseHandProject(
  tokens: string[],
): { ok: true; ref?: string; project?: ProjectSlug } | { ok: false; error: string } {
  let ref: string | undefined;
  let project: ProjectSlug | undefined;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token === "--project" || token.startsWith("--project=")) {
      const value = token === "--project" ? tokens[++i] : token.slice("--project=".length);
      const slug = value === undefined ? undefined : parseProjectSlug(value);
      if (slug === undefined) return { ok: false, error: "--project must be <owner>/<repo>" };
      project = slug;
    } else if (token.startsWith("-")) return { ok: false, error: `unknown flag "${token}"` };
    else if (ref === undefined) ref = token;
    else return { ok: false, error: `unexpected argument "${token}"` };
  }
  return { ok: true, ref, project };
}

async function runExec(tokens: string[], io: HandsIO, deps: HandsDeps, provider: HandProvider, prefix: string, bin: string) {
  const split = tokens.indexOf("--");
  const command = split === -1 ? [] : tokens.slice(split + 1);
  const parsed = parseHandProject(split === -1 ? tokens : tokens.slice(0, split));
  if (!parsed.ok) {
    io.stderr(`${prefix}: ${parsed.error}\n`);
    return 1;
  }
  if (parsed.ref === undefined) {
    io.stderr(`${prefix}: ${HAND_MISSING}\n`);
    return 1;
  }
  if (command.length === 0) {
    io.stderr(`${prefix}: usage: exec <hand> [--project <owner>/<repo>] -- <command...>\n`);
    return 1;
  }
  const found = await provider.resolve(parsed.ref);
  if (!found.ok) return failed(io, prefix, found.error);
  const quoted = shellQuote(command);
  if (isDockerHandProvider(provider) && isBase(found.value)) {
    const stopped = stoppedBase(found.value, bin);
    if (stopped !== undefined) return failed(io, prefix, stopped);
    const local = parsed.project === undefined ? quoted : `cd ~/${handProjectPath(parsed.project)} && ${quoted}`;
    const ran = execOnBase(deps.run, found.value, ["sh", "-lc", local], false);
    return ran.ok ? ran.status : failed(io, prefix, ran.error);
  }
  const target = handSsh(provider, found.value, parsed.ref);
  if (!target.ok) return failed(io, prefix, target.error);
  const remote = parsed.project === undefined ? quoted : `cd ${handProjectPath(parsed.project)} && ${quoted}`;
  return runSsh(deps, provider, found.value, target.sshDest, remote);
}

async function runFetch(tokens: string[], io: HandsIO, deps: HandsDeps, provider: HandProvider, prefix: string) {
  const parsed = parseHandProject(tokens);
  if (!parsed.ok) {
    io.stderr(`${prefix}: ${parsed.error}\n`);
    return 1;
  }
  if (parsed.ref === undefined) {
    io.stderr(`${prefix}: ${HAND_MISSING}\n`);
    return 1;
  }
  if (parsed.project === undefined) {
    io.stderr(`${prefix}: usage: fetch <hand> --project <owner>/<repo>\n`);
    return 1;
  }
  const found = brainProject(deps, parsed.project);
  if (!found.ok) {
    io.stderr(`${prefix}: ${found.error}\n`);
    return 1;
  }
  const resolved = await resolveHand(provider, parsed.ref);
  if (!resolved.ok) {
    io.stderr(`${prefix}: ${resolved.error}\n`);
    return 1;
  }
  const remote = resolved.hand.remoteName;
  if (remote === null) {
    io.stderr(`${prefix}: hand ${parsed.ref} has no index\n`);
    return 1;
  }
  const { sshHost, sshDest } = resolved.hand;
  if (sshHost !== null && sshDest !== null) {
    const current = deps.run("git", ["-C", found.path, "remote", "get-url", remote], { stdio: "capture" });
    const url = current.stdout?.trim() ?? "";
    const host = current.status === 0 ? remoteUrlHost(url) : undefined;
    if (host !== undefined && (!sameHost(host, sshHost) || otherUser(url, sshDest))) {
      return failed(io, prefix, staleRemote(found.path, remote, url, sshDest, `${sshDest}:${handProjectPath(parsed.project)}`));
    }
  }
  const fetched = deps.run("git", ["-C", found.path, "fetch", remote], {
    stdio: "inherit",
    env: gitEnv(deps, resolved.hand),
  });
  if (fetched.status !== 0) {
    io.stderr(`${prefix}: git fetch ${remote} failed with status ${fetched.status ?? "none"}\n`);
    return fetched.status ?? 1;
  }
  return 0;
}

const FORK_VALUE_FLAGS = { "--spec": "spec", "--name": "name", "--cpus": "cpus", "--memory": "memory" } as const;

type ForkValues = Partial<Record<(typeof FORK_VALUE_FLAGS)[keyof typeof FORK_VALUE_FLAGS], string>>;

interface ForkArgs extends ForkValues {
  ref: string;
}

function parseFork(tokens: string[]): { ok: true; args: ForkArgs } | { ok: false; error: string } {
  const refs: string[] = [];
  const values: ForkValues = {};
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!token.startsWith("-")) {
      refs.push(token);
      continue;
    }
    const [flag, inline] = token.startsWith("--") && token.includes("=")
      ? [token.slice(0, token.indexOf("=")), token.slice(token.indexOf("=") + 1)]
      : [token, undefined];
    if (!Object.hasOwn(FORK_VALUE_FLAGS, flag)) return { ok: false, error: `unknown flag "${token}"` };
    const value = inline ?? tokens[++i];
    if (value === undefined || value === "") return { ok: false, error: `${flag} requires a value` };
    values[FORK_VALUE_FLAGS[flag as keyof typeof FORK_VALUE_FLAGS]] = value;
  }
  if (refs.length === 0) return { ok: false, error: HAND_MISSING };
  if (refs.length !== 1) return { ok: false, error: "takes exactly one hand" };
  return { ok: true, args: { ref: refs[0], ...values } };
}

function printSpecMeaning(io: HandsIO, prefix: string, providerId: HandProviderId, spec: string | undefined): void {
  const notice = providerId === "docker" ? specMeaningNotice(spec) : undefined;
  if (notice !== undefined) io.stderr(`${prefix}: ${notice}\n`);
}

async function runFork(
  tokens: string[],
  io: HandsIO,
  providerId: HandProviderId,
  provider: HandProvider,
  prefix: string,
) {
  const parsed = parseFork(tokens);
  if (!parsed.ok) {
    io.stderr(`${prefix}: ${parsed.error}\n`);
    return 1;
  }
  const { ref, ...request } = parsed.args;
  printSpecMeaning(io, prefix, providerId, request.spec);
  const forked = await provider.fork(ref, request, statusReporter(io, prefix));
  if (!forked.ok) return failed(io, prefix, forked.error);
  const { hand, job } = forked.value;
  if (hand === undefined) {
    io.stdout(`fork of ${ref} requested${job === null ? "" : ` (job ${job})`}; run agro node list to find the fork\n`);
    return 0;
  }
  printRunning(io, hand, providerId);
  return 0;
}

const DISCARD_FLAG = "--discard-container-changes";
const DOCKER_SOCKET_FLAG = "--docker-socket";
const PROFILE_FLAG = "--profile";
const KEEP_VOLUME_FLAG = "--keep-volume";
const KEEP_VOLUME_REFUSAL = `${KEEP_VOLUME_FLAG} applies only to a docker brain`;

function insideBrain(deps: Pick<HandsDeps, "exists">): boolean {
  return deps.exists(MIFUNETU_CONTRACT_FILE) && deps.exists(DOCKER_SOCKET);
}

function hostOnlyBrainRefusal(action: string, command: string): string {
  return `refusing to ${action} inside a brain: only the host creates, recreates, or destroys a brain; run ${command} on the host`;
}

function brainOperationRefusal(
  verb: string,
  create: ReturnType<typeof parseCreate> | undefined,
  recreate: ReturnType<typeof parseRecreate> | undefined,
  prefix: string,
): string | undefined {
  if (verb === "create" && create?.ok === true && create.args.dockerProfile === "brain") {
    const { name } = create.args;
    return hostOnlyBrainRefusal(
      name === undefined ? "create a brain" : `create brain ${name}`,
      `${prefix} --provider docker --name ${name ?? "<name>"} --profile brain`,
    );
  }
  if (verb === "recreate" && recreate?.ok === true && recreate.args.toBrain) {
    const { ref } = recreate.args;
    return hostOnlyBrainRefusal(`recreate hand ${ref} to a brain`, `${prefix} ${ref} --provider docker --profile brain`);
  }
  return undefined;
}

interface RecreateArgs {
  ref: string;
  discard: boolean;
  toBrain: boolean;
}

function parseRecreate(tokens: string[]): { ok: true; args: RecreateArgs } | { ok: false; error: string } {
  const rest: string[] = [];
  let toBrain = false;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token !== PROFILE_FLAG && !token.startsWith(`${PROFILE_FLAG}=`)) {
      rest.push(token);
      continue;
    }
    const value = token === PROFILE_FLAG ? tokens[(i += 1)] : token.slice(PROFILE_FLAG.length + 1);
    if (value === undefined || value === "" || value.startsWith("-")) return { ok: false, error: `${PROFILE_FLAG} requires a value` };
    if (value !== "brain") {
      return {
        ok: false,
        error: `recreate accepts only ${PROFILE_FLAG} brain (got ${PROFILE_FLAG} ${value}); a plain recreate keeps the profile of the node`,
      };
    }
    toBrain = true;
  }
  const parsed = oneHand(rest, [DISCARD_FLAG]);
  if (!parsed.ok) return parsed;
  return { ok: true, args: { ref: parsed.ref, discard: rest.includes(DISCARD_FLAG), toBrain } };
}
const CHANGE_LIST_SUMMARY_MIN = 20;

function changeReport(prefix: string, ref: string, changes: ContainerChange[], home: string): string {
  const lines = [`${prefix}: hand ${ref} has ${changes.length} container changes outside ${home}`];
  if (changes.length > CHANGE_LIST_SUMMARY_MIN) {
    const groups = new Map<string, number>();
    for (const { path } of changes) {
      const group = path.split("/").slice(0, 3).join("/");
      groups.set(group, (groups.get(group) ?? 0) + 1);
    }
    lines.push("counts by path prefix:");
    for (const group of [...groups.keys()].sort()) lines.push(`  ${groups.get(group)} ${group}`);
    lines.push("paths:");
  }
  lines.push(...changes.map(({ kind, path }) => `  ${kind} ${path}`));
  return `${lines.join("\n")}\n`;
}

async function runRecreate(
  { ref, discard, toBrain }: RecreateArgs,
  io: HandsIO,
  provider: DockerHandProvider,
  prefix: string,
  inBrain: boolean,
  version: string,
): Promise<number> {
  if (inBrain) {
    const brain = await provider.brain(ref, "recreate");
    if (!brain.ok) return failed(io, prefix, brain.error);
    if (brain.value !== undefined) return failed(io, prefix, hostOnlyBrainRefusal(`recreate brain ${ref}`, `${prefix} ${ref} --provider docker`));
  }
  const result = await provider.recreate(ref, discard, toBrain);
  if (!result.ok) return failed(io, prefix, result.error);
  const outcome = result.value;
  if (outcome.kind === "refused") {
    io.stderr(changeReport(prefix, ref, outcome.changes, outcome.home));
    return failed(io, prefix, `refusing to recreate ${ref}: the new container would lose these changes; rerun with ${DISCARD_FLAG} to discard them`);
  }
  if (outcome.kind === "restored") {
    io.stdout(`restored hand ${ref} from an interrupted recreate\n`);
    return 0;
  }
  if (outcome.discarded.length > 0) {
    io.stderr(changeReport(prefix, ref, outcome.discarded, outcome.home));
    io.stderr(`${prefix}: discarded ${outcome.discarded.length} container changes of hand ${ref}\n`);
  }
  printRunning(io, outcome.hand, "docker");
  if (outcome.dockerSocket) io.stdout("docker socket: mounted\n");
  if (outcome.dockerSocket && (outcome.renamed || toBrain)) io.stdout(brainUpdateStep(outcome.hand, version));
  return 0;
}

const ACTION_PAST = { pause: "paused", resume: "resumed" } as const;

async function runAction(
  verb: keyof typeof ACTION_PAST,
  tokens: string[],
  io: HandsIO,
  provider: HandProvider,
  prefix: string,
) {
  const parsed = oneHand(tokens, []);
  if (!parsed.ok) {
    io.stderr(`${prefix}: ${parsed.error}\n`);
    return 1;
  }
  const result = await provider[verb](parsed.ref);
  if (!result.ok) return failed(io, prefix, result.error);
  io.stdout(`${ACTION_PAST[verb]} ${parsed.ref}\n`);
  return 0;
}

const DESCRIBE_USAGE = "describe takes <hand> and <text>";

function describeArgs(tokens: string[]): HandOutcome<{ ref: string; text: string }> {
  const flag = tokens.find((token) => token.startsWith("-"));
  if (flag !== undefined) return { ok: false, error: `unknown flag "${flag}"` };
  if (tokens.length === 0) return { ok: false, error: HAND_MISSING };
  const [ref, text] = tokens;
  if (tokens.length !== 2 || text === "") return { ok: false, error: DESCRIBE_USAGE };
  return { ok: true, value: { ref, text } };
}

async function describeHand(io: HandsIO, deps: HandsDeps, prefix: string, providerId: HandProviderId, hand: Hand, text: string) {
  const stored = await storeDescriptions(io, deps, prefix, providerId, [hand], text);
  if (stored === 0) io.stdout(`described ${handName(hand)}\n`);
  return stored;
}

async function runDescribe(
  tokens: string[],
  io: HandsIO,
  deps: HandsDeps,
  providerId: HandProviderId,
  provider: HandProvider,
  prefix: string,
) {
  const args = describeArgs(tokens);
  if (!args.ok) return failed(io, prefix, args.error);
  const resolved = await provider.resolve(args.value.ref);
  if (!resolved.ok) return failed(io, prefix, resolved.error);
  return describeHand(io, deps, prefix, providerId, resolved.value, args.value.text);
}

async function findOnAnyProvider(
  ref: string,
  io: HandsIO,
  deps: HandsDeps,
  operator: boolean,
  prefix: string,
): Promise<ListedHand | undefined> {
  const fanOut = await listAllHands({ sources: handSources(io, deps, operator, prefix), stderr: io.stderr });
  const matches = handsNamed(fanOut, ref);
  const providers = new Set(matches.map((row) => row.provider));
  if (providers.size > 1) {
    failed(io, prefix, `\`${ref}\` is ambiguous: hands with this name exist on ${providersOf(matches)}; use --provider <p>`);
    return undefined;
  }
  if (matches.length > 0) return matches[0];
  const hands = fanOut.rows.map((row) => handName(row.hand));
  const failures = fanOut.failures.map((failure) => failure.provider);
  io.stderr(
    `${prefix}: no hand named \`${ref}\`\n` +
      `  hands: ${hands.length > 0 ? hands.join(", ") : "(none)"}\n` +
      (failures.length > 0 ? `  not checked: ${failures.join(", ")} failed, so the hand list can be incomplete\n` : ""),
  );
  return undefined;
}

async function runDescribeAll(tokens: string[], io: HandsIO, deps: HandsDeps, operator: boolean, prefix: string) {
  const args = describeArgs(tokens);
  if (!args.ok) return failed(io, prefix, args.error);
  const { ref, text } = args.value;
  const found = await findOnAnyProvider(ref, io, deps, operator, prefix);
  return found === undefined ? 1 : describeHand(io, deps, prefix, found.provider, found.hand, text);
}

const REMOTE_BIN = "agro";
const REMOTE_PREFIX = `${REMOTE_BIN} update: `;
const UPGRADED_FROM = /upgraded from (\S+) to (\S+)$/m;
const UPGRADED_TO = /upgraded to (\S+)$/m;
const ALREADY_AT = /already at (\S+)$/m;
const NEEDS_IMAGE = /NEEDS-IMAGE: (.*); this node runs (\S+); nothing changed$/m;

type UpdateStatus = "updated" | "current" | "needs-image" | "failed";

interface UpdateReport {
  hand: string;
  from?: string;
  to: string;
  status: UpdateStatus;
  error?: string;
  next?: string;
}

function remoteError(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => (line.startsWith(REMOTE_PREFIX) ? line.slice(REMOTE_PREFIX.length) : line).trimEnd())
    .filter((line) => line !== "")
    .join("\n");
}

interface HandRoute {
  providerId: HandProviderId;
  operator: boolean;
}

function imageRoute(bin: string, hand: Hand, route: HandRoute, target: string): string {
  const name = handName(hand);
  const keepsImage = `${bin} node recreate keeps the image of the node`;
  if (hand.profile === "brain" && route.providerId === "console") return consoleBrainImageRoute(name);
  if (hand.profile === "brain" && route.providerId === "docker") {
    return `on the host: ${bin} update --version ${target}, then ${dockerBrainImageRoute(bin, name, hand.hostFolder)}; ${keepsImage}`;
  }
  if (hand.hostFolder !== undefined) return `${handFolderImageRoute(bin, name, hand.hostFolder)}; ${keepsImage}`;
  const flags = `--provider ${route.providerId}${route.operator ? " --operator" : ""}`;
  return (
    `${bin} node fetch ${name} ${flags} --project <owner>/<repo> for each project; destroy deletes the hand home, so push or fetch any other work first; ` +
    `copy the flags of the hand (spec, profile, desc, and app options) from ${bin} node list --json; ` +
    `then ${bin} node destroy ${name} ${flags}, then ${bin} node create ${flags} --name ${name} --project <owner>/<repo>; ${keepsImage}`
  );
}

function updateReport(
  hand: Hand,
  route: HandRoute,
  target: string,
  command: string,
  result: RunResult,
  bin: string,
): UpdateReport {
  const name = handName(hand);
  const stdout = result.stdout ?? "";
  const stderr = result.stderr ?? "";
  if (result.status === 0) {
    const upgraded = UPGRADED_FROM.exec(stdout);
    if (upgraded !== null) return { hand: name, from: upgraded[1], to: upgraded[2], status: "updated" };
    const current = ALREADY_AT.exec(stdout);
    if (current !== null) return { hand: name, from: current[1], to: current[1], status: "current" };
    return { hand: name, to: UPGRADED_TO.exec(stdout)?.[1] ?? target, status: "updated" };
  }
  const refused = NEEDS_IMAGE.exec(stderr);
  if (refused !== null) {
    return {
      hand: name,
      to: target,
      status: "needs-image",
      error: `NEEDS-IMAGE: ${refused[1]}; ${name} runs ${refused[2]}; nothing changed`,
      next: imageRoute(bin, hand, route, target),
    };
  }
  const error = remoteError(stderr) || remoteError(stdout) || `${command} exited ${result.status ?? result.error?.code ?? "without a status"}`;
  return { hand: name, to: target, status: "failed", error };
}

function updateLines(report: UpdateReport): { stdout: string } | { stderr: string } {
  const { hand, from, to, status, error, next } = report;
  if (status === "current") return { stdout: `${hand}: already at ${to}\n` };
  if (status === "updated") return { stdout: from === undefined ? `${hand}: updated to ${to}\n` : `${hand}: ${from} -> ${to}\n` };
  const lines = (error ?? "").split("\n").map((line) => `${hand}: ${line}\n`);
  if (next !== undefined) lines.push(`next: ${next}\n`);
  return { stderr: lines.join("") };
}

function updateHand(
  io: HandsIO,
  deps: HandsDeps,
  route: HandRoute,
  provider: HandProvider,
  hand: Hand,
  json: boolean,
  prefix: string,
  bin: string,
): number {
  if (!isDockerHandProvider(provider) && isBase(hand)) {
    return failed(io, prefix, `hand ${handName(hand)} is a base; a console base has no agro CLI`);
  }
  const target = handSsh(provider, hand);
  if (!target.ok) return failed(io, prefix, target.error);
  const command = `${REMOTE_BIN} update --version ${deps.version}`;
  const remote = provider.remoteCommand(shellQuote([REMOTE_BIN, "update", "--version", deps.version]));
  const result = deps.run("ssh", [...sshOptions(hand), "--", target.sshDest, remote], { stdio: "capture" });
  const report = updateReport(hand, route, deps.version, command, result, bin);
  if (json) io.stdout(`${JSON.stringify(report)}\n`);
  else {
    const lines = updateLines(report);
    if ("stdout" in lines) io.stdout(lines.stdout);
    else io.stderr(lines.stderr);
  }
  return report.status === "updated" || report.status === "current" ? 0 : 1;
}

async function runUpdate(
  tokens: string[],
  io: HandsIO,
  deps: HandsDeps,
  route: HandRoute,
  provider: HandProvider,
  prefix: string,
  bin: string,
) {
  const parsed = oneHand(tokens, ["--json"]);
  if (!parsed.ok) return failed(io, prefix, parsed.error);
  const resolved = await provider.resolve(parsed.ref);
  if (!resolved.ok) return failed(io, prefix, resolved.error);
  return updateHand(io, deps, route, provider, resolved.value, tokens.includes("--json"), prefix, bin);
}

async function runUpdateAll(tokens: string[], io: HandsIO, deps: HandsDeps, operator: boolean, prefix: string, bin: string) {
  const parsed = oneHand(tokens, ["--json"]);
  if (!parsed.ok) return failed(io, prefix, parsed.error);
  const found = await findOnAnyProvider(parsed.ref, io, deps, operator, prefix);
  if (found === undefined) return 1;
  const route = { providerId: found.provider, operator: operator && found.provider === "console" };
  if (found.provider !== "console") {
    return updateHand(io, deps, route, commandProvider(found.provider, deps), found.hand, tokens.includes("--json"), prefix, bin);
  }
  const session = openConsoleOrReport(io, deps, operator, prefix);
  if (!session.ok) return 2;
  return updateHand(session.io, deps, route, session.provider, found.hand, tokens.includes("--json"), prefix, bin);
}

async function runDestroy(tokens: string[], io: HandsIO, deps: HandsDeps, provider: HandProvider, prefix: string) {
  const parsed = oneHand(tokens, ["--yes", "-y", KEEP_VOLUME_FLAG]);
  if (!parsed.ok) {
    io.stderr(`${prefix}: ${parsed.error}\n`);
    return 1;
  }
  const { ref } = parsed;
  const yes = tokens.includes("--yes") || tokens.includes("-y");
  const keepVolume = tokens.includes(KEEP_VOLUME_FLAG);
  if (isDockerHandProvider(provider)) {
    const target = await provider.destroyTarget(ref);
    if (!target.ok) return failed(io, prefix, target.error);
    const brain = target.value;
    if (brain.kind === "self" || brain.kind === "brain") {
      if (brain.kind === "self" || deps.inContainer() || insideBrain(deps)) {
        const command = `${prefix} ${ref} --provider docker${keepVolume ? ` ${KEEP_VOLUME_FLAG}` : ""}`;
        return failed(io, prefix, hostOnlyBrainRefusal(`destroy brain ${ref}`, command));
      }
      const { destroyBrain } = await import("./lifecycle.js");
      const confirmation = { prefix, yes, keepVolume, interactive: deps.interactive(), ask: deps.ask };
      return destroyBrain(confirmation, io, provider, brain.node);
    }
  }
  if (keepVolume) return failed(io, prefix, KEEP_VOLUME_REFUSAL);
  if (!(await confirmDestroy(io, deps.confirm, { prefix, yes, question: `Destroy hand ${ref}?`, subject: `hand ${ref}` }))) {
    return 1;
  }
  const deleted = await provider.destroy(ref);
  if (!deleted.ok) return failed(io, prefix, deleted.error);
  io.stdout(`destroyed ${ref}\n`);
  return 0;
}

interface LifecycleArgs {
  ref: string;
  json: boolean;
  idleTimeout?: IdleTimeoutSetting;
}

function parseLifecycle(tokens: string[]): { ok: true; args: LifecycleArgs } | { ok: false; error: string } {
  const refs: string[] = [];
  let json = false;
  let idleTimeout: IdleTimeoutSetting | undefined;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token === "--json") json = true;
    else if (token === "--idle-timeout" || token.startsWith("--idle-timeout=")) {
      const idle = parseIdleTimeout(token === "--idle-timeout" ? tokens[++i] : token.slice("--idle-timeout=".length));
      if (idle === undefined) return { ok: false, error: IDLE_TIMEOUT_ERROR };
      idleTimeout = idle;
    } else if (token.startsWith("-")) return { ok: false, error: `unknown flag "${token}"` };
    else refs.push(token);
  }
  if (refs.length === 0) return { ok: false, error: HAND_MISSING };
  if (refs.length !== 1) return { ok: false, error: "takes exactly one hand" };
  return { ok: true, args: { ref: refs[0], json, idleTimeout } };
}

function autoPauseState(lifecycle: HandLifecycle): string {
  if (!lifecycle.autoPauseApplies) return "does not apply (disposable or monthly hand)";
  const minutes = lifecycle.idleTimeoutMinutes;
  if (minutes === null || minutes === 0) return "off";
  return `after ${minutes} min idle${lifecycle.storedIdleTimeoutMinutes === null ? " (console default)" : ""}`;
}

function handIdentityLine(hand: { index: number | null; alias: string | null }): string {
  return `hand: ${hand.index === null ? "-" : `#${hand.index}`} ${hand.alias ?? "-"}\n`;
}

function lifecycleLines(lifecycle: HandLifecycle): string {
  const { min, max, canDisable } = lifecycle.idleMinutes;
  return (
    handIdentityLine(lifecycle) +
    `tier: ${lifecycle.tier}\n` +
    `auto-pause: ${autoPauseState(lifecycle)}\n` +
    `range: ${min}-${max} min, ${canDisable ? "off allowed" : "off not allowed"}\n` +
    `last auto-pause: ${lifecycle.lastAutoPauseAt ?? "-"}\n`
  );
}

async function runLifecycle(args: LifecycleArgs, io: HandsIO, provider: ConsoleHandProvider, prefix: string): Promise<number> {
  const { ref, json, idleTimeout } = args;
  const result = idleTimeout === undefined ? await provider.lifecycle(ref) : await provider.setIdleTimeout(ref, idleTimeout);
  if (!result.ok) return failed(io, prefix, result.error);
  io.stdout(json ? `${JSON.stringify(result.value)}\n` : lifecycleLines(result.value));
  return 0;
}

function coldPauseLines(coldPause: HandColdPause): string {
  return (
    handIdentityLine(coldPause) +
    `move to cold: ${coldPause.moveToCold}\n` +
    `pause id: ${coldPause.pauseId ?? "-"}\n` +
    `requested at: ${coldPause.requestedAt ?? "-"}\n`
  );
}

async function runColdPause(
  ref: string,
  tokens: string[],
  io: HandsIO,
  provider: ConsoleHandProvider,
  prefix: string,
): Promise<number> {
  const json = tokens.includes("--json");
  if (tokens.includes("--status")) {
    const read = await provider.coldPause(ref);
    if (!read.ok) return failed(io, prefix, read.error);
    io.stdout(json ? `${JSON.stringify(read.value)}\n` : coldPauseLines(read.value));
    return 0;
  }
  const requested = await provider.requestColdPause(ref);
  if (!requested.ok) return failed(io, prefix, requested.error);
  io.stdout(
    json ? `${JSON.stringify(requested.value)}\n` : `requested cold storage for hand ${ref} at ${requested.value.requestedAt}\n`,
  );
  return 0;
}

async function runCheck(
  tokens: string[],
  io: HandsIO,
  deps: HandsDeps,
  config: ConsoleConfig,
  authority: ConsoleAuthority,
  keyPath: string,
  prefix: string,
): Promise<number> {
  const parsed = parseCheck(tokens);
  if (!parsed.ok) return failed(io, prefix, parsed.error);
  const lines = await consoleCheckLines(deps, config, authority, parsed.sshKeyIds, () => deps.readFile(keyPath));
  for (const line of lines) io.stdout(`${line}\n`);
  return lines.some((line) => line.startsWith("fail ")) ? 1 : 0;
}

function consoleOnlyFlag(
  providerId: Exclude<HandProviderId, "console">,
  verb: string,
  options: string[],
): string | undefined {
  const refused: readonly string[] =
    verb === "create"
      ? CONSOLE_ONLY_CREATE_FLAGS.filter((flag) => providerId === "exedev" || (flag !== "--spec" && flag !== "--profile"))
      : verb === "fork" && providerId === "exedev"
        ? ["--spec"]
        : [];
  return options
    .map((token) => (token.includes("=") ? token.slice(0, token.indexOf("=")) : token))
    .find((token) => refused.includes(token));
}

function dockerOnlyFlag(verb: string, options: string[]): string | undefined {
  if (verb !== "create" && verb !== "fork") return undefined;
  return options
    .map((token) => (token.includes("=") ? token.slice(0, token.indexOf("=")) : token))
    .find((token) => isOneOf(DOCKER_ONLY_SIZE_FLAGS, token));
}

const CONTAINERENV_FILE = "/run/.containerenv";

function dockerDeps(deps: HandsDeps): DockerDeps {
  const keyPath = join(deps.userHome(), ".ssh", "id_ed25519.pub");
  return {
    run: deps.run,
    env: deps.env,
    hostname: deps.hostname,
    home: deps.userHome,
    inContainer: () => deps.exists(DOCKERENV_FILE) || deps.exists(CONTAINERENV_FILE),
    version: deps.version,
    publicKey: () => (deps.exists(keyPath) ? deps.readFile(keyPath) : undefined),
    makeTempDir: deps.makeTempDir,
    removeTempDir: deps.removeTempDir,
    randomHex: deps.randomHex,
    readHostPath: deps.readHostPath,
    isLink: deps.isLink,
    makeFolder: deps.makeFolder,
  };
}

export function dockerHandProvider(overrides: Partial<HandsDeps> = {}): DockerHandProvider {
  return createDockerProvider(dockerDeps({ ...defaultDeps(), ...overrides }));
}

type GlobalFlags =
  | { ok: true; provider: string | undefined; operator: boolean; args: string[] }
  | { ok: false; error: string };

export function takeGlobalFlags(args: string[]): GlobalFlags {
  const end = args.includes("--") ? args.indexOf("--") : args.length;
  const kept: string[] = [];
  let provider: string | undefined;
  let operator = false;
  for (let i = 0; i < end; i++) {
    const token = args[i];
    if (isOneOf(VALUE_FLAGS, token)) {
      kept.push(token);
      if (i + 1 < end) kept.push(args[++i]);
    } else if (token === "--operator") {
      operator = true;
    } else if (token === "--provider") {
      provider = args[++i];
      if (provider === undefined || i >= end) return { ok: false, error: "--provider requires a value" };
    } else if (token.startsWith("--provider=")) {
      provider = token.slice("--provider=".length);
    } else {
      kept.push(token);
    }
  }
  return { ok: true, provider, operator, args: [...kept, ...args.slice(end)] };
}

type ConsoleSession =
  | { ok: false; error: string }
  | (Extract<SharedConsoleSession, { ok: true }> & {
      keyPath: string;
      provider: ConsoleHandProvider;
    });

function openConsole(io: HandsIO, deps: HandsDeps, operator: boolean, prefix: string): ConsoleSession {
  const session = openConsoleSession(io, deps, operator);
  if (!session.ok) return session;
  const { io: hidden, config, authority } = session;
  const keyPath = join(deps.userHome(), ".ssh", "id_ed25519.pub");
  const localKey: LocalSshKey | undefined =
    authority === "operator"
      ? { read: () => deps.readFile(keyPath), name: `agro-cli@${deps.hostname()}` }
      : undefined;
  const provider = createConsoleProvider(deps, config, authority, (notice) => hidden.stderr(`${prefix}: ${notice}\n`), localKey);
  return { ...session, keyPath, provider };
}

function openConsoleOrReport(io: HandsIO, deps: HandsDeps, operator: boolean, prefix: string): ConsoleSession {
  const session = openConsole(io, deps, operator, prefix);
  if (!session.ok) io.stderr(`${session.error}\n`);
  return session;
}

function dockerSocketRefusal(bin: string, verb: string, options: string[]): string {
  if (verb === "recreate") {
    const ref = options.find((token) => !token.startsWith("-")) ?? "<hand>";
    return `${DOCKER_SOCKET_FLAG}: removed. Graduate the hand with \`${bin} node recreate ${ref} ${PROFILE_FLAG} brain\``;
  }
  return `${DOCKER_SOCKET_FLAG}: removed. Use ${PROFILE_FLAG} brain`;
}

export async function runHands(
  args: string[],
  io: HandsIO,
  overrides: Partial<HandsDeps> = {},
  bin = "agro",
): Promise<number> {
  const flag = takeGlobalFlags(args);
  if (!flag.ok) {
    io.stderr(`${bin} node: ${flag.error}\n`);
    return 1;
  }
  const [verb, ...rest] = flag.args;
  if (verb === undefined || verb === "--help" || verb === "-h" || verb === "help") {
    io.stdout(handsHelp(bin));
    return verb === undefined ? 1 : 0;
  }
  if (!isOneOf(HANDS_VERBS, verb)) {
    io.stderr(`${bin} node: unknown subcommand "${verb}" — expected ${NODE_VERBS.join(", ")}\n`);
    return 1;
  }
  const options = rest.includes("--") ? rest.slice(0, rest.indexOf("--")) : rest;
  if (options.some((token) => token === DOCKER_SOCKET_FLAG || token.startsWith(`${DOCKER_SOCKET_FLAG}=`))) {
    return failed(io, `${bin} node ${verb}`, dockerSocketRefusal(bin, verb, options));
  }
  if (options.some((token) => token === "--help" || token === "-h")) {
    io.stdout(handsHelp(bin));
    return 0;
  }
  const deps = { ...defaultDeps(), ...overrides };
  const notice = retiredHandsNotice(brainHarnessRoot(deps.env, deps.userHome()), deps.env, deps.userHome(), bin);
  if (notice !== undefined) io.stderr(`${bin} node: ${notice}\n`);
  if (verb === "list" && flag.provider === undefined) return runListAll(rest, io, deps, flag.operator, `${bin} node list`);
  if (verb === "describe" && flag.provider === undefined) return runDescribeAll(rest, io, deps, flag.operator, `${bin} node describe`);
  if (verb === "update" && flag.provider === undefined) return runUpdateAll(rest, io, deps, flag.operator, `${bin} node update`, bin);
  let providerId: HandProviderId;
  try {
    providerId = resolveHandProviderId(deps.env, deps.userHome(), flag.provider);
  } catch (error) {
    io.stderr(`${bin} node: ${messageOf(error)}\n`);
    return 1;
  }
  const prefix = `${bin} node ${verb}`;
  if (providerId !== "docker" && options.includes(DISCARD_FLAG)) {
    return failed(io, prefix, `${DISCARD_FLAG} applies only to docker hands`);
  }
  if (providerId !== "docker" && verb === "destroy" && options.includes(KEEP_VOLUME_FLAG)) {
    return failed(io, prefix, KEEP_VOLUME_REFUSAL);
  }
  if (providerId !== "docker" && verb === "create" && options.some((token) => token === "--volume" || token.startsWith("--volume="))) {
    return failed(io, prefix, "--volume applies only to docker hands");
  }
  if (providerId !== "docker" && verb === "create" && options.includes(ALLOW_HOST_HOME_FLAG)) {
    return failed(io, prefix, `${ALLOW_HOST_HOME_FLAG} applies only to docker hands`);
  }
  if (providerId !== "docker" && verb === "create" && options.some((token) => token === "--harness" || token.startsWith("--harness="))) {
    return failed(io, prefix, "--harness applies only to docker brains");
  }
  const dockerOnly = providerId === "docker" ? undefined : dockerOnlyFlag(verb, options);
  if (dockerOnly !== undefined) return failed(io, prefix, `${dockerOnly} applies only to docker hands; use --provider docker`);
  if (providerId !== "docker" && verb === "recreate") {
    return failed(io, prefix, "recreate applies only to docker hands; use --provider docker");
  }
  const create = verb === "create" ? parseCreate(rest, providerId) : undefined;
  const recreate = verb === "recreate" ? parseRecreate(rest) : undefined;
  if (recreate?.ok === false) return failed(io, prefix, recreate.error);
  if (providerId !== "console") {
    if (flag.operator) {
      io.stderr(`${prefix}: --operator applies only to console hands\n`);
      return 1;
    }
    if (verb === "check" || verb === "lifecycle" || verb === "cold-pause") {
      io.stderr(`${prefix}: ${verb} applies only to console hands\n`);
      return 1;
    }
    const refused = consoleOnlyFlag(providerId, verb, options);
    if (refused !== undefined) {
      const scope = refused === "--spec" || refused === "--profile" ? "console and docker hands" : "console hands";
      io.stderr(`${prefix}: ${refused} applies only to ${scope}\n`);
      return 1;
    }
    if (create?.ok === false) return failed(io, prefix, create.error);
    const toBrain = recreate?.ok === true && recreate.args.toBrain;
    const hostOnly = insideBrain(deps) || (toBrain && deps.inContainer());
    const refusal = providerId === "docker" && hostOnly ? brainOperationRefusal(verb, create, recreate, prefix) : undefined;
    if (refusal !== undefined) return failed(io, prefix, refusal);
    const preflight = commandPreflight(providerId, deps.run);
    if (!preflight.ok) {
      io.stderr(`${bin} node: ${preflight.error}\n`);
      return 2;
    }
  } else if (verb === "lifecycle") {
    const parsed = parseLifecycle(rest);
    if (!parsed.ok) return failed(io, prefix, parsed.error);
    const session = openConsoleOrReport(io, deps, flag.operator, prefix);
    return session.ok ? runLifecycle(parsed.args, session.io, session.provider, prefix) : 2;
  } else if (verb === "cold-pause") {
    const parsed = oneHand(rest, ["--status", "--json"]);
    if (!parsed.ok) return failed(io, prefix, parsed.error);
    const session = openConsoleOrReport(io, deps, flag.operator, prefix);
    return session.ok ? runColdPause(parsed.ref, rest, session.io, session.provider, prefix) : 2;
  } else if (verb === "check") {
    const session = openConsoleOrReport(io, deps, flag.operator, prefix);
    return session.ok ? runCheck(rest, session.io, deps, session.config, session.authority, session.keyPath, prefix) : 2;
  }
  if (verb === "recreate") {
    if (recreate?.ok !== true) return 1;
    return runRecreate(recreate.args, io, createDockerProvider(dockerDeps(deps)), prefix, insideBrain(deps), deps.version);
  }
  const open = (): { io: HandsIO; provider: HandProvider; awaitDesktop?: AwaitDesktop } | undefined => {
    if (providerId !== "console") {
      return { io, provider: commandProvider(providerId, deps) };
    }
    const session = openConsoleOrReport(io, deps, flag.operator, prefix);
    return session.ok ? { io: session.io, provider: session.provider, awaitDesktop: session.provider.awaitDesktop } : undefined;
  };
  if (verb === "create") {
    const parsed = create!;
    if (!parsed.ok) return failed(io, prefix, parsed.error);
    printSpecMeaning(io, prefix, providerId, parsed.args.spec);
    const opened = open();
    return opened === undefined ? 2 : runCreate(parsed.args, opened.io, deps, providerId, opened.provider, prefix, opened.awaitDesktop, bin);
  }
  const opened = open();
  if (opened === undefined) return 2;
  const { io: safe, provider } = opened;
  if (verb === "list") return runList(rest, safe, deps, providerId, provider, prefix);
  if (verb === "destroy") return runDestroy(rest, safe, deps, provider, prefix);
  if (verb === "describe") return runDescribe(rest, safe, deps, providerId, provider, prefix);
  if (verb === "fork") return runFork(rest, safe, providerId, provider, prefix);
  if (verb === "exec") return runExec(rest, safe, deps, provider, prefix, bin);
  if (verb === "fetch") return runFetch(rest, safe, deps, provider, prefix);
  if (verb === "update") return runUpdate(rest, safe, deps, { providerId, operator: flag.operator }, provider, prefix, bin);
  return runAction(verb, rest, safe, provider, prefix);
}
