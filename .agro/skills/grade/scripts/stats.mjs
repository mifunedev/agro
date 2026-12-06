#!/usr/bin/env node
const USAGE = "usage: stats.mjs [--prev-scores <s>,<s>,...] <score> <score> [...]";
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
  let prevScores = null;
  for (let index = 0; index < argv.length; index++) {
    const token = argv[index];
    if (token === "--prev-scores") {
      if (prevScores !== null) throw new InputError("--prev-scores given more than once");
      const value = argv[++index];
      if (value === undefined) throw new InputError("--prev-scores needs a value");
      prevScores = value.split(",").map((text) => toThousandths(text, "--prev-scores score"));
      if (prevScores.length < 2) throw new InputError("--prev-scores needs at least 2 scores");
    } else if (token.startsWith("--")) {
      throw new InputError(`unknown flag: ${token}`);
    } else {
      scores.push(toThousandths(token, "score"));
    }
  }
  if (scores.length < 2) throw new InputError("give at least 2 scores");
  return { scores, prevScores };
}

function roundedMean(scores) {
  const total = scores.reduce((sum, score) => sum + score, 0);
  const count = scores.length;
  return Math.floor((2 * total + count) / (2 * count));
}

function roundedSampleSd(scores) {
  const count = BigInt(scores.length);
  const total = scores.reduce((sum, score) => sum + BigInt(score), 0n);
  const totalOfSquares = scores.reduce((sum, score) => sum + BigInt(score) * BigInt(score), 0n);
  const numerator = 4n * (count * totalOfSquares - total * total);
  const denominator = count * (count - 1n);
  let root = BigInt(Math.floor(Math.sqrt(Number(numerator) / Number(denominator) / 4)));
  while ((2n * root + 1n) ** 2n * denominator <= numerator) root++;
  while (root > 0n && (2n * root - 1n) ** 2n * denominator > numerator) root--;
  return Number(root);
}

function formatThousandths(value) {
  const sign = value < 0 ? "-" : "";
  const magnitude = Math.abs(value);
  return `${sign}${Math.floor(magnitude / 1000)}.${String(magnitude % 1000).padStart(3, "0")}`;
}

function summarize({ scores, prevScores }) {
  const mean = roundedMean(scores);
  const sd = roundedSampleSd(scores);
  const lines = [
    `n: ${scores.length}`,
    `mean: ${formatThousandths(mean)}`,
    `min: ${formatThousandths(Math.min(...scores))}`,
    `max: ${formatThousandths(Math.max(...scores))}`,
    `sd: ${formatThousandths(sd)}`,
  ];
  if (prevScores !== null) {
    const meanPrev = roundedMean(prevScores);
    const sdPrev = roundedSampleSd(prevScores);
    const spread = Math.max(sdPrev, sd);
    const delta = mean - meanPrev;
    lines.push(`mean_prev: ${formatThousandths(meanPrev)}`);
    lines.push(`sd_prev: ${formatThousandths(sdPrev)}`);
    lines.push(`spread: ${formatThousandths(spread)}`);
    lines.push(`delta: ${formatThousandths(delta)}`);
    lines.push(`decision: ${delta <= spread ? "stop" : "continue"}`);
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
