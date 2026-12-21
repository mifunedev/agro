import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

const GUARD_SOCKET = "unix:///nonexistent/agro-vitest-guard.sock";

describe("vitest docker guard", () => {
  it("points DOCKER_HOST at the unreachable guard socket", () => {
    expect(process.env.DOCKER_HOST).toBe(GUARD_SOCKET);
  });

  it("refuses docker on PATH with the guard message", () => {
    const result = spawnSync("docker", ["version"], { encoding: "utf8", timeout: 30000 });
    expect(result.status).toBe(97);
    expect(result.stderr).toContain("agro vitest guard: unstubbed docker call");
  });

  it.skipIf(!existsSync("/usr/bin/docker"))("reaches no daemon through the absolute docker path", () => {
    const version = spawnSync("/usr/bin/docker", ["version"], { encoding: "utf8", timeout: 30000 });
    expect(version.status).not.toBe(0);
    const ps = spawnSync("/usr/bin/docker", ["ps", "--filter", "name=p2tm-guard-none"], { encoding: "utf8", timeout: 30000 });
    expect(ps.status).not.toBe(0);
    expect(`${version.stderr}${ps.stderr}`).toContain("agro-vitest-guard.sock");
  });
});
