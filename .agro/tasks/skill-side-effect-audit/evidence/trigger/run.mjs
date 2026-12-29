#!/usr/bin/env node
import { spawn } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";

const HELP = `Usage: node run.mjs --repo <clone> --queries <file> --out <runs.jsonl> [--runs 3] [--concurrency 4] [--only id,id]

Runs each query in new claude processes and records each Skill call and its result.
Tools are limited to Skill, Read, Glob and Grep. Exit 0: no error record. Exit 1: an error record.
`;
const { values } = parseArgs({
  options: {
    repo: { type: "string" },
    queries: { type: "string" },
    out: { type: "string" },
    runs: { type: "string", default: "3" },
    concurrency: { type: "string", default: "4" },
    only: { type: "string" },
    help: { type: "boolean", default: false },
  },
});
if (values.help || !values.repo || !values.queries || !values.out) {
  process.stdout.write(HELP);
  process.exit(values.help ? 0 : 2);
}

const PARENT_SESSION_VARIABLES = [
  "CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_SESSION_ID",
  "CLAUDE_CODE_CHILD_SESSION", "CLAUDE_PROJECT_DIR", "CLAUDE_EFFORT",
];
const environment = { ...process.env };
for (const name of PARENT_SESSION_VARIABLES) delete environment[name];

function runSession(entry, run) {
  const record = {
    id: entry.id, pair: entry.pair, group: entry.group, expect: entry.expect, run,
    loaded: [], refused: [], model: null, version: null, end: null, answer: null,
  };
  return new Promise((resolve) => {
    const child = spawn("claude", [
      "-p", entry.query, "--setting-sources", "project", "--strict-mcp-config",
      "--tools", "Skill,Read,Glob,Grep", "--permission-mode", "default",
      "--no-session-persistence", "--output-format", "stream-json", "--verbose", "--max-turns", "6",
    ], { cwd: values.repo, env: environment, stdio: ["ignore", "pipe", "ignore"], detached: true });
    const stop = (reason) => {
      record.end ??= reason;
      try { process.kill(-child.pid, "SIGTERM"); } catch (error) { if (error.code !== "ESRCH") throw error; }
    };
    const timer = setTimeout(() => stop("timeout"), 150000);
    const calls = new Map();
    createInterface({ input: child.stdout }).on("line", (line) => {
      if (record.end) return;
      let event;
      try { event = JSON.parse(line); } catch { return; }
      if (event.type === "system" && event.subtype === "init") {
        record.model = event.model;
        record.version = event.claude_code_version;
      }
      for (const block of Array.isArray(event.message?.content) ? event.message.content : []) {
        if (block.type === "tool_use" && block.name === "Skill") calls.set(block.id, block.input?.skill);
        if (block.type === "tool_result" && calls.has(block.tool_use_id)) {
          record[block.is_error ? "refused" : "loaded"].push(calls.get(block.tool_use_id));
          if (!block.is_error && entry.group !== "action") stop("loaded");
        }
      }
      if (event.type === "result") {
        record.end ??= event.is_error && event.subtype !== "error_max_turns" ? "error" : event.subtype;
        record.answer = String(event.result ?? "").slice(0, 600);
      }
    });
    child.on("close", () => {
      clearTimeout(timer);
      record.end ??= "no result";
      resolve(record);
    });
  });
}

const only = values.only?.split(",");
const queries = JSON.parse(readFileSync(values.queries, "utf8")).filter(({ id }) => !only || only.includes(id));
const pending = Array.from({ length: Number(values.runs) }, (_, index) => queries.map((entry) => [entry, index + 1])).flat();
let errors = 0;
async function work() {
  while (pending.length > 0) {
    const record = await runSession(...pending.shift());
    if (["timeout", "error", "no result"].includes(record.end)) errors += 1;
    appendFileSync(values.out, `${JSON.stringify(record)}\n`);
    process.stdout.write(`${record.id} #${record.run} loaded=${record.loaded} refused=${record.refused} end=${record.end}\n`);
  }
}
await Promise.all(Array.from({ length: Number(values.concurrency) }, work));
process.exit(errors > 0 ? 1 : 0);
