import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../../..");
const ADAPTER = join(ROOT, ".agro/hooks/agro-agy-hook.sh");
const CONFIG = join(ROOT, ".agro/hooks/agy-hooks.json");
const LINK = join(ROOT, ".agents/hooks.json");

const scratch: string[] = [];
afterAll(() => {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true });
});

interface Run {
  status: number | null;
  stdout: string;
  stderr: string;
}

interface AgyHookSpec {
  type?: string;
  command: string;
  timeout?: number;
}

interface AgyMatcherGroup {
  matcher: string;
  hooks: AgyHookSpec[];
}

interface AgyHooksConfig {
  "agro-security-guards"?: {
    enabled?: boolean;
    PreToolUse?: AgyMatcherGroup[];
  };
}

function runWithInput(
  file: string,
  args: string[],
  input: string,
  opts: { env?: NodeJS.ProcessEnv; cwd?: string } = {},
): Promise<Run> {
  return new Promise((done, fail) => {
    const child = spawn(file, args, {
      cwd: opts.cwd ?? ROOT,
      env: opts.env ?? process.env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => { stdout += chunk; });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => { stderr += chunk; });
    child.on("error", fail).on("close", (status) => done({ status, stdout, stderr }));
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

function runAdapter(
  hookArg: string | undefined,
  payload: unknown,
  opts: { env?: NodeJS.ProcessEnv; cwd?: string } = {},
): Promise<Run> {
  const args = hookArg === undefined ? [ADAPTER] : [ADAPTER, hookArg];
  const input = typeof payload === "string" ? payload : JSON.stringify(payload);
  return runWithInput("bash", args, input, opts);
}

function runCommandPayload(command: string) {
  return {
    hookEventName: "PreToolUse",
    toolCall: {
      id: "toolu_01",
      name: "run_command",
      args: { CommandLine: command },
    },
  };
}

function fileToolPayload(name: string, args: Record<string, unknown>) {
  return {
    hookEventName: "PreToolUse",
    toolCall: {
      id: "toolu_02",
      name,
      args,
    },
  };
}

function makeTempScript(body: string, executable = true): string {
  const dir = mkdtempSync(join(tmpdir(), "agro-agy-hook-"));
  scratch.push(dir);
  const file = join(dir, "custom-hook.sh");
  writeFileSync(file, body);
  chmodSync(file, executable ? 0o755 : 0o644);
  return file;
}

describe.concurrent("Antigravity CLI adapter (deny-env-dump.sh)", () => {
  const cases: ["allow" | "deny" | "ask", string][] = [
    ["deny", "env"],
    ["deny", "printenv"],
    ["deny", "echo $GITHUB_TOKEN"],
    ["deny", "cat .env"],
    ["deny", "ls ~/.config/gh"],
    ["ask", "printenv USER"],
    ["allow", "echo hello"],
    ["allow", "git status"],
    ["allow", "cat .example.env"],
  ];

  it.each(cases)("%s: %s", async (want, command) => {
    const result = await runAdapter("deny-env-dump.sh", runCommandPayload(command));
    expect(result.status, result.stderr).toBe(0);
    const out = JSON.parse(result.stdout);
    expect(out.decision).toBe(want);
    if (want !== "allow") {
      expect(typeof out.reason).toBe("string");
      expect(out.reason.length).toBeGreaterThan(0);
    }
  });
});

describe.concurrent("Antigravity CLI adapter (warn-devtcp.sh)", () => {
  it("allows and preserves warn-devtcp on stderr for /dev/tcp", async () => {
    const result = await runAdapter(
      "warn-devtcp.sh",
      runCommandPayload("bash -c 'exec 3<>/dev/tcp/10.0.0.1/80'"),
    );
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ decision: "allow" });
    expect(result.stderr).toContain("warn-devtcp");
  });

  it("silently allows .devcontainer paths", async () => {
    const result = await runAdapter("warn-devtcp.sh", runCommandPayload("ls .devcontainer/"));
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ decision: "allow" });
    expect(result.stderr).toBe("");
  });
});

