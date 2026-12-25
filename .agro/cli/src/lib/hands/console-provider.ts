import {
  asRecord,
  asText,
  callApi,
  createConsoleNode,
  findOrRegisterSshKey,
  toNode,
  toNodeList,
  waitForRunning,
  type ApiResult,
  type ConsoleAuthority,
  type ConsoleConfig,
  type ConsoleNode,
  type ConsolePollDeps,
} from "../console-api.js";
import { USER_NAME } from "../node-user.js";
import { LOCAL_SSH_KEY_MISSING } from "./console-check.js";
import { HAND_PROFILES, handName, type Hand, type HandOutcome, type HandProfile, type HandProvider, type HandRequest, type HandStatusReport } from "./provider.js";

const NO_NODE_ID = "the console response has no node id";
const DESTROY_ADMIN_LINE = "destroy needs the admin role in agro-console";
const SPEC_TOO_SMALL_LINE = "the desktop needs at least n4 (4 GB); use --spec n4 or larger (n8 recommended)";
const DESKTOP_MIN_SPEC_GB = 4;
const NO_LIFECYCLE = "the console response has no lifecycle settings";
const OPERATOR_AUTHORITY_LINE = "lifecycle needs operator authority: rerun with --operator";
const BRAIN_AUTHORITY_REFUSALS: readonly string[] = ["BRAIN_TOKEN_FORBIDDEN", "BRAIN_TOKEN_TARGET_FORBIDDEN"];
const LIFECYCLE_SETTING_OUT_OF_RANGE = "LIFECYCLE_SETTING_OUT_OF_RANGE";
const HAND_DESKTOP_TOOLS = ["agro", "docker", "desktop"];
const BRAIN_DESKTOP_TOOLS = ["docker", "desktop"];
const CREATE_REFUSAL_LINES: readonly { status: number; code: string; line: string }[] = [
  {
    status: 422,
    code: "DISPOSABLE_PROFILE_UNSUPPORTED",
    line: "only a hand can be disposable: drop --disposable, or use --profile hand",
  },
  {
    status: 422,
    code: "SPEC_TOO_SMALL_FOR_TOOL",
    line: SPEC_TOO_SMALL_LINE,
  },
  {
    status: 503,
    code: "DESKTOP_IMAGE_UNAVAILABLE",
    line: "desktop hands are unavailable right now: the desktop image is missing",
  },
];

export interface ConsoleHandRequest extends HandRequest {
  desktop?: boolean;
  idleTimeoutMinutes?: number;
}

export type IdleTimeoutSetting = number | null;

export interface IdleMinutesRange {
  min: number;
  max: number;
  canDisable: boolean;
  default: number;
}

export interface HandLifecycle {
  id: string;
  index: number | null;
  alias: string | null;
  tier: string;
  autoPauseApplies: boolean;
  idleTimeoutMinutes: number | null;
  storedIdleTimeoutMinutes: number | null;
  idleMinutes: IdleMinutesRange;
  lastAutoPauseAt: string | null;
}

export interface DesktopState {
  status: string | null;
  rdpListening: boolean;
  tailnetName: string | null;
  tailnetAddress: string | null;
  apiError: string | null;
}

export interface DesktopWait {
  intervalMs: number;
  timeoutMs: number;
}

export interface ConsoleHandProvider extends HandProvider {
  create(request: ConsoleHandRequest, onStatus: HandStatusReport): Promise<HandOutcome<Hand>>;
  awaitDesktop(id: string, wait: DesktopWait): Promise<DesktopState>;
  lifecycle(ref: string): Promise<HandOutcome<HandLifecycle>>;
  setIdleTimeout(ref: string, minutes: IdleTimeoutSetting): Promise<HandOutcome<HandLifecycle>>;
}

export interface LocalSshKey {
  read: () => string | undefined;
  name: string;
}

export function normalizeHandRef(ref: string): string {
  return ref.startsWith("#") ? ref.slice(1) : ref;
}

function handPath(ref: string): string {
  return `/api/nodes/${encodeURIComponent(normalizeHandRef(ref))}`;
}

