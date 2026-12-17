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
