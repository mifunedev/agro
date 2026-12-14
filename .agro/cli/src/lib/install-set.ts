export const CLI_DIR = ".agro/cli";
export const CURRENT_LINK = `${CLI_DIR}/current`;
export const BIN_LINK = ".local/bin/agro";
export const BIN_TARGET = `../../${CURRENT_LINK}/node_modules/.bin/agro`;
export const INSTALL_SET = ".agro/install-set.json";
export const CLI_PACKAGE = "@mifune/agro";

const VERSION = /^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/;
const INTEGRITY = /^sha512-[A-Za-z0-9+/]+={0,2}$/;
const FIELDS = ["version", "integrity", "provenance", "previous", "baselayerContract"] as const;

export interface InstallSet {
  version: string;
  integrity: string;
  provenance: string;
  previous: string | null;
  baselayerContract: number;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

export function isCliVersion(value: unknown): value is string {
  return typeof value === "string" && VERSION.test(value);
}

export function stagedDir(version: string): string {
  return `${CLI_DIR}/${version}`;
}

function invalid(reason: string): Parsed<InstallSet> {
  return { ok: false, error: `install-set.json ${reason}` };
}

export function parseInstallSet(text: string): Parsed<InstallSet> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return invalid("is not JSON");
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return invalid("is not a JSON object");
  const record = raw as Record<string, unknown>;
  const extra = Object.keys(record).find((key) => !(FIELDS as readonly string[]).includes(key));
  if (extra !== undefined) return invalid(`has the unknown field ${extra}`);
  const { version, integrity, provenance, previous, baselayerContract } = record;
  if (!isCliVersion(version)) return invalid("has no valid version");
  if (typeof integrity !== "string" || !INTEGRITY.test(integrity)) return invalid("has no sha512 integrity");
  if (typeof provenance !== "string" || provenance === "") return invalid("has no provenance");
  if (previous !== null && !isCliVersion(previous)) return invalid("has a previous that is neither null nor a version");
  if (typeof baselayerContract !== "number" || !Number.isSafeInteger(baselayerContract) || baselayerContract < 1) {
    return invalid("has no positive integer baselayerContract");
  }
  return { ok: true, value: { version, integrity, provenance, previous, baselayerContract } };
}

export function serializeInstallSet(set: InstallSet): string {
  const { version, integrity, provenance, previous, baselayerContract } = set;
  return `${JSON.stringify({ version, integrity, provenance, previous, baselayerContract }, null, 2)}\n`;
}
