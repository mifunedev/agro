import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { entryRoot, materialize } from "../lib/registry.js";
import { parse } from "yaml";
import egressPolicy from "agro-asset:.devcontainer/egress-policy.yaml";

const cleanups: string[] = [];

afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

function registry(): string {
  const home = mkdtempSync(join(tmpdir(), "oh-sandbox-cmd-"));
  cleanups.push(home);
  vi.stubEnv("AGRO_HOME", home);
  vi.stubEnv("TZ", "UTC");
  return join(home, "sandboxes");
}

interface PolicyRule {
  endpoints: Array<{ host: string; port: number; access?: string }>;
  binaries: Array<{ path: string }>;
}

interface EgressPolicy {
  network_policies: Record<string, PolicyRule>;
}

const NODE_BINARY = "/usr/local/bin/node";
const CLAUDE_BINARY_GLOBS = [
  "/home/sandbox/.local/lib/node_modules/@anthropic-ai/claude-code/bin/*",
  "/home/mifune/.local/lib/node_modules/@anthropic-ai/claude-code/bin/*",
];

describe("the canonical egress policy", () => {
  const policy = parse(egressPolicy) as EgressPolicy;
  const rules = policy.network_policies;
  const binaries = (name: string): string[] => rules[name].binaries.map((binary) => binary.path);
  const hosts = (name: string): string[] => rules[name].endpoints.map((endpoint) => endpoint.host);

  it("holds only the version and the network policies", () => {
    expect(Object.keys(policy).sort()).toEqual(["network_policies", "version"]);
  });

  it("holds exactly the github, npm and anthropic rules, each with hosts and binaries", () => {
    expect(Object.keys(rules).sort()).toEqual(["anthropic", "github", "npm"]);
    for (const name of Object.keys(rules)) {
      expect(hosts(name).length).toBeGreaterThan(0);
      expect(binaries(name).length).toBeGreaterThan(0);
    }
  });

  it("lets git, gh and curl push over HTTPS and fetch the herdr release asset", () => {
    expect(binaries("github")).toEqual(["/usr/bin/git", "/usr/bin/gh", "/usr/bin/curl"]);
    expect(hosts("github")).toEqual(["github.com", "api.github.com", "release-assets.githubusercontent.com"]);
    const gitHost = rules.github.endpoints.find((endpoint) => endpoint.host === "github.com");
    expect(gitHost?.access).toBe("read-write");
  });

  it("gives node read-only npm registry access", () => {
    expect(binaries("npm")).toEqual([NODE_BINARY]);
    expect(rules.npm.endpoints.every((endpoint) => endpoint.access === "read-only")).toBe(true);
  });

  it("gives only the Claude Code native binary Anthropic access", () => {
    expect(binaries("anthropic")).toEqual(CLAUDE_BINARY_GLOBS);
    expect(hosts("anthropic")).toContain("api.anthropic.com");
    expect(hosts("anthropic")).toContain("platform.claude.com");
  });

  it("lists node in no rule except npm", () => {
    const rulesWithNode = Object.keys(rules).filter((name) => binaries(name).includes(NODE_BINARY));
    expect(rulesWithNode).toEqual(["npm"]);
  });

  it("writes no policy into a docker entry", () => {
    registry();
    const root = entryRoot("docker-box");
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, "agro.json"), `${JSON.stringify({ version: 1, name: "docker-box", runtime: "docker" })}\n`);
    materialize(root);
    expect(existsSync(join(root, "egress-policy.yaml"))).toBe(false);
    expect(existsSync(join(root, ".devcontainer", "docker-compose.yml"))).toBe(true);
  });
});

describe("the egress allowlist", () => {
  function policyHosts(): string[] {
    const policy = parse(egressPolicy) as EgressPolicy;
    const hosts = new Set<string>();
    for (const rule of Object.values(policy.network_policies)) {
      for (const endpoint of rule.endpoints) hosts.add(endpoint.host);
    }
    return [...hosts].sort();
  }

  it("writes the union of the policy hosts and access.egressAllow, sorted and deduplicated", () => {
    registry();
    const root = entryRoot("egress-box");
    mkdirSync(root, { recursive: true });
    writeFileSync(
      join(root, "agro.json"),
      `${JSON.stringify({
        version: 1,
        name: "egress-box",
        access: { egress: "allowlist", egressAllow: ["example.com", "api.github.com", "zzz.test"] },
      })}\n`,
    );
    materialize(root);

    const written = readFileSync(join(root, "egress-allow.txt"), "utf8");
    const expected = [...new Set([...policyHosts(), "example.com", "api.github.com", "zzz.test"])].sort();
    expect(written).toBe(`${expected.join("\n")}\n`);
    const lines = written.split("\n").filter(Boolean);
    expect(lines).toEqual([...new Set(lines)]);
  });

  it("writes nothing for an open entry, and deletes nothing an operator already wrote", () => {
    registry();
    const root = entryRoot("open-box");
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, "agro.json"), `${JSON.stringify({ version: 1, name: "open-box" })}\n`);
    writeFileSync(join(root, "egress-allow.txt"), "operator.example\n");

    materialize(root);

    expect(readFileSync(join(root, "egress-allow.txt"), "utf8")).toBe("operator.example\n");
  });

  it("rewrites the existing inode in place rather than replacing it", () => {
    registry();
    const root = entryRoot("reload-box");
    mkdirSync(root, { recursive: true });
    writeFileSync(
      join(root, "agro.json"),
      `${JSON.stringify({ version: 1, name: "reload-box", access: { egress: "allowlist", egressAllow: [] } })}\n`,
    );
    materialize(root);
    const before = statSync(join(root, "egress-allow.txt")).ino;

    writeFileSync(
      join(root, "agro.json"),
      `${JSON.stringify({ version: 1, name: "reload-box", access: { egress: "allowlist", egressAllow: ["added.example"] } })}\n`,
    );
    materialize(root);

    expect(statSync(join(root, "egress-allow.txt")).ino).toBe(before);
    expect(readFileSync(join(root, "egress-allow.txt"), "utf8")).toContain("added.example\n");
  });
});
