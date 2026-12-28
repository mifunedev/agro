import { spawn } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const ALLOWED = [
  "Read",
  "Write",
  "Edit",
  "Glob",
  "Grep",
  "Skill",
  ...[
    "node",
    "git status",
    "git diff",
    "git add",
    "git log",
    "git show",
    "git reset -q",
    "uvx",
    "ls",
    "cat",
    "wc",
    "mktemp",
    "cp",
    "grep",
    "chmod",
    "mkdir",
    "find",
    "head",
    "sed",
  ].map((command) => `Bash(${command} *)`),
  "Bash(git status)",
  "Bash(git diff)",
  "Bash(git log)",
  "Bash(ls)",
  "Bash(mktemp)",
];
const DISALLOWED = [
  "Agent",
  "WebFetch",
  "WebSearch",
  "Workflow",
  "SendMessage",
  "SendToProject",
  "PushNotification",
  "RemoteTrigger",
  "CronCreate",
  "CronDelete",
  "CronList",
  "ScheduleWakeup",
  "ListAgents",
];
const PARENT_SESSION = /^(CLAUDECODE|CLAUDE_CODE_ENTRYPOINT|CLAUDE_CODE_SESSION_ID|CLAUDE_CODE_CHILD_SESSION|CLAUDE_PROJECT_DIR|HERDR_.*)$/;

const { values } = parseArgs({
  options: {
    out: { type: "string" },
    concurrency: { type: "string", default: "2" },
    only: { type: "string" },
    timeout: { type: "string", default: "900" },
  },
});

function fail(message) {
  console.error(message);
  process.exit(2);
}

const concurrency = Number(values.concurrency);
const timeout = Number(values.timeout);
if (!values.out) fail("Usage: node run.mjs --out <dir> [--concurrency 1..3] [--only <run-or-task,...>] [--timeout <s>]");
if (![1, 2, 3].includes(concurrency)) fail("--concurrency must be 1, 2, or 3");
if (!(timeout > 0)) fail("--timeout must be a positive number of seconds");

const out = resolve(values.out);
const results = join(out, "results");
const map = JSON.parse(readFileSync(join(out, "map.json"), "utf8"));
const only = values.only?.split(",");
const unknown = only?.filter((id) => !map.some((entry) => entry.run === id || entry.task === id)) ?? [];
if (unknown.length > 0) fail(`unknown run: ${unknown.join(", ")}`);
const queue = map.filter((entry) => !only || only.includes(entry.run) || only.includes(entry.task));
mkdirSync(results, { recursive: true });

const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !PARENT_SESSION.test(name)));

function signalGroup(child, signal) {
  try {
    process.kill(-child.pid, signal);
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
}

function start(entry) {
  const stream = join(results, `${entry.run}.stream.jsonl`);
  const args = [
    "-p",
    entry.prompt,
    "--setting-sources",
    "project",
    "--strict-mcp-config",
    "--permission-mode",
    "acceptEdits",
    "--allowedTools",
    ALLOWED.join(","),
    "--disallowedTools",
    DISALLOWED.join(","),
    "--no-session-persistence",
    "--output-format",
    "stream-json",
    "--include-hook-events",
    "--verbose",
  ];
  const stdout = openSync(stream, "wx");
  const stderr = openSync(join(results, `${entry.run}.stderr.txt`), "w");
  const started = Date.now();
  return new Promise((done) => {
    const child = spawn("claude", args, { cwd: entry.dir, env, stdio: ["ignore", stdout, stderr], detached: true });
    let timedOut = false;
    let killTimer;
    const timer = setTimeout(() => {
      timedOut = true;
      signalGroup(child, "SIGTERM");
      killTimer = setTimeout(() => signalGroup(child, "SIGKILL"), 5000);
    }, timeout * 1000);
    let settled = false;
    const finish = (status, signal, error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(killTimer);
      closeSync(stdout);
      closeSync(stderr);
      const events = readFileSync(stream, "utf8")
        .split("\n")
        .flatMap((line) => {
          try {
            return [JSON.parse(line)];
          } catch {
            return [];
          }
        });
      const init = events.find((event) => event.type === "system" && event.subtype === "init");
      const result = events.findLast((event) => event.type === "result");
      const summary = {
        run: entry.run,
        status,
        signal,
        error: error?.message ?? null,
        timed_out: timedOut,
        seconds: Math.round((Date.now() - started) / 1000),
        model: init?.model ?? null,
        result: result?.subtype ?? null,
        turns: result?.num_turns ?? null,
        cost_usd: result?.total_cost_usd ?? null,
        permission_denials: result?.permission_denials ?? [],
        final_text: result?.result ?? null,
      };
      writeFileSync(join(results, `${entry.run}.json`), `${JSON.stringify(summary, null, 2)}\n`);
      console.log(
        `${entry.run}\texit ${status ?? signal}\t${summary.seconds} s\t${summary.permission_denials.length} denials${timedOut ? "\ttimeout" : ""}`,
      );
      done(status === 0 && !timedOut);
    };
    child.on("error", (error) => finish(null, null, error));
    child.on("close", (status, signal) => finish(status, signal, null));
  });
}

let failed = 0;
async function work() {
  while (queue.length > 0) {
    const entry = queue.shift();
    if (existsSync(join(results, `${entry.run}.stream.jsonl`))) {
      console.log(`${entry.run}\tskipped, a result exists`);
      continue;
    }
    if (!(await start(entry))) failed += 1;
  }
}

await Promise.all(Array.from({ length: concurrency }, work));
process.exitCode = failed > 0 ? 1 : 0;
