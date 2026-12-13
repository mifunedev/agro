import { afterAll, describe, expect, test } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const REPORTS = fileURLToPath(new URL("../reports.mjs", import.meta.url));
const USAGE = "usage: reports.mjs <rubric.md> <report> [<report> ...]";
const DIR = mkdtempSync(join(tmpdir(), "grade-reports-"));
let fileCount = 0;

afterAll(() => rmSync(DIR, { recursive: true, force: true }));

function writeFile(text) {
  const path = join(DIR, `file-${++fileCount}.md`);
  writeFileSync(path, text);
  return path;
}

function rubric(weights) {
  const rows = weights.map((weight, index) => `| C${index + 1} | Criterion ${index + 1} | ${weight} |`);
  return writeFile(["# Rubric", "", "| ID | Criterion | Weight |", "| --- | --- | ---: |", ...rows, "", "### C1 — Criterion 1 (0.50)", ""].join("\n"));
}

function report(grader, score, criteria, reason = "reason with 0.999 inside") {
  const lines = [`grader: ${grader}`, `score: ${score}`];
  for (const [id, value] of criteria) lines.push(`${id}: ${value} — ${reason}`);
  lines.push("top_gaps:", "1. C2 — gap", "citation_errors: none");
  return writeFile(`${lines.join("\n")}\n`);
}

const RUBRIC = rubric(["0.50", "0.30", "0.20"]);
const CRITERIA = [["C1", "0.800"], ["C2", "0.600"], ["C3", "0.900"]];

