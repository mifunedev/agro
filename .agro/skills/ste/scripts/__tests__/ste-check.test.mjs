import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";

const CHECKER = fileURLToPath(new URL("../ste-check.sh", import.meta.url));
const LONG_SENTENCE = Array.from({ length: 30 }, (_, index) => `word${index}`).join(" ");
const FIXTURE_LINES = [
  "# Fixture",
  "",
  "- Maybe the build is good.",
  `- The ${LONG_SENTENCE} end.`,
  "1. Probably run the script.",
  "",
  "| Name | Value |",
  "| --- | --- |",
  "|---|",
  "| :--- | ---: |",
];
const BULLET_HEDGE_LINE = 3;
const BULLET_LONG_LINE = 4;
const STEP_HEDGE_LINE = 5;
const SEPARATOR_LINES = [8, 9, 10];

function resolveBinary(name) {
  const result = spawnSync("sh", ["-c", `command -v ${name}`], { encoding: "utf8" });
  const found = result.status === 0 ? result.stdout.trim() : "";
  return found ? realpathSync(found) : null;
}

const AWKS = ["mawk", "gawk"].map((name) => ({ name, path: resolveBinary(name) }));

let workDir;
let fixture;
const outputs = new Map();

function runWithAwk(awk) {
  const shimDir = mkdtempSync(join(workDir, `shim-${awk.name}-`));
  symlinkSync(awk.path, join(shimDir, "awk"));
  const result = spawnSync("bash", [CHECKER, fixture], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${shimDir}${delimiter}${process.env.PATH ?? ""}` },
  });
  const findings = result.stdout
    .split("\n")
    .map((line) => line.match(/^.*:(\d+): ([A-Z]+) /))
    .filter(Boolean)
    .map(([, line, rule]) => ({ line: Number(line), rule }));
  return { status: result.status, stderr: result.stderr, findings };
}

function rulesOn(findings, line) {
  return findings.filter((finding) => finding.line === line).map((finding) => finding.rule);
}

describe("ste-check.sh under each awk", () => {
  beforeAll(() => {
    workDir = mkdtempSync(join(tmpdir(), "ste-check-"));
    fixture = join(workDir, "fixture.md");
    writeFileSync(fixture, `${FIXTURE_LINES.join("\n")}\n`);
  });

  afterAll(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  for (const awk of AWKS) {
    test.skipIf(!awk.path)(`${awk.name} flags bullets and steps and skips separator rows`, () => {
      const result = runWithAwk(awk);
      outputs.set(awk.name, result);
      expect(result.stderr).toMatch(/finding\(s\) in 1 file\(s\)/);
      expect(rulesOn(result.findings, BULLET_HEDGE_LINE)).toContain("HEDGE");
      expect(rulesOn(result.findings, BULLET_LONG_LINE)).toContain("LONG");
      expect(rulesOn(result.findings, STEP_HEDGE_LINE)).toContain("HEDGE");
      for (const line of SEPARATOR_LINES) {
        expect(rulesOn(result.findings, line)).toEqual([]);
      }
    });
  }

  test.skipIf(AWKS.some((awk) => !awk.path))("mawk and gawk give the same output", () => {
    const [mawk, gawk] = AWKS.map((awk) => outputs.get(awk.name) ?? runWithAwk(awk));
    expect(mawk.status).toBe(gawk.status);
    expect(mawk.findings).toEqual(gawk.findings);
  });
});
