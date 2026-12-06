import { describe, expect, test } from "vitest";
import { spawnSync } from "node:child_process";
import { statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const STATS = fileURLToPath(new URL("../stats.mjs", import.meta.url));
const USAGE = "usage: stats.mjs [--prev <mean>] <score> <score> [...]";
const ROUND = ["0.71", "0.72", "0.73", "0.74", "0.75", "0.76", "0.77", "0.68", "0.69", "0.70"];
const ROUND_SUMMARY = ["n: 10", "mean: 0.725", "min: 0.680", "max: 0.770", "sd: 0.029"];

function runStats(args) {
  const result = spawnSync(process.execPath, [STATS, ...args], { encoding: "utf8" });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function expectLines(result, lines) {
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
  expect(result.stdout).toBe(`${lines.join("\n")}\n`);
}

describe("statistics", () => {
  test("stats.mjs is executable", () => {
    expect(statSync(STATS).mode & 0o111).not.toBe(0);
  });

  test("prints n, mean, min, max, and population sd to 3 decimals", () => {
    expectLines(runStats(ROUND), ROUND_SUMMARY);
  });

  test("accepts the bounds 0 and 1 with up to 3 decimals", () => {
    expectLines(runStats(["0", "1.000"]), ["n: 2", "mean: 0.500", "min: 0.000", "max: 1.000", "sd: 0.500"]);
  });

  test("rounds the mean half up at the third decimal", () => {
    expectLines(runStats(["0.001", "0.002"]), ["n: 2", "mean: 0.002", "min: 0.001", "max: 0.002", "sd: 0.001"]);
  });

  test("prints a zero sd for identical scores", () => {
    expectLines(runStats(["0.8", "0.8", "0.8"]), ["n: 3", "mean: 0.800", "min: 0.800", "max: 0.800", "sd: 0.000"]);
  });
});

describe("decision", () => {
  test("stops when delta is below sd", () => {
    expectLines(runStats(["--prev", "0.700", ...ROUND]), [...ROUND_SUMMARY, "delta: 0.025", "decision: stop"]);
  });

  test("stops when delta equals sd", () => {
    expectLines(runStats(["--prev", "0.500", "0.5", "0.7"]), [
      "n: 2",
      "mean: 0.600",
      "min: 0.500",
      "max: 0.700",
      "sd: 0.100",
      "delta: 0.100",
      "decision: stop",
    ]);
  });

  test("continues when delta exceeds sd", () => {
    expectLines(runStats(["--prev", "0.499", "0.5", "0.7"]), [
      "n: 2",
      "mean: 0.600",
      "min: 0.500",
      "max: 0.700",
      "sd: 0.100",
      "delta: 0.101",
      "decision: continue",
    ]);
  });

  test("continues on a large gain", () => {
    expectLines(runStats([...ROUND, "--prev", "0.600"]), [...ROUND_SUMMARY, "delta: 0.125", "decision: continue"]);
  });

  test("prints a negative delta and stops", () => {
    expectLines(runStats(["--prev", "0.700", "0.6", "0.7"]), [
      "n: 2",
      "mean: 0.650",
      "min: 0.600",
      "max: 0.700",
      "sd: 0.050",
      "delta: -0.050",
      "decision: stop",
    ]);
  });

  test("prints a zero delta without a sign", () => {
    expectLines(runStats(["--prev", "0.600", "0.6", "0.6"]), [
      "n: 2",
      "mean: 0.600",
      "min: 0.600",
      "max: 0.600",
      "sd: 0.000",
      "delta: 0.000",
      "decision: stop",
    ]);
  });
});

describe("input rejection", () => {
  test.each([
    ["no scores", []],
    ["one score", ["0.5"]],
    ["a non-numeric score", ["0.5", "abc"]],
    ["a score above 1", ["0.5", "1.001"]],
    ["a negative score", ["0.5", "-0.1"]],
    ["a score with more than 3 decimals", ["0.5", "0.7251"]],
    ["a score without a leading digit", ["0.5", ".5"]],
    ["an unknown flag", ["--rounds", "3", "0.5", "0.6"]],
    ["--prev without a value", ["0.5", "0.6", "--prev"]],
    ["--prev out of range", ["--prev", "1.5", "0.5", "0.6"]],
    ["--prev with more than 3 decimals", ["--prev", "0.5001", "0.5", "0.6"]],
    ["--prev given twice", ["--prev", "0.5", "--prev", "0.6", "0.5", "0.6"]],
  ])("rejects %s with exit 2 and no stdout", (_name, args) => {
    const result = runStats(args);
    expect(result.status).toBe(2);
    expect(result.stdout).toBe("");
    const lines = result.stderr.trimEnd().split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^stats: /);
    expect(lines[1]).toBe(USAGE);
  });
});
