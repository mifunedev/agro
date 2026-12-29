#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

const HELP = `Usage: node summarize.mjs --runs <runs.jsonl> --queries <queries.json> [--json]

Prints the trigger rate of each query and of each group.
A should query passes above 0.5. A should-not query passes below 0.5.
A read-only-hit is a valid run that did not load the skill.
An error is not a valid run. For each (query, run) pair, the last record that
is not an error counts.

  --runs <file>      records from run.mjs (required)
  --queries <file>   the query set (required)
  --json             print JSON
  --help             print this text

Exit codes: 0 each query has a valid run, 1 one or more queries have none,
2 usage error.

Example:
  node summarize.mjs --runs results/runs.jsonl --queries queries.json
`;

function usageError(message) {
  process.stderr.write(`${message}\nRun with --help for the flags.\n`);
  process.exit(2);
}

function readOptions() {
  let values;
  try {
    ({ values } = parseArgs({
      options: {
        runs: { type: "string" },
        queries: { type: "string" },
        json: { type: "boolean", default: false },
        help: { type: "boolean", default: false },
      },
    }));
  } catch (error) {
    usageError(error.message);
  }
  if (values.help) {
    process.stdout.write(HELP);
    process.exit(0);
  }
  for (const name of ["runs", "queries"]) {
    if (!values[name]) usageError(`--${name} is missing.`);
  }
  return values;
}

function load(file, parse) {
  try {
    return parse(readFileSync(file, "utf8"));
  } catch (error) {
    usageError(`Cannot read "${file}": ${error.message}`);
  }
}

const ratio = (part, whole) => (whole === 0 ? null : part / whole);
const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);
const show = (value) => (value === null ? "n/a" : value.toFixed(2));

function latestByPair(records) {
  const pairs = new Map();
  for (const record of records) {
    const key = `${record.query_id}#${record.run}`;
    if (record.outcome !== "error" || !pairs.has(key)) pairs.set(key, record);
  }
  return [...pairs.values()];
}

function summarizeQuery(query, records) {
  const own = records.filter((record) => record.query_id === query.id);
  const valid = own.filter((record) => record.outcome !== "error");
  const loads = valid.filter((record) => record.outcome === "loaded").length;
  const rate = ratio(loads, valid.length);
  const passes = query.group === "should" ? rate > 0.5 : rate < 0.5;
  return {
    id: query.id,
    group: query.group,
    kind: query.kind,
    expected_owner: query.expected_owner,
    loads,
    valid_runs: valid.length,
    rate,
    pass: rate === null ? null : passes,
    read_only_hits: valid.filter((record) => record.outcome === "read-only-hit").length,
    errors: own.length - valid.length,
    other_skills: [...new Set(valid.flatMap((record) => record.other_skills))],
  };
}

function summarizeGroup(rows, group) {
  const own = rows.filter((row) => row.group === group);
  const measured = own.filter((row) => row.rate !== null);
  const hits = measured.filter((row) => row.pass === (group === "should")).length;
  return {
    loads: sum(own, "loads"),
    valid_runs: sum(own, "valid_runs"),
    run_hit_rate: ratio(sum(own, "loads"), sum(own, "valid_runs")),
    query_hits: hits,
    measured_queries: measured.length,
    queries: own.length,
    query_hit_rate: ratio(hits, measured.length),
    read_only_hits: sum(own, "read_only_hits"),
    errors: sum(own, "errors"),
  };
}

const options = readOptions();
const queries = load(options.queries, JSON.parse);
const records = load(options.runs, (text) => text.split("\n").filter(Boolean).map((line) => JSON.parse(line)));
if (!Array.isArray(queries) || queries.some(({ group }) => group !== "should" && group !== "should-not")) {
  usageError(`"${options.queries}" must be an array. Each group must be "should" or "should-not".`);
}
const unknown = [...new Set(records.map(({ query_id }) => query_id))].filter(
  (id) => !queries.some((query) => query.id === id),
);
if (unknown.length > 0) usageError(`The runs have ids that the query set does not have: ${unknown.join(", ")}`);

const pairs = latestByPair(records);
const rows = queries.map((query) => summarizeQuery(query, pairs));
const should = summarizeGroup(rows, "should");
const shouldNot = summarizeGroup(rows, "should-not");
const ids = (test) => rows.filter(test).map(({ id }) => id);
const summary = {
  queries: rows,
  groups: { should, "should-not": shouldNot },
  runs: {
    precision: ratio(should.loads, should.loads + shouldNot.loads),
    recall: should.run_hit_rate,
  },
  query_level: {
    precision: ratio(should.query_hits, should.query_hits + shouldNot.query_hits),
    recall: should.query_hit_rate,
  },
  unresolved_errors: should.errors + shouldNot.errors,
  error_records: records.filter(({ outcome }) => outcome === "error").length,
  missed: ids((row) => row.group === "should" && row.pass === false),
  false_triggers: ids((row) => row.group === "should-not" && row.pass === false),
  without_valid_runs: ids((row) => row.rate === null),
};

function printText() {
  const lines = ["| Query | Group | Loads/valid | Rate | Result | Read only | Errors | Other skills |", "|---|---|---|---|---|---|---|---|"];
  for (const row of rows) {
    const result = row.pass === null ? "no valid run" : row.pass ? "pass" : "FAIL";
    lines.push(
      `| ${row.id} | ${row.group} | ${row.loads}/${row.valid_runs} | ${show(row.rate)} | ${result} | ${row.read_only_hits} | ${row.errors} | ${row.other_skills.join(", ") || "-"} |`,
    );
  }
  lines.push("");
  for (const [name, group] of Object.entries(summary.groups)) {
    lines.push(
      `${name}: runs ${group.loads}/${group.valid_runs} = ${show(group.run_hit_rate)}, queries ${group.query_hits}/${group.measured_queries} = ${show(group.query_hit_rate)}, read-only hits ${group.read_only_hits}, errors ${group.errors}`,
    );
  }
  for (const [name, level] of [["runs", summary.runs], ["queries", summary.query_level]]) {
    lines.push(`Over ${name}: precision ${show(level.precision)}, recall ${show(level.recall)}`);
  }
  lines.push(`Errors: ${summary.unresolved_errors} unresolved pairs, ${summary.error_records} error records`);
  lines.push(`Missed: ${summary.missed.join(", ") || "none"}`);
  lines.push(`False triggers: ${summary.false_triggers.join(", ") || "none"}`);
  lines.push(`Without valid runs: ${summary.without_valid_runs.join(", ") || "none"}`);
  process.stdout.write(`${lines.join("\n")}\n`);
}

if (options.json) process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
else printText();
process.exitCode = summary.without_valid_runs.length > 0 ? 1 : 0;
