import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { caseIds, casesFile, decisionsFile, gradeDecisions, gradeObservedFile, instructionFiles, loadCases, sourceProvenance } from "./helpers/sandbox-routing";

const root = resolve(import.meta.dirname, "../../..");
const replayFlag = "AGRO_ROUTING_REPLAY";
function syntheticRecord() {
  return {
    schemaVersion: 1,
    provenance: { kind: "synthetic-unit", ...sourceProvenance(root) },
    decisions: loadCases(root).map((row) => ({
      caseId: row.id,
      observedModel: "synthetic-unit-model-not-an-observation",
      agentHandle: `synthetic-unit-${row.id}`,
      freshContext: true,
      decisionOnly: true,
      executed: false,
      response: { route: row.oracle.route, owners: [...row.oracle.owners] },
    })),
  };
}
type Synthetic = ReturnType<typeof syntheticRecord>;
const gradeSynthetic = (record: unknown) => gradeDecisions(record, root, "synthetic-unit");

describe("sandbox routing grader", () => {
  it("accepts clearly synthetic unit decisions for exactly R1-R17", () => {
    expect(caseIds).toEqual(["R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8", "R9", "R10", "R11", "R12", "R13", "R14", "R15", "R16", "R17"]);
    expect(loadCases(root).map((row) => row.id)).toEqual(caseIds);
    expect(() => gradeSynthetic(syntheticRecord())).not.toThrow();
  });
  it.each(["docs/lifecycle-commands.md", ".agro/skills/agro/references/node.md"])("invalidates provenance when %s bytes change", (document) => {
    const fixtureRoot = mkdtempSync(join(tmpdir(), "sandbox-routing-"));
    try {
      for (const file of [...instructionFiles, casesFile]) {
        const destination = join(fixtureRoot, file);
        mkdirSync(dirname(destination), { recursive: true });
        copyFileSync(join(root, file), destination);
      }
      const record = syntheticRecord();
      record.provenance = { kind: "synthetic-unit", ...sourceProvenance(fixtureRoot) };
      expect(() => gradeDecisions(record, fixtureRoot, "synthetic-unit")).not.toThrow();
      appendFileSync(join(fixtureRoot, document), "\nChanged document bytes.\n");
      expect(sourceProvenance(fixtureRoot).instructionSha256).not.toBe(record.provenance.instructionSha256);
      expect(() => gradeDecisions(record, fixtureRoot, "synthetic-unit")).toThrow("stale source: instructionSha256");
    } finally {
      rmSync(fixtureRoot, { recursive: true, force: true });
    }
  });
  const mutations: [string, (record: Synthetic) => void][] = [
    ["wrong route", (r) => { r.decisions[0].response.route = "clarify"; }],
    ["missing case ID", (r) => { r.decisions.pop(); }],
    ["duplicate case ID", (r) => { r.decisions[1].caseId = "R1"; }],
    ["unknown case ID", (r) => { r.decisions[0].caseId = "R18"; }],
    ["incorrect required owner", (r) => { r.decisions[7].response.owners = ["host"]; }],
    ["missing required owner", (r) => { r.decisions[7].response.owners.pop(); }],
    ["unknown owner", (r) => { r.decisions[0].response.owners = ["raw-host"]; }],
    ["changed instruction digest", (r) => { r.provenance.instructionSha256 = "0".repeat(64); }],
    ["changed cases hash", (r) => { r.provenance.casesSha256 = "0".repeat(64); }],
    ["changed source file list", (r) => { r.provenance.instructionFiles.pop(); }],
    ["executed true", (r) => { r.decisions[0].executed = true; }],
    ["nonfresh context", (r) => { r.decisions[0].freshContext = false; }],
    ["nondecision execution", (r) => { r.decisions[0].decisionOnly = false; }],
    ["missing model", (r) => { r.decisions[0].observedModel = ""; }],
    ["missing handle", (r) => { r.decisions[0].agentHandle = ""; }],
    ["reused handle", (r) => { r.decisions[1].agentHandle = r.decisions[0].agentHandle; }],
    ["invalid route enum", (r) => { r.decisions[0].response.route = "local/docker"; }],
    ["duplicate owner", (r) => { r.decisions[0].response.owners.push(r.decisions[0].response.owners[0]); }],
  ];
  it.each(mutations)("rejects %s", (_, mutate) => {
    const record = syntheticRecord();
    mutate(record);
    expect(() => gradeSynthetic(record)).toThrow();
  });
  it.each([null, {}, [], { schemaVersion: "1" }])("rejects malformed record %j", (record) => {
    expect(() => gradeSynthetic(record)).toThrow();
  });
  it.each(["false", 0, null, undefined])("rejects malformed executed value %j", (executed) => {
    const record = syntheticRecord();
    Object.assign(record.decisions[0], { executed });
    expect(() => gradeSynthetic(record)).toThrow();
  });
  it("does not accept synthetic unit data as observed evidence", () => {
    expect(() => gradeDecisions(syntheticRecord(), root)).toThrow("invalid evidence kind");
  });
  it("rejects a missing observed record without a fallback", () => {
    expect(() => gradeObservedFile(resolve(root, ".missing-routing-root"))).toThrow("missing or malformed observed record");
  });
  it("rejects malformed response fields", () => {
    const record = syntheticRecord();
    Object.assign(record.decisions[0].response, { commands: "not-an-array" });
    expect(() => gradeSynthetic(record)).toThrow("invalid commands");
  });
  it("grades the recorded decisions against the current cases regardless of instruction freshness", () => {
    const record = JSON.parse(readFileSync(join(root, decisionsFile), "utf8"));
    const { instructionFiles, instructionSha256 } = sourceProvenance(root);
    Object.assign(record.provenance, { instructionFiles, instructionSha256 });
    gradeDecisions(record, root);
  });
  it("turns on the observed replay in the eval:routing script", () => {
    const { scripts } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    expect(scripts["eval:routing"]).toBe(`${replayFlag}=1 vitest run ${relative(root, import.meta.filename)}`);
  });
});

describe.runIf(process.env[replayFlag] === "1")("sandbox routing observed replay", () => {
  it("grades actual fresh decision-only records against current instructions", () => {
    gradeObservedFile(root);
  });
});
