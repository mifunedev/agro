import { describe, expect, test } from "vitest";
import { spawnSync } from "node:child_process";
import { statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const STATS = fileURLToPath(new URL("../stats.mjs", import.meta.url));
const USAGE = "usage: stats.mjs [--prev-scores <s>,<s>,...] <score> <score> [...]";
const ROUND = ["0.71", "0.72", "0.73", "0.74", "0.75", "0.76", "0.77", "0.68", "0.69", "0.70"];
const ROUND_SUMMARY = ["n: 10", "mean: 0.725", "min: 0.680", "max: 0.770", "sd: 0.030"];

function runStats(args) {
  const result = spawnSync(process.execPath, [STATS, ...args], { encoding: "utf8" });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function expectLines(result, lines) {
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
  expect(result.stdout).toBe(`${lines.join("\n")}\n`);
}

function shifted(scores, thousandths) {
  return scores.map((score) => ((Math.round(Number(score) * 1000) + thousandths) / 1000).toFixed(3));
}

describe("statistics", () => {
  test("stats.mjs is executable", () => {
    expect(statSync(STATS).mode & 0o111).not.toBe(0);
  });

  test("prints n, mean, min, max, and sample sd to 3 decimals", () => {
    expectLines(runStats(ROUND), ROUND_SUMMARY);
  });

  test("uses n - 1 in the sd", () => {
    expectLines(runStats(["0", "1.000"]), ["n: 2", "mean: 0.500", "min: 0.000", "max: 1.000", "sd: 0.707"]);
  });

  test("rounds the mean half up at the third decimal", () => {
    expectLines(runStats(["0.001", "0.002"]), ["n: 2", "mean: 0.002", "min: 0.001", "max: 0.002", "sd: 0.001"]);
  });

  test("prints a zero sd for identical scores", () => {
    expectLines(runStats(["0.8", "0.8", "0.8"]), ["n: 3", "mean: 0.800", "min: 0.800", "max: 0.800", "sd: 0.000"]);
  });
});

describe("decision", () => {
  test("stops when delta is below the spread", () => {
    const previous = ROUND.join(",");
    expectLines(runStats(["--prev-scores", previous, ...shifted(ROUND, 20)]), [
      "n: 10",
      "mean: 0.745",
      "min: 0.700",
      "max: 0.790",
      "sd: 0.030",
      "mean_prev: 0.725",
      "sd_prev: 0.030",
      "spread: 0.030",
      "delta: 0.020",
      "decision: stop",
    ]);
  });

  test("continues when delta exceeds the spread", () => {
    expectLines(runStats([...shifted(ROUND, 40), "--prev-scores", ROUND.join(",")]), [
      "n: 10",
      "mean: 0.765",
      "min: 0.720",
      "max: 0.810",
      "sd: 0.030",
      "mean_prev: 0.725",
      "sd_prev: 0.030",
      "spread: 0.030",
      "delta: 0.040",
      "decision: continue",
    ]);
  });

  test("stops when delta equals the spread", () => {
    expectLines(runStats(["--prev-scores", "0.4,0.6", "0.541", "0.741"]), [
      "n: 2",
      "mean: 0.641",
      "min: 0.541",
      "max: 0.741",
      "sd: 0.141",
      "mean_prev: 0.500",
      "sd_prev: 0.141",
      "spread: 0.141",
      "delta: 0.141",
      "decision: stop",
    ]);
  });

  test("continues when delta exceeds the spread by 0.001", () => {
    expectLines(runStats(["--prev-scores", "0.4,0.6", "0.542", "0.742"]), [
      "n: 2",
      "mean: 0.642",
      "min: 0.542",
      "max: 0.742",
      "sd: 0.141",
      "mean_prev: 0.500",
      "sd_prev: 0.141",
      "spread: 0.141",
      "delta: 0.142",
      "decision: continue",
    ]);
  });

  test("takes the spread from the previous round when its sd is larger", () => {
    expectLines(runStats(["--prev-scores", "0.3,0.7", "0.7", "0.71"]), [
      "n: 2",
      "mean: 0.705",
      "min: 0.700",
      "max: 0.710",
      "sd: 0.007",
      "mean_prev: 0.500",
      "sd_prev: 0.283",
      "spread: 0.283",
      "delta: 0.205",
      "decision: stop",
    ]);
  });

  test("takes the spread from the current round when its sd is larger", () => {
    expectLines(runStats(["--prev-scores", "0.49,0.51", "0.3", "0.9"]), [
      "n: 2",
      "mean: 0.600",
      "min: 0.300",
      "max: 0.900",
      "sd: 0.424",
      "mean_prev: 0.500",
      "sd_prev: 0.014",
      "spread: 0.424",
      "delta: 0.100",
      "decision: stop",
    ]);
  });

  test("computes delta from the rounded means", () => {
    expectLines(runStats(["--prev-scores", "0.700,0.701", "0.701", "0.702"]), [
      "n: 2",
      "mean: 0.702",
      "min: 0.701",
      "max: 0.702",
      "sd: 0.001",
      "mean_prev: 0.701",
      "sd_prev: 0.001",
      "spread: 0.001",
      "delta: 0.001",
      "decision: stop",
    ]);
  });

  test("prints a negative delta and stops", () => {
    expectLines(runStats(["--prev-scores", "0.6,0.7", "0.5", "0.6"]), [
      "n: 2",
      "mean: 0.550",
      "min: 0.500",
      "max: 0.600",
      "sd: 0.071",
      "mean_prev: 0.650",
      "sd_prev: 0.071",
      "spread: 0.071",
      "delta: -0.100",
      "decision: stop",
    ]);
  });

  test("stops on the 3-grader example", () => {
    expectLines(runStats(["--prev-scores", "0.880,0.905,0.871", "0.901", "0.915", "0.894"]), [
      "n: 3",
      "mean: 0.903",
      "min: 0.894",
      "max: 0.915",
      "sd: 0.011",
      "mean_prev: 0.885",
      "sd_prev: 0.018",
      "spread: 0.018",
      "delta: 0.018",
      "decision: stop",
    ]);
  });

  test("prints a zero delta without a sign", () => {
    expectLines(runStats(["--prev-scores", "0.6,0.6", "0.6", "0.6"]), [
      "n: 2",
      "mean: 0.600",
      "min: 0.600",
      "max: 0.600",
      "sd: 0.000",
      "mean_prev: 0.600",
      "sd_prev: 0.000",
      "spread: 0.000",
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
    ["the removed --prev flag", ["--prev", "0.5", "0.5", "0.6"]],
    ["--prev-scores without a value", ["0.5", "0.6", "--prev-scores"]],
    ["--prev-scores with one score", ["--prev-scores", "0.5", "0.5", "0.6"]],
    ["--prev-scores with an empty entry", ["--prev-scores", "0.5,,0.6", "0.5", "0.6"]],
    ["--prev-scores out of range", ["--prev-scores", "0.5,1.5", "0.5", "0.6"]],
    ["--prev-scores with more than 3 decimals", ["--prev-scores", "0.5,0.5001", "0.5", "0.6"]],
    ["--prev-scores given twice", ["--prev-scores", "0.5,0.6", "--prev-scores", "0.5,0.6", "0.5", "0.6"]],
    ["--prev-scores without current scores", ["--prev-scores", "0.5,0.6"]],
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
