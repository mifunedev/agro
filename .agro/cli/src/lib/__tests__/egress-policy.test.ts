import { describe, expect, it } from "vitest";
import egressPolicy from "agro-asset:.devcontainer/egress-policy.yaml";
import egressCompose from "agro-asset:.devcontainer/docker-compose.egress.yml";
import { egressAllowHosts, policyHosts } from "../egress-policy.js";

describe("egressAllowHosts", () => {
  it("returns the policy hosts when access.egressAllow is absent", () => {
    expect(egressAllowHosts({ version: 1 })).toEqual([...new Set(policyHosts(egressPolicy))].sort());
    expect(egressAllowHosts({ version: 1 })).toEqual([
      "api.anthropic.com",
      "api.github.com",
      "github.com",
      "platform.claude.com",
      "registry.npmjs.org",
      "release-assets.githubusercontent.com",
    ]);
  });

  it("adds access.egressAllow, de-duplicated and sorted", () => {
    const policy = policyHosts(egressPolicy);
    expect(policy.length).toBeGreaterThan(0);
    const hosts = egressAllowHosts({
      version: 1,
      access: { egress: "allowlist", egressAllow: ["zzz.test", policy[0], "aaa.test", "zzz.test"] },
    });
    expect(hosts).toEqual([...new Set([...policy, "zzz.test", "aaa.test"])].sort());
    expect(hosts).toEqual([...new Set(hosts)]);
  });
});

describe("the egress compose overlay", () => {
  it("pins the proxy image by digest", () => {
    const proxy = /^ {2}proxy:\s*\n(?: {4,}.*\n|\s*\n)*? {4}image:\s*(\S+)\s*$/m.exec(egressCompose);
    expect(proxy?.[1]).toMatch(/@sha256:[0-9a-f]{64}$/);
  });
});
