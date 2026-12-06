#!/usr/bin/env node
import { readFileSync } from "node:fs";

const USAGE = "usage: reports.mjs <rubric.md> <report> [<report> ...]";
const SCORE_PATTERN = /^(0(\.\d{1,3})?|1(\.0{1,3})?)$/;
const WEIGHT_ROW = /^\|\s*C(\d+)\s*\|[^|]*\|\s*([0-9]+(?:\.[0-9]+)?)\s*\|\s*$/;
const TOLERANCE = 2;

class InputError extends Error {}
class FormatError extends Error {}

function readText(path) {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    throw new InputError(`cannot read ${path}: ${error.code ?? error.message}`);
  }
}

function toHundredths(text, id) {
  const [whole, fraction = ""] = text.split(".");
  if (fraction.slice(2).replace(/0/g, "") !== "") {
    throw new InputError(`weight of C${id} is not a multiple of 0.01: ${text}`);
  }
  return Number(whole) * 100 + Number(fraction.slice(0, 2).padEnd(2, "0"));
}

function parseRubric(path) {
  const weights = new Map();
  for (const line of readText(path).split("\n")) {
    const match = WEIGHT_ROW.exec(line.trim());
    if (!match) continue;
    const id = Number(match[1]);
    if (weights.has(id)) throw new InputError(`rubric lists C${id} more than once`);
    weights.set(id, toHundredths(match[2], id));
  }
  if (weights.size === 0) throw new InputError(`no criteria table rows in ${path}`);
  const total = [...weights.values()].reduce((sum, weight) => sum + weight, 0);
  if (total !== 100) throw new InputError(`rubric weights sum to ${formatHundredths(total)}, not 1.00`);
  return new Map([...weights.entries()].sort(([a], [b]) => a - b));
}

function toThousandths(text, label) {
  if (!SCORE_PATTERN.test(text)) {
    throw new FormatError(`${label} must be a number from 0 to 1 with at most 3 decimals: ${text}`);
  }
  const [whole, fraction = ""] = text.split(".");
  return Number(whole) * 1000 + Number(fraction.padEnd(3, "0"));
}

function firstNumber(rest) {
  const match = /^\s*([-+]?[0-9.]+)/.exec(rest);
  return match ? match[1] : rest.trim();
}

function parseReport(text, weights) {
  let grader = null;
  let stated = null;
  const scores = new Map();
  const problems = [];
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    const criterion = /^C(\d+):(.*)$/.exec(line);
    if (line.startsWith("grader:")) {
      if (grader !== null) problems.push("duplicate grader line");
      grader = line.slice("grader:".length).trim();
    } else if (line.startsWith("score:")) {
      if (stated !== null) problems.push("duplicate score line");
      stated = firstNumber(line.slice("score:".length));
    } else if (criterion) {
      const id = Number(criterion[1]);
      if (!weights.has(id)) problems.push(`unknown criterion C${id}`);
      else if (scores.has(id)) problems.push(`duplicate C${id}`);
      else scores.set(id, firstNumber(criterion[2]));
    }
  }
  return { grader, stated, scores, problems };
}

function checkReport(path, weights) {
  const { grader, stated, scores, problems } = parseReport(readText(path), weights);
  const label = grader || path;
  try {
    if (!grader) throw new FormatError("missing grader line");
    if (problems.length > 0) throw new FormatError(problems[0]);
    if (stated === null) throw new FormatError("missing score line");
    for (const id of weights.keys()) {
      if (!scores.has(id)) throw new FormatError(`missing C${id}`);
    }
    const statedTotal = toThousandths(stated, "score");
    const criterionScores = new Map();
    for (const [id, text] of scores) criterionScores.set(id, toThousandths(text, `C${id}`));
    let weighted = 0;
    for (const [id, weight] of weights) weighted += weight * criterionScores.get(id);
    const computed = Math.floor((weighted + 50) / 100);
    const diff = Math.abs(statedTotal - computed);
    const head = `${label} stated ${formatThousandths(statedTotal)} computed ${formatThousandths(computed)} diff ${formatThousandths(diff)}`;
    if (diff > TOLERANCE) {
      return { accepted: false, line: `${head} reject: stated total differs from the weighted sum by more than 0.002` };
    }
    return { accepted: true, line: `${head} ok`, statedTotal, criterionScores };
  } catch (error) {
    if (!(error instanceof FormatError)) throw error;
    return { accepted: false, line: `${label} reject: ${error.message}` };
  }
}

function formatThousandths(value) {
  return `${Math.floor(value / 1000)}.${String(value % 1000).padStart(3, "0")}`;
}

function formatHundredths(value) {
  return `${Math.floor(value / 100)}.${String(value % 100).padStart(2, "0")}`;
}

function roundedMean(values) {
  const total = values.reduce((sum, value) => sum + value, 0);
  return Math.floor((2 * total + values.length) / (2 * values.length));
}

function run(argv) {
  if (argv.length < 2) throw new InputError(argv.length === 0 ? "give a rubric and at least 1 report" : "give at least 1 report");
  const [rubricPath, ...reportPaths] = argv;
  const weights = parseRubric(rubricPath);
  for (const path of reportPaths) readText(path);
  const results = reportPaths.map((path) => checkReport(path, weights));
  const accepted = results.filter((result) => result.accepted);
  const lines = results.map((result) => result.line);
  if (accepted.length > 0) {
    for (const id of weights.keys()) {
      const mean = roundedMean(accepted.map((result) => result.criterionScores.get(id)));
      lines.push(`mean C${id} ${formatThousandths(mean)}`);
    }
  }
  lines.push(["totals", ...accepted.map((result) => formatThousandths(result.statedTotal))].join(" "));
  return { lines, allAccepted: accepted.length === results.length };
}

try {
  const { lines, allAccepted } = run(process.argv.slice(2));
  process.stdout.write(`${lines.join("\n")}\n`);
  process.exit(allAccepted ? 0 : 1);
} catch (error) {
  if (!(error instanceof InputError)) throw error;
  process.stderr.write(`reports: ${error.message}\n${USAGE}\n`);
  process.exit(2);
}
