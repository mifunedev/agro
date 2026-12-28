import { MESSAGES } from "../src/messages.mjs";

const [command, area] = process.argv.slice(2);

if (command !== "list") {
  console.error("Usage: node scripts/messages.mjs list [area]");
  process.exit(2);
}

for (const [key, text] of Object.entries(MESSAGES)) {
  if (!area || key.startsWith(`${area}.`)) console.log(`${key}\t${text}`);
}