describe.concurrent("Antigravity CLI adapter (deny-secret-paths.sh)", () => {
  const cases: ["allow" | "deny", string, Record<string, unknown>][] = [
    ["deny", "read_file", { Path: ".env" }],
    ["deny", "view_file", { AbsolutePath: "/home/sandbox/.ssh/id_rsa" }],
    ["deny", "write_to_file", { TargetFile: "/home/sandbox/.config/gh/hosts.yml" }],
    ["deny", "list_dir", { DirectoryPath: "/home/sandbox/.config/gh" }],
    ["deny", "grep_search", { SearchPath: "/home/sandbox/.config" }],
    ["deny", "edit_file", { Path: "settings.local.json" }],
    ["allow", "read_file", { Path: ".example.env" }],
    ["allow", "read_file", { Path: "src/index.ts" }],
    ["allow", "grep_search", { SearchPath: "src" }],
    ["deny", "grep_search", { SearchPath: "src", Includes: [".env"] }],
    ["deny", "grep_search", { SearchPath: "src", Includes: "*.pem" }],
    ["deny", "grep_search", { SearchPath: "src", Includes: ["*.ts", ".env"] }],
    ["deny", "grep_search", { SearchPath: "src", Includes: [7, null, { a: 1 }, ".env"] }],
    ["deny", "find_by_name", { SearchDirectory: ".", Pattern: "*.pem" }],
    ["deny", "find_by_name", { SearchDirectory: ".", Pattern: ["*.ts", "*.pem"] }],
    ["deny", "find_by_name", { SearchDirectory: ".", Extensions: ["pem"] }],
    ["deny", "find_by_name", { SearchDirectory: ".", Extensions: ["go", ".pem"] }],
    ["deny", "find_by_name", { SearchDirectory: ".", Extensions: "pem" }],
    ["deny", "grep_search", { SearchPath: ".env", Includes: { a: 1 }, Extensions: 7, Pattern: null }],
    ["allow", "grep_search", { SearchPath: "src", Includes: ["!**/.env"] }],
    ["allow", "grep_search", { SearchPath: "src", Includes: "!**/.env" }],
    ["allow", "find_by_name", { SearchDirectory: ".", Pattern: "*.md", Excludes: [".env"] }],
    ["allow", "grep_search", { SearchPath: "src", Includes: ["*.ts"] }],
    ["allow", "grep_search", { SearchPath: "src", Includes: [".example.env"] }],
    ["allow", "find_by_name", { SearchDirectory: ".", Pattern: "*.md" }],
    ["allow", "find_by_name", { SearchDirectory: ".", Extensions: ["go"] }],
    ["allow", "grep_search", { SearchPath: "src", Query: ".env" }],
  ];

  it.each(cases)("%s: %s %j", async (want, tool, args) => {
    const result = await runAdapter("deny-secret-paths.sh", fileToolPayload(tool, args));
    expect(result.status, result.stderr).toBe(0);
    const out = JSON.parse(result.stdout);
    expect(out.decision).toBe(want);
    if (want === "deny") {
      expect(typeof out.reason).toBe("string");
      expect(out.reason.length).toBeGreaterThan(0);
    }
  });
});

describe.concurrent("deny-secret-paths.sh glob input", () => {
  const cases: ["allow" | "deny", unknown][] = [
    ["deny", ".env"],
    ["deny", [".env"]],
    ["deny", ["*.ts", "*.pem"]],
    ["deny", [7, null, "*.pem"]],
    ["deny", "-x.pem"],
    ["deny", "*.env"],
    ["deny", ["*.env"]],
    ["deny", "**/*.env"],
    ["deny", "*.env*"],
    ["deny", "{a,.env}"],
    ["deny", ".example*.env"],
    ["deny", "{.example.env,.env}"],
    ["deny", "{.env,x.env.ts}"],
    ["allow", "*.env.ts"],
    ["allow", "*.example.env"],
    ["allow", ".example.*.env"],
    ["allow", "*.environment.ts"],
    ["allow", "*.ts"],
    ["allow", ["*.ts", ".example.env"]],
    ["allow", []],
    ["allow", { a: ".env" }],
  ];

  it.each(cases)("%s: glob %j", async (want, glob) => {
    const result = await runWithInput(
      "bash",
      [join(ROOT, ".agro/hooks/deny-secret-paths.sh")],
      JSON.stringify({ tool_name: "Grep", tool_input: { path: "src", glob } }),
    );
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toBe("");
    if (want === "allow") expect(result.stdout).toBe("");
    else expect(JSON.parse(result.stdout).hookSpecificOutput.permissionDecision).toBe("deny");
  });
});

