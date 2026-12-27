import { asRecord, asText, callApi, type ApiResult, type ConsoleConfig, type ConsoleFetchDeps, type ConsoleNode } from "./console-api.js";
import { appLabel, consoleRefusal, nodeApiPath, resolveConsoleNode, type ConsoleOutcome } from "./console-apps.js";
import { normalizeHandRef } from "./hands/console-provider.js";

type ApiFailure = Extract<ApiResult, { ok: false }>;

export interface ConsoleDomain {
  id: string;
  hostname: string;
  app: string;
  state: string;
  error: string | null;
  cname: { name: string; target: string } | null;
  txt: { name: string; value: string } | null;
}

export interface NodeDomain {
  node: ConsoleNode;
  domain: ConsoleDomain;
}

export interface DomainChecks {
  txt: boolean;
  cname: boolean;
}

export type VerifyOutcome =
  | { ok: true; value: NodeDomain & { checks: DomainChecks } }
  | { ok: false; error: string; domain?: ConsoleDomain };

const DOMAIN_FLAGS = ["features.appAliases", "features.customDomains"] as const;

function toCname(value: unknown): ConsoleDomain["cname"] {
  const name = asText(asRecord(value)?.name);
  const target = asText(asRecord(value)?.target);
  return name === null || target === null ? null : { name, target };
}

function toTxt(value: unknown): ConsoleDomain["txt"] {
  const name = asText(asRecord(value)?.name);
  const text = asText(asRecord(value)?.value);
  return name === null || text === null ? null : { name, value: text };
}

function toDomain(value: unknown): ConsoleDomain | undefined {
  const item = asRecord(value);
  const id = asText(item?.id);
  const hostname = asText(item?.hostname);
  if (item === undefined || id === null || hostname === null) return undefined;
  return {
    id,
    hostname,
    app: typeof item.appName === "string" ? item.appName : "",
    state: asText(item.state) ?? "unknown",
    error: asText(item.lastError),
    cname: toCname(item.cname),
    txt: toTxt(item.txt),
  };
}

function domainOf(node: ConsoleNode, body: unknown): ConsoleOutcome<NodeDomain> {
  const domain = toDomain(asRecord(body)?.domain);
  return domain === undefined ? { ok: false, error: "the console response has no domain" } : { ok: true, value: { node, domain } };
}

export function domainListHint(ref: string): string {
  return `agro domain list --node ${normalizeHandRef(ref)}`;
}

function hostnamesPath(node: ConsoleNode, ...rest: string[]): string {
  return nodeApiPath(node, "app", "hostnames", ...rest);
}

function plainHostname(value: string): string {
  return value.toLowerCase().replace(/\.$/, "");
}

async function readDomains(deps: ConsoleFetchDeps, config: ConsoleConfig, node: ConsoleNode): Promise<ConsoleOutcome<ConsoleDomain[]>> {
  const listed = await callApi(deps, config, "GET", hostnamesPath(node));
  if (!listed.ok) return { ok: false, error: consoleRefusal(listed, { role: "viewer", flags: DOMAIN_FLAGS }) };
  const items = asRecord(listed.body)?.domains;
  return { ok: true, value: Array.isArray(items) ? items.flatMap((item) => toDomain(item) ?? []) : [] };
}

export async function listDomains(
  deps: ConsoleFetchDeps,
  config: ConsoleConfig,
  ref: string,
): Promise<ConsoleOutcome<{ node: ConsoleNode; domains: ConsoleDomain[] }>> {
  const node = await resolveConsoleNode(deps, config, ref);
  if (!node.ok) return node;
  const domains = await readDomains(deps, config, node.value);
  return domains.ok ? { ok: true, value: { node: node.value, domains: domains.value } } : domains;
}

export async function addDomain(
  deps: ConsoleFetchDeps,
  config: ConsoleConfig,
  ref: string,
  request: { hostname: string; app?: string },
): Promise<ConsoleOutcome<NodeDomain>> {
  const node = await resolveConsoleNode(deps, config, ref);
  if (!node.ok) return node;
  const named = request.app !== undefined && request.app !== "";
  const payload = named ? { hostname: request.hostname, app: request.app } : { hostname: request.hostname };
  const added = await callApi(deps, config, "POST", hostnamesPath(node.value), payload);
  if (added.ok) return domainOf(node.value, added.body);
  if (added.status === 404) {
    const flags = named ? [...DOMAIN_FLAGS, "features.multiApps"] : DOMAIN_FLAGS;
    const app = `app ${appLabel(request.app ?? "")} exists on node ${normalizeHandRef(ref)}`;
    return { ok: false, error: `${added.message}: check that ${app} and that the console turns on ${flags.join(" and ")}` };
  }
  return { ok: false, error: consoleRefusal(added, { role: "admin", listHint: domainListHint(ref) }) };
}

async function findDomain(
  deps: ConsoleFetchDeps,
  config: ConsoleConfig,
  ref: string,
  hostname: string,
): Promise<ConsoleOutcome<NodeDomain>> {
  const node = await resolveConsoleNode(deps, config, ref);
  if (!node.ok) return node;
  const domains = await readDomains(deps, config, node.value);
  if (!domains.ok) return domains;
  const domain = domains.value.find((candidate) => plainHostname(candidate.hostname) === plainHostname(hostname));
  if (domain === undefined) return { ok: false, error: `domain ${hostname} not found on node ${normalizeHandRef(ref)}` };
  return { ok: true, value: { node: node.value, domain } };
}

function writeRefusal(failed: ApiFailure, ref: string, found: NodeDomain): string {
  if (failed.status === 404) {
    const plain = normalizeHandRef(ref);
    return `${failed.message}: domain ${found.domain.hostname} is no longer on node ${plain}; run ${domainListHint(ref)}`;
  }
  return consoleRefusal(failed, { role: "admin", listHint: domainListHint(ref) });
}

function checksOf(body: unknown): DomainChecks {
  const checks = asRecord(asRecord(body)?.checks);
  return { txt: checks?.txt === true, cname: checks?.cname === true };
}

export async function verifyDomain(deps: ConsoleFetchDeps, config: ConsoleConfig, ref: string, hostname: string): Promise<VerifyOutcome> {
  const found = await findDomain(deps, config, ref, hostname);
  if (!found.ok) return found;
  const { node, domain } = found.value;
  const verified = await callApi(deps, config, "POST", hostnamesPath(node, domain.id, "verify"));
  if (!verified.ok) {
    const error = writeRefusal(verified, ref, found.value);
    const rotated = verified.code === "CUSTOM_HOSTNAME_STALE_PROOF" ? toDomain(asRecord(verified.body)?.domain) : undefined;
    return rotated === undefined ? { ok: false, error } : { ok: false, error, domain: rotated };
  }
  const result = domainOf(node, verified.body);
  return result.ok ? { ok: true, value: { ...result.value, checks: checksOf(verified.body) } } : result;
}

export async function removeDomain(
  deps: ConsoleFetchDeps,
  config: ConsoleConfig,
  ref: string,
  hostname: string,
): Promise<ConsoleOutcome<NodeDomain>> {
  const found = await findDomain(deps, config, ref, hostname);
  if (!found.ok) return found;
  const { node, domain } = found.value;
  const removed = await callApi(deps, config, "DELETE", hostnamesPath(node), { hostnameId: domain.id });
  return removed.ok ? domainOf(node, removed.body) : { ok: false, error: writeRefusal(removed, ref, found.value) };
}
