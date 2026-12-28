#!/usr/bin/env node
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";

const TARGET = "skill-builder";
const MAX_CONCURRENCY = 4;
const KILL_GRACE_MS = 5000;
const PARENT_SESSION_VARIABLES = [
  "CLAUDECODE",
  "CLAUDE_CODE_ENTRYPOINT",
  "CLAUDE_CODE_SESSION_ID",
  "CLAUDE_CODE_CHILD_SESSION",
  "CLAUDE_PROJECT_DIR",
  "CLAUDE_EFFORT",
];

const HELP = `Usage: node run.mjs --repo <dir> --queries <file> --out <dir> [options]

Runs each query in new claude processes and records whether ${TARGET} loads.

  --repo <dir>          working directory of each session (required)
  --queries <file>      JSON array of {id, group, kind, query, expected_owner} (required)
  --out <dir>           directory of runs.jsonl (required)
  --runs <n>            runs of each query, default 3
  --concurrency <n>     parallel sessions, default 3, maximum ${MAX_CONCURRENCY}
  --timeout <s>         limit of one session in seconds, default 120
  --only <id,...>       run only these query ids
  --help                print this text

A (query, run) pair with a record that is not an error is skipped.

Exit codes: 0 no error record, 1 one or more error records, 2 usage error,
130 interrupted.

Example:
  node run.mjs --repo ../clone --queries queries.json --out results --runs 3
`;

function usageError(message) {
  process.stderr.write(`${message}\nRun with --help for the flags.\n`);
  process.exit(2);
}

function positiveInteger(name, value, maximum = Infinity) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > maximum) {
    const limit = maximum === Infinity ? "" : ` and at most ${maximum}`;
    usageError(`--${name} is "${value}". Expected an integer of at least 1${limit}.`);
  }
  return number;
}

