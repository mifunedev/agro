import { describe, expect, it } from "vitest";
import { spawn, spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

const STDERR_BYTES = 300_000;

function helpWithClosedStdoutAndSlowStderr(): Promise<{ code: number | null; stderrBytes: number }> {
  const dir = mkdtempSync(join(tmpdir(), "agro-cli-pipe-"));
  const preload = join(dir, "stderr.mjs");
  writeFileSync(preload, `process.stderr.write("e".repeat(${STDERR_BYTES}));\n`);
  const child = spawn(process.execPath, ["--import", preload, ...ARGS], { stdio: ["ignore", "pipe", "pipe"], env: ENV });
  child.stdout.destroy();
  let stderrBytes = 0;
  child.stderr.on("data", (chunk: Buffer) => {
    stderrBytes += chunk.length;
  });
  child.stderr.pause();
  const timer = setTimeout(() => child.stderr.resume(), 500);
  return new Promise((resolve) => {
    child.on("close", (code) => {
      clearTimeout(timer);
      rmSync(dir, { recursive: true, force: true });
      resolve({ code, stderrBytes });
    });
  });
}

describe("agro node --help through a pipe", { timeout: 60_000 }, () => {
  it("prints the same bytes to a slow pipe as to a file", () => {
    const expected = helpInFile();
    expect(expected).toBeGreaterThan(16_384);
    expect(helpInSlowPipe()).toBe(expected);
  });

  it("exits 0 and flushes stderr when the stdout reader closes early", async () => {
    expect(await helpWithClosedStdoutAndSlowStderr()).toEqual({ code: 0, stderrBytes: STDERR_BYTES });
  });
});
