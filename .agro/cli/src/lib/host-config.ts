import { messageOf } from "./execution/runner.js";
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join } from "node:path";
import { resolveUserStateHome } from "./layout.js";

const HOST_CONFIG_MODE = 0o644;

export const HOST_CONFIG_FILE = "config.json";

const WORKSPACES_SUBDIR = "workspaces";

const HARNESS_FOLDER_NAME = "harness";

const RETIRED_FIELDS = ["harnessRoot"] as const;

const RETIRED_RECEIPT_FIELDS = ["workspaceRoot"] as const;

export const HAND_PROVIDER_IDS = ["console", "exedev", "docker"] as const;

export type HandProviderId = (typeof HAND_PROVIDER_IDS)[number];

export const HANDS_PROVIDER_FIELD = "hands.provider";

export interface HostHandsSettings {
  provider?: HandProviderId;
}

export interface HostPrefixToolReceipt {
  prefix: string;
  binary: string;
  binPath: string;
  installedAt: string;
}

export interface HostRootToolReceipt {
  scope: "root";
  binary: string;
  installedAt: string;
}

export type HostToolReceipt = HostPrefixToolReceipt | HostRootToolReceipt;

export function isRootToolReceipt(receipt: HostToolReceipt): receipt is HostRootToolReceipt {
  return (receipt as Partial<HostRootToolReceipt>).scope === "root";
}

export type HostReceiptField = "hostTools" | "hostHarnesses";

export interface HostConfig {
  version: 1;
  hostTools?: Record<string, HostToolReceipt>;
  hostHarnesses?: Record<string, HostToolReceipt>;
  hands?: HostHandsSettings;
  [key: string]: unknown;
}

export function hostStateHome(env: NodeJS.ProcessEnv, home: string): string {
  return resolveUserStateHome(env, home);
}

export function hostConfigPath(env: NodeJS.ProcessEnv, home: string): string {
  return join(hostStateHome(env, home), HOST_CONFIG_FILE);
}

export function defaultHarnessRoot(env: NodeJS.ProcessEnv, home: string): string {
  return join(hostStateHome(env, home), WORKSPACES_SUBDIR, HARNESS_FOLDER_NAME);
}

export function validateHostConfig(value: unknown): HostConfig {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${HOST_CONFIG_FILE}: must contain a JSON object`);
  }
  const record: Record<string, unknown> = { ...(value as Record<string, unknown>) };
  for (const field of RETIRED_FIELDS) delete record[field];

  if (record.version !== undefined && record.version !== 1) {
    throw fieldError("version", "must be 1");
  }

  for (const field of ["hostTools", "hostHarnesses"] as const) {
    if (record[field] !== undefined) record[field] = validateToolReceipts(record[field], field);
  }

  const hands = record.hands;
  if (hands !== undefined) {
    if (!hands || typeof hands !== "object" || Array.isArray(hands)) {
      throw fieldError("hands", "must be a JSON object");
    }
    const provider = (hands as Record<string, unknown>).provider;
    if (provider !== undefined && !isHandProviderId(provider)) throw handProviderError();
  }

  return { ...(record as HostConfig), version: 1 };
}

export function isHandProviderId(value: unknown): value is HandProviderId {
  return (HAND_PROVIDER_IDS as readonly unknown[]).includes(value);
}

export function handProviderError(path = HOST_CONFIG_FILE): Error {
  return new Error(`${path}: ${HANDS_PROVIDER_FIELD} must be one of ${HAND_PROVIDER_IDS.join(", ")}`);
}

function absoluteField(value: unknown, path: string): string {
  if (typeof value !== "string" || value === "") {
    throw fieldError(path, "must be a non-empty string");
  }
  if (!isAbsolute(value)) throw fieldError(path, "must be an absolute path");
  return value;
}

function validateToolReceipts(value: unknown, field: HostReceiptField): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw fieldError(field, "must be a JSON object keyed by tool id");
  }
  const receipts: Record<string, unknown> = {};
  for (const [id, receipt] of Object.entries(value as Record<string, unknown>)) {
    if (id === "") throw fieldError(field, "must use a non-empty tool id as each key");
    const at = `${field}.${id}`;
    if (!receipt || typeof receipt !== "object" || Array.isArray(receipt)) {
      throw fieldError(at, "must be a JSON object");
    }
    const entry: Record<string, unknown> = { ...(receipt as Record<string, unknown>) };
    for (const key of RETIRED_RECEIPT_FIELDS) delete entry[key];
    if (entry.scope !== undefined) {
      if (entry.scope !== "root") throw fieldError(`${at}.scope`, 'must be "root" when present');
      for (const key of ["prefix", "binPath"]) {
        if (entry[key] !== undefined) throw fieldError(`${at}.${key}`, 'must be absent when scope is "root"');
      }
    } else {
      absoluteField(entry.prefix, `${at}.prefix`);
      absoluteField(entry.binPath, `${at}.binPath`);
    }
    if (typeof entry.binary !== "string" || entry.binary === "") {
      throw fieldError(`${at}.binary`, "must be a non-empty string");
    }
    if (typeof entry.installedAt !== "string" || entry.installedAt === "") {
      throw fieldError(`${at}.installedAt`, "must be a non-empty string");
    }
    receipts[id] = entry;
  }
  return receipts;
}

export function readHostConfig(env: NodeJS.ProcessEnv, home: string): HostConfig {
  const path = hostConfigPath(env, home);
  if (!existsSync(path)) return { version: 1 };

  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch (error) {
    const detail = messageOf(error);
    throw new Error(`could not read ${path}: ${detail}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new Error(`${basename(path)} is not valid JSON: ${path}`);
  }
  return validateHostConfig(parsed);
}

export function writeHostConfig(config: HostConfig, env: NodeJS.ProcessEnv, home: string): void {
  const path = hostConfigPath(env, home);
  const validated = validateHostConfig({ ...config, version: 1 });
  const body = `${JSON.stringify(validated, null, 2)}\n`;
  const tmp = `${path}.tmp.${process.pid}`;
  mkdirSync(dirname(path), { recursive: true });
  try {
    writeFileSync(tmp, body, { mode: HOST_CONFIG_MODE, encoding: "utf8" });
    renameSync(tmp, path);
  } catch (error) {
    try {
      unlinkSync(tmp);
    } catch {
      /* the temp file never landed */
    }
    throw error;
  }
}

function fieldError(path: string, requirement: string): Error {
  return new Error(`${HOST_CONFIG_FILE}: ${path} ${requirement}`);
}
