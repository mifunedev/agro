import { readFileSync } from "node:fs";
import { join } from "node:path";

const [reportsDirectory] = process.argv.slice(2);
if (!reportsDirectory) {
  console.error("usage: gaps.mjs <reports directory>");
  process.exit(2);
}

const rubricPath = new URL("../rubric-v2.md", import.meta.url);
const graderSlots = [1, 2, 3, 4, 5];
const rounds = {
  baseline: { directory: "r0-v2", prefix: "A" },
  D1: { directory: "d1", prefix: "B" },
  P1: { directory: "p1", prefix: "C" },
};
const itemsBCDFromC16ReportLines = {
  baseline: { claude: [1, 1, 1], codex: [1, 1, 1] },
  D1: { claude: [0.5, 0.5, 0], codex: [0.5, 0, 0] },
  P1: { claude: [1, 1, 1], codex: [1, 1, 1] },
};
const codexSlot = 5;

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const sampleDeviation = (values) =>
  Math.sqrt(values.reduce((sum, value) => sum + (value - mean(values)) ** 2, 0) / (values.length - 1));
const format = (value) => value.toFixed(3);

const weights = Object.fromEntries(
  [...readFileSync(rubricPath, "utf8").matchAll(/^\| (C\d+) \|[^|]*\| (0\.\d+) \|$/gm)].map(
    ([, criterion, weight]) => [criterion, Math.round(Number(weight) * 100)],
  ),
);

function readScores(roundName, slot) {
  const { directory, prefix } = rounds[roundName];
  const report = readFileSync(join(reportsDirectory, directory, `${prefix}-G${slot}.txt`), "utf8");
  return Object.fromEntries(
    [...report.matchAll(/^(C\d+):\s*([\d.]+)/gm)].map(([, criterion, score]) => [criterion, Number(score)]),
  );
}

function weightedMean(scores, excludedCriteria = []) {
  const included = Object.keys(weights).filter((criterion) => !excludedCriteria.includes(criterion));
  const weightSum = included.reduce((sum, criterion) => sum + weights[criterion], 0);
  return included.reduce((sum, criterion) => sum + weights[criterion] * scores[criterion], 0) / weightSum;
}

const variants = {
  full: (scores) => weightedMean(scores),
  withoutC16: (scores) => weightedMean(scores, ["C16"]),
  C16onlyBCD: (scores, itemsBCD) => weightedMean({ ...scores, C16: mean(itemsBCD) }),
  withoutC18: (scores) => weightedMean(scores, ["C18"]),
  withoutC16C18: (scores) => weightedMean(scores, ["C16", "C18"]),
};

function roundTotals(roundName, variant) {
  return graderSlots.map((slot) => {
    const family = slot === codexSlot ? "codex" : "claude";
    return variant(readScores(roundName, slot), itemsBCDFromC16ReportLines[roundName][family]);
  });
}

for (const [variantName, variant] of Object.entries(variants)) {
  const baseline = roundTotals("baseline", variant);
  for (const roundName of ["D1", "P1"]) {
    const compared = roundTotals(roundName, variant);
    const gap = mean(baseline) - mean(compared);
    const spread = Math.max(sampleDeviation(baseline), sampleDeviation(compared));
    const baselineMinimum = Math.min(...baseline);
    const comparedMaximum = Math.max(...compared);
    console.log(
      `${variantName} baseline-${roundName}`,
      `means ${format(mean(baseline))} ${format(mean(compared))}`,
      `gap ${format(gap)} spread ${format(spread)} ${gap > spread ? "PASS" : "FAIL"}`,
      `ranges ${format(baselineMinimum)} ${format(comparedMaximum)}`,
      comparedMaximum < baselineMinimum ? "separate" : "touch/overlap",
    );
  }
}
