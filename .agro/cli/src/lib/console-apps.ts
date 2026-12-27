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
  const apps = await readApps(deps, config, node.value);
  if (!apps.ok) return apps;
  const app = apps.value.find((candidate) => candidate.name === name);
  const label = appLabel(name);
  const plain = normalizeHandRef(ref);
  if (app === undefined) return { ok: false, error: `app ${label} not found on node ${plain}` };
  if (app.revision === null) return { ok: false, error: `the console response has no revision for app ${label} on node ${plain}` };
  const changed = await callApi(deps, config, write.method, appPath(node.value, name, ...write.suffix), {
    revision: app.revision,
  });
  if (!changed.ok) {
    return { ok: false, error: consoleRefusal(changed, { role: write.role, flags: write.flags, listHint: appListHint(ref) }) };
  }
  return appOf(node.value, changed.body, app);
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
