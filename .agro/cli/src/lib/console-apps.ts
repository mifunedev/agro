import {
  asRecord,
  asText,
  callApi,
  toNode,
  type ApiResult,
  type ConsoleConfig,
  type ConsoleFetchDeps,
  type ConsoleNode,
} from "./console-api.js";
import { isOperatorRefusal, normalizeHandRef } from "./hands/console-provider.js";

export const OPERATOR_AUTHORITY_LINE = "needs operator authority: rerun with --operator";

export type ConsoleRole = "viewer" | "operator" | "admin";

export type ConsoleOutcome<T> = { ok: true; value: T } | { ok: false; error: string };

type ApiFailure = Extract<ApiResult, { ok: false }>;

export interface RefusalContext {
  role: ConsoleRole;
  flags?: readonly string[];
  listHint?: string;
}

export interface ConsoleApp {
  id: string | null;
  name: string;
  hostname: string | null;
  port: number | null;
  state: string;
  unavailableReason: string | null;
  visibility: string;
  revision: number | null;
  url: string | null;
}

export interface NodeApps {
  node: ConsoleNode;
  apps: ConsoleApp[];
}

export interface NodeApp {
  node: ConsoleNode;
  app: ConsoleApp;
}

const APP_FLAGS = ["features.appAliases", "features.multiApps"] as const;
const DEFAULT_APP_FLAGS = ["features.appAliases"] as const;
const PUBLIC_APP_FLAGS = ["features.publicApps"] as const;

export function consoleRefusal(failed: ApiFailure, context: RefusalContext): string {
  if (isOperatorRefusal(failed)) return OPERATOR_AUTHORITY_LINE;
  if (failed.status === undefined && context.listHint !== undefined) {
    return `the result is unknown (${failed.message}); run ${context.listHint} to check`;
  }
  if (failed.status === 403 && failed.code === "FORBIDDEN") {
    return `needs the console role ${context.role}: ${failed.message}`;
  }
  if (failed.status === 404 && context.flags !== undefined && context.flags.length > 0) {
    return `${failed.message}: check that the console turns on ${context.flags.join(" and ")}`;
  }
  if (failed.status === 409 && failed.code === "REVISION_CONFLICT") {
    return `the app changed during the command; run the command again (${failed.message})`;
  }
  return failed.message;
}

export function nodeApiPath(node: ConsoleNode, ...segments: string[]): string {
  return ["/api/nodes", ...[node.id, ...segments].map(encodeURIComponent)].join("/");
}

export function appListHint(ref: string): string {
  return `agro app list --node ${normalizeHandRef(ref)}`;
}

export async function resolveConsoleNode(
  deps: ConsoleFetchDeps,
  config: ConsoleConfig,
  ref: string,
): Promise<ConsoleOutcome<ConsoleNode>> {
  const plain = normalizeHandRef(ref);
  const read = await callApi(deps, config, "GET", `/api/nodes/${encodeURIComponent(plain)}`);
  if (!read.ok) {
    if (read.status === 404 && !isOperatorRefusal(read)) return { ok: false, error: `node ${plain} not found` };
    return { ok: false, error: consoleRefusal(read, { role: "viewer" }) };
  }
  const node = toNode(read.body);
  return node === undefined ? { ok: false, error: "the console response has no node id" } : { ok: true, value: node };
}