function runReports(args) {
  const result = spawnSync(process.execPath, [REPORTS, ...args], { encoding: "utf8" });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function expectInvalid(result) {
  expect(result.status).toBe(2);
  expect(result.stdout).toBe("");
  const lines = result.stderr.trimEnd().split("\n");
  expect(lines).toHaveLength(2);
  expect(lines[0]).toMatch(/^reports: /);
  expect(lines[1]).toBe(USAGE);
}

describe("accepted reports", () => {
  test("reports.mjs is executable", () => {
    expect(statSync(REPORTS).mode & 0o111).not.toBe(0);
  });

  test("accepts a report whose total matches the weighted sum", () => {
    const result = runReports([RUBRIC, report("g1", "0.760", CRITERIA)]);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(
      ["g1 stated 0.760 computed 0.760 diff 0.000 ok", "mean C1 0.800", "mean C2 0.600", "mean C3 0.900", "totals 0.760", ""].join("\n"),
    );
  });

  test("accepts a total off by 0.002", () => {
    const result = runReports([RUBRIC, report("g1", "0.762", CRITERIA)]);
    expect(result.status).toBe(0);
    expect(result.stdout.split("\n")[0]).toBe("g1 stated 0.762 computed 0.760 diff 0.002 ok");
  });

  test("rounds the weighted sum half up", () => {
    const result = runReports([RUBRIC, report("g1", "0.761", [["C1", "0.801"], ["C2", "0.600"], ["C3", "0.900"]])]);
    expect(result.status).toBe(0);
    expect(result.stdout.split("\n")[0]).toBe("g1 stated 0.761 computed 0.761 diff 0.000 ok");
  });

  test("parses HTML-escaped reasons like the unescaped report", () => {
    const plain = runReports([RUBRIC, report("g1", "0.760", CRITERIA, "a <b> & 0.999 c")]);
    const escaped = runReports([RUBRIC, report("g1", "0.760", CRITERIA, "a &lt;b&gt; &amp; 0.999 c")]);
    expect(escaped.stderr).toBe("");
    expect(escaped.status).toBe(0);
    expect(escaped.stdout.split("\n")[0]).toBe("g1 stated 0.760 computed 0.760 diff 0.000 ok");
    expect(plain.status).toBe(0);
    expect(escaped.stdout).toBe(plain.stdout);
    expect(escaped.stdout).toContain("mean C1 0.800\nmean C2 0.600\nmean C3 0.900\ntotals 0.760\n");
  });

  test("prints the per-criterion means and the totals of the accepted reports", () => {
    const result = runReports([
      RUBRIC,
      report("g1", "0.760", CRITERIA),
      report("g2", "0.590", [["C1", "0.700"], ["C2", "0.300"], ["C3", "0.750"]]),
      report("g3", "0.500", CRITERIA),
    ]);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe(
      [
        "g1 stated 0.760 computed 0.760 diff 0.000 ok",
        "g2 stated 0.590 computed 0.590 diff 0.000 ok",
        "g3 stated 0.500 computed 0.760 diff 0.260 reject: stated total differs from the weighted sum by more than 0.002",
        "mean C1 0.750",
        "mean C2 0.450",
        "mean C3 0.825",
        "totals 0.760 0.590",
        "",
      ].join("\n"),
    );
  });
});

describe("rejected reports", () => {
  test("rejects a total off by 0.003 with exit 1", () => {
    const result = runReports([RUBRIC, report("g1", "0.763", CRITERIA)]);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe(
      ["g1 stated 0.763 computed 0.760 diff 0.003 reject: stated total differs from the weighted sum by more than 0.002", "totals", ""].join("\n"),
    );
  });

  test.each([
    ["a missing criterion", report("g1", "0.760", CRITERIA.slice(0, 2)), "g1 reject: missing C3"],
    ["a duplicate criterion", report("g1", "0.760", [...CRITERIA, ["C2", "0.600"]]), "g1 reject: duplicate C2"],
    ["an unknown criterion", report("g1", "0.760", [...CRITERIA, ["C4", "0.600"]]), "g1 reject: unknown criterion C4"],
    [
      "a criterion score above 1",
      report("g1", "0.760", [["C1", "1.200"], ...CRITERIA.slice(1)]),
      "g1 reject: C1 must be a number from 0 to 1 with at most 3 decimals: 1.200",
    ],
    [
      "a criterion score with 4 decimals",
      report("g1", "0.760", [["C1", "0.8000"], ...CRITERIA.slice(1)]),
      "g1 reject: C1 must be a number from 0 to 1 with at most 3 decimals: 0.8000",
    ],
    ["a total with 4 decimals", report("g1", "0.7600", CRITERIA), "g1 reject: score must be a number from 0 to 1 with at most 3 decimals: 0.7600"],
    ["a missing score line", writeFile("grader: g1\nC1: 0.8\nC2: 0.6\nC3: 0.9\n"), "g1 reject: missing score line"],
    [
      "a duplicate grader line",
      writeFile("grader: g1\ngrader: g1\nscore: 0.760\nC1: 0.8\nC2: 0.6\nC3: 0.9\n"),
      "g1 reject: duplicate grader line",
    ],
    [
      "a duplicate score line",
      writeFile("grader: g1\nscore: 0.760\nscore: 0.760\nC1: 0.8\nC2: 0.6\nC3: 0.9\n"),
      "g1 reject: duplicate score line",
    ],
  ])("rejects %s as a format error with exit 1", (_name, path, line) => {
    const result = runReports([RUBRIC, path]);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe(`${line}\ntotals\n`);
  });

  test("names a report without a grader line by its path", () => {
    const path = writeFile("score: 0.760\nC1: 0.8\nC2: 0.6\nC3: 0.9\n");
    const result = runReports([RUBRIC, path]);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe(`${path} reject: missing grader line\ntotals\n`);
  });
});

describe("invalid input", () => {
  test.each([
    ["no arguments", () => []],
    ["no reports", () => [RUBRIC]],
    ["an unreadable rubric", () => [join(DIR, "missing.md"), report("g1", "0.760", CRITERIA)]],
    ["an unreadable report", () => [RUBRIC, join(DIR, "missing.txt")]],
    ["weights that sum to 0.99", () => [rubric(["0.50", "0.30", "0.19"]), report("g1", "0.760", CRITERIA)]],
    ["weights that sum to 1.01", () => [rubric(["0.50", "0.30", "0.21"]), report("g1", "0.760", CRITERIA)]],
    ["a weight that is not a multiple of 0.01", () => [rubric(["0.505", "0.30", "0.195"]), report("g1", "0.760", CRITERIA)]],
    ["a rubric without a criteria table", () => [writeFile("# Rubric\n"), report("g1", "0.760", CRITERIA)]],
    [
      "a rubric that lists a criterion twice",
      () => [writeFile("| C1 | A | 0.50 |\n| C1 | B | 0.50 |\n"), report("g1", "0.760", CRITERIA)],
    ],
  ])("rejects %s with exit 2 and no stdout", (_name, args) => {
    expectInvalid(runReports(args()));
  });
});
