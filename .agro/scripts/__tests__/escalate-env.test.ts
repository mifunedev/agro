import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runSecretSet } from "../../cli/src/commands/secret.js";

const ROOT = join(import.meta.dirname, "../../..");
const ESCALATE = join(ROOT, ".agro/skills/escalate/scripts/escalate.sh");

const CURL_STUB = [
  "#!/usr/bin/env bash",
  "set -euo pipefail",
  "previous='' config_file=''",
  'for arg in "$@"; do',
  '  case "$arg" in *hooks.slack.com*|*webhook.office.com*|*powerplatform.com*|*logic.azure.com*) echo "webhook URL leaked in curl arguments" >&2; exit 9 ;; esac',
  '  if [[ $previous == --config && $arg == /dev/fd/* ]]; then config_file=$arg; fi',
  "  previous=$arg",
  "done",
  '[[ -n "$config_file" ]] || { echo "missing --config fd" >&2; exit 9; }',
  'config_body=$(<"$config_file")',
  '[[ $config_body == "url = \\"$EXPECTED_WEBHOOK\\"" ]] || { echo "unexpected webhook config" >&2; exit 9; }',
  'body=$(cat)',
  'if [[ -n "${CAPTURE_BODY:-}" ]]; then printf "%s" "$body" >"$CAPTURE_BODY"; fi',
  'if [[ "${CURL_FAIL:-0}" == "1" ]]; then exit 7; fi',
  'printf "ok\\n%s" "${HTTP_STATUS:-200}"',
  "",
].join("\n");

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
});

function makeFixture() {
  const temp = mkdtempSync(join(tmpdir(), "escalate-env-"));
  cleanups.push(temp);
  const harness = join(temp, "harness");
  const bin = join(temp, "bin");
  const home = join(temp, "home");
  mkdirSync(join(harness, ".agro", "scripts"), { recursive: true });
  mkdirSync(bin);
  mkdirSync(home);
  writeFileSync(join(bin, "curl"), CURL_STUB, { mode: 0o755 });
  return { temp, harness, bin, home };
}

function baseEnv(
  fixture: ReturnType<typeof makeFixture>,
  extra: Record<string, string | undefined> = {},
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.AGRO_ESCALATE_TEAMS_WEBHOOK_URL;
  delete env.AGRO_ESCALATE_SLACK_WEBHOOK_URL;
  delete env.AGRO_SUPERVISOR_PANE;
  delete env.AGRO_HOST;
  delete env.SANDBOX_NAME;
  delete env.AGRO_HARNESS;
  delete env.AGRO_SESSION_ID;
  delete env.CLAUDE_SESSION_ID;
  delete env.ESCALATE_RESPONSE_MAX_CHARS;
  return {
    ...env,
    HOME: fixture.home,
    AGRO_PROJECT_ROOT: fixture.harness,
    PATH: `${fixture.bin}:${process.env.PATH ?? ""}`,
    ESCALATE_LOG: join(fixture.temp, "escalations.jsonl"),
    ESCALATE_STATE_DIR: join(fixture.temp, "state"),
    ...extra,
  };
}