function refusalMessage(
  result: { status?: number; code?: string; message: string },
  ref: string,
  verb: "pause" | "resume" | "fork",
): string {
  return result.status === 409 && result.code === "NODE_DISPOSABLE"
    ? `hand ${ref} is disposable and cannot ${verb}: delete it with agro node destroy ${ref}`
    : result.message;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function idleTimeoutLabel(minutes: IdleTimeoutSetting): string {
  if (minutes === null) return "default";
  return minutes === 0 ? "off" : String(minutes);
}

function outOfRangeLine(minutes: IdleTimeoutSetting, scope: string, hand: string): string {
  return `--idle-timeout ${idleTimeoutLabel(minutes)} is outside the allowed range for ${scope}; run agro node lifecycle ${hand} --operator to see the range`;
}

function isOperatorRefusal(result: { status?: number; code?: string }): boolean {
  return result.status === 403 && result.code !== undefined && BRAIN_AUTHORITY_REFUSALS.includes(result.code);
}

function isOutOfRange(result: { status?: number; code?: string }): boolean {
  return result.status === 422 && result.code === LIFECYCLE_SETTING_OUT_OF_RANGE;
}

function toIdleMinutesRange(value: unknown): IdleMinutesRange | undefined {
  const record = asRecord(value);
  const min = asNumber(record?.min);
  const max = asNumber(record?.max);
  const fallback = asNumber(record?.default);
  if (min === null || max === null || fallback === null) return undefined;
  return { min, max, canDisable: record?.canDisable === true, default: fallback };
}

function toHandLifecycle(node: ConsoleNode, body: unknown): HandLifecycle | undefined {
  const view = asRecord(body);
  const tier = asText(view?.tier);
  const idleMinutes = toIdleMinutesRange(asRecord(view?.caps)?.idleMinutes);
  if (tier === null || idleMinutes === undefined) return undefined;
  return {
    id: node.id,
    index: node.orgIndex === null ? null : Number(node.orgIndex),
    alias: node.alias,
    tier,
    autoPauseApplies: view?.autoPauseApplies === true,
    idleTimeoutMinutes: asNumber(asRecord(view?.effective)?.idleTimeoutMinutes),
    storedIdleTimeoutMinutes: asNumber(asRecord(view?.stored)?.idleTimeoutMinutes),
    idleMinutes,
    lastAutoPauseAt: asText(view?.lastAutoPauseAt),
  };
}

function toDesktopState(body: unknown): DesktopState {
  const outer = asRecord(body);
  const record = asRecord(outer?.node) ?? outer;
  return {
    status: asText(record?.status),
    rdpListening: record?.rdpListening === true,
    tailnetName: asText(record?.tailnetName),
    tailnetAddress: asText(record?.tailnetAddress),
    apiError: null,
  };
}

function isDesktopFatal(status: number | undefined): boolean {
  return status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 429;
}

function toolsField(
  docker: boolean | undefined,
  desktop: boolean | undefined,
  profile: HandProfile,
  authority: ConsoleAuthority,
): Record<string, unknown> {
  if (desktop === true) return { tools: profile === "brain" && authority !== "brain" ? BRAIN_DESKTOP_TOOLS : HAND_DESKTOP_TOOLS };
  return docker === true ? { docker: true } : {};
}

function isBelowDesktopSpec(spec: string | undefined): boolean {
  const gb = spec === undefined ? undefined : /^n(\d+)$/.exec(spec)?.[1];
  return gb !== undefined && Number(gb) < DESKTOP_MIN_SPEC_GB;
}

function validLoginUser(node: ConsoleNode): boolean {
  return USER_NAME.test(node.loginUser);
}

function invalidLoginUser(node: ConsoleNode, ref: string): string {
  return `hand ${ref}: the console returned an invalid login user "${node.loginUser}"`;
}

function toHand(node: ConsoleNode, fallbackSpec: string | null = null): Hand {
  const viaTailscale = node.sshHost !== null && node.alias !== null;
  const proxy = node.sshHost === null ? (node.sshProxy ?? null) : null;
  const sshHost = node.sshHost !== null ? (viaTailscale ? node.alias : node.sshHost) : (proxy?.host ?? null);
  const valid = validLoginUser(node);
  const sshDest = !valid
    ? null
    : proxy !== null
      ? `${proxy.user}@${proxy.host}`
      : sshHost === null
        ? null
        : `${node.loginUser}@${sshHost}`;
  const sshPort = proxy !== null && proxy.port !== 22 ? proxy.port : undefined;
  const hand: Hand = {
    id: node.id,
    label: `#${node.orgIndex}`,
    index: node.orgIndex,
    alias: node.alias,
    name: node.name,
    profile: HAND_PROFILES.find((profile) => profile === node.profileName) ?? null,
    status: node.status,
    spec: node.spec ?? fallbackSpec,
    sshHost,
    sshDest,
    ...(sshPort === undefined ? {} : { sshPort }),
    hostKeyAlias: viaTailscale ? `${node.id}.tailscale` : node.id,
    remoteName: node.orgIndex === null ? null : `hand-${node.orgIndex}`,
  };
  return valid ? hand : { ...hand, sshError: invalidLoginUser(node, handName(hand)) };
}

export function createConsoleProvider(
  deps: ConsolePollDeps,
  config: ConsoleConfig,
  authority: ConsoleAuthority,
  notice: (message: string) => void,
  localKey?: LocalSshKey,
): ConsoleHandProvider {
  async function defaultSshKeyIds(): Promise<HandOutcome<string[]>> {
    if (localKey === undefined) return { ok: true, value: [] };
    const publicKey = localKey.read()?.trim();
    if (publicKey === undefined || publicKey === "") return { ok: false, error: LOCAL_SSH_KEY_MISSING };
    const found = await findOrRegisterSshKey(deps, config, publicKey, localKey.name);
    return found.ok ? { ok: true, value: [found.id] } : found;
  }

  async function readNode(
    ref: string,
    failure: (read: Extract<ApiResult, { ok: false }>) => string = (read) => read.message,
  ): Promise<HandOutcome<ConsoleNode>> {
    const read = await callApi(deps, config, "GET", handPath(ref));
    if (!read.ok) return { ok: false, error: failure(read) };
    const node = toNode(read.body);
    return node === undefined ? { ok: false, error: NO_NODE_ID } : { ok: true, value: node };
  }

  async function awaitRunning(
    initial: ConsoleNode,
    requestedAt: number,
    onStatus: HandStatusReport,
    fork?: { job: string | null },
    fallbackSpec: string | null = null,
  ): Promise<HandOutcome<Hand>> {
    const report = (next: ConsoleNode) => onStatus(toHand(next, fallbackSpec));
    report(initial);
    const waited = await waitForRunning(deps, config, initial, requestedAt, report, { pendingOn404: fork !== undefined });
    if (waited.ok && !validLoginUser(waited.node)) return { ok: false, error: invalidLoginUser(waited.node, waited.node.id) };
    if (waited.ok) return { ok: true, value: toHand(waited.node, fallbackSpec) };
    const last = waited.node;
    if (waited.reason === "request") return { ok: false, error: `hand ${last.id}: ${waited.message}` };
    if (waited.reason === "timeout" && !waited.appeared) {
      const job = fork?.job ?? null;
      return { ok: false, error: `fork ${last.id} never appeared after 15 minutes${job === null ? "" : ` (job ${job})`}` };
    }
    if (waited.reason === "timeout") {
      return { ok: false, error: `hand ${last.id} is not running after 15 minutes — last status ${last.status}` };
    }
    return { ok: false, error: `hand ${last.id} failed — last status ${last.status}` };
  }

  async function lifecycleCall(
    ref: string,
    patch: { minutes: IdleTimeoutSetting } | undefined,
  ): Promise<HandOutcome<HandLifecycle>> {
    const read = await readNode(ref, (failed) => (isOperatorRefusal(failed) ? OPERATOR_AUTHORITY_LINE : failed.message));
    if (!read.ok) return read;
    const node = read.value;
    const path = `/api/nodes/${encodeURIComponent(node.id)}/lifecycle`;
    const result =
      patch === undefined
        ? await callApi(deps, config, "GET", path)
        : await callApi(deps, config, "PATCH", path, { idleTimeoutMinutes: patch.minutes });
    if (!result.ok) {
      if (isOperatorRefusal(result)) return { ok: false, error: OPERATOR_AUTHORITY_LINE };
      if (patch !== undefined && isOutOfRange(result)) {
        return { ok: false, error: outOfRangeLine(patch.minutes, `hand ${ref}`, normalizeHandRef(ref)) };
      }
      return { ok: false, error: result.message };
    }
    const lifecycle = toHandLifecycle(node, result.body);
    return lifecycle === undefined ? { ok: false, error: NO_LIFECYCLE } : { ok: true, value: lifecycle };
  }

  async function act(ref: string, verb: "pause" | "resume"): Promise<HandOutcome<void>> {
    const result = await callApi(deps, config, "POST", `${handPath(ref)}/${verb}`);
    return result.ok ? { ok: true, value: undefined } : { ok: false, error: refusalMessage(result, ref, verb) };
  }

  return {
    remoteCommand: (command) => command,

    async list() {
      const listed = await callApi(deps, config, "GET", "/api/nodes");
      if (!listed.ok) return { ok: false, error: listed.message };
      return { ok: true, value: toNodeList(listed.body).map((node) => toHand(node)) };
    },

    async resolve(ref) {
      const read = await readNode(ref);
      if (!read.ok) return read;
      return validLoginUser(read.value) ? { ok: true, value: toHand(read.value) } : { ok: false, error: invalidLoginUser(read.value, ref) };
    },

    async create(request, onStatus) {
      const { name, spec, disposable, profile = "hand", docker, t3, codeServer, desktop, idleTimeoutMinutes } = request;
      if (desktop === true && isBelowDesktopSpec(spec)) return { ok: false, error: SPEC_TOO_SMALL_LINE };
      const keys = request.sshKeyIds ?? [];
      const resolvedKeys = keys.length > 0 ? { ok: true as const, value: keys } : await defaultSshKeyIds();
      if (!resolvedKeys.ok) return resolvedKeys;
      const sshKeyIds = resolvedKeys.value;
      const requestedAt = deps.now();
      const created = await createConsoleNode(
        deps,
        config,
        {
          profile,
          ...(name === undefined ? {} : { name }),
          ...(spec === undefined ? {} : { spec }),
          ...(sshKeyIds.length === 0 ? {} : { sshKeyIds }),
          ...toolsField(docker, desktop, profile, authority),
          ...(t3 === true ? { t3: true } : {}),
          ...(codeServer === true ? { runtimeSettings: { codeServerEnabled: true } } : {}),
          ...(disposable === true ? { disposable: true } : {}),
          ...(idleTimeoutMinutes === undefined ? {} : { lifecycle: { idleTimeoutMinutes } }),
        },
        notice,
      );
      if (!created.ok) {
        if (idleTimeoutMinutes !== undefined && isOutOfRange(created)) {
          return { ok: false, error: outOfRangeLine(idleTimeoutMinutes, "this account", "<hand>") };
        }
        const refusal = CREATE_REFUSAL_LINES.find(({ status, code }) => created.status === status && created.code === code);
        return { ok: false, error: refusal?.line ?? created.message };
      }
      const node = toNode(created.body);
      if (node === undefined) return { ok: false, error: NO_NODE_ID };
      return awaitRunning(node, requestedAt, onStatus, undefined, created.spec ?? null);
    },

    async fork(ref, { name, spec: requested }, onStatus) {
      let spec = requested;
      if (spec === undefined) {
        const read = await callApi(deps, config, "GET", handPath(ref));
        if (!read.ok) return { ok: false, error: read.message };
        spec = toNode(read.body)?.spec ?? undefined;
        if (spec === undefined) return { ok: false, error: `hand ${ref} has no spec; pass --spec <spec>` };
      }
      const requestedAt = deps.now();
      const forked = await callApi(deps, config, "POST", `${handPath(ref)}/fork`, {
        spec,
        ...(name === undefined ? {} : { name }),
      });
      if (!forked.ok) return { ok: false, error: refusalMessage(forked, ref, "fork") };
      const body = asRecord(forked.body);
      const forkId = asText(body?.forkId);
      const job = asText(body?.jobId);
      if (forkId === null) return { ok: true, value: { job } };
      const fork = toNode({ id: forkId, status: "queued" });
      if (fork === undefined) return { ok: false, error: NO_NODE_ID };
      const running = await awaitRunning(fork, requestedAt, onStatus, { job });
      return running.ok ? { ok: true, value: { hand: running.value, job } } : running;
    },

    async awaitDesktop(id, wait) {
      const deadline = deps.now() + wait.timeoutMs;
      let state = toDesktopState(undefined);
      for (;;) {
        const read = await callApi(deps, config, "GET", handPath(id));
        state = read.ok ? toDesktopState(read.body) : { ...state, apiError: read.message };
        if (!read.ok && isDesktopFatal(read.status)) return state;
        if (read.ok && state.status !== null && state.status !== "running") return state;
        const remaining = deadline - deps.now();
        if (state.rdpListening || remaining <= 0) return state;
        await deps.sleep(Math.min(wait.intervalMs, remaining));
      }
    },

    lifecycle: (ref) => lifecycleCall(ref, undefined),
    setIdleTimeout: (ref, minutes) => lifecycleCall(ref, { minutes }),
    pause: (ref) => act(ref, "pause"),
    resume: (ref) => act(ref, "resume"),
    async destroy(ref) {
      const result = await callApi(deps, config, "DELETE", handPath(ref));
      if (result.ok) return { ok: true, value: undefined };
      const adminRefused = result.status === 403 && result.code === undefined;
      return { ok: false, error: adminRefused ? DESTROY_ADMIN_LINE : result.message };
    },
  };
}
