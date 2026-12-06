import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  copyFileSync,
  realpathSync,
  rmdirSync,
  unlinkSync,
} from "node:fs";
import path from "node:path";
import { globToRegExp, rootPayloadDirs, shouldShip, shouldShipFromRoot, type Manifest } from "./manifest.js";
import { activeBin } from "./product.js";

export function assertDestInTarget(dest: string, targetOh: string, sep: string): void {
  if (dest === targetOh || dest.startsWith(targetOh + sep)) {
    return;
  }
  throw new Error(`${activeBin()}: refusing to write outside target .agro: ` + dest);
}

export function assertDestInRoot(dest: string, targetRoot: string, sep: string): void {
  if (dest === targetRoot || dest.startsWith(targetRoot + sep)) {
    return;
  }
  throw new Error(`${activeBin()}: refusing to write outside target root: ` + dest);
}

function walkFiles(root: string, dir: string, acc: string[]): void {
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const abs = path.resolve(dir, entry.name);
    const st = lstatSync(abs);
    if (st.isSymbolicLink()) {
      continue;
    }
    if (st.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "dist") {
        continue;
      }
      walkFiles(root, abs, acc);
    } else if (st.isFile()) {
      acc.push(path.relative(root, abs).split(path.sep).join("/"));
    }
  }
}

export type CopyAction =
  | "create"
  | "overwrite"
  | "skip-exists"
  | "skip-volatile"
  | "skip-not-in-payload"
  | "remove";

export type CopyReport = (action: CopyAction, rel: string) => void;

export interface CopyOptions {
  force?: boolean;
  dryRun?: boolean;
  skipExisting?: boolean;
}

export interface CopyResult {
  written: number;
  skipped: number;
}

export function copyControlPayload(
  fromOh: string,
  targetOh: string,
  manifest: Manifest | null,
  opts: CopyOptions,
  report?: CopyReport,
): CopyResult {
  const force = opts.force === true;
  const dryRun = opts.dryRun === true;
  const skipExisting = opts.skipExisting === true;

  const relpaths: string[] = [];
  walkFiles(fromOh, fromOh, relpaths);
  relpaths.sort();

  let written = 0;
  let skipped = 0;

  for (const rel of relpaths) {
    const segments = rel.split("/");
    if (segments.includes("node_modules") || segments.includes("dist")) {
      report?.("skip-volatile", rel);
      skipped++;
      continue;
    }
    if (manifest && !shouldShip(rel, manifest)) {
      report?.("skip-not-in-payload", rel);
      skipped++;
      continue;
    }

    const dest = path.join(targetOh, rel);
    assertDestInTarget(dest, targetOh, path.sep);

    const exists = existsSync(dest);
    if (exists && skipExisting && !force) {
      report?.("skip-exists", rel);
      skipped++;
      continue;
    }

    report?.(exists ? "overwrite" : "create", rel);
    written++;

    if (!dryRun) {
      const src = path.join(fromOh, rel);
      mkdirSync(path.dirname(dest), { recursive: true });
      copyFileSync(src, dest);
    }
  }

  return { written, skipped };
}

export function copyRootPayload(
  fromRoot: string,
  targetRoot: string,
  manifest: Manifest | null,
  opts: CopyOptions,
  report?: CopyReport,
): CopyResult {
  if (!manifest || (manifest.rootInclude ?? []).length === 0) {
    return { written: 0, skipped: 0 };
  }

  const force = opts.force === true;
  const dryRun = opts.dryRun === true;
  const skipExisting = opts.skipExisting === true;

  const relpaths: string[] = [];
  for (const dir of rootPayloadDirs(manifest)) {
    const abs = path.join(fromRoot, dir);
    if (!existsSync(abs) || !lstatSync(abs).isDirectory()) {
      continue;
    }
    walkFiles(fromRoot, abs, relpaths);
  }
  relpaths.sort();

  let written = 0;
  let skipped = 0;

  for (const rel of relpaths) {
    const segments = rel.split("/");
    if (segments.includes("node_modules") || segments.includes("dist")) {
      report?.("skip-volatile", rel);
      skipped++;
      continue;
    }
    if (!shouldShipFromRoot(rel, manifest)) {
      report?.("skip-not-in-payload", rel);
      skipped++;
      continue;
    }

    const dest = path.join(targetRoot, rel);
    assertDestInRoot(dest, targetRoot, path.sep);

    const exists = existsSync(dest);
    if (exists && skipExisting && !force) {
      report?.("skip-exists", rel);
      skipped++;
      continue;
    }

    report?.(exists ? "overwrite" : "create", rel);
    written++;

    if (!dryRun) {
      const src = path.join(fromRoot, rel);
      mkdirSync(path.dirname(dest), { recursive: true });
      copyFileSync(src, dest);
    }
  }

  return { written, skipped };
}

