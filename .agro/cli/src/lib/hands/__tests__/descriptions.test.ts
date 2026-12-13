import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DescriptionStoreError,
  deleteDescription,
  descriptionsPath,
  prune,
  readDescriptions,
  setDescription,
  type DescriptionStoreOptions,
} from "../descriptions.js";

let home: string;
let opts: DescriptionStoreOptions;
let stateDir: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "agro-descriptions-"));
  stateDir = join(home, ".agro");
  opts = { env: {}, home, retryMs: 5 };
});

afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

function lockPath(): string {
  return `${descriptionsPath(opts.env, opts.home)}.lock`;
}

function stored(): unknown {
  return JSON.parse(readFileSync(descriptionsPath(opts.env, opts.home), "utf8"));
}

describe("descriptionsPath", () => {
  it("puts hands.json in the host state home", () => {
    expect(descriptionsPath({}, home)).toBe(join(stateDir, "hands.json"));
    expect(descriptionsPath({ AGRO_HOME: join(home, "alt") }, home)).toBe(join(home, "alt", "hands.json"));
  });
});

describe("readDescriptions", () => {
  it("reads a missing file as an empty map", () => {
    expect(readDescriptions(opts)).toEqual({});
  });

  it("rejects malformed JSON with the path", () => {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(join(stateDir, "hands.json"), "{not json");
    expect(() => readDescriptions(opts)).toThrow(DescriptionStoreError);
    expect(() => readDescriptions(opts)).toThrow(join(stateDir, "hands.json"));
  });

  it("rejects a non-string value with the path", () => {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(join(stateDir, "hands.json"), JSON.stringify({ "docker:a": 3 }));
    expect(() => readDescriptions(opts)).toThrow(join(stateDir, "hands.json"));
  });

  it("rejects a non-object document with the path", () => {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(join(stateDir, "hands.json"), "[]");
    expect(() => readDescriptions(opts)).toThrow(join(stateDir, "hands.json"));
  });
});

describe("setDescription", () => {
  it("stores the description under <provider>:<name>", async () => {
    await setDescription("docker", "vfy", "verification hand", opts);
    expect(stored()).toEqual({ "docker:vfy": "verification hand" });
    expect(readDescriptions(opts)).toEqual({ "docker:vfy": "verification hand" });
  });

  it("replaces hands.json through a temp file and leaves no temp or lock behind", async () => {
    await setDescription("docker", "a", "one", opts);
    await setDescription("docker", "a", "two", opts);
    expect(stored()).toEqual({ "docker:a": "two" });
    expect(readdirSync(stateDir)).toEqual(["hands.json"]);
  });

  it("keeps the keys of two writes that start at the same time", async () => {
    const names = Array.from({ length: 12 }, (_, i) => `h${i}`);
    await Promise.all(names.map((name) => setDescription("docker", name, `desc ${name}`, opts)));
    expect(stored()).toEqual(Object.fromEntries(names.map((name) => [`docker:${name}`, `desc ${name}`])));
    expect(existsSync(lockPath())).toBe(false);
  });

  it("waits while another writer holds the lock", async () => {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(lockPath(), "", { flag: "wx" });
    const write = setDescription("docker", "b", "second", { ...opts, timeoutMs: 2000 });
    await new Promise((r) => setTimeout(r, 30));
    expect(existsSync(join(stateDir, "hands.json"))).toBe(false);
    writeFileSync(join(stateDir, "hands.json"), JSON.stringify({ "console:a": "first" }));
    rmSync(lockPath());
    await write;
    expect(stored()).toEqual({ "console:a": "first", "docker:b": "second" });
  });

  it("fails with the lock path when the lock stays held past the timeout", async () => {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(lockPath(), "");
    const started = Date.now();
    const write = setDescription("docker", "a", "x", { ...opts, timeoutMs: 60 });
    await expect(write).rejects.toThrow(DescriptionStoreError);
    await expect(setDescription("docker", "a", "x", { ...opts, timeoutMs: 60 })).rejects.toThrow(lockPath());
    expect(Date.now() - started).toBeGreaterThanOrEqual(60);
    expect(existsSync(join(stateDir, "hands.json"))).toBe(false);
    expect(existsSync(lockPath())).toBe(true);
  });

  it("deletes a stale lock once and retries", async () => {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(lockPath(), "");
    const old = new Date(Date.now() - 31_000);
    utimesSync(lockPath(), old, old);
    await setDescription("docker", "a", "fresh", { ...opts, timeoutMs: 100 });
    expect(stored()).toEqual({ "docker:a": "fresh" });
    expect(existsSync(lockPath())).toBe(false);
  });

  it("keeps a lock younger than the stale age", async () => {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(lockPath(), "");
    const recent = new Date(Date.now() - 29_000);
    utimesSync(lockPath(), recent, recent);
    await expect(setDescription("docker", "a", "x", { ...opts, timeoutMs: 60 })).rejects.toThrow(lockPath());
    expect(existsSync(lockPath())).toBe(true);
  });

  it("does not write over a malformed hands.json", async () => {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(join(stateDir, "hands.json"), "{bad");
    await expect(setDescription("docker", "a", "x", opts)).rejects.toThrow(join(stateDir, "hands.json"));
    expect(readFileSync(join(stateDir, "hands.json"), "utf8")).toBe("{bad");
    expect(existsSync(lockPath())).toBe(false);
  });
});

describe("deleteDescription", () => {
  it("removes one key and keeps the others", async () => {
    await setDescription("docker", "a", "one", opts);
    await setDescription("docker", "b", "two", opts);
    await deleteDescription("docker", "a", opts);
    expect(stored()).toEqual({ "docker:b": "two" });
  });
});

describe("prune", () => {
  it("removes keys of the provider whose name is not live and keeps other providers", async () => {
    await setDescription("docker", "live", "keep", opts);
    await setDescription("docker", "gone", "drop", opts);
    await setDescription("console", "gone", "other provider", opts);
    await setDescription("exedev", "x", "other provider", opts);
    await prune("docker", ["live"], opts);
    expect(stored()).toEqual({
      "docker:live": "keep",
      "console:gone": "other provider",
      "exedev:x": "other provider",
    });
  });

  it("removes every key of the provider when no hand is live", async () => {
    await setDescription("docker", "a", "one", opts);
    await setDescription("console", "a", "two", opts);
    await prune("docker", [], opts);
    expect(stored()).toEqual({ "console:a": "two" });
  });
});
