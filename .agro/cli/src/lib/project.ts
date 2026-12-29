import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { statSync } from "node:fs";
import { assertTrustedRoot } from "./host-config.js";
import { resolveControlDir } from "./layout.js";
import { activeBin } from "./product.js";

export function isDirectory(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isDirectory() === true;
}

export function resolveProjectRoot(
  startDir: string = process.cwd(),
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
): string {
  let dir = resolve(startDir);
  for (;;) {
    assertTrustedRoot(dir, env, home);
    if (isDirectory(resolveControlDir(dir))) return dir;
    const parent = dirname(dir);
    if (parent === dir) {
      throw new Error(`not an AGRO-equipped repo — run \`${activeBin()} vendor\` first`);
    }
    dir = parent;
  }
}
