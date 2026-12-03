import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const cliSource = path.join(repoRoot, ".agro/cli/src");
const ASSET_ROOT = "/opt/agro-assets";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" || entry.name === "node_modules" ? [] : sourceFiles(full);
    return /\.ts$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [full] : [];
  });
}

function bundledAssets(): string[] {
  const found = sourceFiles(cliSource).flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(/from\s+["']agro-asset:([^"']+)["']/g)].map((match) => match[1]),
  );
  return [...new Set(found)].sort();
}

function copies(): { sources: string[]; destination: string }[] {
  const dockerfile = readFileSync(path.join(repoRoot, ".devcontainer/Dockerfile"), "utf8");
  return dockerfile
    .replace(/\\\n/g, " ")
    .split("\n")
    .filter((line) => /^COPY\s/.test(line) && !/--from=/.test(line))
    .map((line) => {
      const words = line.trim().split(/\s+/).slice(1).filter((word) => !word.startsWith("--"));
      return { sources: words.slice(0, -1), destination: words[words.length - 1] };
    });
}

describe("Dockerfile agro-asset copies", () => {
  const assets = bundledAssets();
  const copied = copies();

  it("finds the agro-asset imports of the CLI", () => {
    expect(assets).toContain("projects/AGENTS.md");
  });

  it.each(assets)(`copies %s into ${ASSET_ROOT} at its repository path`, (asset) => {
    const destination = `${ASSET_ROOT}/${path.posix.dirname(asset)}/`;
    expect(copied.some((copy) => copy.destination === destination && copy.sources.includes(asset))).toBe(true);
  });
});
