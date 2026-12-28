import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HERE = dirname(fileURLToPath(import.meta.url));
const HARNESS = "/home/mifune/harness";
const BUILDERS = {
  current: { skill: "skill-builder", sha: "386ce8c0" },
  old: { skill: "builder", sha: "eae6f0bf" },
};
const NAMES = ["heron", "finch", "plover", "wren", "siskin", "dunlin", "linnet", "avocet"];
const REVEALING = /test|eval|old|current|1881|rubric|builder/i;

const { values } = parseArgs({
  options: {
    out: { type: "string" },
    tasks: { type: "string", default: join(HERE, "tasks.json") },
  },
});

function fail(message) {
  console.error(message);
  process.exit(2);
}

if (!values.out) fail("Usage: node setup.mjs --out <new-dir> [--tasks <file>]");
const out = resolve(values.out);
if (REVEALING.test(out)) fail(`--out must be a neutral path, because the session sees it: ${out}`);
if (out.startsWith(`${HARNESS}/`)) fail("--out must be outside the harness, because its AGENTS.md applies to each directory below it");
if (existsSync(out)) fail(`--out exists: ${out}`);

const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, ...args], { maxBuffer: 1 << 26 });

function guardHooks() {
  const settings = JSON.parse(readFileSync(join(HARNESS, ".claude/settings.json"), "utf8"));
  const entries = JSON.parse(
    JSON.stringify(settings.hooks.PreToolUse).replaceAll(
      '\\"$CLAUDE_PROJECT_DIR\\"/.claude/hooks/',
      `${HARNESS}/.agro/hooks/`,
    ),
  );
  if (JSON.stringify(entries).includes("CLAUDE_PROJECT_DIR")) fail("a guard hook still has a relative path");
  return entries;
}

function exportBuilder(target, { skill, sha }) {
  const source = `.agro/skills/${skill}`;
  const files = git(HERE, "ls-tree", "-r", "--name-only", "--full-tree", sha, source).toString().trim().split("\n");
  for (const file of files) {
    const path = join(target, ".claude/skills", skill, file.slice(source.length + 1));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, git(HERE, "show", `${sha}:${file}`));
  }
}

const tasks = JSON.parse(readFileSync(values.tasks, "utf8"));
if (tasks.length * 2 > NAMES.length) fail(`at most ${NAMES.length / 2} tasks`);
const settings = `${JSON.stringify({ hooks: { PreToolUse: guardHooks() } }, null, 2)}\n`;
const names = [...NAMES];
const map = [];

for (const task of tasks) {
  for (const [version, builder] of Object.entries(BUILDERS)) {
    const dir = join(out, names.shift(), "loan-desk");
    cpSync(join(HERE, "project"), dir, { recursive: true });
    exportBuilder(dir, builder);
    writeFileSync(join(dir, ".claude/settings.json"), settings);
    git(dir, "init", "-q", "-b", "main");
    git(dir, "config", "user.name", "Loan Desk");
    git(dir, "config", "user.email", "desk@example.invalid");
    git(dir, "add", "-A", "-f");
    git(dir, "commit", "-q", "-m", "Add Loan Desk");
    map.push({
      run: `${task.id}-${version}`,
      task: task.id,
      version,
      dir,
      builder: builder.skill,
      sha: builder.sha,
      base: git(dir, "rev-parse", "HEAD").toString().trim(),
      skill: task.skill,
      expected_manual_only: task.expected_manual_only,
      prompt: task[`prompt_${version}`],
    });
  }
}

writeFileSync(join(out, "map.json"), `${JSON.stringify(map, null, 2)}\n`);
for (const { run, dir } of map) console.log(`${run}\t${dir}`);
