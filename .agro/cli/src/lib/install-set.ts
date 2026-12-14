export const CLI_DIR = ".agro/cli";
export const CURRENT_LINK = `${CLI_DIR}/current`;
export const BIN_LINK = ".local/bin/agro";
export const BIN_TARGET = `../../${CURRENT_LINK}/node_modules/.bin/agro`;
export const INSTALL_SET = ".agro/install-set.json";
export const CLI_PACKAGE = "@mifune/agro";
export const SAFETY_NET_VERSION = "2.6.8";
export const GUARD_BIN_LINK = ".local/bin/cc-safety-net";
export const GUARD_BIN_TARGET = `../../${CURRENT_LINK}/node_modules/.bin/cc-safety-net`;
export const STAGED_GUARD_MANIFEST = "node_modules/cc-safety-net/package.json";
export const STAGED_GUARD_BIN = "node_modules/.bin/cc-safety-net";

const VERSION = /^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/;
const INTEGRITY = /^sha512-[A-Za-z0-9+/]+={0,2}$/;
const INSTALL_KINDS = ["harnesses", "workspaces"] as const;
const FIELDS = ["version", "integrity", "provenance", "previous", "baselayerContract", ...INSTALL_KINDS] as const;
const SINGLE_LINE = /^[^\r\n]+$/;

export type InstallKind = (typeof INSTALL_KINDS)[number];

export interface InstallSet {
  version: string;
  integrity: string;
  provenance: string;
  previous: string | null;
  baselayerContract: number;
  harnesses?: Record<string, string>;
  workspaces?: Record<string, string>;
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

function isVersionMap(value: unknown): value is Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  return Object.entries(value).every(([name, version]) => name !== "" && typeof version === "string" && SINGLE_LINE.test(version));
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
  const set: InstallSet = { version, integrity, provenance, previous, baselayerContract };
  for (const kind of INSTALL_KINDS) {
    const versions = record[kind];
    if (versions === undefined) continue;
    if (!isVersionMap(versions)) return invalid(`has ${kind} that are not a map of names to versions`);
    set[kind] = versions;
  }
  return { ok: true, value: set };
}

export function serializeInstallSet(set: InstallSet): string {
  const { version, integrity, provenance, previous, baselayerContract, harnesses, workspaces } = set;
  const installs = { ...(harnesses === undefined ? {} : { harnesses }), ...(workspaces === undefined ? {} : { workspaces }) };
  return `${JSON.stringify({ version, integrity, provenance, previous, baselayerContract, ...installs }, null, 2)}\n`;
}

const installSetEditJs = (edit: string) => String.raw`const fs = require("fs");
const [file, kind, name, version] = process.argv.slice(1);
if (!fs.existsSync(file)) process.exit(0);
let set;
try {
  set = JSON.parse(fs.readFileSync(file, "utf8"));
} catch {
  console.error("install-set: " + file + " is not JSON");
  process.exit(1);
}
if (typeof set !== "object" || set === null || Array.isArray(set)) {
  console.error("install-set: " + file + " is not a JSON object");
  process.exit(1);
}
${edit}
fs.writeFileSync(file + ".tmp", JSON.stringify(set, null, 2) + "\n");
fs.renameSync(file + ".tmp", file);`;

const RECORD_INSTALL_JS = installSetEditJs("set[kind] = { ...(set[kind] || {}), [name]: version };");

export function recordInstallArgv(file: string, kind: InstallKind, name: string, version: string): string[] {
  return ["node", "-e", RECORD_INSTALL_JS, file, kind, name, version];
}

const REMOVE_INSTALL_JS = installSetEditJs(
  "if (!Object.hasOwn(set[kind] || {}, name)) process.exit(0);\nconst { [name]: _removed, ...kept } = set[kind];\nset[kind] = kept;",
);

export function removeInstallArgv(file: string, kind: InstallKind, name: string): string[] {
  return ["node", "-e", REMOVE_INSTALL_JS, file, kind, name];
}