function literalPrefix(glob: string): string {
  const segments = glob.split("/");
  const star = segments.findIndex((segment) => segment.includes("*"));
  return (star === -1 ? segments : segments.slice(0, star)).join("/");
}

function retirePrefixes(globs: string[]): string[] {
  const prefixes = [...new Set(globs.map(literalPrefix))].sort();
  return prefixes.filter(
    (prefix) => !prefixes.some((other) => other !== prefix && (other === "" || prefix.startsWith(other + "/"))),
  );
}

function resolvesInPlace(targetOh: string, rootReal: string, rel: string): boolean {
  const abs = rel === "" || rel === "." ? targetOh : path.join(targetOh, rel);
  const expected = rel === "" || rel === "." ? rootReal : path.join(rootReal, rel);
  return realpathSync(abs) === expected;
}

function filesUnder(targetOh: string, rootReal: string, prefix: string): string[] {
  const abs = prefix === "" ? targetOh : path.join(targetOh, prefix);
  assertDestInTarget(abs, targetOh, path.sep);
  if (!existsSync(abs) || !resolvesInPlace(targetOh, rootReal, prefix)) {
    return [];
  }
  const st = lstatSync(abs);
  if (st.isFile()) {
    return [prefix];
  }
  if (!st.isDirectory()) {
    return [];
  }
  const acc: string[] = [];
  walkFiles(targetOh, abs, acc);
  return acc;
}

function retireEntries(manifest: Manifest | null): string[] {
  return ((manifest?.retire ?? []) as unknown[])
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.replace(/\/+$/, ""))
    .filter((entry) => entry !== "");
}

export function invalidRetireEntry(manifest: Manifest | null): string | undefined {
  return retireEntries(manifest).find((entry) => {
    const segments = entry.split("/");
    return (
      segments[0].includes("*") ||
      segments.some((segment) => segment === "" || segment === "." || segment === "..")
    );
  });
}

export interface RetireOptions extends CopyOptions {
  ships?: (rel: string) => boolean;
}

export function retireControlPayload(
  targetOh: string,
  manifest: Manifest | null,
  opts: RetireOptions,
  report?: CopyReport,
): number {
  const invalid = invalidRetireEntry(manifest);
  if (invalid !== undefined) {
    throw new Error(`${activeBin()}: refusing retire entry "${invalid}": the entry must start with a named folder or file`);
  }
  const globs = retireEntries(manifest);
  const ships = opts.ships ?? (() => false);
  const patterns = globs.flatMap((glob) =>
    glob.includes("*") ? [globToRegExp(glob)] : [globToRegExp(glob), globToRegExp(glob + "/**")],
  );
  if (patterns.length === 0 || !existsSync(targetOh) || !lstatSync(targetOh).isDirectory()) {
    return 0;
  }
  const excludes = (manifest?.exclude ?? []).map(globToRegExp);
  const retired = (rel: string): boolean => patterns.some((re) => re.test(rel));
  const excluded = (rel: string): boolean => excludes.some((re) => re.test(rel));

  const rootReal = realpathSync(targetOh);
  const relpaths = [
    ...new Set(retirePrefixes(globs).flatMap((prefix) => filesUnder(targetOh, rootReal, prefix))),
  ].sort();

  let removed = 0;
  const parents = new Set<string>();
  for (const rel of relpaths) {
    if (!retired(rel) || excluded(rel) || ships(rel)) {
      continue;
    }
    const dest = path.join(targetOh, rel);
    assertDestInTarget(dest, targetOh, path.sep);
    if (!resolvesInPlace(targetOh, rootReal, path.posix.dirname(rel))) {
      continue;
    }
    if (!opts.dryRun) {
      unlinkSync(dest);
      parents.add(path.posix.dirname(rel));
    }
    report?.("remove", rel);
    removed++;
  }

  const dirs = new Set<string>();
  for (let dir of parents) {
    while (dir !== "." && retired(dir + "/")) {
      dirs.add(dir);
      dir = path.posix.dirname(dir);
    }
  }
  for (const dir of [...dirs].sort().reverse()) {
    const abs = path.join(targetOh, dir);
    assertDestInTarget(abs, targetOh, path.sep);
    const st = lstatSync(abs);
    if (st.isDirectory() && resolvesInPlace(targetOh, rootReal, dir) && readdirSync(abs).length === 0) {
      rmdirSync(abs);
    }
  }

  return removed;
}
