import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { RULES } from "../src/rules.mjs";

const BOARD = fileURLToPath(new URL("../data/board.json", import.meta.url));

export function readBoard(file = BOARD) {
  return JSON.parse(readFileSync(file, "utf8"));
}

export function post(id, { file = BOARD, date = new Date().toISOString().slice(0, 10) } = {}) {
  const rule = RULES[id];
  if (!rule) throw new Error(`unknown rule: ${id}`);
  const entry = { date, rule: id, value: rule.value, unit: rule.unit };
  writeFileSync(file, `${JSON.stringify([...readBoard(file), entry], null, 2)}\n`);
  return entry;
}

function main([command, id]) {
  if (command === "list") {
    for (const entry of readBoard()) {
      console.log(`${entry.date}\t${entry.rule}\t${entry.value} ${entry.unit}`);
    }
    return 0;
  }
  if (command === "post" && id) {
    const entry = post(id);
    console.log(`posted ${entry.rule}: ${entry.value} ${entry.unit}`);
    return 0;
  }
  console.error("Usage: node scripts/board.mjs list | post <rule-id>");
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
