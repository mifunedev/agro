import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const CLI_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const AGRO_JS = join(CLI_DIR, "dist", "agro.js");
const ARGS = [AGRO_JS, "node", "--help"];
const ENV = { ...process.env, AGRO_EXECUTION_TARGET: "docker-compose" };

function helpInFile(): number {
  const dir = mkdtempSync(join(tmpdir(), "agro-cli-pipe-"));
  const path = join(dir, "help.txt");
  const fd = openSync(path, "w");
  try {
    spawnSync(process.execPath, ARGS, { stdio: ["ignore", fd, "ignore"], env: ENV });
  } finally {
    closeSync(fd);
  }
  const bytes = readFileSync(path).length;
  rmSync(dir, { recursive: true, force: true });
  return bytes;
}

const SLOW_PIPE = '"$0" "$@" | (sleep 0.5; wc -c)';

function helpInSlowPipe(): number {
  const result = spawnSync("sh", ["-c", SLOW_PIPE, process.execPath, ...ARGS], { encoding: "utf8", env: ENV });
  return Number(result.stdout.trim());
}

describe("agro node --help through a pipe", { timeout: 60_000 }, () => {
  it("prints the same bytes to a slow pipe as to a file", () => {
    const expected = helpInFile();
    expect(expected).toBeGreaterThan(16_384);
    expect(helpInSlowPipe()).toBe(expected);
  });
});