describe("escalate Slack webhook delivery", () => {
  it("reads AGRO_ESCALATE_SLACK_WEBHOOK_URL written by `agro secret set` and posts via --config fd", async () => {
    const fixture = makeFixture();
    const webhook = "https://hooks.slack.com/services/T000/B000/secret-from-file";
    const captureBody = join(fixture.temp, "payload.json");

    const io = { stdout: () => {}, stderr: () => {}, askSecret: async () => webhook };
    expect(
      await runSecretSet("AGRO_ESCALATE_SLACK_WEBHOOK_URL", { bin: "agro", cwd: fixture.harness }, io),
    ).toBe(0);
    expect(existsSync(join(fixture.harness, ".devcontainer", ".env"))).toBe(false);

    const stdout = execFileSync(
      "bash",
      [ESCALATE, "--summary", "disk full", "--needs", "clear space", "--channel", "C123"],
      {
        env: baseEnv(fixture, { EXPECTED_WEBHOOK: webhook, CAPTURE_BODY: captureBody }),
        encoding: "utf8",
      },
    );

    expect(stdout).not.toContain(webhook);
    expect(JSON.parse(stdout)).toMatchObject({
      ok: true,
      destinations: { slack: { ok: true, reason: "delivered" } },
    });
    const payload = JSON.parse(readFileSync(captureBody, "utf8")) as { text: string };
    expect(payload.text).toContain("disk full");
    expect(payload.text).toContain("clear space");
    expect(readFileSync(join(fixture.temp, "escalations.jsonl"), "utf8")).not.toContain(webhook);
  });

  it("prefers AGRO_ESCALATE_SLACK_WEBHOOK_URL from environment over the env file", async () => {
    const fixture = makeFixture();
    const fileWebhook = "https://hooks.slack.com/services/T000/B000/from-file";
    const envWebhook = "https://hooks.slack.com/services/T000/B000/from-env";

    const io = { stdout: () => {}, stderr: () => {}, askSecret: async () => fileWebhook };
    expect(
      await runSecretSet("AGRO_ESCALATE_SLACK_WEBHOOK_URL", { bin: "agro", cwd: fixture.harness }, io),
    ).toBe(0);

    const stdout = execFileSync("bash", [ESCALATE, "--summary", "s", "--needs", "n"], {
      env: baseEnv(fixture, {
        AGRO_ESCALATE_SLACK_WEBHOOK_URL: envWebhook,
        EXPECTED_WEBHOOK: envWebhook,
      }),
      encoding: "utf8",
    });

    expect(JSON.parse(stdout)).toMatchObject({
      ok: true,
      destinations: { slack: { ok: true, reason: "delivered" } },
    });
  });

  it("exits 0 with ok=false and skipped=true when webhook URL is missing", () => {
    const fixture = makeFixture();
    const result = spawnSync("bash", [ESCALATE, "--summary", "s", "--needs", "n"], {
      env: baseEnv(fixture),
      encoding: "utf8",
    });

    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      ok: false,
      skipped: true,
      destinations: { slack: { ok: false } },
    });
  });

  it("redacts the webhook URL in --dry-run and reports webhookConfigured=true", () => {
    const fixture = makeFixture();
    const webhook = "https://hooks.slack.com/services/T000/B000/secret-dry-run";
    const stdout = execFileSync(
      "bash",
      [ESCALATE, "--dry-run", "--summary", "s", "--needs", "n"],
      {
        env: baseEnv(fixture, { AGRO_ESCALATE_SLACK_WEBHOOK_URL: webhook }),
        encoding: "utf8",
      },
    );

    expect(stdout).not.toContain(webhook);
    expect(JSON.parse(stdout)).toMatchObject({
      dryRun: true,
      webhookProvider: "slack",
      webhookConfigured: true,
    });
  });

  it("suppresses duplicate --key within the quiet window (exit 75) and allows --force", () => {
    const fixture = makeFixture();
    const webhook = "https://hooks.slack.com/services/T000/B000/secret-key";
    const env = baseEnv(fixture, {
      AGRO_ESCALATE_SLACK_WEBHOOK_URL: webhook,
      EXPECTED_WEBHOOK: webhook,
    });

    const first = spawnSync(
      "bash",
      [ESCALATE, "--summary", "s", "--needs", "n", "--key", "dup-key"],
      { env, encoding: "utf8" },
    );
    expect(first.status).toBe(0);

    const second = spawnSync(
      "bash",
      [ESCALATE, "--summary", "s", "--needs", "n", "--key", "dup-key"],
      { env, encoding: "utf8" },
    );
    expect(second.status).toBe(75);

    const forced = spawnSync(
      "bash",
      [ESCALATE, "--summary", "s", "--needs", "n", "--key", "dup-key", "--force"],
      { env, encoding: "utf8" },
    );
    expect(forced.status).toBe(0);
    expect(JSON.parse(forced.stdout)).toMatchObject({ ok: true });
  });

  it("clears quiet-window marker with --clear-key (present, absent, empty)", () => {
    const fixture = makeFixture();
    const webhook = "https://hooks.slack.com/services/T000/B000/secret-clear";
    const env = baseEnv(fixture, {
      AGRO_ESCALATE_SLACK_WEBHOOK_URL: webhook,
      EXPECTED_WEBHOOK: webhook,
    });

    const first = spawnSync(
      "bash",
      [ESCALATE, "--summary", "s", "--needs", "n", "--key", "clear-slug"],
      { env, encoding: "utf8" },
    );
    expect(first.status).toBe(0);

    const cleared = spawnSync("bash", [ESCALATE, "--clear-key", "clear-slug"], {
      env,
      encoding: "utf8",
    });
    expect(cleared.status).toBe(0);
    expect(JSON.parse(cleared.stdout)).toEqual({
      ok: true,
      cleared: true,
      key: "clear-slug",
    });

    const clearedAbsent = spawnSync("bash", [ESCALATE, "--clear-key", "clear-slug"], {
      env,
      encoding: "utf8",
    });
    expect(clearedAbsent.status).toBe(0);
    expect(JSON.parse(clearedAbsent.stdout)).toEqual({
      ok: true,
      cleared: false,
      key: "clear-slug",
    });

    const resent = spawnSync(
      "bash",
      [ESCALATE, "--summary", "s", "--needs", "n", "--key", "clear-slug"],
      { env, encoding: "utf8" },
    );
    expect(resent.status).toBe(0);

    const emptyVal = spawnSync("bash", [ESCALATE, "--clear-key", ""], {
      env,
      encoding: "utf8",
    });
    expect(emptyVal.status).toBe(64);
    expect(emptyVal.stderr).toContain("--clear-key");

    const missingVal = spawnSync("bash", [ESCALATE, "--clear-key"], {
      env,
      encoding: "utf8",
    });
    expect(missingVal.status).toBe(64);
    expect(missingVal.stderr).toContain("--clear-key");
  });

  it("maps --severity (default, warn, critical, info), rejects invalid values, and logs severity", () => {
    const fixture = makeFixture();
    const webhook = "https://hooks.slack.com/services/T000/B000/secret-sev";
    const env = baseEnv(fixture, {
      AGRO_ESCALATE_SLACK_WEBHOOK_URL: webhook,
      EXPECTED_WEBHOOK: webhook,
    });

    const cases: Array<{ args: string[]; severity: string; icon: string }> = [
      { args: [], severity: "warn", icon: ":warning:" },
      { args: ["--severity", "warn"], severity: "warn", icon: ":warning:" },
      { args: ["--severity", "critical"], severity: "critical", icon: ":rotating_light:" },
      { args: ["--severity", "info"], severity: "info", icon: ":information_source:" },
    ];

    for (const c of cases) {
      const stdout = execFileSync(
        "bash",
        [ESCALATE, "--dry-run", "--summary", "s", "--needs", "n", ...c.args],
        { env, encoding: "utf8" },
      );
      const parsed = JSON.parse(stdout) as { severity: string; text: string };
      expect(parsed.severity).toBe(c.severity);
      expect(parsed.text.startsWith(`${c.icon} *Escalation* `)).toBe(true);
    }

    const invalid = spawnSync(
      "bash",
      [ESCALATE, "--dry-run", "--severity", "urgent", "--summary", "s", "--needs", "n"],
      { env, encoding: "utf8" },
    );
    expect(invalid.status).toBe(64);
    expect(invalid.stderr).toContain("--severity");

    const missing = spawnSync(
      "bash",
      [ESCALATE, "--summary", "s", "--needs", "n", "--severity"],
      { env, encoding: "utf8" },
    );
    expect(missing.status).toBe(64);
    expect(missing.stderr).toContain("--severity");

    const delivered = spawnSync(
      "bash",
      [ESCALATE, "--severity", "critical", "--summary", "s", "--needs", "n"],
      { env, encoding: "utf8" },
    );
    expect(delivered.status).toBe(0);
    const logLine = readFileSync(join(fixture.temp, "escalations.jsonl"), "utf8").trim();
    expect(JSON.parse(logLine)).toMatchObject({ ok: true, severity: "critical" });
  });
});

