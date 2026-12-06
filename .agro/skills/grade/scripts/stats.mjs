#!/usr/bin/env node
const USAGE = "usage: stats.mjs [--prev <mean>] <score> <score> [...]";
const SCORE_PATTERN = /^(0(\.\d{1,3})?|1(\.0{1,3})?)$/;

class InputError extends Error {}

function toThousandths(text, label) {
  if (!SCORE_PATTERN.test(text)) {
    throw new InputError(`${label} must be a number from 0 to 1 with at most 3 decimals: ${text}`);
  }
  const [whole, fraction = ""] = text.split(".");
  return Number(whole) * 1000 + Number(fraction.padEnd(3, "0"));
}

function parseArgs(argv) {
  const scores = [];
  let prev = null;
  for (let index = 0; index < argv.length; index++) {
    const token = argv[index];
    if (token === "--prev") {
      if (prev !== null) throw new InputError("--prev given more than once");
      const value = argv[++index];
      if (value === undefined) throw new InputError("--prev needs a value");
      prev = toThousandths(value, "--prev");
    } else if (token.startsWith("--")) {
      throw new InputError(`unknown flag: ${token}`);
    } else {
      scores.push(toThousandths(token, "score"));
    }
  }
  if (scores.length < 2) throw new InputError("give at least 2 scores");
  return { scores, prev };
}

function roundedMean(scores) {
  const total = scores.reduce((sum, score) => sum + score, 0);
  const count = scores.length;
  return Math.floor((2 * total + count) / (2 * count));
}

function roundedPopulationSd(scores) {
  const count = scores.length;
  const total = scores.reduce((sum, score) => sum + score, 0);
  const totalOfSquares = scores.reduce((sum, score) => sum + score * score, 0);
  return Math.round(Math.sqrt(count * totalOfSquares - total * total) / count);
}

function formatThousandths(value) {
  const sign = value < 0 ? "-" : "";
  const magnitude = Math.abs(value);
  return `${sign}${Math.floor(magnitude / 1000)}.${String(magnitude % 1000).padStart(3, "0")}`;
}

function summarize({ scores, prev }) {
  const mean = roundedMean(scores);
  const sd = roundedPopulationSd(scores);
  const lines = [
    `n: ${scores.length}`,
    `mean: ${formatThousandths(mean)}`,
    `min: ${formatThousandths(Math.min(...scores))}`,
    `max: ${formatThousandths(Math.max(...scores))}`,
    `sd: ${formatThousandths(sd)}`,
  ];
  if (prev !== null) {
    const delta = mean - prev;
    lines.push(`delta: ${formatThousandths(delta)}`);
    lines.push(`decision: ${delta <= sd ? "stop" : "continue"}`);
  }
  return lines;
}

try {
  process.stdout.write(`${summarize(parseArgs(process.argv.slice(2))).join("\n")}\n`);
} catch (error) {
  if (!(error instanceof InputError)) throw error;
  process.stderr.write(`stats: ${error.message}\n${USAGE}\n`);
  process.exit(2);
}
