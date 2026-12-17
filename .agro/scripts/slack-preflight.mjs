#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_API_BASE_URL = "https://slack.com/api";
export const DEFAULT_TIMEOUT_MS = 10000;

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_MANIFEST_PATH = resolve(SCRIPT_DIR, "../../.pi/install/slack-manifest.yaml");

const BOT_REJECTED_ERRORS = new Set(["invalid_auth", "token_revoked", "account_inactive"]);
const APP_REJECTED_ERRORS = new Set(["invalid_auth", "not_authed"]);

export function redactTokens(text, tokens = []) {
  let output = String(text ?? "");
  const uniqueTokens = [...new Set(tokens.filter((value) => typeof value === "string" && value.length > 0))]
    .sort((a, b) => b.length - a.length);
  for (const token of uniqueTokens) {
    output = output.split(token).join("[REDACTED]");
  }
  output = output.replace(/x(?:app|oxb)-[A-Za-z0-9._-]*/gi, "[REDACTED]");
  return output;
}

export function loadRequiredBotScopes(manifestPath = process.env.SLACK_MANIFEST_PATH || DEFAULT_MANIFEST_PATH) {
  const raw = readFileSync(manifestPath, "utf8");
  const lines = raw.split(/\r?\n/);
  let inOauthConfig = false;
  let oauthIndent = -1;
  let inScopes = false;
  let scopesIndent = -1;
  let inBot = false;
  let botIndent = -1;
  const scopes = [];

  for (const line of lines) {
    if (/^\s*(?:#.*)?$/.test(line)) continue;
    const indent = line.search(/\S/);
    const trimmed = line.trim();

    if (inBot) {
      if (indent <= botIndent) {
        break;
      }
      const match = trimmed.match(/^-\s+(['"]?)([^'"#\s]+)\1/);
      if (match) {
        scopes.push(match[2]);
      }
      continue;
    }

    if (inScopes) {
      if (indent <= scopesIndent) {
        inScopes = false;
      } else if (trimmed === "bot:") {
        inBot = true;
        botIndent = indent;
        continue;
      }
    }

    if (inOauthConfig) {
      if (indent <= oauthIndent) {
        inOauthConfig = false;
      } else if (trimmed === "scopes:") {
        inScopes = true;
        scopesIndent = indent;
        continue;
      }
    }

    if (!inOauthConfig && indent === 0 && trimmed === "oauth_config:") {
      inOauthConfig = true;
      oauthIndent = indent;
    }
  }

  if (scopes.length === 0) {
    throw new Error(`No bot scopes found in ${manifestPath}`);
  }
  return scopes;
}

function resolveTimeoutMs(timeoutMs) {
  const raw = timeoutMs ?? process.env.SLACK_PREFLIGHT_TIMEOUT_MS;
  if (raw === undefined || raw === "") return DEFAULT_TIMEOUT_MS;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_TIMEOUT_MS;
}

function resolveApiBaseUrl(apiBaseUrl) {
  const raw = apiBaseUrl ?? process.env.SLACK_API_BASE_URL ?? DEFAULT_API_BASE_URL;
  return String(raw).replace(/\/+$/, "");
}

async function postSlackApi(endpoint, token, { apiBaseUrl, timeoutMs, fetchImpl = fetch }) {
  const url = `${resolveApiBaseUrl(apiBaseUrl)}/${endpoint.replace(/^\/+/, "")}`;
  const effectiveTimeoutMs = resolveTimeoutMs(timeoutMs);
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`timed out after ${effectiveTimeoutMs}ms`));
  }, effectiveTimeoutMs);

  try {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      signal: controller.signal,
    });
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    return {
      networkError: false,
      httpStatus: response.status,
      headers: response.headers,
      data,
    };
  } catch (error) {
    return {
      networkError: true,
      error,
    };
  } finally {
    clearTimeout(timer);
  }
}

function networkFailure(check, error) {
  const detail = error instanceof Error ? error.message : String(error ?? "transport failure");
  return {
    ok: false,
    check,
    errorClass: "network_error",
    errorCode: "network_error",
    detail,
    remedy: "Check outbound network, DNS, proxy, and TLS connectivity to slack.com, then retry.",
  };
}