describe.concurrent("Antigravity CLI cc-safety-net wiring", () => {
  const bin = spawnSync("sh", ["-c", "command -v cc-safety-net"], { encoding: "utf8" }).stdout.trim();

  it.skipIf(bin === "")("denies git reset --hard HEAD directly via cc-safety-net hook --agy-cli", async () => {
    const result = await runWithInput(
      bin,
      ["hook", "--agy-cli"],
      JSON.stringify(runCommandPayload("git reset --hard HEAD")),
    );
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).decision).toBe("deny");
  });

  it.skipIf(bin === "")("allows echo harmless directly via cc-safety-net hook --agy-cli", async () => {
    const result = await runWithInput(
      bin,
      ["hook", "--agy-cli"],
      JSON.stringify(runCommandPayload("echo harmless")),
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("");
  });

  it.skipIf(bin === "")("bypasses deny cleanly when CC_SAFETY_NET_OFF=1 via the agy-hooks.json command", async () => {
    const cfg: AgyHooksConfig = JSON.parse(readFileSync(CONFIG, "utf8"));
    const runGroup = cfg["agro-security-guards"]?.PreToolUse?.find((g) => g.matcher === "run_command");
    const safetyHook = runGroup?.hooks.find((h) => h.command.includes("cc-safety-net hook --agy-cli"));
    expect(safetyHook).toBeDefined();

    const bypassed = await runWithInput(
      "sh",
      ["-c", safetyHook!.command],
      JSON.stringify(runCommandPayload("git reset --hard HEAD")),
      { env: { ...process.env, CC_SAFETY_NET_OFF: "1" } },
    );
    expect(bypassed.status).toBe(0);
    expect(bypassed.stdout).toBe("");

    const enforced = await runWithInput(
      "sh",
      ["-c", safetyHook!.command],
      JSON.stringify(runCommandPayload("git reset --hard HEAD")),
      { env: { ...process.env, CC_SAFETY_NET_OFF: "" } },
    );
    expect(enforced.status).toBe(0);
    expect(JSON.parse(enforced.stdout).decision).toBe("deny");
  });
});

describe.concurrent("Antigravity CLI adapter edge cases", () => {
  it("fails open when no hook argument is provided", async () => {
    const result = await runAdapter(undefined, runCommandPayload("env"));
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ decision: "allow" });
  });

  it("fails open for missing explicit path and missing bare filename", async () => {
    for (const target of ["/nonexistent/path/hook.sh", "nonexistent-hook.sh"]) {
      const result = await runAdapter(target, runCommandPayload("env"));
      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout)).toEqual({ decision: "allow" });
    }
  });

  it("fails open for a non-executable hook script", async () => {
    const script = makeTempScript("#!/usr/bin/env bash\nexit 1\n", false);
    const result = await runAdapter(script, runCommandPayload("env"));
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ decision: "allow" });
  });

  it("resolves both bare hook filename and explicit hook path", async () => {
    const bare = await runAdapter("deny-env-dump.sh", runCommandPayload("env"));
    const explicit = await runAdapter(join(ROOT, ".agro/hooks/deny-env-dump.sh"), runCommandPayload("env"));
    expect(bare.status).toBe(0);
    expect(explicit.status).toBe(0);
    expect(JSON.parse(bare.stdout).decision).toBe("deny");
    expect(JSON.parse(explicit.stdout).decision).toBe("deny");
  });

  it("returns deny with trimmed stderr or stdout or fallback on non-zero exit code", async () => {
    const withStderr = makeTempScript("#!/usr/bin/env bash\necho '  stderr reason  ' >&2\nexit 2\n");
    const r1 = await runAdapter(withStderr, runCommandPayload("echo hi"));
    expect(r1.status).toBe(0);
    expect(JSON.parse(r1.stdout)).toEqual({ decision: "deny", reason: "stderr reason" });

    const withStdout = makeTempScript("#!/usr/bin/env bash\necho '  stdout reason  '\nexit 1\n");
    const r2 = await runAdapter(withStdout, runCommandPayload("echo hi"));
    expect(r2.status).toBe(0);
    expect(JSON.parse(r2.stdout)).toEqual({ decision: "deny", reason: "stdout reason" });

    const silent = makeTempScript("#!/usr/bin/env bash\nexit 1\n");
    const r3 = await runAdapter(silent, runCommandPayload("echo hi"));
    expect(r3.status).toBe(0);
    expect(JSON.parse(r3.stdout)).toEqual({ decision: "deny", reason: "Blocked by AGRO security hook" });
  });

  it("handles invalid or empty JSON input without crashing", async () => {
    for (const badInput of ["not valid json{{{", ""]) {
      const result = await runAdapter("deny-env-dump.sh", badInput);
      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout)).toEqual({ decision: "allow" });
    }
  });
});

