import { describe, expect, it } from "vitest";
import {
  BIN_LINK,
  BIN_TARGET,
  CLI_DIR,
  CURRENT_LINK,
  INSTALL_SET,
  parseInstallSet,
  serializeInstallSet,
  stagedDir,
  type InstallSet,
} from "../install-set.js";
import { posix } from "node:path";

const VALID: InstallSet = {
  version: "0.49.0",
  integrity: "sha512-y69yeCKIqSd5gEYGvQO5ADPgQBin+anZEkwMI3AxjYNWu5aWH12wUtAC8PInb+HJyMDffUSsJRIuymM6MUIc4A==",
  provenance: "https://slsa.dev/provenance/v1",
  previous: null,
  baselayerContract: 1,
};

describe("install-set layout", () => {
  it("places each staged version, the current link, the bin link, and the record under the home dir", () => {
    expect(CLI_DIR).toBe(".agro/cli");
    expect(stagedDir("0.49.0")).toBe(".agro/cli/0.49.0");
    expect(CURRENT_LINK).toBe(".agro/cli/current");
    expect(BIN_LINK).toBe(".local/bin/agro");
    expect(INSTALL_SET).toBe(".agro/install-set.json");
  });

  it("points the bin link at the agro bin of the current version", () => {
    expect(posix.join(posix.dirname(`/h/${BIN_LINK}`), BIN_TARGET)).toBe(`/h/${CURRENT_LINK}/node_modules/.bin/agro`);
  });
});

describe("parseInstallSet", () => {
  it("accepts a valid record", () => {
    expect(parseInstallSet(JSON.stringify(VALID))).toEqual({ ok: true, value: VALID });
  });

  it("accepts a previous version and a higher contract", () => {
    const set = { ...VALID, previous: "0.48.2", baselayerContract: 3 };
    expect(parseInstallSet(JSON.stringify(set))).toEqual({ ok: true, value: set });
  });

  it("round-trips through the serializer", () => {
    const text = serializeInstallSet(VALID);
    expect(text.endsWith("\n")).toBe(true);
    expect(Object.keys(JSON.parse(text))).toEqual(["version", "integrity", "provenance", "previous", "baselayerContract"]);
    expect(parseInstallSet(text)).toEqual({ ok: true, value: VALID });
  });

  it.each<[string, string]>([
    ["not JSON", "{"],
    ["an array", "[]"],
    ["null", "null"],
    ["a missing version", JSON.stringify({ ...VALID, version: undefined })],
    ["a non-release version", JSON.stringify({ ...VALID, version: "latest" })],
    ["a version with a shell word", JSON.stringify({ ...VALID, version: "0.49.0; rm -rf ~" })],
    ["a missing integrity", JSON.stringify({ ...VALID, integrity: undefined })],
    ["a non-sha512 integrity", JSON.stringify({ ...VALID, integrity: "sha1-abc" })],
    ["an empty provenance", JSON.stringify({ ...VALID, provenance: "" })],
    ["a numeric provenance", JSON.stringify({ ...VALID, provenance: 1 })],
    ["a missing previous", JSON.stringify({ ...VALID, previous: undefined })],
    ["a malformed previous", JSON.stringify({ ...VALID, previous: "old" })],
    ["a string contract", JSON.stringify({ ...VALID, baselayerContract: "1" })],
    ["a fractional contract", JSON.stringify({ ...VALID, baselayerContract: 1.5 })],
    ["a zero contract", JSON.stringify({ ...VALID, baselayerContract: 0 })],
    ["an unknown field", JSON.stringify({ ...VALID, token: "brn_x" })],
  ])("rejects %s", (_case, text) => {
    const parsed = parseInstallSet(text);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toMatch(/^install-set\.json /);
  });
});
