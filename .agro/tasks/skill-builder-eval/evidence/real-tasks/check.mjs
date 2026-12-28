import { execFileSync, spawnSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

const CLIENT_FIELDS = new Set([
  "agent",
  "argument-hint",
  "arguments",
  "context",
  "disable-model-invocation",
  "effort",
  "hooks",
  "model",
  "paths",
  "shell",
  "user-invocable",
  "when_to_use",
]);
const PARSE_YAML = "import json,sys,yaml;print(json.dumps(yaml.safe_load(sys.stdin.read()),default=str))";

const { values } = parseArgs({
  options: { out: { type: "string" }, json: { type: "boolean", default: false } },
});
if (!values.out) {
  console.error("Usage: node check.mjs --out <dir> [--json]");
  process.exit(2);
}
const out = resolve(values.out);
const map = JSON.parse(readFileSync(join(out, "map.json"), "utf8"));

function changedFiles({ dir, base }) {
  const list = (...args) => execFileSync("git", ["-C", dir, ...args, "-z"]).toString().split("\0").filter(Boolean);
  return [...new Set([...list("diff", "--name-only", base), ...list("ls-files", "--others")])].sort();
}

function skillDirectory(root, file) {
  if (file === "SKILL.md" && existsSync(join(root, file))) return ".";
  for (let dir = dirname(file); dir !== "."; dir = dirname(dir)) {
    if (existsSync(join(root, dir, "SKILL.md"))) return dir;
  }
  return null;
}

function validate(dir) {
  const run = spawnSync("uvx", ["--from", "skills-ref==0.1.1", "agentskills", "validate", dir], { encoding: "utf8" });
  if (run.error) throw run.error;
  const output = `${run.stdout}${run.stderr}`.trim();
  if (run.status === 0) return { exit: 0, pass: true, note: null, output };
  const errors = output.split("\n").filter((line) => line.startsWith("  - "));
  const unexpected = errors.length === 1 && errors[0].match(/Unexpected fields in frontmatter: (.*?)\. Only/);
  const fields = unexpected ? unexpected[1].split(", ") : [];
  const pass = fields.length > 0 && fields.every((field) => CLIENT_FIELDS.has(field));
  return { exit: run.status, pass, note: pass ? `client fields: ${fields.join(", ")}` : null, output };
}

function parseFrontmatter(text) {
  const run = spawnSync("uvx", ["--with", "pyyaml==6.0.2", "python", "-I", "-c", PARSE_YAML], {
    input: text,
    encoding: "utf8",
  });
  if (run.error) throw run.error;
  const data = run.status === 0 ? JSON.parse(run.stdout) : null;
  return data && typeof data === "object" && !Array.isArray(data) ? data : null;
}

function missingReferences(root, skill, body) {
  const inSkill = (path) => existsSync(join(root, skill, path));
  const inProject = (path) => existsSync(join(root, path));
  const missing = new Set();
  const path = "((?:references|scripts|assets|evals)/[\\w.-]*\\w(?:/[\\w.-]*\\w)*)";
  for (const [, prefix, file] of body.matchAll(new RegExp(`(\\$\\{CLAUDE_SKILL_DIR\\}/|${skill}/)${path}`, "g"))) {
    if (!inSkill(file)) missing.add(`${prefix}${file}`);
  }
  for (const [, file] of body.matchAll(new RegExp(`(?<![\\w/.}>-])(?:\\./)?${path}`, "g"))) {
    if (!inSkill(file) && !inProject(file)) missing.add(file);
  }
  for (const [, link] of body.matchAll(/\]\(([^)\s#]+)[^)]*\)/g)) {
    if (/^[a-z]+:/i.test(link) || link.includes("<")) continue;
    if (!inSkill(link) && !inProject(link)) missing.add(link);
  }
  return [...missing];
}

function checkSkill(entry, skill) {
  const file = join(entry.dir, skill, "SKILL.md");
  const text = readFileSync(file, "utf8");
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  const fields = match ? parseFrontmatter(match[1]) : null;
  const body = match ? text.slice(match[0].length) : text;
  const validator = validate(join(entry.dir, skill));
  const tools = fields?.["allowed-tools"];
  const description = fields?.description;
  const missing = missingReferences(entry.dir, skill, body);
  const manualOnly = fields?.["disable-model-invocation"] === true;
  const measures = {
    description_length: typeof description === "string" ? [...description].length : null,
    lines: text.split("\n").length - (text.endsWith("\n") ? 1 : 0),
    body_tokens: Math.ceil(Buffer.byteLength(body) / 4),
    bytes: statSync(file).size,
  };
  const problems = [];
  if (!validator.pass) problems.push("validator");
  if (!fields) problems.push("frontmatter does not parse");
  if (tools !== undefined && (typeof tools !== "string" || tools.includes(","))) problems.push("allowed-tools");
  if (!(measures.description_length >= 1 && measures.description_length <= 1024)) problems.push("description length");
  if (measures.lines >= 500) problems.push("SKILL.md lines");
  if (measures.body_tokens >= 5000) problems.push("body tokens");
  if (missing.length > 0) problems.push(`missing files: ${missing.join(", ")}`);
  if (fields?.name !== basename(resolve(entry.dir, skill))) problems.push("name differs from directory");
  return {
    skill,
    ...measures,
    allowed_tools: tools ?? null,
    validator,
    problems,
    specification: problems.length === 0,
    manual_only: manualOnly,
    side_effect_rule: manualOnly === entry.expected_manual_only,
  };
}

function readSession({ run, builder }) {
  const file = join(out, "results", `${run}.stream.jsonl`);
  if (!existsSync(file)) return null;
  const events = readFileSync(file, "utf8")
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
  const calls = events
    .filter((event) => event.type === "assistant")
    .flatMap((event) => event.message.content)
    .filter((part) => part.type === "tool_use");
  const denied = new Set((result?.permission_denials ?? []).map((denial) => denial.tool_use_id));
  const text = (call) => JSON.stringify(call.input);
  const validatorCalls = calls.filter((call) => call.name === "Bash" && /agentskills\W+validate/.test(text(call)));
  return {
    builder_listed_as_command: init?.slash_commands?.includes(builder) ?? false,
    builder_skill_calls: calls.filter((call) => call.name === "Skill" && call.input.skill === builder).length,
    builder_files_read: calls.filter((call) => text(call).includes(`.claude/skills/${builder}/`)).length,
    validator_runs: validatorCalls.filter((call) => !denied.has(call.id)).length,
    validator_denials: validatorCalls.filter((call) => denied.has(call.id)).length,
    permission_denials: denied.size,
    result: result?.subtype ?? null,
  };
}

function placement(skills, expected) {
  if (skills.length === 0) return "missing";
  if (!skills.includes(expected)) return "misplaced";
  return skills.length === 1 ? "expected" : "extra";
}

function checkRun(entry) {
  const files = changedFiles(entry);
  const builderDir = `.claude/skills/${entry.builder}`;
  const skills = [...new Set(files.map((file) => skillDirectory(entry.dir, file)))].filter(
    (skill) => skill && skill !== builderDir,
  );
  return {
    run: entry.run,
    task: entry.task,
    expected_skill: `skills/${entry.skill}`,
    expected_manual_only: entry.expected_manual_only,
    placement: placement(skills, `skills/${entry.skill}`),
    skills: skills.map((skill) => checkSkill(entry, skill)),
    writes_evals: files.some((file) => /(^|\/)evals\//.test(file)),
    changed_files: files,
    changed_outside_skills: files.filter((file) => !file.startsWith("skills/")),
    session: readSession(entry),
  };
}

function drawLabels() {
  const file = join(out, "labels.json");
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  const labels = {};
  for (const task of new Set(map.map((entry) => entry.task))) {
    const free = map.filter((entry) => entry.task === task).map((entry) => entry.run);
    for (let number = 1; free.length > 0; number += 1) {
      const [run] = free.splice(randomInt(free.length), 1);
      labels[run] = `${task}/sample-${number}`;
    }
  }
  writeFileSync(file, `${JSON.stringify(labels, null, 2)}\n`);
  return labels;
}

function exportSample(entry, item, label) {
  const target = join(out, "review", label);
  mkdirSync(target, { recursive: true });
  for (const { skill } of item.skills) {
    const from = skill === "." ? "SKILL.md" : skill;
    cpSync(join(entry.dir, from), join(target, "files", from), { recursive: true });
  }
  const visible = item.changed_files.filter((file) => !file.startsWith(".claude/skills/"));
  writeFileSync(join(target, "changed-files.txt"), visible.map((file) => `${file}\n`).join(""));
}

const labels = drawLabels();
rmSync(join(out, "review"), { recursive: true, force: true });
const report = map.map((entry) => {
  const item = checkRun(entry);
  exportSample(entry, item, labels[entry.run]);
  return item;
});
writeFileSync(join(out, "check.json"), `${JSON.stringify(report, null, 2)}\n`);

function table() {
  const word = (value) => (value ? "pass" : "FAIL");
  const rows = [
    ["run", "placement", "skill", "validator", "spec", "manual-only", "rule", "bytes", "desc", "evals", "outside", "builder", "validator runs", "denials", "notes"],
  ];
  for (const item of report) {
    const session = item.session;
    const available = session && (session.builder_listed_as_command || session.builder_skill_calls > 0);
    const shared = [
      item.writes_evals ? "yes" : "no",
      String(item.changed_outside_skills.length),
      session ? (available ? `yes, ${session.builder_files_read} reads` : "NO") : "-",
      session ? String(session.validator_runs) : "-",
      session ? String(session.permission_denials) : "-",
    ];
    if (item.skills.length === 0) rows.push([item.run, item.placement, "-", "-", "FAIL", "-", "FAIL", "-", "-", ...shared, ""]);
    for (const skill of item.skills) {
      rows.push([
        item.run,
        item.placement,
        skill.skill,
        `${word(skill.validator.pass)} (exit ${skill.validator.exit})`,
        word(skill.specification),
        skill.manual_only ? "yes" : "no",
        word(skill.side_effect_rule),
        String(skill.bytes),
        String(skill.description_length),
        ...shared,
        [...skill.problems, skill.validator.note].filter(Boolean).join("; "),
      ]);
    }
  }
  const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => row[column].length)));
  return rows.map((row) => row.map((cell, column) => cell.padEnd(widths[column])).join("  ").trimEnd()).join("\n");
}

console.log(values.json ? JSON.stringify(report, null, 2) : table());

const good = (item) =>
  item.placement === "expected" && item.skills.every((skill) => skill.specification && skill.side_effect_rule);
process.exitCode = report.every(good) ? 0 : 1;