export async function checkBotToken(botToken, options = {}) {
  const check = "auth.test";
  if (!botToken) {
    return {
      ok: false,
      check,
      errorClass: "rejected_credentials",
      errorCode: "missing_token",
      detail: "PI_SLACK_BOT_TOKEN is empty",
      remedy:
        "Copy the Bot User OAuth Token from Slack (OAuth & Permissions -> Bot User OAuth Token) and save it with: agro secret set PI_SLACK_BOT_TOKEN",
    };
  }

  const response = await postSlackApi(check, botToken, options);
  if (response.networkError) {
    return networkFailure(check, response.error);
  }

  const { data, httpStatus, headers } = response;
  if (!data || typeof data !== "object") {
    return {
      ok: false,
      check,
      errorClass: "unexpected_error",
      errorCode: `http_${httpStatus}`,
      detail: `unexpected non-JSON response (HTTP ${httpStatus})`,
      remedy: "Verify Slack API availability and your app credentials, then retry.",
    };
  }

  if (data.ok !== true) {
    const errorCode = String(data.error || `http_${httpStatus}`);
    if (BOT_REJECTED_ERRORS.has(errorCode)) {
      return {
        ok: false,
        check,
        errorClass: "rejected_credentials",
        errorCode,
        detail: errorCode,
        remedy:
          "Copy a valid Bot User OAuth Token from Slack (OAuth & Permissions -> Bot User OAuth Token) and save it with: agro secret set PI_SLACK_BOT_TOKEN",
      };
    }
    if (errorCode === "missing_scope" || errorCode === "not_allowed_token_type") {
      return {
        ok: false,
        check,
        errorClass: "missing_scopes",
        errorCode,
        detail: errorCode,
        remedy:
          "Ensure PI_SLACK_BOT_TOKEN is a Bot User OAuth Token with all bot scopes in .pi/install/slack-manifest.yaml, reinstall the app to your workspace, and save it with: agro secret set PI_SLACK_BOT_TOKEN",
      };
    }
    return {
      ok: false,
      check,
      errorClass: "unexpected_error",
      errorCode,
      detail: errorCode,
      remedy: "Check Slack API status and your Slack app configuration for this error code, then retry.",
    };
  }

  const scopesHeader = headers.get("x-oauth-scopes");
  if (scopesHeader !== null) {
    const grantedScopes = new Set(
      scopesHeader
        .split(",")
        .map((scope) => scope.trim())
        .filter(Boolean),
    );
    const requiredScopes = options.requiredScopes ?? loadRequiredBotScopes(options.manifestPath);
    const missingScopes = requiredScopes.filter((scope) => !grantedScopes.has(scope));
    if (missingScopes.length > 0) {
      return {
        ok: false,
        check,
        errorClass: "missing_scopes",
        errorCode: "missing_scope",
        missingScopes,
        detail: `missing bot scopes: ${missingScopes.join(", ")}`,
        remedy:
          `Add the missing bot scopes (${missingScopes.join(", ")}) listed in .pi/install/slack-manifest.yaml under OAuth & Permissions -> Bot Token Scopes, reinstall the app to your workspace, and update PI_SLACK_BOT_TOKEN.`,
      };
    }
  }

  return {
    ok: true,
    check,
    team: data.team,
    user: data.user,
  };
}

