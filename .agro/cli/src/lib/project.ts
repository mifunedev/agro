import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { statSync } from "node:fs";
import { assertTrustedRoot } from "./host-config.js";
import { resolveControlDir } from "./layout.js";
import { activeBin } from "./product.js";

export function isDirectory(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isDirectory() === true;
}

export function resolveProjectRoot(...args: Parameters<typeof findProjectRoot>): string {
  const root = findProjectRoot(...args);
  if (root === undefined) throw new Error(`not an AGRO-equipped repo — run \`${activeBin()} vendor\` first`);
  return root;
}

export function findProjectRoot(
  startDir: string = process.cwd(),
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
): string | undefined {
  let dir = resolve(startDir);
  for (;;) {
    assertTrustedRoot(dir, env, home);
    if (isDirectory(resolveControlDir(dir))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}
