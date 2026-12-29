import { existsSync, lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { messageOf } from '../lib/execution/runner.js';
import { resolveControlDir } from '../lib/layout.js';
import { loadManifest, rootPayloadDirs, shouldShip } from '../lib/manifest.js';
import { findProjectRoot } from '../lib/project.js';
import {
  copyControlPayload,
  copyRootPayload,
  retireControlPayload,
  invalidRetireEntry,
  assertDestInTarget,
  type CopyReport,
} from '../lib/vendor.js';

export { assertDestInTarget };

export interface UpdateIO {
  stdout: (s: string) => void;
  stderr: (s: string) => void;
}

export interface UpdateOptions {
  bin: string;
  targetDir: string;
  fromDir: string;
  force?: boolean;
  dryRun?: boolean;
}

function parseVersion(v: string): [number, number, number] {
  const parts = v.split('.');
  while (parts.length < 3) {
    parts.push('0');
  }
  const seg = (s: string): number => {
    const base = (s ?? '').split(/[-+]/)[0];
    const n = parseInt(base, 10);
    return Number.isNaN(n) ? 0 : n;
  };
  return [seg(parts[0]), seg(parts[1]), seg(parts[2])];
}

function compareVersions(a: string, b: string): number {
  const av = parseVersion(a);
  const bv = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    if (av[i] < bv[i]) return -1;
    if (av[i] > bv[i]) return 1;
  }
  return 0;
}

function readCliVersion(ohDir: string): string {
  const pkgPath = path.resolve(ohDir, 'cli', 'package.json');
  try {
    const parsed = JSON.parse(readFileSync(pkgPath, 'utf8'));
    if (parsed && typeof parsed.version === 'string') {
      return parsed.version;
    }
  } catch {
  }
  return '0.0.0';
}

export async function runUpdate(opts: UpdateOptions, io: UpdateIO): Promise<number> {
  const { bin, targetDir, fromDir, force, dryRun } = opts;
  const dryPrefix = dryRun ? '[dry-run] ' : '';

  try {
    findProjectRoot(targetDir);
    findProjectRoot(fromDir);
  } catch (error) {
    io.stderr(bin + ' update: ' + messageOf(error) + '\n');
    return 1;
  }

  const fromControl = resolveControlDir(fromDir);
  if (!existsSync(fromControl)) {
    io.stderr(
      bin + ' update: update source not found at ' +
        fromControl +
        '. Pass --from <built-AGRO-checkout> or --from-remote [--ref <ref>].\n',
    );
    return 1;
  }

  const targetControl = resolveControlDir(targetDir);
  const targetName = path.basename(targetControl);

  if (fromControl === targetControl) {
    io.stderr(bin + ' update: source and target are the same ' + targetName + '; nothing to update.\n');
    return 1;
  }

  const available = readCliVersion(fromControl);
  const current = readCliVersion(targetControl);
  const cmp = compareVersions(available, current);

  if (cmp < 0 && !force) {
    io.stderr(
      bin + ' update: refusing downgrade (current v' +
        current +
        ' > source v' +
        available +
        '); pass --force to override\n',
    );
    return 1;
  }

  const manifest = loadManifest(fromControl);
  const invalid = invalidRetireEntry(manifest);
  if (invalid !== undefined) {
    io.stderr(
      bin + ' update: refusing retire entry "' + invalid + '": the entry must start with a named folder or file\n',
    );
    return 1;
  }

  const overlay = cmp !== 0 || force === true;
  if (cmp > 0) {
    io.stdout(dryPrefix + 'updating ' + targetName + ': ' + current + ' -> ' + available + '\n');
  } else if (cmp < 0) {
    io.stdout(
      dryPrefix + bin + ' update: downgrading ' + targetName + ': ' + current + ' -> ' + available + ' (--force)\n',
    );
  } else if (overlay) {
    io.stdout(dryPrefix + bin + ' update: re-overlay (v' + current + ', --force)\n');
  }

  if (manifest === null && overlay) {
    io.stdout(
      dryPrefix +
        bin + ' update: no ' + targetName + '/manifest.json in source; overlaying all of ' + targetName + '/ (whole-tree mode)\n',
    );
  }

  let created = 0;
  let overwritten = 0;

  const report: CopyReport = (action, rel) => {
    switch (action) {
      case 'create':
        io.stdout(dryPrefix + 'create ' + rel + '\n');
        created++;
        break;
      case 'overwrite':
        io.stdout(dryPrefix + 'overwrite ' + rel + '\n');
        overwritten++;
        break;
      case 'skip-volatile':
        io.stdout(dryPrefix + 'skip ' + rel + ' (volatile)\n');
        break;
      case 'skip-not-in-payload':
        io.stdout(dryPrefix + 'skip ' + rel + ' (not in payload)\n');
        break;
      case 'skip-exists':
        io.stdout(dryPrefix + 'skip ' + rel + ' (exists)\n');
        break;
      case 'remove':
        io.stdout(dryPrefix + 'remove ' + rel + '\n');
        break;
    }
  };

  const ships = (rel: string): boolean => {
    const src = path.join(fromControl, rel);
    return manifest !== null && shouldShip(rel, manifest) && existsSync(src) && lstatSync(src).isFile();
  };
  const removed = retireControlPayload(targetControl, manifest, { dryRun, ships }, report);

  if (!overlay) {
    if (removed > 0) {
      io.stdout(dryPrefix + bin + ' update: ' + removed + ' removed\n');
    }
    io.stdout(dryPrefix + bin + ' update: already up to date (v' + current + ')\n');
    return 0;
  }

  const { skipped } = copyControlPayload(fromControl, targetControl, manifest, { force, dryRun }, report);

  const rootResult = copyRootPayload(
    path.resolve(fromDir),
    path.resolve(targetDir),
    manifest,
    { force, dryRun },
    report,
  );

  for (const dir of rootPayloadDirs(manifest ?? { include: [], exclude: [] })) {
    const stranded = path.join(targetControl, dir);
    if (existsSync(stranded)) {
      io.stdout(
        dryPrefix +
          bin + ' update: ' +
          path.join(targetName, dir) +
          ' still exists from a pre-move install and is no longer read; move any local edits into ' +
          dir +
          '/ and delete it\n',
      );
    }
  }

  io.stdout(
    dryPrefix +
      bin + ' update: ' +
      created +
      ' created, ' +
      overwritten +
      ' overwritten, ' +
      removed +
      ' removed, ' +
      (skipped + rootResult.skipped) +
      ' skipped\n',
  );

  return 0;
}