export async function checkAppToken(appToken, options = {}) {
  const check = "apps.connections.open";
  if (!appToken) {
    return {
      ok: false,
      check,
      errorClass: "rejected_credentials",
      errorCode: "missing_token",
      detail: "PI_SLACK_APP_TOKEN is empty",
      remedy:
        "Generate an App-Level Token with the connections:write scope in Slack (Basic Information -> App-Level Tokens) and save it with: agro secret set PI_SLACK_APP_TOKEN",
    };
  }

  const response = await postSlackApi(check, appToken, options);
  if (response.networkError) {
    return networkFailure(check, response.error);
  }

  const { data, httpStatus, headers } = response;
  if (!data || typeof data !== "object") {
    return {
      ok: false,
      check,
      errorClass: "unexpected_error",
      errorCode: `http_${httpStatus}`,
      detail: `unexpected non-JSON response (HTTP ${httpStatus})`,
      remedy: "Verify Slack API availability and your app credentials, then retry.",
    };
  }

  if (data.ok !== true) {
    const errorCode = String(data.error || `http_${httpStatus}`);
    if (APP_REJECTED_ERRORS.has(errorCode)) {
      return {
        ok: false,
        check,
        errorClass: "rejected_credentials",
        errorCode,
        detail: errorCode,
        remedy:
          "Generate a valid App-Level Token with the connections:write scope in Slack (Basic Information -> App-Level Tokens) and save it with: agro secret set PI_SLACK_APP_TOKEN",
      };
    }
    if (
      errorCode === "socket_mode_not_enabled" ||
      errorCode === "missing_scope" ||
      data.needed === "connections:write"
    ) {
      return {
        ok: false,
        check,
        errorClass: "socket_mode_unavailable",
        errorCode,
        detail: errorCode,
        remedy:
          "Enable Socket Mode in Slack app settings (Settings -> Socket Mode) and ensure PI_SLACK_APP_TOKEN includes the connections:write scope (Basic Information -> App-Level Tokens).",
      };
    }
    return {
      ok: false,
      check,
      errorClass: "unexpected_error",
      errorCode,
      detail: errorCode,
      remedy: "Check Slack API status and your Slack app configuration for this error code, then retry.",
    };
  }

  const scopesHeader = headers.get("x-oauth-scopes");
  if (scopesHeader !== null) {
    const grantedScopes = new Set(
      scopesHeader
        .split(",")
        .map((scope) => scope.trim())
        .filter(Boolean),
    );
    if (!grantedScopes.has("connections:write")) {
      return {
        ok: false,
        check,
        errorClass: "socket_mode_unavailable",
        errorCode: "missing_scope",
        detail: "missing connections:write scope",
        remedy:
          "Enable Socket Mode in Slack app settings (Settings -> Socket Mode) and ensure PI_SLACK_APP_TOKEN includes the connections:write scope (Basic Information -> App-Level Tokens).",
      };
    }
  }

  return {
    ok: true,
    check,
  };
}

function labelForErrorClass(errorClass) {
  switch (errorClass) {
    case "rejected_credentials":
      return "rejected credentials";
    case "missing_scopes":
      return "missing scopes or permissions";
    case "socket_mode_unavailable":
      return "unavailable Socket Mode";
    case "network_error":
      return "network error";
    default:
      return "unexpected Slack API error";
  }
}

export function formatFailure(failure, tokens = []) {
  const lines = [
    `[gateway] Slack preflight failed (${failure.check}): ${labelForErrorClass(failure.errorClass)} [${failure.errorCode}]`,
  ];
  if (failure.detail && failure.detail !== failure.errorCode) {
    lines.push(`[gateway] detail: ${failure.detail}`);
  }
  lines.push(`[gateway] remedy: ${failure.remedy}`);
  return redactTokens(`${lines.join("\n")}\n`, tokens);
}

export async function runPreflight(options = {}) {
  const botToken = options.botToken ?? process.env.PI_SLACK_BOT_TOKEN ?? "";
  const appToken = options.appToken ?? process.env.PI_SLACK_APP_TOKEN ?? "";
  const tokens = [botToken, appToken].filter(Boolean);

  const [botResult, appResult] = await Promise.all([
    checkBotToken(botToken, options),
    checkAppToken(appToken, options),
  ]);

  const failures = [botResult, appResult].filter((result) => !result.ok);
  if (failures.length === 0) {
    return { ok: true, failures: [], formatted: "" };
  }

  const formatted = redactTokens(
    failures.map((failure) => formatFailure(failure, tokens)).join(""),
    tokens,
  );
  return { ok: false, failures, formatted };
}

const isDirectRun =
  Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const result = await runPreflight();
  if (!result.ok) {
    process.stderr.write(result.formatted);
    process.exit(1);
  }
  process.exit(0);
}