function asCount(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function toApp(value: unknown): ConsoleApp | undefined {
  const outer = asRecord(value);
  const record = asRecord(outer?.app) ?? asRecord(outer?.endpoint) ?? outer;
  if (record === undefined || typeof record.name !== "string") return undefined;
  return {
    id: asText(record.id),
    name: record.name,
    hostname: asText(record.hostname),
    port: asCount(record.port),
    state: asText(record.state) ?? "unknown",
    unavailableReason: asText(record.unavailableReason),
    visibility: asText(record.visibility) ?? "unknown",
    revision: asCount(record.revision),
    url: asText(record.url),
  };
}

function toAppList(body: unknown): ConsoleApp[] {
  const items = asRecord(body)?.apps;
  return Array.isArray(items) ? items.flatMap((item) => toApp(item) ?? []) : [];
}

function appOf(node: ConsoleNode, body: unknown, listed?: ConsoleApp): ConsoleOutcome<NodeApp> {
  const app = toApp(body);
  if (app === undefined) return { ok: false, error: "the console response has no app" };
  return {
    ok: true,
    value: { node, app: { ...app, hostname: app.hostname ?? listed?.hostname ?? null, url: app.url ?? listed?.url ?? null } },
  };
}

export function appLabel(name: string): string {
  return name === "" ? "(default)" : name;
}

function appPath(node: ConsoleNode, name: string, ...rest: string[]): string {
  return name === "" ? nodeApiPath(node, "app", ...rest) : nodeApiPath(node, "apps", name, ...rest);
}

async function readApps(deps: ConsoleFetchDeps, config: ConsoleConfig, node: ConsoleNode): Promise<ConsoleOutcome<ConsoleApp[]>> {
  const listed = await callApi(deps, config, "GET", nodeApiPath(node, "apps"));
  if (!listed.ok) return { ok: false, error: consoleRefusal(listed, { role: "viewer", flags: APP_FLAGS }) };
  return { ok: true, value: toAppList(listed.body) };
}

export async function listApps(deps: ConsoleFetchDeps, config: ConsoleConfig, ref: string): Promise<ConsoleOutcome<NodeApps>> {
  const node = await resolveConsoleNode(deps, config, ref);
  if (!node.ok) return node;
  const apps = await readApps(deps, config, node.value);
  return apps.ok ? { ok: true, value: { node: node.value, apps: apps.value } } : apps;
}

export async function createApp(
  deps: ConsoleFetchDeps,
  config: ConsoleConfig,
  ref: string,
  request: { name?: string; port: number },
): Promise<ConsoleOutcome<NodeApp>> {
  const node = await resolveConsoleNode(deps, config, ref);
  if (!node.ok) return node;
  const named = request.name !== undefined && request.name !== "";
  const created = named
    ? await callApi(deps, config, "POST", nodeApiPath(node.value, "apps"), { name: request.name, port: request.port })
    : await callApi(deps, config, "POST", nodeApiPath(node.value, "app"), { port: request.port });
  if (!created.ok) {
    const flags = named ? APP_FLAGS : DEFAULT_APP_FLAGS;
    return { ok: false, error: consoleRefusal(created, { role: "operator", flags, listHint: appListHint(ref) }) };
  }
  return appOf(node.value, created.body);
}

async function changeApp(
  deps: ConsoleFetchDeps,
  config: ConsoleConfig,
  ref: string,
  name: string,
  write: { method: string; suffix: string[]; role: ConsoleRole; flags?: readonly string[] },
): Promise<ConsoleOutcome<NodeApp>> {
  const node = await resolveConsoleNode(deps, config, ref);
  if (!node.ok) return node;
  const listed = await readRevisedApp(deps, config, node.value, ref, name);
  if (!listed.ok) return listed;
  const { app, revision } = listed.value;
  const changed = await callApi(deps, config, write.method, appPath(node.value, name, ...write.suffix), { revision });
  if (!changed.ok) {
    return { ok: false, error: consoleRefusal(changed, { role: write.role, flags: write.flags, listHint: appListHint(ref) }) };
  }
  return appOf(node.value, changed.body, app);
}

async function readRevisedApp(
  deps: ConsoleFetchDeps,
  config: ConsoleConfig,
  node: ConsoleNode,
  ref: string,
  name: string,
): Promise<ConsoleOutcome<{ app: ConsoleApp; revision: number }>> {
  const apps = await readApps(deps, config, node);
  if (!apps.ok) return apps;
  const app = apps.value.find((candidate) => candidate.name === name);
  const label = appLabel(name);
  const plain = normalizeHandRef(ref);
  if (app === undefined) return { ok: false, error: `app ${label} not found on node ${plain}` };
  if (app.revision === null) return { ok: false, error: `the console response has no revision for app ${label} on node ${plain}` };
  return { ok: true, value: { app, revision: app.revision } };
}

export function publishApp(deps: ConsoleFetchDeps, config: ConsoleConfig, ref: string, name = ""): Promise<ConsoleOutcome<NodeApp>> {
  return changeApp(deps, config, ref, name, { method: "POST", suffix: ["publish"], role: "admin", flags: PUBLIC_APP_FLAGS });
}

export function unpublishApp(deps: ConsoleFetchDeps, config: ConsoleConfig, ref: string, name = ""): Promise<ConsoleOutcome<NodeApp>> {
  return changeApp(deps, config, ref, name, { method: "POST", suffix: ["unpublish"], role: "operator", flags: PUBLIC_APP_FLAGS });
}

export function deleteApp(deps: ConsoleFetchDeps, config: ConsoleConfig, ref: string, name = ""): Promise<ConsoleOutcome<NodeApp>> {
  return changeApp(deps, config, ref, name, { method: "DELETE", suffix: [], role: "admin" });
}

export const PROMOTE_PROBE_INTERVAL_MS = 2000;
export const PROMOTE_PROBE_LIMIT_MS = 20_000;
const PROMOTION_FLAGS = ["features.appPromotion"] as const;

export interface PromoteDeps extends ConsoleFetchDeps {
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}

export interface PromotionPlan {
  source: ConsoleNode;
  target: ConsoleNode;
  app: ConsoleApp;
  revision: number;
}

export interface PromoteCheck {
  check: string;
  result: string;
}

export type PromoteOutcome =
  | { ok: true; value: { app: ConsoleApp } }
  | { ok: false; error: string; checks?: PromoteCheck[] };

export async function planPromotion(
  deps: ConsoleFetchDeps,
  config: ConsoleConfig,
  ref: string,
  toRef: string,
  name: string,
): Promise<ConsoleOutcome<PromotionPlan>> {
  const source = await resolveConsoleNode(deps, config, ref);
  if (!source.ok) return source;
  const target = await resolveConsoleNode(deps, config, toRef);
  if (!target.ok) return target;
  if (target.value.id === source.value.id) {
    return { ok: false, error: `--to ${normalizeHandRef(toRef)} is the same node as --node ${normalizeHandRef(ref)}` };
  }
  const listed = await readRevisedApp(deps, config, source.value, ref, name);
  if (!listed.ok) return listed;
  return { ok: true, value: { source: source.value, target: target.value, ...listed.value } };
}

function checksOf(body: unknown): PromoteCheck[] {
  const items = asRecord(body)?.checks;
  if (!Array.isArray(items)) return [];
  return items.flatMap((item: unknown): PromoteCheck[] => {
    const record = asRecord(item);
    const check = asText(record?.check);
    const result = asText(record?.result);
    return check === null || result === null ? [] : [{ check, result }];
  });
}

function promoteRefusal(failed: ApiFailure, plan: PromotionPlan, refs: { node: string; to: string }): PromoteOutcome {
  const label = appLabel(plan.app.name);
  const from = normalizeHandRef(refs.node);
  const to = normalizeHandRef(refs.to);
  if (failed.status === 409 && failed.code === "PROMOTE_NOT_READY") {
    return { ok: false, error: `fork ${to} is not ready to serve app ${label} (${failed.message})`, checks: checksOf(failed.body) };
  }
  if (failed.status === 409 && failed.code === "PROMOTE_NO_FORK_COPY") {
    return { ok: false, error: `app ${label} must exist on node ${from} before the fork; fork node ${from} again (${failed.message})` };
  }
  if (failed.status === 409 && failed.code === "APP_DEFAULT_REQUIRED") {
    return { ok: false, error: `promote the named apps of node ${from} first, then the default app (${failed.message})` };
  }
  const listHint = `${appListHint(refs.node)} and ${appListHint(refs.to)}`;
  return { ok: false, error: consoleRefusal(failed, { role: "admin", flags: PROMOTION_FLAGS, listHint }) };
}

export async function promoteApp(
  deps: PromoteDeps,
  config: ConsoleConfig,
  plan: PromotionPlan,
  refs: { node: string; to: string },
): Promise<PromoteOutcome> {
  const path = appPath(plan.source, plan.app.name, "promote");
  const payload = { revision: plan.revision, targetNodeId: plan.target.id };
  const started = deps.now();
  for (;;) {
    const promoted = await callApi(deps, config, "POST", path, payload);
    if (promoted.ok) {
      const app = toApp(promoted.body);
      if (app === undefined) return { ok: false, error: "the console response has no app" };
      return { ok: true, value: { app: { ...app, hostname: plan.app.hostname, url: plan.app.url } } };
    }
    if (promoted.status !== 409 || promoted.code !== "PROMOTE_PROBE_PENDING") return promoteRefusal(promoted, plan, refs);
    if (deps.now() - started >= PROMOTE_PROBE_LIMIT_MS) {
      const subject = `app ${appLabel(plan.app.name)} on fork ${normalizeHandRef(refs.to)}`;
      return {
        ok: false,
        error: `the probe of ${subject} did not pass within ${PROMOTE_PROBE_LIMIT_MS / 1000} seconds; run the command again`,
        checks: checksOf(promoted.body),
      };
    }
    await deps.sleep(PROMOTE_PROBE_INTERVAL_MS);
  }
}