describe("escalate message formatting", () => {
  it("resolves <user>@<host> from --host, AGRO_HOST, and SANDBOX_NAME in order", () => {
    const fixture = makeFixture();
    const runDry = (args: string[], extra: Record<string, string | undefined>) => {
      const stdout = execFileSync(
        "bash",
        [ESCALATE, "--dry-run", "--summary", "blocked", "--needs", "decision", ...args],
        { env: baseEnv(fixture, { USER: "alice", ...extra }), encoding: "utf8" },
      );
      return (JSON.parse(stdout) as { text: string }).text;
    };

    const withFlag = runDry(["--host", "flag-host"], {
      AGRO_HOST: "env-host",
      SANDBOX_NAME: "sbx-host",
    });
    expect(withFlag).toMatch(/^:warning: \*Escalation\* \(alice@flag-host · [^\n)]+\) \| \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z\n/);
    expect(withFlag).toContain("\n• *Needs:* decision");
    expect(withFlag).not.toMatch(/\n_\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z_$/);

    const withAgroHost = runDry([], {
      AGRO_HOST: "env-host",
      SANDBOX_NAME: "sbx-host",
    });
    expect(withAgroHost).toMatch(/^:warning: \*Escalation\* \(alice@env-host · [^\n)]+\) \| \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z\n/);

    const withSandbox = runDry([], {
      SANDBOX_NAME: "sbx-host",
    });
    expect(withSandbox).toMatch(/^:warning: \*Escalation\* \(alice@sbx-host · [^\n)]+\) \| \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z\n/);
  });

  it("auto-detects Herdr workspace, tab, and agent labels alongside IDs and derives harness resume command", () => {
    const fixture = makeFixture();
    writeFileSync(
      join(fixture.bin, "herdr"),
      [
        "#!/usr/bin/env bash",
        'if [ "$1" = "pane" ] && [ "$2" = "current" ]; then',
        '  printf \'{"result":{"pane":{"workspace_id":"wE","tab_id":"wE:t1","pane_id":"wE:p1","agent":"agy","agent_session_id":"sess-agy-1"}}}\\n\'',
        "  exit 0",
        "fi",
        'if [ "$1" = "workspace" ] && [ "$2" = "list" ]; then',
        '  printf \'{"result":{"workspaces":[{"workspace_id":"wE","label":"antigravity"}]}}\\n\'',
        "  exit 0",
        "fi",
        'if [ "$1" = "tab" ] && [ "$2" = "get" ] && [ "$3" = "wE:t1" ]; then',
        '  printf \'{"result":{"tab":{"tab_id":"wE:t1","label":"supervisor"}}}\\n\'',
        "  exit 0",
        "fi",
        'if [ "$1" = "agent" ] && [ "$2" = "get" ] && [ "$3" = "wE:p1" ]; then',
        '  printf \'{"result":{"agent":{"pane_id":"wE:p1","name":"agy"}}}\\n\'',
        "  exit 0",
        "fi",
        "exit 1",
        "",
      ].join("\n"),
      { mode: 0o755 },
    );

    const stdout = execFileSync(
      "bash",
      [ESCALATE, "--dry-run", "--summary", "stuck", "--needs", "approve"],
      { env: baseEnv(fixture, { USER: "bob", AGRO_HOST: "brain-1" }), encoding: "utf8" },
    );
    const { text } = JSON.parse(stdout) as { text: string };
    expect(text).toContain("• *Where:* workspace antigravity (wE) · tab supervisor (wE:t1) · pane agy (wE:p1)");
    expect(text).toContain("• *Resume:* `agy --resume sess-agy-1`");
  });

  it("falls back to bare Herdr IDs when secondary label lookups fail or return empty", () => {
    const fixture = makeFixture();
    writeFileSync(
      join(fixture.bin, "herdr"),
      [
        "#!/usr/bin/env bash",
        'if [ "$1" = "pane" ] && [ "$2" = "current" ]; then',
        '  printf \'{"result":{"pane":{"workspace_id":"wE","tab_id":"wE:t1","pane_id":"wE:p1"}}}\\n\'',
        "  exit 0",
        "fi",
        "exit 1",
        "",
      ].join("\n"),
      { mode: 0o755 },
    );

    const stdout = execFileSync(
      "bash",
      [ESCALATE, "--dry-run", "--summary", "stuck", "--needs", "approve"],
      { env: baseEnv(fixture, { USER: "bob", AGRO_HOST: "brain-1" }), encoding: "utf8" },
    );
    const { text } = JSON.parse(stdout) as { text: string };
    expect(text).toContain("• *Where:* workspace wE · tab wE:t1 · pane wE:p1");
    expect(text).not.toContain("*Resume:*");
  });

  it("derives harness resume commands for agy, claude, codex, and pi with and without session", () => {
    const fixture = makeFixture();
    writeFileSync(join(fixture.bin, "herdr"), "#!/usr/bin/env bash\nexit 1\n", { mode: 0o755 });
    const runDry = (args: string[], extra: Record<string, string | undefined> = {}) => {
      const stdout = execFileSync(
        "bash",
        [ESCALATE, "--dry-run", "--summary", "stuck", "--needs", "approve", ...args],
        { env: baseEnv(fixture, extra), encoding: "utf8" },
      );
      return (JSON.parse(stdout) as { text: string }).text;
    };

    expect(runDry(["--harness", "agy", "--session", "abc-1"])).toContain("• *Resume:* `agy --resume abc-1`");
    expect(runDry(["--harness", "agy"])).toContain("• *Resume:* `agy --resume`");

    expect(runDry(["--harness", "claude"], { CLAUDE_SESSION_ID: "cl-42" })).toContain(
      "• *Resume:* `claude --resume cl-42`",
    );
    expect(runDry(["--harness", "Claude"])).toContain("• *Resume:* `claude --resume`");

    expect(runDry([], { AGRO_HARNESS: "codex", AGRO_SESSION_ID: "cx-9" })).toContain(
      "• *Resume:* `codex resume cx-9`",
    );
    expect(runDry([], { AGRO_HARNESS: "codex" })).toContain("• *Resume:* `codex resume --last`");

    expect(runDry(["--harness", "pi", "--session", "/tmp/pi.jsonl"])).toContain(
      "• *Resume:* `pi --session /tmp/pi.jsonl`",
    );
    expect(runDry(["--harness", "pi"])).toContain("• *Resume:* `pi --resume`");

    expect(runDry(["--harness", "unknown-tool", "--session", "x"])).not.toContain("*Resume:*");
  });

  it("resolves session from herdr pane current agent_session_path when env and flags are unset", () => {
    const fixture = makeFixture();
    writeFileSync(
      join(fixture.bin, "herdr"),
      [
        "#!/usr/bin/env bash",
        'if [ "$1" = "pane" ] && [ "$2" = "current" ]; then',
        '  printf \'{"result":{"pane":{"pane_id":"wE:p2","agent":"PI","agent_session_path":"/home/sandbox/.pi/s1.jsonl"}}}\\n\'',
        "  exit 0",
        "fi",
        "exit 1",
        "",
      ].join("\n"),
      { mode: 0o755 },
    );

    const stdout = execFileSync(
      "bash",
      [ESCALATE, "--dry-run", "--summary", "stuck", "--needs", "approve"],
      { env: baseEnv(fixture), encoding: "utf8" },
    );
    const { text } = JSON.parse(stdout) as { text: string };
    expect(text).toContain("• *Resume:* `pi --session /home/sandbox/.pi/s1.jsonl`");
  });

  it("omits *Where:* and *Resume:* when herdr fails", () => {
    const fixture = makeFixture();
    writeFileSync(join(fixture.bin, "herdr"), "#!/usr/bin/env bash\nexit 1\n", { mode: 0o755 });

    const stdout = execFileSync(
      "bash",
      [ESCALATE, "--dry-run", "--summary", "stuck", "--needs", "approve"],
      { env: baseEnv(fixture, { USER: "bob", AGRO_HOST: "brain-1" }), encoding: "utf8" },
    );
    const { text } = JSON.parse(stdout) as { text: string };
    expect(text).not.toContain("*Where:*");
    expect(text).not.toContain("*Resume:*");
  });

  it("normalizes and truncates --response at ESCALATE_RESPONSE_MAX_CHARS with ellipsis", () => {
    const fixture = makeFixture();
    const stdout = execFileSync(
      "bash",
      [
        ESCALATE,
        "--dry-run",
        "--summary",
        "stuck",
        "--needs",
        "approve",
        "--response",
        "  line one\n\tline   two   line three  ",
      ],
      {
        env: baseEnv(fixture, { ESCALATE_RESPONSE_MAX_CHARS: "15" }),
        encoding: "utf8",
      },
    );
    const { text } = JSON.parse(stdout) as { text: string };
    expect(text).toContain("• *Response:* line one line t...");
  });

  it("uses explicit --resume verbatim over auto-detected harness resume command", () => {
    const fixture = makeFixture();
    writeFileSync(
      join(fixture.bin, "herdr"),
      [
        "#!/usr/bin/env bash",
        'printf \'{"result":{"pane":{"workspace_id":"ws-1","tab_id":"tab-2","label":"build","pane_id":"pane-3","agent":"agy","agent_session_id":"sess-9"}}}\\n\'',
        "",
      ].join("\n"),
      { mode: 0o755 },
    );

    const stdout = execFileSync(
      "bash",
      [
        ESCALATE,
        "--dry-run",
        "--summary",
        "stuck",
        "--needs",
        "approve",
        "--resume",
        "agro shell brain-1",
      ],
      { env: baseEnv(fixture), encoding: "utf8" },
    );
    const { text } = JSON.parse(stdout) as { text: string };
    expect(text).toContain("• *Where:* workspace ws-1 · tab build (tab-2) · pane agy (pane-3)");
    expect(text).toContain("• *Resume:* `agro shell brain-1`");
    expect(text).not.toContain("agy --resume sess-9");
  });
});

