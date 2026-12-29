import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const [dir, rubric] = process.argv.slice(2);
const raw = join(dir, "raw");
const subjects = new Set();
for (const file of readdirSync(raw)) {
  const text = readFileSync(join(raw, file), "utf8");
  for (const part of text.split(/^=== /m).slice(1)) {
    const end = part.indexOf("\n");
    const subject = part.slice(0, end).trim();
    subjects.add(subject);
    mkdirSync(join(dir, "by-skill", subject), { recursive: true });
    writeFileSync(join(dir, "by-skill", subject, file), part.slice(end + 1));
  }
}
const run = (script, args) => {
  try {
    return execFileSync("node", [`.agro/skills/grade/scripts/${script}`, ...args], { encoding: "utf8" });
  } catch (error) {
    return `${error.stdout ?? ""}${error.stderr ?? ""}`;
  }
};
for (const subject of [...subjects].sort()) {
  const folder = join(dir, "by-skill", subject);
  const checked = run("reports.mjs", [rubric, ...readdirSync(folder).sort().map((name) => join(folder, name))]);
  const totals = checked.match(/^totals:?\s*(.+)$/m)?.[1].split(/[\s,]+/).filter(Boolean) ?? [];
  const stats = totals.length > 1 ? run("stats.mjs", totals) : "";
  console.log(`## ${subject}\n${checked.trim()}\n${stats.trim().split("\n").join(" · ")}\n`);
}
