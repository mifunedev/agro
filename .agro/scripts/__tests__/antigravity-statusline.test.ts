import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../../..");
const SCRIPT = join(ROOT, ".agro/install/antigravity-statusline.sh");

const cleanups: string[] = [];

afterEach(() => {
  while (cleanups.length > 0) {
    rmSync(cleanups.pop()!, { recursive: true, force: true });
  }
});

function makeTempDir(prefix = "agro-agy-statusline-"): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  cleanups.push(dir);
  return dir;
}

function gitIn(dir: string, args: string[]): string {
  const result = spawnSync("git", ["-C", dir, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Test",
      GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "Test",
      GIT_COMMITTER_EMAIL: "test@example.com",
    },
  });
  expect(result.status, result.stderr).toBe(0);
  return result.stdout.trim();
}

function makeGitRepo(branch = "feat/demo"): { dir: string; shortSha: string } {
  const dir = makeTempDir("agro-agy-git-");
  gitIn(dir, ["init", "-b", branch]);
  writeFileSync(join(dir, "README.md"), "demo\n");
  gitIn(dir, ["add", "README.md"]);
  gitIn(dir, ["commit", "-m", "initial"]);
  const shortSha = gitIn(dir, ["rev-parse", "--short", "HEAD"]);
  return { dir, shortSha };
}

