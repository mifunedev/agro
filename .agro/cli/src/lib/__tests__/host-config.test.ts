import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  defaultHarnessRoot,
  hostConfigPath,
  readHostConfig,
  validateHostConfig,
  writeHostConfig,
} from "../host-config.js";

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
});

function makeTemp(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  cleanups.push(dir);
  return dir;
}

const OVERRIDDEN_HOME = join(tmpdir(), "host-config-home-never-read");

function stateHome(name: string): NodeJS.ProcessEnv {
  const base = makeTemp("host-config-");
  const home = join(base, name);
  mkdirSync(home, { recursive: true });
  return { AGRO_HOME: home };
}

function userHome(shape: "legacy-registry" | "agro-registry" | "split" | "clean"): string {
  const home = makeTemp("host-config-home-");
  if (shape === "legacy-registry" || shape === "split") {
    mkdirSync(join(home, ".agro", "sandboxes"), { recursive: true });
  }
  if (shape === "agro-registry" || shape === "split") {
    mkdirSync(join(home, ".agro", "sandboxes"), { recursive: true });
  }
  return home;
}

describe("hostConfigPath", () => {
  it("names config.json under the state home an override chooses", () => {
    const env = stateHome(".agro");
    expect(hostConfigPath(env, OVERRIDDEN_HOME)).toBe(join(env.AGRO_HOME!, "config.json"));
  });

  it("names <home>/.agro/config.json in a clean home", () => {
    const home = userHome("clean");
    expect(hostConfigPath({}, home)).toBe(join(home, ".agro", "config.json"));
  });

  it("names config.json on a home that carries a legacy registry, never a project config file", () => {
    const home = userHome("legacy-registry");
    const path = hostConfigPath({}, home);
    expect(path).toBe(join(home, ".agro", "config.json"));
    expect(path.endsWith("agro.json")).toBe(false);
    expect(path.endsWith("agro.json")).toBe(false);
  });

  it("round-trips a config through <home>/.agro/config.json", () => {
    const home = userHome("clean");
    writeHostConfig({ version: 1, hands: { provider: "docker" } }, {}, home);
    expect(existsSync(join(home, ".agro", "config.json"))).toBe(true);
    expect(readHostConfig({}, home).hands?.provider).toBe("docker");
  });
});

describe("defaultHarnessRoot", () => {
  it("names <home>/.agro/workspaces/harness in a clean home", () => {
    const home = userHome("clean");
    expect(defaultHarnessRoot({}, home)).toBe(join(home, ".agro", "workspaces", "harness"));
  });

  it("stays on the agro generation when the home carries a legacy registry", () => {
    const home = userHome("legacy-registry");
    expect(defaultHarnessRoot({}, home)).toBe(join(home, ".agro", "workspaces", "harness"));
  });

  it("is never the state home root itself", () => {
    for (const shape of ["clean", "legacy-registry", "agro-registry", "split"] as const) {
      const home = userHome(shape);
      const root = defaultHarnessRoot({}, home);
      expect(root, shape).not.toBe(join(home, ".agro"));
      expect(root.startsWith(join(home, ".agro", "sandboxes")), shape).toBe(false);
    }
  });

  it("follows an explicit state home override", () => {
    const env = stateHome(".agro");
    expect(defaultHarnessRoot(env, OVERRIDDEN_HOME)).toBe(
      join(env.AGRO_HOME!, "workspaces", "harness"),
    );
  });
});

const receipt = {
  prefix: "/home/dev/.local",
  binary: "herdr",
  binPath: "/home/dev/.local/bin",
  installedAt: "2026-09-15T00:00:00.000Z",
};

describe("readHostConfig", () => {
  it("returns an empty version 1 config when the file is absent", () => {
    const env = stateHome(".agro");
    expect(readHostConfig(env, OVERRIDDEN_HOME)).toEqual({ version: 1 });
  });

  it("rejects a file that is not valid JSON", () => {
    const env = stateHome(".agro");
    writeFileSync(hostConfigPath(env, OVERRIDDEN_HOME), "{nope");
    expect(() => readHostConfig(env, OVERRIDDEN_HOME)).toThrow(/config\.json is not valid JSON/);
  });

  it("drops the retired harnessRoot and workspaceRoot fields and keeps earlier hostHarnesses receipts", () => {
    const env = stateHome(".agro");
    writeFileSync(
      hostConfigPath(env, OVERRIDDEN_HOME),
      JSON.stringify({
        version: 1,
        harnessRoot: "/srv/agro",
        hostHarnesses: { "claude-code": { ...receipt, binary: "claude", workspaceRoot: "/srv/agro" } },
        hostTools: { herdr: { ...receipt, workspaceRoot: "/srv/agro" } },
      }),
    );
    expect(readHostConfig(env, OVERRIDDEN_HOME)).toEqual({
      version: 1,
      hostHarnesses: { "claude-code": { ...receipt, binary: "claude" } },
      hostTools: { herdr: receipt },
    });
  });

  it("drops the retired fields on the next write", () => {
    const env = stateHome(".agro");
    const path = hostConfigPath(env, OVERRIDDEN_HOME);
    writeFileSync(
      path,
      JSON.stringify({ version: 1, harnessRoot: "relative", hostTools: { herdr: { ...receipt, workspaceRoot: "" } } }),
    );
    writeHostConfig(readHostConfig(env, OVERRIDDEN_HOME), env, OVERRIDDEN_HOME);
    expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({ version: 1, hostTools: { herdr: receipt } });
  });
});

