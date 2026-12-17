import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../../..");
const SEED_SCRIPT = join(ROOT, ".devcontainer/seed-msg-bridge.sh");

const fixtures: string[] = [];
afterEach(() => fixtures.splice(0).forEach(path => rmSync(path, { recursive: true, force: true })));

function seedFixture(seedData?: unknown) {
  const temp = mkdtempSync(join(tmpdir(), "seed-msg-bridge-"));
  fixtures.push(temp);
  const home = join(temp, "home");
  const seed = join(temp, "seed.json");
  const dest = join(home, ".pi", "msg-bridge.json");
  mkdirSync(home, { recursive: true });
  if (seedData !== undefined) {
    writeFileSync(seed, JSON.stringify(seedData, null, 2) + "\n");
  }
  const run = (seedArg: string = seed) =>
    spawnSync("bash", [SEED_SCRIPT, seedArg], {
      encoding: "utf8",
      env: { ...process.env, HOME: home },
      cwd: temp,
    });
  return { temp, home, seed, dest, run };
}

describe("seed-msg-bridge.sh", () => {
  it("creates absent ~/.pi/msg-bridge.json with mode 0600 and seed defaults", () => {
    const seedDefaults = {
      autoConnect: true,
      auth: {
        trustedUsers: [],
        channels: {},
      },
    };
    const t = seedFixture(seedDefaults);
    expect(existsSync(t.dest)).toBe(false);

    const result = t.run();
    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(t.dest)).toBe(true);
    expect(statSync(t.dest).mode & 0o777).toBe(0o600);
    expect(JSON.parse(readFileSync(t.dest, "utf8"))).toEqual(seedDefaults);
  });

  it("preserves existing auth.trustedUsers, auth.channels, and user settings across merge with mode 0600", () => {
    const seedDefaults = {
      autoConnect: true,
      seedOnlyFlag: "from-seed",
      auth: {
        trustedUsers: [],
        channels: {},
      },
    };
    const existing = {
      autoConnect: false,
      customOption: "keep-me",
      auth: {
        trustedUsers: ["U123456", "U789012"],
        channels: {
          C111111: { enabled: true },
          C222222: { enabled: false },
        },
      },
    };
    const t = seedFixture(seedDefaults);
    mkdirSync(join(t.home, ".pi"), { recursive: true });
    writeFileSync(t.dest, JSON.stringify(existing, null, 2) + "\n", { mode: 0o644 });

    const result = t.run();
    expect(result.status, result.stderr).toBe(0);
    expect(statSync(t.dest).mode & 0o777).toBe(0o600);
    expect(JSON.parse(readFileSync(t.dest, "utf8"))).toEqual({
      autoConnect: false,
      seedOnlyFlag: "from-seed",
      customOption: "keep-me",
      auth: {
        trustedUsers: ["U123456", "U789012"],
        channels: {
          C111111: { enabled: true },
          C222222: { enabled: false },
        },
      },
    });
  });

  it("rejects malformed JSON with error naming the file on stderr, nonzero exit, and zero writes", () => {
    const t = seedFixture({ autoConnect: true, auth: { trustedUsers: [] } });
    mkdirSync(join(t.home, ".pi"), { recursive: true });
    const rawMalformed = "{not valid json\n  trailing";
    writeFileSync(t.dest, rawMalformed, { mode: 0o600 });
    const beforeMtime = statSync(t.dest).mtimeMs;

    const result = t.run();
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(t.dest);
    expect(readFileSync(t.dest, "utf8")).toBe(rawMalformed);
    expect(statSync(t.dest).mtimeMs).toBe(beforeMtime);
    expect(readdirSync(join(t.home, ".pi"))).toEqual(["msg-bridge.json"]);
  });

  it("rejects non-object JSON in ~/.pi/msg-bridge.json without overwriting", () => {
    const t = seedFixture({ autoConnect: true, auth: { trustedUsers: [] } });
    mkdirSync(join(t.home, ".pi"), { recursive: true });
    const rawArray = "[1, 2, 3]\n";
    writeFileSync(t.dest, rawArray, { mode: 0o600 });

    const result = t.run();
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(t.dest);
    expect(readFileSync(t.dest, "utf8")).toBe(rawArray);
    expect(readdirSync(join(t.home, ".pi"))).toEqual(["msg-bridge.json"]);
  });
});