describe.concurrent("Antigravity CLI hooks config and symlink wiring", () => {
  it("tracks .agents/hooks.json as a symlink to ../.agro/hooks/agy-hooks.json", () => {
    expect(lstatSync(LINK).isSymbolicLink()).toBe(true);
    expect(readlinkSync(LINK)).toBe("../.agro/hooks/agy-hooks.json");
    expect(realpathSync(LINK)).toBe(realpathSync(CONFIG));
    expect(spawnSync("git", ["ls-files", "--error-unmatch", ".agents/hooks.json"], { cwd: ROOT }).status).toBe(0);
  });

  it("marks .agro/hooks/agro-agy-hook.sh as executable", () => {
    expect((lstatSync(ADAPTER).mode & 0o111) !== 0).toBe(true);
  });

  it("configures agro-security-guards PreToolUse matchers and timeouts", () => {
    const cfg: AgyHooksConfig = JSON.parse(readFileSync(CONFIG, "utf8"));
    const guard = cfg["agro-security-guards"];
    expect(guard?.enabled).toBe(true);
    expect(guard?.PreToolUse).toHaveLength(2);

    const runGroup = guard?.PreToolUse?.find((g) => g.matcher === "run_command");
    expect(runGroup?.hooks).toHaveLength(3);
    expect(runGroup?.hooks.map((h) => h.timeout)).toEqual([10, 10, 10]);
    expect(runGroup?.hooks[0].command).toContain("deny-env-dump.sh");
    expect(runGroup?.hooks[1].command).toContain("warn-devtcp.sh");
    expect(runGroup?.hooks[2].command).toContain("cc-safety-net hook --agy-cli");
    expect(runGroup?.hooks[2].command).toContain("CC_SAFETY_NET_OFF");

    const expectedFileMatcher =
      "read_file|write_file|edit_file|view_file|write_to_file|replace_file_content|multi_replace_file_content|grep_search|find_by_name|list_dir";
    const fileGroup = guard?.PreToolUse?.find((g) => g.matcher === expectedFileMatcher);
    expect(fileGroup?.hooks).toHaveLength(1);
    expect(fileGroup?.hooks[0].timeout).toBe(10);
    expect(fileGroup?.hooks[0].command).toContain("deny-secret-paths.sh");
  });

  it.each([
    [".agents/", join(ROOT, ".agents")],
    ["workspace root", ROOT],
  ])("executes the portable command from %s without global fallbacks", async (_label, cwd) => {
    const cfg: AgyHooksConfig = JSON.parse(readFileSync(CONFIG, "utf8"));
    const runGroup = cfg["agro-security-guards"]!.PreToolUse!.find((g) => g.matcher === "run_command")!;
    const result = await runWithInput(
      "sh",
      ["-c", runGroup.hooks[0].command],
      JSON.stringify(runCommandPayload("env")),
      {
        cwd,
        env: { ...process.env, HOME: "/nonexistent", AGRO_PROJECT_ROOT: "/nonexistent" },
      },
    );
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).decision).toBe("deny");
  });

  it("resolves the harness under the HOME of the login user when AGRO_PROJECT_ROOT is unset", async () => {
    const raw = readFileSync(CONFIG, "utf8");
    expect(raw).not.toContain("/home/sandbox");
    expect(raw).not.toContain("/home/mifune");
    const home = mkdtempSync(join(tmpdir(), "agy-home-"));
    const cwd = mkdtempSync(join(tmpdir(), "agy-cwd-"));
    scratch.push(home, cwd);
    symlinkSync(ROOT, join(home, "harness"));
    const cfg: AgyHooksConfig = JSON.parse(raw);
    const runGroup = cfg["agro-security-guards"]!.PreToolUse!.find((g) => g.matcher === "run_command")!;
    const env = { ...process.env, HOME: home };
    delete env.AGRO_PROJECT_ROOT;
    const result = await runWithInput("sh", ["-c", runGroup.hooks[0].command], JSON.stringify(runCommandPayload("env")), {
      cwd,
      env,
    });
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).decision).toBe("deny");
  });
});
