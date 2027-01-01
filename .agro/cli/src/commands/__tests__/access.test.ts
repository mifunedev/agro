import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { runAccess } from "../access.js";

const CANARY = "canary-7f3a";

async function run(args: string[]) {
  let started = 0;
  let stdout = "";
  let stderr = "";
  const io = {
    stdout: (text: string) => { stdout += text; },
    stderr: (text: string) => { stderr += text; },
  };
  const startHelper = async () => {
    started += 1;
    throw new Error("the helper must not start");
  };
  const code = await runAccess(args, io, { startHelper, env: { HOME: "/nonexistent" } });
  return { code, stdout, stderr, started };
}

describe("agro access", () => {
  it.each([
    [[], "a subcommand is required"],
    [[CANARY], "unknown subcommand"],
  ])("rejects the verb in %j", async (args, problem) => {
    expect(await run(args)).toEqual({
      code: 2,
      stdout: "",
      stderr: `agro access: ${problem}; expected setup, status, listen\n`,
      started: 0,
    });
  });

  it.each([
    ["setup"],
    ["setup", "--clear-logins"],
    ["setup", "--account"],
    ["setup", "--account", ""],
    ["setup", "--account", `${CANARY}/repo`],
    ["setup", "--account", `-${CANARY}`],
    ["setup", "--account", `${CANARY}-`],
    ["setup", "--account", "canary--7f3a"],
    ["setup", "--account", "a".repeat(40)],
    ["setup", "--account", "acme", CANARY],
    ["setup", "--account", "acme", `--${CANARY}`],
    ["setup", "--account", "acme", "--remove"],
    ["setup", "--remove", "--clear-logins"],
    ["status", CANARY],
    ["status", "--json", "--json"],
  ])("rejects the arguments %j %j %j %j", async (...args) => {
    const result = await run(args);
    expect(result).toMatchObject({ code: 2, stdout: "", started: 0 });
    expect(result.stderr).toMatch(new RegExp(`^agro access ${args[0]}: .+\\n$`));
    expect(result.stderr).not.toContain("canary");
  });

  it("rejects an argument of listen", async () => {
    const stderr = "agro access listen: the command takes no argument\n";
    expect(await run(["listen", CANARY])).toEqual({ code: 2, stdout: "", stderr, started: 0 });
  });

  it.each([[["--help"]], [["-h"]], [["listen", "--help"]], [["listen", CANARY, "-h"]], [["setup", "--account", "acme", "--help"]]])("prints help for %j", async (args) => {
    const result = await run(args);
    expect(result).toMatchObject({ code: 0, stderr: "", started: 0 });
    expect(result.stdout).toContain("agro access listen\n");
    expect(result.stdout).toContain("127.0.0.1:17893");
    expect(result.stdout).toContain("127.0.0.1:17894");
  });
});

describe("agro access in the built CLI", { timeout: 60_000 }, () => {
  const bundle = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "dist", "agro.js");
  const runBundle = (args: string[]) => {
    const env = { ...process.env, AGRO_EXECUTION_TARGET: "docker-compose" };
    const { status, stdout, stderr } = spawnSync(process.execPath, [bundle, "access", ...args], { encoding: "utf8", env });
    return { status, stdout, stderr };
  };

  it("exits 0 for help", () => {
    const result = runBundle(["--help"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("agro access listen\n");
  });

  it("exits 2 for invalid input", () => {
    expect(runBundle(["issue", "42"])).toMatchObject({ status: 2, stdout: "" });
  });
});