describe("writeHostConfig", () => {
  it("round-trips a receipt and stamps version 1", () => {
    const env = stateHome(".agro");
    writeHostConfig({ version: 1, hostTools: { herdr: receipt } }, env, OVERRIDDEN_HOME);
    expect(readHostConfig(env, OVERRIDDEN_HOME)).toEqual({ version: 1, hostTools: { herdr: receipt } });
  });

  it("writes the file with mode 0644", () => {
    const env = stateHome(".agro");
    writeHostConfig({ version: 1 }, env, OVERRIDDEN_HOME);
    expect(statSync(hostConfigPath(env, OVERRIDDEN_HOME)).mode & 0o777).toBe(0o644);
  });

  it("creates a missing state home", () => {
    const base = makeTemp("host-config-");
    const env = { AGRO_HOME: join(base, "nested", ".agro") };
    writeHostConfig({ version: 1 }, env, OVERRIDDEN_HOME);
    expect(readHostConfig(env, OVERRIDDEN_HOME)).toEqual({ version: 1 });
  });
});

describe("validateHostConfig", () => {
  it("rejects a non-object", () => {
    expect(() => validateHostConfig([])).toThrow(/must contain a JSON object/);
    expect(() => validateHostConfig("nope")).toThrow(/must contain a JSON object/);
  });

  it("rejects an unknown version", () => {
    expect(() => validateHostConfig({ version: 2 })).toThrow(/version must be 1/);
  });

  it.each(["console", "exedev", "docker"])("accepts hands.provider %s", (provider) => {
    expect(validateHostConfig({ hands: { provider } }).hands?.provider).toBe(provider);
  });

  it("accepts a hands section without a provider", () => {
    expect(validateHostConfig({ hands: {} }).hands).toEqual({});
  });

  it("rejects any other hands.provider value", () => {
    expect(() => validateHostConfig({ hands: { provider: "aws" } })).toThrow(
      /^config\.json: hands\.provider must be one of console, exedev, docker$/,
    );
  });

  it("rejects a hands section that is not an object", () => {
    expect(() => validateHostConfig({ hands: "exedev" })).toThrow(/^config\.json: hands must be a JSON object$/);
  });

  it("accepts a prefix receipt and a root receipt", () => {
    const root = { scope: "root", binary: "xrdp", installedAt: receipt.installedAt };
    const config = validateHostConfig({ hostTools: { herdr: receipt, desktop: root } });
    expect(config.hostTools).toEqual({ herdr: receipt, desktop: root });
  });

  it("rejects a hostTools map that is not an object", () => {
    expect(() => validateHostConfig({ hostTools: [] })).toThrow(/hostTools must be a JSON object keyed by tool id/);
  });

  it("rejects a receipt that is not an object", () => {
    expect(() => validateHostConfig({ hostTools: { herdr: "yes" } })).toThrow(/hostTools\.herdr must be a JSON object/);
  });

  it("rejects a relative prefix or binPath", () => {
    for (const field of ["prefix", "binPath"]) {
      expect(() => validateHostConfig({ hostTools: { herdr: { ...receipt, [field]: "relative/path" } } }), field).toThrow(
        new RegExp(`hostTools\\.herdr\\.${field} must be an absolute path`),
      );
    }
  });

  it("rejects a receipt with no binary or no install time", () => {
    for (const field of ["binary", "installedAt"]) {
      expect(() => validateHostConfig({ hostTools: { herdr: { ...receipt, [field]: "" } } }), field).toThrow(
        new RegExp(`hostTools\\.herdr\\.${field} must be a non-empty string`),
      );
    }
  });

  it("rejects a root receipt that names a prefix", () => {
    expect(() =>
      validateHostConfig({ hostTools: { desktop: { scope: "root", binary: "xrdp", installedAt: "x", prefix: "/p" } } }),
    ).toThrow(/hostTools\.desktop\.prefix must be absent when scope is "root"/);
  });
});
