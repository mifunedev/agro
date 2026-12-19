import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runHands } from "../../cli/src/commands/hands.js";

const REMOTE_URL = "https://provider.invalid/api/nodes";
const REFUSAL = "agro vitest guard: unstubbed request to provider.invalid";

describe("vitest provider guard", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([
    ["string", () => REMOTE_URL],
    ["URL", () => new URL(REMOTE_URL)],
    ["Request", () => new Request(REMOTE_URL)],
  ])("refuses a remote fetch given a %s", async (_, input) => {
    await expect(fetch(input())).rejects.toThrow(REFUSAL);
  });

  it("refuses a remote host that starts with a loopback prefix", async () => {
    await expect(fetch("http://127.0.0.1.provider.invalid/")).rejects.toThrow(
      "agro vitest guard: unstubbed request to 127.0.0.1.provider.invalid",
    );
  });

  it("lets a fetch reach a loopback server", async () => {
    const server = createServer((_, response) => response.end("loopback"));
    await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
    try {
      const { port } = server.address() as AddressInfo;
      const response = await fetch(`http://127.0.0.1:${port}/`);
      expect(await response.text()).toBe("loopback");
    } finally {
      server.closeAllConnections();
      await new Promise((closed) => server.close(closed));
    }
  });

  it("fails runHands closed when no fetch is injected", async () => {
    const userHome = mkdtempSync(join(tmpdir(), "agro-provider-guard-"));
    const stderr: string[] = [];
    try {
      const status = await runHands(
        ["list", "--provider", "console"],
        { stdout: () => {}, stderr: (text) => stderr.push(text) },
        {
          env: { AGRO_CONSOLE_TOKEN: "fake_guard_token", AGRO_CONSOLE_URL: "https://console.invalid" },
          homeDir: () => userHome,
          userHome: () => userHome,
          readFile: () => undefined,
          readCredentials: () => undefined,
        },
      );
      expect(status).not.toBe(0);
      expect(stderr.join("")).toContain("agro vitest guard: unstubbed request to console.invalid");
    } finally {
      rmSync(userHome, { recursive: true, force: true });
    }
  });

  it("refuses a remote fetch in a child node process", () => {
    const script = `await fetch(${JSON.stringify(REMOTE_URL)})`;
    const result = spawnSync(process.execPath, ["--input-type=module", "--eval", script], {
      encoding: "utf8",
      timeout: 30000,
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(REFUSAL);
  });

  it("refuses ssh on PATH with the guard message", () => {
    const result = spawnSync("ssh", ["-o", "BatchMode=yes", "provider.invalid", "true"], {
      encoding: "utf8",
      timeout: 30000,
    });
    expect(result.status).toBe(97);
    expect(result.stderr).toContain("agro vitest guard: unstubbed ssh call");
  });

  it("keeps the NODE_OPTIONS value of the caller in front of the guard", async () => {
    vi.stubEnv("NODE_OPTIONS", "--max-old-space-size=4096");
    vi.resetModules();
    const { default: config } = await import("../../../vitest.config.js");
    expect(config.test?.env?.NODE_OPTIONS).toMatch(
      /^--max-old-space-size=4096 --import=file:\/\/\S+\/provider-guard\/fetch\.mjs$/,
    );
  });
});
