import { describe, expect, it } from "vitest";
import {
  BIN_LINK,
  BIN_TARGET,
  CLI_DIR,
  CURRENT_LINK,
  INSTALL_SET,
  parseInstallSet,
  recordInstallArgv,
  removeInstallArgv,
  serializeInstallSet,
  stagedDir,
  type InstallKind,
  type InstallSet,
} from "../install-set.js";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";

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

  it("accepts and round-trips the harness and workspace versions after the CLI fields", () => {
    const set: InstallSet = {
      ...VALID,
      harnesses: { claude: "2.1.3 (Claude Code)" },
      workspaces: { "/home/sandbox/.agro/workspaces/harness": "0123456789abcdef0123456789abcdef01234567" },
    };
    const text = serializeInstallSet(set);
    expect(Object.keys(JSON.parse(text))).toEqual([...Object.keys(VALID), "harnesses", "workspaces"]);
    expect(parseInstallSet(text)).toEqual({ ok: true, value: set });
  });

  it.each<[string, unknown]>([
    ["an array", ["claude"]],
    ["a numeric version", { claude: 2 }],
    ["an empty version", { claude: "" }],
    ["a multi-line version", { claude: "2.1.3\nrm" }],
  ])("rejects harnesses as %s", (_case, harnesses) => {
    const parsed = parseInstallSet(JSON.stringify({ ...VALID, harnesses }));
    expect(parsed).toEqual({ ok: false, error: "install-set.json has harnesses that are not a map of names to versions" });
  });
});

describe("recordInstallArgv", () => {
  const record = (file: string, kind: InstallKind, name: string, version: string) => {
    const [cmd, ...args] = recordInstallArgv(file, kind, name, version);
    return spawnSync(cmd, args, { encoding: "utf8" });
  };
  const temp = () => mkdtempSync(join(tmpdir(), "agro-install-set-"));

  it("adds each version to the install set and keeps the CLI record", () => {
    const dir = temp();
    try {
      const file = join(dir, "install-set.json");
      writeFileSync(file, serializeInstallSet(VALID));
      expect(record(file, "harnesses", "claude", "2.1.3 (Claude Code)").status).toBe(0);
      expect(record(file, "workspaces", "/w/harness", "abc123").status).toBe(0);
      expect(record(file, "harnesses", "codex", "codex-cli 0.9.0").status).toBe(0);
      expect(parseInstallSet(readFileSync(file, "utf8"))).toEqual({
        ok: true,
        value: { ...VALID, harnesses: { claude: "2.1.3 (Claude Code)", codex: "codex-cli 0.9.0" }, workspaces: { "/w/harness": "abc123" } },
      });
      expect(existsSync(`${file}.tmp`)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("writes nothing and exits 0 on a node without an install set", () => {
    const dir = temp();
    try {
      const file = join(dir, "install-set.json");
      expect(record(file, "harnesses", "claude", "2.1.3").status).toBe(0);
      expect(existsSync(file)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exits 1 and keeps the file when the install set is not JSON", () => {
    const dir = temp();
    try {
      const file = join(dir, "install-set.json");
      writeFileSync(file, "{");
      const result = record(file, "harnesses", "claude", "2.1.3");
      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/^install-set: /);
      expect(readFileSync(file, "utf8")).toBe("{");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("removeInstallArgv", () => {
  const remove = (file: string, kind: InstallKind, name: string) => {
    const [cmd, ...args] = removeInstallArgv(file, kind, name);
    return spawnSync(cmd, args, { encoding: "utf8" });
  };
  const temp = () => mkdtempSync(join(tmpdir(), "agro-install-set-"));

  it("removes only the named entry and keeps the CLI record and the other entries", () => {
    const dir = temp();
    try {
      const file = join(dir, "install-set.json");
      const harnesses = { claude: "2.1.3 (Claude Code)", codex: "codex-cli 0.9.0" };
      writeFileSync(file, serializeInstallSet({ ...VALID, harnesses, workspaces: { "/w/harness": "abc123" } }));
      expect(remove(file, "harnesses", "claude").status).toBe(0);
      expect(parseInstallSet(readFileSync(file, "utf8"))).toEqual({
        ok: true,
        value: { ...VALID, harnesses: { codex: "codex-cli 0.9.0" }, workspaces: { "/w/harness": "abc123" } },
      });
      expect(existsSync(`${file}.tmp`)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exits 0 and keeps the file byte for byte when the entry is absent", () => {
    const dir = temp();
    try {
      const file = join(dir, "install-set.json");
      const text = serializeInstallSet({ ...VALID, harnesses: { codex: "codex-cli 0.9.0" } });
      writeFileSync(file, text);
      expect(remove(file, "harnesses", "claude").status).toBe(0);
      expect(remove(file, "workspaces", "/w/harness").status).toBe(0);
      expect(readFileSync(file, "utf8")).toBe(text);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("writes nothing and exits 0 on a node without an install set", () => {
    const dir = temp();
    try {
      const file = join(dir, "install-set.json");
      expect(remove(file, "harnesses", "claude").status).toBe(0);
      expect(existsSync(file)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exits 1 and keeps the file when the install set is not JSON", () => {
    const dir = temp();
    try {
      const file = join(dir, "install-set.json");
      writeFileSync(file, "{");
      const result = remove(file, "harnesses", "claude");
      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/^install-set: /);
      expect(readFileSync(file, "utf8")).toBe("{");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
