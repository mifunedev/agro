import { spawn } from "node:child_process";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  checkAppToken,
  checkBotToken,
  loadRequiredBotScopes,
  redactTokens,
  runPreflight,
} from "../slack-preflight.mjs";

const ROOT = join(import.meta.dirname, "../../..");
const PREFLIGHT_SCRIPT = join(ROOT, ".agro/scripts/slack-preflight.mjs");
const MANIFEST_PATH = join(ROOT, ".pi/install/slack-manifest.yaml");

const REQUIRED_SCOPES = [
  "app_mentions:read",
  "channels:history",
  "channels:read",
  "chat:write",
  "commands",
  "files:read",
  "files:write",
  "groups:history",
  "groups:read",
  "im:history",
  "im:read",
  "im:write",
  "reactions:read",
  "users:read",
];

type StubHandler = (req: IncomingMessage, res: ServerResponse) => void;

const activeServers: Server[] = [];

afterEach(async () => {
  await Promise.all(
    activeServers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
        }),
    ),
  );
});

async function startStubServer(handler: StubHandler): Promise<{ url: string; server: Server }> {
  const server = createServer(handler);
  activeServers.push(server);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Expected TCP address from stub server");
  }
  return { url: `http://127.0.0.1:${address.port}`, server };
}

function writeJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(body));
}