function readOptions() {
  let values;
  try {
    ({ values } = parseArgs({
      options: {
        repo: { type: "string" },
        queries: { type: "string" },
        out: { type: "string" },
        runs: { type: "string", default: "3" },
        concurrency: { type: "string", default: "3" },
        timeout: { type: "string", default: "120" },
        only: { type: "string" },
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
  for (const name of ["repo", "queries", "out"]) {
    if (!values[name]) usageError(`--${name} is missing.`);
  }
  if (!existsSync(values.repo) || !statSync(values.repo).isDirectory()) {
    usageError(`--repo "${values.repo}" is not a directory.`);
  }
  return {
    repo: values.repo,
    out: values.out,
    queries: selectQueries(values.queries, values.only),
    runs: positiveInteger("runs", values.runs),
    concurrency: positiveInteger("concurrency", values.concurrency, MAX_CONCURRENCY),
    timeoutMs: positiveInteger("timeout", values.timeout) * 1000,
  };
}

function selectQueries(file, only) {
  let queries;
  try {
    queries = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    usageError(`Cannot read --queries "${file}" as JSON: ${error.message}`);
  }
  if (!Array.isArray(queries) || queries.some((entry) => !entry.id || !entry.query)) {
    usageError(`--queries "${file}" must be an array of objects with id and query.`);
  }
  if (only === undefined) return queries;
  const ids = only.split(",").map((id) => id.trim()).filter(Boolean);
  const unknown = ids.filter((id) => !queries.some((entry) => entry.id === id));
  if (ids.length === 0 || unknown.length > 0) {
    usageError(`--only "${only}" has no id or an unknown id: ${unknown.join(", ")}`);
  }
  return queries.filter((entry) => ids.includes(entry.id));
}

function completedPairs(file) {
  if (!existsSync(file)) return new Set();
  const records = readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  return new Set(records.filter((record) => record.outcome !== "error").map(pairKey));
}

function pairKey({ query_id, run }) {
  return `${query_id}#${run}`;
}

function sessionEnvironment() {
  const environment = { ...process.env };
  for (const name of PARENT_SESSION_VARIABLES) delete environment[name];
  return environment;
}

function signalGroup(child, signal) {
  try {
    process.kill(-child.pid, signal);
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
}

function parseEvent(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

const activeChildren = new Set();

function runSession(query, run, { repo, timeoutMs }) {
  const startedAt = Date.now();
  const record = {
    query_id: query.id,
    run,
    outcome: null,
    first_tool: null,
    other_skills: [],
    read_skill_file: false,
    end_reason: null,
    session_id: null,
    model: null,
    cli_version: null,
    skill_listed: null,
    started_at: new Date(startedAt).toISOString(),
    duration_ms: null,
  };

  return new Promise((resolve) => {
    const child = spawn(
      "claude",
      [
        "-p", query.query,
        "--setting-sources", "project",
        "--strict-mcp-config",
        "--tools", "Skill,Read,Glob,Grep",
        "--permission-mode", "default",
        "--no-session-persistence",
        "--output-format", "stream-json",
        "--verbose",
        "--max-turns", "6",
      ],
      { cwd: repo, env: sessionEnvironment(), stdio: ["ignore", "pipe", "pipe"], detached: true },
    );
    activeChildren.add(child);
    let killTimer;
    let stderrTail = "";

    const settle = (outcome, reason) => {
      if (record.outcome) return false;
      record.outcome = outcome;
      record.end_reason = reason;
      return true;
    };
    const stopWith = (outcome, reason) => {
      if (!settle(outcome, reason)) return;
      signalGroup(child, "SIGTERM");
      killTimer = setTimeout(() => signalGroup(child, "SIGKILL"), KILL_GRACE_MS);
    };
    const timeoutTimer = setTimeout(() => stopWith("error", "timeout"), timeoutMs);

    const observeTool = ({ name, input }) => {
      record.first_tool ??= name;
      if (name === "Skill" && input?.skill === TARGET) stopWith("loaded", "skill call");
      else if (name === "Skill") record.other_skills.push(input?.skill ?? null);
      else if (name === "Read" && input?.file_path?.endsWith(`${TARGET}/SKILL.md`)) {
        record.read_skill_file = true;
      }
    };

    const observeResult = (event) => {
      const reachedTurnLimit = event.subtype === "error_max_turns";
      if (event.is_error && !reachedTurnLimit) {
        settle("error", `session error: ${event.subtype} ${String(event.result ?? "").slice(0, 200)}`);
        return;
      }
      settle(record.read_skill_file ? "read-only-hit" : "not-loaded", event.subtype);
    };

    createInterface({ input: child.stdout }).on("line", (line) => {
      if (record.outcome) return;
      const event = parseEvent(line);
      if (!event) return;
      if (event.type === "system" && event.subtype === "init") {
        record.session_id = event.session_id ?? null;
        record.model = event.model ?? null;
        record.cli_version = event.claude_code_version ?? null;
        record.skill_listed = Array.isArray(event.skills) ? event.skills.includes(TARGET) : null;
      } else if (event.type === "assistant" && event.error) {
        stopWith("error", `API error: ${JSON.stringify(event.error).slice(0, 200)}`);
      } else if (event.type === "assistant") {
        for (const block of event.message?.content ?? []) {
          if (block.type === "tool_use") observeTool(block);
          if (record.outcome) break;
        }
      } else if (event.type === "result") {
        observeResult(event);
      }
    });
    child.stderr.on("data", (chunk) => {
      stderrTail = (stderrTail + chunk).slice(-200);
    });

    let finished = false;
    const finish = (reason) => {
      if (finished) return;
      finished = true;
      clearTimeout(timeoutTimer);
      clearTimeout(killTimer);
      activeChildren.delete(child);
      settle("error", reason);
      record.duration_ms = Date.now() - startedAt;
      resolve(record);
    };
    child.on("error", (error) => finish(`spawn failed: ${error.message}`));
    child.on("close", (code, signal) => finish(`exit ${code ?? signal} without a result ${stderrTail}`.trim()));
  });
}

const options = readOptions();
mkdirSync(options.out, { recursive: true });
const recordFile = join(options.out, "runs.jsonl");
const completed = completedPairs(recordFile);
const pending = [];
for (let run = 1; run <= options.runs; run += 1) {
  for (const query of options.queries) {
    if (!completed.has(pairKey({ query_id: query.id, run }))) pending.push({ query, run });
  }
}
process.stderr.write(`${pending.length} sessions to run\n`);

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    for (const child of activeChildren) signalGroup(child, "SIGKILL");
    process.exit(130);
  });
}

let errors = 0;
async function work() {
  while (pending.length > 0) {
    const { query, run } = pending.shift();
    const record = await runSession(query, run, options);
    appendFileSync(recordFile, `${JSON.stringify(record)}\n`);
    if (record.outcome === "error") errors += 1;
    process.stderr.write(`${query.id} run ${run}: ${record.outcome} (${record.duration_ms} ms)\n`);
  }
}
await Promise.all(Array.from({ length: options.concurrency }, work));
process.exit(errors > 0 ? 1 : 0);
