import { randomBytes } from "node:crypto";
import { closeSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { hostStateHome } from "../host-config.js";

export const DESCRIPTIONS_FILE = "hands.json";
export const LOCK_TIMEOUT_MS = 5_000;
export const LOCK_STALE_MS = 30_000;
const LOCK_RETRY_MS = 50;

export type Descriptions = Record<string, string>;

export interface DescriptionStoreOptions {
  env?: NodeJS.ProcessEnv;
  home?: string;
  timeoutMs?: number;
  staleMs?: number;
  retryMs?: number;
}

export class DescriptionStoreError extends Error {}

export function descriptionsPath(env: NodeJS.ProcessEnv = process.env, home: string = homedir()): string {
  return join(hostStateHome(env, home), DESCRIPTIONS_FILE);
}

export function descriptionKey(provider: string, name: string): string {
  return `${provider}:${name}`;
}

function parseDescriptions(path: string, text: string): Descriptions {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (err) {
    throw new DescriptionStoreError(`${path}: malformed JSON (${(err as Error).message})`);
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new DescriptionStoreError(`${path}: expected a JSON object of descriptions`);
  }
  for (const [key, description] of Object.entries(value)) {
    if (typeof description !== "string") {
      throw new DescriptionStoreError(`${path}: description for "${key}" is not a string`);
    }
  }
  return value as Descriptions;
}

function isMissing(err: unknown): boolean {
  return (err as NodeJS.ErrnoException).code === "ENOENT";
}

export function readDescriptions(opts: DescriptionStoreOptions = {}): Descriptions {
  const path = descriptionsPath(opts.env, opts.home);
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (err) {
    if (isMissing(err)) return {};
    throw err;
  }
  return parseDescriptions(path, text);
}

async function readForUpdate(path: string): Promise<Descriptions> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (err) {
    if (isMissing(err)) return {};
    throw err;
  }
  return parseDescriptions(path, text);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function tryCreateLock(lock: string): boolean {
  try {
    closeSync(openSync(lock, "wx"));
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw err;
  }
}

function lockAgeMs(lock: string): number | undefined {
  try {
    return Date.now() - statSync(lock).mtimeMs;
  } catch (err) {
    if (isMissing(err)) return undefined;
    throw err;
  }
}

function removeLock(lock: string): void {
  try {
    unlinkSync(lock);
  } catch (err) {
    if (!isMissing(err)) throw err;
  }
}

async function acquireLock(lock: string, opts: DescriptionStoreOptions): Promise<void> {
  const deadline = Date.now() + (opts.timeoutMs ?? LOCK_TIMEOUT_MS);
  const staleMs = opts.staleMs ?? LOCK_STALE_MS;
  let staleRemoved = false;
  for (;;) {
    if (tryCreateLock(lock)) return;
    const age = lockAgeMs(lock);
    if (!staleRemoved && age !== undefined && age > staleMs) {
      staleRemoved = true;
      removeLock(lock);
      continue;
    }
    if (Date.now() >= deadline) {
      throw new DescriptionStoreError(`timed out waiting for lock ${lock}`);
    }
    await sleep(opts.retryMs ?? LOCK_RETRY_MS);
  }
}

async function update(
  opts: DescriptionStoreOptions,
  change: (descriptions: Descriptions) => Descriptions,
): Promise<Descriptions> {
  const path = descriptionsPath(opts.env, opts.home);
  const dir = dirname(path);
  const lock = `${path}.lock`;
  mkdirSync(dir, { recursive: true });
  await acquireLock(lock, opts);
  try {
    const next = change(await readForUpdate(path));
    const temp = join(dir, `.${DESCRIPTIONS_FILE}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`);
    await writeFile(temp, `${JSON.stringify(next, null, 2)}\n`);
    renameSync(temp, path);
    return next;
  } finally {
    removeLock(lock);
  }
}

export function setDescription(
  provider: string,
  name: string,
  description: string,
  opts: DescriptionStoreOptions = {},
): Promise<Descriptions> {
  return update(opts, (descriptions) => ({ ...descriptions, [descriptionKey(provider, name)]: description }));
}

export function deleteDescription(
  provider: string,
  name: string,
  opts: DescriptionStoreOptions = {},
): Promise<Descriptions> {
  const key = descriptionKey(provider, name);
  return update(opts, (descriptions) => Object.fromEntries(Object.entries(descriptions).filter(([k]) => k !== key)));
}

export function prune(
  provider: string,
  liveNames: Iterable<string>,
  opts: DescriptionStoreOptions = {},
): Promise<Descriptions> {
  const prefix = `${provider}:`;
  const live = new Set(liveNames);
  return update(opts, (descriptions) =>
    Object.fromEntries(
      Object.entries(descriptions).filter(([key]) => !key.startsWith(prefix) || live.has(key.slice(prefix.length))),
    ),
  );
}