function runCli(env: NodeJS.ProcessEnv): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [PREFLIGHT_SCRIPT], {
      env: {
        PATH: process.env.PATH,
        ...env,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

describe("slack-preflight: manifest scope loading and token redaction", () => {
  it("loads all required bot scopes from .pi/install/slack-manifest.yaml", () => {
    expect(loadRequiredBotScopes(MANIFEST_PATH)).toEqual(REQUIRED_SCOPES);
  });

  it("redacts explicit token values and any xapp- or xoxb- substrings", () => {
    const raw =
      "failed for xapp-1-A0123-456-secret and xoxb-999-888-secret and custom-secret-val";
    const redacted = redactTokens(raw, ["custom-secret-val"]);
    expect(redacted).not.toContain("xapp-");
    expect(redacted).not.toContain("xoxb-");
    expect(redacted).not.toContain("custom-secret-val");
  });
});

describe("slack-preflight: bounded Slack probes", () => {
  it("exits 0 when auth.test has all manifest bot scopes and apps.connections.open succeeds", async () => {
    const requests: Array<{ url: string; auth: string | undefined; method: string | undefined }> =
      [];
    const { url } = await startStubServer((req, res) => {
      requests.push({ url: req.url ?? "", auth: req.headers.authorization, method: req.method });
      if (req.url === "/auth.test") {
        writeJson(
          res,
          200,
          { ok: true, team: "agro-test", user: "agro" },
          { "x-oauth-scopes": REQUIRED_SCOPES.join(",") },
        );
        return;
      }
      if (req.url === "/apps.connections.open") {
        writeJson(res, 200, { ok: true, url: "wss://wss-primary.slack.com/link/?ticket=abc" });
        return;
      }
      writeJson(res, 404, { ok: false, error: "not_found" });
    });

    const result = await runCli({
      PI_SLACK_BOT_TOKEN: "xoxb-valid-bot-token",
      PI_SLACK_APP_TOKEN: "xapp-1-valid-app-token",
      SLACK_API_BASE_URL: url,
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout + result.stderr).not.toContain("xapp-");
    expect(result.stdout + result.stderr).not.toContain("xoxb-");
    expect(requests).toEqual(
      expect.arrayContaining([
        { url: "/auth.test", auth: "Bearer xoxb-valid-bot-token", method: "POST" },
        { url: "/apps.connections.open", auth: "Bearer xapp-1-valid-app-token", method: "POST" },
      ]),
    );
  });

  it.each(["invalid_auth", "token_revoked", "account_inactive"])(
    "classifies auth.test %s as rejected credentials with check name and remedy",
    async (errorCode) => {
      const { url } = await startStubServer((req, res) => {
        if (req.url === "/auth.test") {
          writeJson(res, 200, { ok: false, error: errorCode });
          return;
        }
        writeJson(res, 200, { ok: true, url: "wss://example.invalid" });
      });

      const check = await checkBotToken("xoxb-bad-token", { apiBaseUrl: url });
      expect(check.ok).toBe(false);
      expect(check.check).toBe("auth.test");
      expect(check.errorClass).toBe("rejected_credentials");
      expect(check.errorCode).toBe(errorCode);

      const cli = await runCli({
        PI_SLACK_BOT_TOKEN: "xoxb-bad-token",
        PI_SLACK_APP_TOKEN: "xapp-1-valid-token",
        SLACK_API_BASE_URL: url,
      });
      expect(cli.status).not.toBe(0);
      expect(cli.stderr).toContain("auth.test");
      expect(cli.stderr).toContain("rejected credentials");
      expect(cli.stderr).toContain("PI_SLACK_BOT_TOKEN");
      expect(cli.stdout + cli.stderr).not.toContain("xapp-");
      expect(cli.stdout + cli.stderr).not.toContain("xoxb-");
    },
  );

  it("detects missing bot scopes from x-oauth-scopes compared against slack-manifest.yaml", async () => {
    const partialScopes = REQUIRED_SCOPES.filter(
      (scope) => scope !== "im:history" && scope !== "reactions:read",
    );
    const { url } = await startStubServer((req, res) => {
      if (req.url === "/auth.test") {
        writeJson(
          res,
          200,
          { ok: true, team: "agro-test" },
          { "x-oauth-scopes": partialScopes.join(",") },
        );
        return;
      }
      writeJson(res, 200, { ok: true, url: "wss://example.invalid" });
    });

    const cli = await runCli({
      PI_SLACK_BOT_TOKEN: "xoxb-missing-scopes",
      PI_SLACK_APP_TOKEN: "xapp-1-valid-token",
      SLACK_API_BASE_URL: url,
    });
    expect(cli.status).not.toBe(0);
    expect(cli.stderr).toContain("auth.test");
    expect(cli.stderr).toContain("im:history");
    expect(cli.stderr).toContain("reactions:read");
    expect(cli.stderr).toContain("slack-manifest.yaml");
    expect(cli.stdout + cli.stderr).not.toContain("xapp-");
    expect(cli.stdout + cli.stderr).not.toContain("xoxb-");
  });

  it.each(["invalid_auth", "not_authed"])(
    "classifies apps.connections.open %s as rejected credentials with check name and remedy",
    async (errorCode) => {
      const { url } = await startStubServer((req, res) => {
        if (req.url === "/auth.test") {
          writeJson(
            res,
            200,
            { ok: true },
            { "x-oauth-scopes": REQUIRED_SCOPES.join(",") },
          );
          return;
        }
        writeJson(res, 200, { ok: false, error: errorCode });
      });

      const check = await checkAppToken("xapp-1-bad-token", { apiBaseUrl: url });
      expect(check.ok).toBe(false);
      expect(check.check).toBe("apps.connections.open");
      expect(check.errorClass).toBe("rejected_credentials");
      expect(check.errorCode).toBe(errorCode);

      const cli = await runCli({
        PI_SLACK_BOT_TOKEN: "xoxb-valid-token",
        PI_SLACK_APP_TOKEN: "xapp-1-bad-token",
        SLACK_API_BASE_URL: url,
      });
      expect(cli.status).not.toBe(0);
      expect(cli.stderr).toContain("apps.connections.open");
      expect(cli.stderr).toContain("rejected credentials");
      expect(cli.stderr).toContain("PI_SLACK_APP_TOKEN");
      expect(cli.stdout + cli.stderr).not.toContain("xapp-");
      expect(cli.stdout + cli.stderr).not.toContain("xoxb-");
    },
  );

  it.each([
    { label: "socket_mode_not_enabled", body: { ok: false, error: "socket_mode_not_enabled" } },
    {
      label: "missing connections:write",
      body: { ok: false, error: "missing_scope", needed: "connections:write" },
    },
  ])("classifies apps.connections.open $label as unavailable Socket Mode", async ({ body }) => {
    const { url } = await startStubServer((req, res) => {
      if (req.url === "/auth.test") {
        writeJson(
          res,
          200,
          { ok: true },
          { "x-oauth-scopes": REQUIRED_SCOPES.join(",") },
        );
        return;
      }
      writeJson(res, 200, body);
    });

    const check = await checkAppToken("xapp-1-no-socket", { apiBaseUrl: url });
    expect(check.ok).toBe(false);
    expect(check.check).toBe("apps.connections.open");
    expect(check.errorClass).toBe("socket_mode_unavailable");

    const cli = await runCli({
      PI_SLACK_BOT_TOKEN: "xoxb-valid-token",
      PI_SLACK_APP_TOKEN: "xapp-1-no-socket",
      SLACK_API_BASE_URL: url,
    });
    expect(cli.status).not.toBe(0);
    expect(cli.stderr).toContain("apps.connections.open");
    expect(cli.stderr).toContain("Socket Mode");
    expect(cli.stderr).toContain("connections:write");
    expect(cli.stdout + cli.stderr).not.toContain("xapp-");
    expect(cli.stdout + cli.stderr).not.toContain("xoxb-");
  });

  it("classifies request timeouts as network errors using the bounded timeout", async () => {
    const { url } = await startStubServer((_req, _res) => {
      setTimeout(() => {
        _res.end();
      }, 5000).unref();
    });

    const cli = await runCli({
      PI_SLACK_BOT_TOKEN: "xoxb-timeout-token",
      PI_SLACK_APP_TOKEN: "xapp-1-timeout-token",
      SLACK_API_BASE_URL: url,
      SLACK_PREFLIGHT_TIMEOUT_MS: "150",
    });

    expect(cli.status).not.toBe(0);
    expect(cli.stderr).toContain("network error");
    expect(cli.stderr).toContain("auth.test");
    expect(cli.stdout + cli.stderr).not.toContain("xapp-");
    expect(cli.stdout + cli.stderr).not.toContain("xoxb-");
  });

  it("classifies transport/connection-refused failures as network errors", async () => {
    const { url, server } = await startStubServer((_req, res) => res.end());
    await new Promise<void>((resolve) => server.close(() => resolve()));

    const cli = await runCli({
      PI_SLACK_BOT_TOKEN: "xoxb-refused-token",
      PI_SLACK_APP_TOKEN: "xapp-1-refused-token",
      SLACK_API_BASE_URL: url,
    });

    expect(cli.status).not.toBe(0);
    expect(cli.stderr).toContain("network error");
    expect(cli.stdout + cli.stderr).not.toContain("xapp-");
    expect(cli.stdout + cli.stderr).not.toContain("xoxb-");
  });

  it("prints unexpected Slack API error codes with a generic diagnostic remedy", async () => {
    const { url } = await startStubServer((req, res) => {
      if (req.url === "/auth.test") {
        writeJson(res, 200, { ok: false, error: "ratelimited" });
        return;
      }
      writeJson(res, 200, { ok: false, error: "internal_error" });
    });

    const result = await runPreflight({
      botToken: "xoxb-rate-token",
      appToken: "xapp-1-internal-token",
      apiBaseUrl: url,
    });
    expect(result.ok).toBe(false);
    expect(result.formatted).toContain("auth.test");
    expect(result.formatted).toContain("ratelimited");
    expect(result.formatted).toContain("apps.connections.open");
    expect(result.formatted).toContain("internal_error");
    expect(result.formatted).not.toContain("xapp-");
    expect(result.formatted).not.toContain("xoxb-");
  });

  it("redacts tokens completely even when Slack echoes them inside an error payload", async () => {
    const botToken = "xoxb-111111-222222-secretbot";
    const appToken = "xapp-1-A11111-222222-secretapp";
    const { url } = await startStubServer((req, res) => {
      if (req.url === "/auth.test") {
        writeJson(res, 200, { ok: false, error: `unexpected_${botToken}_leak` });
        return;
      }
      writeJson(res, 200, { ok: false, error: `unexpected_${appToken}_leak` });
    });

    const cli = await runCli({
      PI_SLACK_BOT_TOKEN: botToken,
      PI_SLACK_APP_TOKEN: appToken,
      SLACK_API_BASE_URL: url,
    });

    expect(cli.status).not.toBe(0);
    expect(cli.stdout + cli.stderr).not.toContain("xapp-");
    expect(cli.stdout + cli.stderr).not.toContain("xoxb-");
    expect(cli.stdout + cli.stderr).not.toContain("secretbot");
    expect(cli.stdout + cli.stderr).not.toContain("secretapp");
    expect(cli.stderr).toContain("[REDACTED]");
  });
});
