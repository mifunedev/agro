import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LifecycleRunner, RunResult } from "../lib/execution/runner.js";
import { resolveHandShell } from "../commands/hands.js";

const LS_JSON = JSON.stringify({
  vms: [{ vm_name: "agro-sbx-dev-001", ssh_dest: "agro-sbx-dev-001.exe.xyz", status: "running", tags: ["agro-hand"] }],
});

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
});

function home(): string {
  const dir = mkdtempSync(join(tmpdir(), "agro-shell-"));
  cleanups.push(dir);
  return dir;
}

const exedevRun: LifecycleRunner = (_cmd, args): RunResult => {
  if (args.includes("whoami")) return { status: 0, stdout: "{}" };
  if (args.includes("ls")) return { status: 0, stdout: LS_JSON };
  return { status: 1 };
};

describe("resolveHandShell", () => {
  it("keeps the documented exe.dev destination and its host key alias", async () => {
    const userHome = home();
    const found = await resolveHandShell("agro-sbx-dev-001", "exedev", {
      env: { AGRO_HOME: userHome },
      userHome: () => userHome,
      hostname: () => "brain",
      run: exedevRun,
    });
    expect(found).toEqual({
      ok: true,
      value: {
        options: ["-o", "StrictHostKeyChecking=accept-new", "-o", "HostKeyAlias=agro-sbx-dev-001"],
        dest: "agro-sbx-dev-001.exe.xyz",
      },
    });
  });

  it("names the provider when the hand does not resolve", async () => {
    const userHome = home();
    const found = await resolveHandShell("absent", "exedev", {
      env: { AGRO_HOME: userHome },
      userHome: () => userHome,
      hostname: () => "brain",
      run: exedevRun,
    });
    expect(found.ok).toBe(false);
    if (!found.ok) expect(found.error).toMatch(/^exedev: /);
  });

  it("refuses an unknown provider", async () => {
    const found = await resolveHandShell("w", "nope", { env: {}, userHome: home });
    expect(found).toEqual({ ok: false, error: "--provider must be one of console, exedev, docker" });
  });
});
