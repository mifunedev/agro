import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

type TriggerCase = { id: string; query: string; skill: string; should_trigger: boolean; split: string };

const casesPath = resolve(import.meta.dirname, "fixtures/skill-triggers/cases.json");
const cases: TriggerCase[] = JSON.parse(readFileSync(casesPath, "utf8"));
const skills = ["agro", "validate-agro"];
const nearMisses: Record<string, string[]> = {
  agro: [
    "restart my sandbox",
    "install herdr",
    "set a secret",
    "create a worktree",
    "release v0.47.0",
    "Validate a fresh AGRO install on a new exe.dev VM.",
    "Audit the AGRO harness for stale skills.",
    "Edit AGENTS.md in AGRO to tighten the glossary.",
    "Write the AGRO changelog entry for the next release.",
  ],
  "validate-agro": ["run pnpm test on hand sbx-dev-001", "validate my app on a remote VM"],
};
const count = (skill: string, filter: (row: TriggerCase) => boolean) => cases.filter((row) => row.skill === skill && filter(row)).length;

describe("skill trigger fixture", () => {
  it("holds an array of rows with exactly the required fields", () => {
    expect(Array.isArray(cases)).toBe(true);
    for (const row of cases) {
      expect(Object.keys(row).sort()).toEqual(["id", "query", "should_trigger", "skill", "split"]);
      expect(typeof row.id).toBe("string");
      expect(row.id).toMatch(/^[a-z0-9-]+$/);
      expect(typeof row.query).toBe("string");
      expect(row.query.trim().length).toBeGreaterThan(0);
      expect(skills).toContain(row.skill);
      expect(typeof row.should_trigger).toBe("boolean");
      expect(["train", "validation"]).toContain(row.split);
    }
  });
  it("uses unique IDs and unique queries per skill", () => {
    expect(new Set(cases.map((row) => row.id)).size).toBe(cases.length);
    for (const skill of skills) {
      const queries = cases.filter((row) => row.skill === skill).map((row) => row.query);
      expect(new Set(queries).size).toBe(queries.length);
    }
  });
  it.each(skills)("holds 20 queries for %s: 10 positive and 10 near-miss", (skill) => {
    expect(count(skill, () => true)).toBe(20);
    expect(count(skill, (row) => row.should_trigger)).toBe(10);
    expect(count(skill, (row) => !row.should_trigger)).toBe(10);
  });
  it.each(skills)("splits %s into 12 train (6+, 6-) and 8 validation (4+, 4-)", (skill) => {
    expect(count(skill, (row) => row.split === "train")).toBe(12);
    expect(count(skill, (row) => row.split === "train" && row.should_trigger)).toBe(6);
    expect(count(skill, (row) => row.split === "train" && !row.should_trigger)).toBe(6);
    expect(count(skill, (row) => row.split === "validation")).toBe(8);
    expect(count(skill, (row) => row.split === "validation" && row.should_trigger)).toBe(4);
    expect(count(skill, (row) => row.split === "validation" && !row.should_trigger)).toBe(4);
  });
  it.each(Object.entries(nearMisses))("includes the required near-miss queries for %s", (skill, queries) => {
    const negatives = cases.filter((row) => row.skill === skill && !row.should_trigger).map((row) => row.query);
    for (const query of queries) expect(negatives).toContain(query);
  });
});
