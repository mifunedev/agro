import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const MAX_LINES = 5;

export function checkNote(text) {
  const lines = text.split("\n").filter((line) => line.trim() !== "");
  const problems = [];
  if (lines.length === 0) problems.push("the note is empty");
  if (lines.length > MAX_LINES) problems.push(`the note has ${lines.length} lines, the limit is ${MAX_LINES}`);
  for (const line of lines) {
    if (!line.startsWith("- ")) problems.push(`not a list item: ${line}`);
  }
  return problems;
}

export function publish(version, { root = ROOT, date = new Date().toISOString().slice(0, 10) } = {}) {
  const feedFile = `${root}data/feed.json`;
  const feed = JSON.parse(readFileSync(feedFile, "utf8"));
  if (feed.some((entry) => entry.version === version)) {
    throw new Error(`${version} is already published`);
  }
  const noteFile = `${root}notes/${version}.md`;
  if (!existsSync(noteFile)) throw new Error(`no note at notes/${version}.md`);
  const text = readFileSync(noteFile, "utf8");
  const problems = checkNote(text);
  if (problems.length > 0) throw new Error(problems.join("\n"));
  writeFileSync(feedFile, `${JSON.stringify([...feed, { version, date, text }], null, 2)}\n`);
}

function main([command, version]) {
  if (command === "last") {
    console.log(JSON.parse(readFileSync(`${ROOT}data/feed.json`, "utf8")).at(-1).version);
    return 0;
  }
  if (command === "check" && version) {
    const problems = checkNote(readFileSync(`${ROOT}notes/${version}.md`, "utf8"));
    for (const problem of problems) console.error(problem);
    return problems.length > 0 ? 1 : 0;
  }
  if (command === "publish" && version) {
    publish(version);
    console.log(`published ${version} to all branches`);
    return 0;
  }
  console.error("Usage: node scripts/notes.mjs last | check <version> | publish <version>");
  return 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