function runStatusline(
  input: string | Record<string, unknown>,
  options: { cwd?: string; tz?: string } = {},
): { status: number | null; stdout: string; stderr: string } {
  const payload = typeof input === "string" ? input : JSON.stringify(input);
  const result = spawnSync(SCRIPT, [], {
    input: payload,
    encoding: "utf8",
    cwd: options.cwd ?? makeTempDir("agro-agy-nongit-"),
    env: {
      ...process.env,
      TZ: options.tz ?? "UTC",
    },
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

describe("antigravity-statusline.sh", () => {
  it("exists with mode 0755 and passes bash -n", () => {
    expect(existsSync(SCRIPT)).toBe(true);
    expect(statSync(SCRIPT).mode & 0o777).toBe(0o755);

    const syntax = spawnSync("bash", ["-n", SCRIPT], { encoding: "utf8" });
    expect(syntax.status, syntax.stderr).toBe(0);
  });

  it("renders model, effort, rounded context, 5h and 7d quota with reset time, and git branch", () => {
    const repo = makeGitRepo("feat/statusline");
    const result = runStatusline({
      model: {
        id: "claude-opus-4-6",
        display_name: "Claude Opus 4.6",
        effort: "high",
      },
      context_window: {
        used_percentage: 42.6,
      },
      quota: {
        claude_weekly: {
          remaining_fraction: 0.35,
          reset_time: "2026-12-07T15:30:00Z",
        },
        claude_5h: {
          remaining_fraction: 0.72,
          reset_time: "2026-12-02T22:00:00Z",
        },
      },
      workspace: {
        current_dir: repo.dir,
      },
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toBe(
      "[Claude Opus 4.6 · high] 43% context | 5h 28% | 7d 65% ↻ Mon Dec 7 15:30 | feat/statusline\n",
    );
  });

  it("strips duplicate effort suffix from display_name case-insensitively before appending effort", () => {
    const nonGit = makeTempDir();
    const upper = runStatusline({
      model: { display_name: "Claude Opus 4.6 (High)", effort: "high" },
      context_window: { used_percentage: 10 },
      workspace: { current_dir: nonGit },
    });
    expect(upper.status).toBe(0);
    expect(upper.stdout).toBe("[Claude Opus 4.6 · high] 10% context\n");

    const lower = runStatusline({
      model: { display_name: "Gemini 3.1 Pro (medium)", effort: "medium" },
      context_window: { used_percentage: 10 },
      workspace: { current_dir: nonGit },
    });
    expect(lower.status).toBe(0);
    expect(lower.stdout).toBe("[Gemini 3.1 Pro · medium] 10% context\n");

    const noEffort = runStatusline({
      model: { display_name: "Gemini 3.1 Pro", effort: "" },
      context_window: { used_percentage: 10 },
      workspace: { current_dir: nonGit },
    });
    expect(noEffort.status).toBe(0);
    expect(noEffort.stdout).toBe("[Gemini 3.1 Pro] 10% context\n");
  });

  it("prints Antigravity and 0% context when model and context_window are null, empty, or absent", () => {
    const nonGit = makeTempDir();

    for (const payload of [
      { model: null, context_window: null, workspace: { current_dir: nonGit } },
      { model: "", context_window: {}, workspace: { current_dir: nonGit } },
      { model: { display_name: "", id: "" }, workspace: { current_dir: nonGit } },
      { workspace: { current_dir: nonGit } },
    ]) {
      const result = runStatusline(payload);
      expect(result.status).toBe(0);
      expect(result.stdout).toBe("[Antigravity] 0% context\n");
    }

    const idFallback = runStatusline({
      model: { display_name: "", id: "gemini-3.1-pro" },
      workspace: { current_dir: nonGit },
    });
    expect(idFallback.status).toBe(0);
    expect(idFallback.stdout).toBe("[gemini-3.1-pro] 0% context\n");
  });

  it("rounds used_percentage to nearest integer and defaults to 0 when null or absent", () => {
    const nonGit = makeTempDir();

    expect(
      runStatusline({
        model: { display_name: "Gemini" },
        context_window: { used_percentage: 12.4 },
        workspace: { current_dir: nonGit },
      }).stdout,
    ).toBe("[Gemini] 12% context\n");

    expect(
      runStatusline({
        model: { display_name: "Gemini" },
        context_window: { used_percentage: 12.6 },
        workspace: { current_dir: nonGit },
      }).stdout,
    ).toBe("[Gemini] 13% context\n");

    expect(
      runStatusline({
        model: { display_name: "Gemini" },
        context_window: { used_percentage: null },
        workspace: { current_dir: nonGit },
      }).stdout,
    ).toBe("[Gemini] 0% context\n");
  });

  it("filters disabled and invalid quota entries and prefers the active model family", () => {
    const nonGit = makeTempDir();
    const sharedQuota = {
      gemini_pro_5h: { remaining_fraction: 0.9 },
      gemini_pro_weekly: {
        remaining_fraction: 0.5,
        reset_time: "2026-12-07T15:30:00.123456Z",
      },
      gemini_flash_5h: { remaining_fraction: 0.8 },
      gemini_disabled_5h: { remaining_fraction: 0.1, disabled: true },
      gemini_broken: { remaining_fraction: "bad" },
      not_an_object: "ignored",
      claude_5h: { remaining_fraction: 0.6 },
      claude_seven_day: {
        remaining_fraction: 0.4,
        reset_time: "2026-12-08T09:05:00Z",
      },
      openai_five_hour: { remaining_fraction: 0.75 },
      gpt_7d: {
        remaining_fraction: 0.25,
        reset_time: "2026-12-09T10:15:00Z",
      },
    };

    const gemini = runStatusline({
      model: { display_name: "Gemini 3.1 Pro" },
      context_window: { used_percentage: 20 },
      quota: sharedQuota,
      workspace: { current_dir: nonGit },
    });
    expect(gemini.status).toBe(0);
    expect(gemini.stdout).toBe(
      "[Gemini 3.1 Pro] 20% context | flash 5h 20% | pro 5h 10% | pro 7d 50% ↻ Mon Dec 7 15:30\n",
    );

    const claude = runStatusline({
      model: { display_name: "Claude Sonnet 4.6" },
      context_window: { used_percentage: 20 },
      quota: sharedQuota,
      workspace: { current_dir: nonGit },
    });
    expect(claude.status).toBe(0);
    expect(claude.stdout).toBe(
      "[Claude Sonnet 4.6] 20% context | 5h 40% | 7d 60% ↻ Tue Dec 8 09:05\n",
    );

    const gpt = runStatusline({
      model: { display_name: "GPT-5" },
      context_window: { used_percentage: 20 },
      quota: sharedQuota,
      workspace: { current_dir: nonGit },
    });
    expect(gpt.status).toBe(0);
    expect(gpt.stdout).toBe(
      "[GPT-5] 20% context | 5h 25% | 7d 75% ↻ Wed Dec 9 10:15\n",
    );
  });

  it("falls back to all non-disabled buckets when no bucket matches the active model family", () => {
    const nonGit = makeTempDir();
    const result = runStatusline({
      model: { display_name: "Claude Opus 4.6" },
      context_window: { used_percentage: 5 },
      quota: {
        five_hour: { remaining_fraction: 0.85 },
        seven_day: {
          remaining_fraction: 0.2,
          reset_time: "2026-12-07T08:00:00Z",
        },
        disabled_bucket: { remaining_fraction: 0.1, disabled: true },
      },
      workspace: { current_dir: nonGit },
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toBe(
      "[Claude Opus 4.6] 5% context | 5h 15% | 7d 80% ↻ Mon Dec 7 08:00\n",
    );
  });

  it("clamps used percentage to 0..100 and falls back to reset_in_seconds for weekly resets", () => {
    const nonGit = makeTempDir();
    const beforeSeconds = Math.floor(Date.now() / 1000);
    const result = runStatusline({
      model: { display_name: "Claude Opus 4.6" },
      context_window: { used_percentage: 0 },
      quota: {
        claude_5h: { remaining_fraction: 1.25 },
        claude_weekly: {
          remaining_fraction: -0.2,
          reset_in_seconds: 172800,
        },
      },
      workspace: { current_dir: nonGit },
    });
    const afterSeconds = Math.floor(Date.now() / 1000);

    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(
      /^\[Claude Opus 4\.6\] 0% context \| 5h 0% \| 7d 100% ↻ [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2} \d{2}:\d{2}\n$/,
    );

    const expectedFromEpoch = (epoch: number): string => {
      const formatted = spawnSync(
        "jq",
        ["-rn", `(${epoch} | strflocaltime("%a %b %-d %H:%M"))`],
        { encoding: "utf8", env: { ...process.env, TZ: "UTC" } },
      ).stdout.trim();
      return `↻ ${formatted}`;
    };

    const allowed = new Set<string>();
    for (let sec = beforeSeconds + 172800 - 1; sec <= afterSeconds + 172800 + 1; sec += 1) {
      allowed.add(expectedFromEpoch(sec));
    }
    const matched = result.stdout.match(/↻ [^\n]+/)?.[0] ?? "";
    expect(allowed.has(matched)).toBe(true);
  });

  it("resolves git branch from cwd fallback, short detached HEAD SHA, and omits branch outside git", () => {
    const repo = makeGitRepo("main");
    const fromCwd = runStatusline({
      model: { display_name: "Gemini" },
      context_window: { used_percentage: 15 },
      cwd: repo.dir,
    });
    expect(fromCwd.status).toBe(0);
    expect(fromCwd.stdout).toBe("[Gemini] 15% context | main\n");

    gitIn(repo.dir, ["checkout", "--detach", "HEAD"]);
    const detached = runStatusline({
      model: { display_name: "Gemini" },
      context_window: { used_percentage: 15 },
      workspace: { current_dir: repo.dir },
    });
    expect(detached.status).toBe(0);
    expect(detached.stdout).toBe(`[Gemini] 15% context | ${repo.shortSha}\n`);

    const nonGit = makeTempDir();
    const outside = runStatusline({
      model: { display_name: "Gemini" },
      context_window: { used_percentage: 15 },
      workspace: { current_dir: nonGit },
    });
    expect(outside.status).toBe(0);
    expect(outside.stdout).toBe("[Gemini] 15% context\n");
  });

  it("exits 0 and prints a fallback line when stdin is empty or contains invalid JSON", () => {
    const nonGit = makeTempDir();

    for (const badInput of ["", "{not valid json", "[]", "123", "null"]) {
      const result = runStatusline(badInput, { cwd: nonGit });
      expect(result.status).toBe(0);
      expect(result.stdout).toBe("[Antigravity] 0% context\n");
    }
  });
});