describe("escalate Teams webhook delivery", () => {
  it("defaults to slack webhookProvider when AGRO_ESCALATE_TEAMS_WEBHOOK_URL is unset", () => {
    const fixture = makeFixture();
    const stdout = execFileSync(
      "bash",
      [ESCALATE, "--dry-run", "--summary", "s", "--needs", "n"],
      { env: baseEnv(fixture), encoding: "utf8" },
    );

    expect(JSON.parse(stdout)).toMatchObject({
      dryRun: true,
      webhookProvider: "slack",
      webhookConfigured: false,
    });
  });

  it("gives Teams priority over Slack when both webhook URLs are configured", () => {
    const fixture = makeFixture();
    const teamsWebhook = "https://prod-01.westus.logic.azure.com/workflows/abc/triggers/manual/paths/invoke";
    const slackWebhook = "https://hooks.slack.com/services/T000/B000/slack-secret";
    const captureBody = join(fixture.temp, "teams-payload.json");

    const stdout = execFileSync(
      "bash",
      [ESCALATE, "--summary", "deploy paused", "--needs", "approve rollout"],
      {
        env: baseEnv(fixture, {
          AGRO_ESCALATE_TEAMS_WEBHOOK_URL: teamsWebhook,
          AGRO_ESCALATE_SLACK_WEBHOOK_URL: slackWebhook,
          EXPECTED_WEBHOOK: teamsWebhook,
          CAPTURE_BODY: captureBody,
        }),
        encoding: "utf8",
      },
    );

    expect(stdout).not.toContain(teamsWebhook);
    expect(stdout).not.toContain(slackWebhook);
    const result = JSON.parse(stdout) as { ok: boolean; destinations: Record<string, unknown> };
    expect(result).toMatchObject({
      ok: true,
      destinations: { teams: { ok: true, reason: "delivered" } },
    });
    expect(result.destinations.slack).toBeUndefined();
    const logContent = readFileSync(join(fixture.temp, "escalations.jsonl"), "utf8");
    expect(logContent).not.toContain(teamsWebhook);
    expect(logContent).not.toContain(slackWebhook);
  });

  it("reads AGRO_ESCALATE_TEAMS_WEBHOOK_URL from agro_env_file via runSecretSet and prefers env over file", async () => {
    const fixture = makeFixture();
    const fileWebhook = "https://default.environment.api.powerplatform.com/powerautomate/automations/direct/workflows/from-file";
    const envWebhook = "https://default.environment.api.powerplatform.com/powerautomate/automations/direct/workflows/from-env";

    const io = { stdout: () => {}, stderr: () => {}, askSecret: async () => fileWebhook };
    expect(
      await runSecretSet("AGRO_ESCALATE_TEAMS_WEBHOOK_URL", { bin: "agro", cwd: fixture.harness }, io),
    ).toBe(0);

    const fromFile = execFileSync("bash", [ESCALATE, "--summary", "s", "--needs", "n"], {
      env: baseEnv(fixture, { EXPECTED_WEBHOOK: fileWebhook }),
      encoding: "utf8",
    });
    expect(JSON.parse(fromFile)).toMatchObject({
      ok: true,
      destinations: { teams: { ok: true, reason: "delivered" } },
    });

    const fromEnv = execFileSync("bash", [ESCALATE, "--summary", "s", "--needs", "n"], {
      env: baseEnv(fixture, {
        AGRO_ESCALATE_TEAMS_WEBHOOK_URL: envWebhook,
        EXPECTED_WEBHOOK: envWebhook,
      }),
      encoding: "utf8",
    });
    expect(JSON.parse(fromEnv)).toMatchObject({
      ok: true,
      destinations: { teams: { ok: true, reason: "delivered" } },
    });
  });

  it("strips matching double or single quotes from AGRO_ESCALATE_TEAMS_WEBHOOK_URL in env file", () => {
    const fixture = makeFixture();
    const doubleQuoted = "https://contoso.webhook.office.com/webhookb2/double-quoted";
    const singleQuoted = "https://contoso.webhook.office.com/webhookb2/single-quoted";

    const envFilePath = execFileSync(
      "bash",
      ["-c", `. "${join(ROOT, ".agro/scripts/paths.sh")}" && agro_env_file "${fixture.harness}"`],
      { env: baseEnv(fixture), encoding: "utf8" },
    ).trim();
    mkdirSync(join(envFilePath, ".."), { recursive: true });

    writeFileSync(envFilePath, `AGRO_ESCALATE_TEAMS_WEBHOOK_URL="${doubleQuoted}"\n`);
    const resDouble = execFileSync("bash", [ESCALATE, "--summary", "s", "--needs", "n"], {
      env: baseEnv(fixture, { EXPECTED_WEBHOOK: doubleQuoted }),
      encoding: "utf8",
    });
    expect(JSON.parse(resDouble)).toMatchObject({
      ok: true,
      destinations: { teams: { ok: true, reason: "delivered" } },
    });

    writeFileSync(envFilePath, `AGRO_ESCALATE_TEAMS_WEBHOOK_URL='${singleQuoted}'\n`);
    const resSingle = execFileSync("bash", [ESCALATE, "--summary", "s", "--needs", "n"], {
      env: baseEnv(fixture, { EXPECTED_WEBHOOK: singleQuoted }),
      encoding: "utf8",
    });
    expect(JSON.parse(resSingle)).toMatchObject({
      ok: true,
      destinations: { teams: { ok: true, reason: "delivered" } },
    });
  });

  it("sends a valid Teams Adaptive Card payload with Markdown and Unicode severity indicators", () => {
    const fixture = makeFixture();
    const teamsWebhook = "https://prod-02.westus.logic.azure.com/workflows/xyz/triggers/manual/paths/invoke";
    const captureBody = join(fixture.temp, "card.json");
    writeFileSync(
      join(fixture.bin, "herdr"),
      [
        "#!/usr/bin/env bash",
        'if [ "$1" = "pane" ] && [ "$2" = "current" ]; then',
        '  printf \'{"result":{"pane":{"workspace_id":"w1","tab_id":"t1","pane_id":"p1","agent":"pi"}}}\\n\'',
        "  exit 0",
        "fi",
        "exit 1",
        "",
      ].join("\n"),
      { mode: 0o755 },
    );

    const cases: Array<{ severity: string; icon: string }> = [
      { severity: "warn", icon: "⚠️" },
      { severity: "critical", icon: "🚨" },
      { severity: "info", icon: "ℹ️" },
    ];

    for (const c of cases) {
      execFileSync(
        "bash",
        [
          ESCALATE,
          "--severity",
          c.severity,
          "--summary",
          "build stalled",
          "--needs",
          "restart runner",
          "--tried",
          "retried twice",
          "--response",
          "exit code 137",
          "--resume",
          "pi --resume",
          "--link",
          "https://github.com/example/repo/pull/42",
        ],
        {
          env: baseEnv(fixture, {
            USER: "alice",
            AGRO_HOST: "box-1",
            AGRO_ESCALATE_TEAMS_WEBHOOK_URL: teamsWebhook,
            EXPECTED_WEBHOOK: teamsWebhook,
            CAPTURE_BODY: captureBody,
          }),
          encoding: "utf8",
        },
      );

      const card = JSON.parse(readFileSync(captureBody, "utf8")) as {
        type: string;
        attachments: Array<{
          contentType: string;
          contentUrl: null;
          content: {
            $schema: string;
            type: string;
            version: string;
            body: Array<{ type: string; text: string; wrap: boolean }>;
          };
        }>;
      };

      expect(card.type).toBe("message");
      expect(card.attachments).toHaveLength(1);
      expect(card.attachments[0].contentType).toBe("application/vnd.microsoft.card.adaptive");
      expect(card.attachments[0].contentUrl).toBeNull();
      expect(card.attachments[0].content.$schema).toBe(
        "http://adaptivecards.io/schemas/adaptive-card.json",
      );
      expect(card.attachments[0].content.type).toBe("AdaptiveCard");
      expect(card.attachments[0].content.version).toBe("1.4");

      const body = card.attachments[0].content.body;
      expect(body.length).toBeGreaterThanOrEqual(8);
      for (const block of body) {
        expect(block.type).toBe("TextBlock");
        expect(block.wrap).toBe(true);
      }
      expect(body[0].text).toMatch(
        new RegExp(`^${c.icon} \\*\\*Escalation\\*\\* \\(alice@box-1 · [^\\n)]+\\) \\| \\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$`),
      );
      const joined = body.map((b) => b.text).join("\n");
      expect(joined).toContain("build stalled");
      expect(joined).toContain("**Needs:** restart runner");
      expect(joined).toContain("**Tried:** retried twice");
      expect(joined).toContain("**Response:** exit code 137");
      expect(joined).toContain("**Where:** workspace w1 · tab t1 · pane pi (p1)");
      expect(joined).toContain("**Resume:** `pi --resume`");
      expect(joined).toContain("https://github.com/example/repo/pull/42");
      expect(joined).not.toContain(":warning:");
      expect(joined).not.toContain(":rotating_light:");
      expect(joined).not.toContain(":information_source:");
    }
  });

  it("accepts HTTP 202, handles HTTP 500, and handles curl transport failure as no-ops", () => {
    const fixture = makeFixture();
    const teamsWebhook = "https://prod-03.westus.logic.azure.com/workflows/status/triggers/manual/paths/invoke";

    const accepted = spawnSync("bash", [ESCALATE, "--summary", "s", "--needs", "n"], {
      env: baseEnv(fixture, {
        AGRO_ESCALATE_TEAMS_WEBHOOK_URL: teamsWebhook,
        EXPECTED_WEBHOOK: teamsWebhook,
        HTTP_STATUS: "202",
      }),
      encoding: "utf8",
    });
    expect(accepted.status).toBe(0);
    expect(JSON.parse(accepted.stdout)).toMatchObject({
      ok: true,
      destinations: { teams: { ok: true, reason: "delivered" } },
    });

    const serverError = spawnSync("bash", [ESCALATE, "--summary", "s", "--needs", "n"], {
      env: baseEnv(fixture, {
        AGRO_ESCALATE_TEAMS_WEBHOOK_URL: teamsWebhook,
        EXPECTED_WEBHOOK: teamsWebhook,
        HTTP_STATUS: "500",
      }),
      encoding: "utf8",
    });
    expect(serverError.status).toBe(0);
    expect(JSON.parse(serverError.stdout)).toMatchObject({
      ok: false,
      skipped: true,
      destinations: { teams: { ok: false, reason: "Teams webhook returned HTTP 500" } },
    });

    const transportFail = spawnSync("bash", [ESCALATE, "--summary", "s", "--needs", "n"], {
      env: baseEnv(fixture, {
        AGRO_ESCALATE_TEAMS_WEBHOOK_URL: teamsWebhook,
        EXPECTED_WEBHOOK: teamsWebhook,
        CURL_FAIL: "1",
      }),
      encoding: "utf8",
    });
    expect(transportFail.status).toBe(0);
    expect(JSON.parse(transportFail.stdout)).toMatchObject({
      ok: false,
      skipped: true,
      destinations: { teams: { ok: false, reason: "transport failure calling Teams webhook" } },
    });
  });

  it("redacts Teams webhook URL in --dry-run and reports webhookProvider=teams with Teams Markdown", () => {
    const fixture = makeFixture();
    const teamsWebhook = "https://contoso.webhook.office.com/webhookb2/secret-dry-run";
    const stdout = execFileSync(
      "bash",
      [ESCALATE, "--dry-run", "--severity", "critical", "--summary", "quota hit", "--needs", "raise cap"],
      {
        env: baseEnv(fixture, { AGRO_ESCALATE_TEAMS_WEBHOOK_URL: teamsWebhook }),
        encoding: "utf8",
      },
    );

    expect(stdout).not.toContain(teamsWebhook);
    const parsed = JSON.parse(stdout) as {
      dryRun: boolean;
      webhookProvider: string;
      webhookConfigured: boolean;
      severity: string;
      text: string;
    };
    expect(parsed).toMatchObject({
      dryRun: true,
      webhookProvider: "teams",
      webhookConfigured: true,
      severity: "critical",
    });
    expect(parsed.text).toContain("🚨 **Escalation**");
    expect(parsed.text).toContain("**Needs:** raise cap");
  });

  it("falls back to Slack when AGRO_ESCALATE_TEAMS_WEBHOOK_URL is empty", () => {
    const fixture = makeFixture();
    const slackWebhook = "https://hooks.slack.com/services/T000/B000/slack-fallback";
    const captureBody = join(fixture.temp, "slack-fallback.json");
    const env = baseEnv(fixture, {
      AGRO_ESCALATE_TEAMS_WEBHOOK_URL: "",
      AGRO_ESCALATE_SLACK_WEBHOOK_URL: slackWebhook,
      EXPECTED_WEBHOOK: slackWebhook,
      CAPTURE_BODY: captureBody,
    });

    const dryRun = execFileSync(
      "bash",
      [ESCALATE, "--dry-run", "--summary", "fallback check", "--needs", "confirm"],
      { env, encoding: "utf8" },
    );
    expect(JSON.parse(dryRun)).toMatchObject({
      dryRun: true,
      webhookProvider: "slack",
      webhookConfigured: true,
    });

    const delivered = execFileSync(
      "bash",
      [ESCALATE, "--summary", "fallback check", "--needs", "confirm"],
      { env, encoding: "utf8" },
    );
    const result = JSON.parse(delivered) as { ok: boolean; destinations: Record<string, unknown> };
    expect(result).toMatchObject({
      ok: true,
      destinations: { slack: { ok: true, reason: "delivered" } },
    });
    expect(result.destinations.teams).toBeUndefined();
    const payload = JSON.parse(readFileSync(captureBody, "utf8")) as { text: string };
    expect(payload.text).toContain("fallback check");
  });

  it("delivers to supervisor first and Teams second when both --supervisor and Teams are configured", () => {
    const fixture = makeFixture();
    const teamsWebhook = "https://prod-04.westus.logic.azure.com/workflows/sup/triggers/manual/paths/invoke";
    const captureBody = join(fixture.temp, "teams-with-supervisor.json");
    const orderLog = join(fixture.temp, "order.log");
    writeFileSync(
      join(fixture.bin, "herdr"),
      [
        "#!/usr/bin/env bash",
        'if [ "$1" = "agent" ] && [ "$2" = "send" ]; then',
        '  [ ! -e "$CAPTURE_BODY" ] || { echo "teams ran before supervisor" >&2; exit 9; }',
        '  printf "agent-send:%s\\n" "$3" >> "$ORDER_LOG"',
        "  exit 0",
        "fi",
        'if [ "$1" = "pane" ] && [ "$2" = "send-keys" ]; then',
        '  [ ! -e "$CAPTURE_BODY" ] || { echo "teams ran before supervisor" >&2; exit 9; }',
        '  printf "send-keys:%s:%s\\n" "$3" "$4" >> "$ORDER_LOG"',
        "  exit 0",
        "fi",
        "exit 1",
        "",
      ].join("\n"),
      { mode: 0o755 },
    );

    const stdout = execFileSync(
      "bash",
      [ESCALATE, "--supervisor", "sup-pane", "--summary", "needs review", "--needs", "approve"],
      {
        env: baseEnv(fixture, {
          AGRO_ESCALATE_TEAMS_WEBHOOK_URL: teamsWebhook,
          EXPECTED_WEBHOOK: teamsWebhook,
          CAPTURE_BODY: captureBody,
          ORDER_LOG: orderLog,
        }),
        encoding: "utf8",
      },
    );

    const result = JSON.parse(stdout) as { ok: boolean; destinations: Record<string, unknown> };
    expect(result).toMatchObject({
      ok: true,
      destinations: {
        supervisor: { ok: true, target: "sup-pane" },
        teams: { ok: true, reason: "delivered" },
      },
    });
    expect(existsSync(captureBody)).toBe(true);
    expect(readFileSync(orderLog, "utf8").trim().split("\n")).toEqual([
      "agent-send:sup-pane",
      "send-keys:sup-pane:Enter",
    ]);
  });
});
