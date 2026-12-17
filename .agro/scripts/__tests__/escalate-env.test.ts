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
  '  case "$arg" in *hooks.slack.com*) echo "webhook URL leaked in curl arguments" >&2; exit 9 ;; esac',
  '  if [[ $previous == --config && $arg == /dev/fd/* ]]; then config_file=$arg; fi',
  "  previous=$arg",
  "done",
  '[[ -n "$config_file" ]] || { echo "missing --config fd" >&2; exit 9; }',
  'config_body=$(<"$config_file")',
  '[[ $config_body == "url = \\"$EXPECTED_WEBHOOK\\"" ]] || { echo "unexpected webhook config" >&2; exit 9; }',
  'body=$(cat)',
  'if [[ -n "${CAPTURE_BODY:-}" ]]; then printf "%s" "$body" >"$CAPTURE_BODY"; fi',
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
  delete env.AGRO_ESCALATE_SLACK_WEBHOOK_URL;
  delete env.AGRO_SUPERVISOR_PANE;
  delete env.AGRO_HOST;
  delete env.SANDBOX_NAME;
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
    expect(withFlag).toMatch(/^🚨 \*Escalation\* \(alice@flag-host · /);

    const withAgroHost = runDry([], {
      AGRO_HOST: "env-host",
      SANDBOX_NAME: "sbx-host",
    });
    expect(withAgroHost).toMatch(/^🚨 \*Escalation\* \(alice@env-host · /);

    const withSandbox = runDry([], {
      SANDBOX_NAME: "sbx-host",
    });
    expect(withSandbox).toMatch(/^🚨 \*Escalation\* \(alice@sbx-host · /);
  });

  it("auto-detects Herdr workspace, tab, and agent labels alongside IDs and derives resume command", () => {
    const fixture = makeFixture();
    writeFileSync(
      join(fixture.bin, "herdr"),
      [
        "#!/usr/bin/env bash",
        'if [ "$1" = "pane" ] && [ "$2" = "current" ]; then',
        '  printf \'{"result":{"pane":{"workspace_id":"wE","tab_id":"wE:t1","pane_id":"wE:p1"}}}\\n\'',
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
    expect(text).toContain("*Where:* workspace antigravity (wE) · tab supervisor (wE:t1) · pane agy (wE:p1)");
    expect(text).toContain("*Resume:* `herdr agent attach wE:p1`");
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
    expect(text).toContain("*Where:* workspace wE · tab wE:t1 · pane wE:p1");
    expect(text).toContain("*Resume:* `herdr agent attach wE:p1`");
  });

  it("falls back to herdr tab focus when pane_id is empty and tab_id is present", () => {
    const fixture = makeFixture();
    writeFileSync(
      join(fixture.bin, "herdr"),
      [
        "#!/usr/bin/env bash",
        'if [ "$1" = "pane" ] && [ "$2" = "current" ]; then',
        '  printf \'{"result":{"pane":{"workspace_id":"ws-1","tab_id":"tab-2","label":"build"}}}\\n\'',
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
    expect(text).toContain("*Resume:* `herdr tab focus tab-2`");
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
    expect(text).toContain("*Response:* line one line t...");
  });

  it("uses explicit --resume verbatim over auto-detected Herdr agent attach", () => {
    const fixture = makeFixture();
    writeFileSync(
      join(fixture.bin, "herdr"),
      [
        "#!/usr/bin/env bash",
        'printf \'{"result":{"pane":{"workspace_id":"ws-1","tab_id":"tab-2","label":"build","pane_id":"pane-3"}}}\\n\'',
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
    expect(text).toContain("*Where:* workspace ws-1 · tab build (tab-2) · pane pane-3");
    expect(text).toContain("*Resume:* `agro shell brain-1`");
    expect(text).not.toContain("herdr agent attach pane-3");
  });
});
