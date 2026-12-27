import { describe, expect, it } from "vitest";
import { callApi, CONSOLE_CONFIG_MISSING, type ConsoleConfig } from "../console-api.js";
import { openConsoleSession, type ConsoleSessionDeps } from "../console-session.js";

const TOKEN = "mfc_secret_token";
const CONFIG: ConsoleConfig = { url: "https://console.example", token: TOKEN, source: "env" };

function capture(): { out: string[]; err: string[]; io: { stdout: (s: string) => void; stderr: (s: string) => void } } {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, io: { stdout: (s) => out.push(s), stderr: (s) => err.push(s) } };
}

function deps(env: Record<string, string | undefined>, files: Record<string, string> = {}): ConsoleSessionDeps {
  return {
    env,
    homeDir: () => "/home/op",
    readFile: (path) => files[path],
    readCredentials: () => undefined,
  };
}

describe("openConsoleSession", () => {
  it("returns the config, the authority, and an IO that redacts the token", () => {
    const { out, err, io } = capture();
    const session = openConsoleSession(io, deps({ AGRO_CONSOLE_TOKEN: TOKEN, AGRO_CONSOLE_URL: "https://console.example/" }), true);
    if (!session.ok) throw new Error(session.error);
    expect(session.config).toEqual(CONFIG);
    expect(session.authority).toBe("operator");
    session.io.stdout(`token ${TOKEN} out\n`);
    session.io.stderr(`token ${TOKEN} err\n`);
    expect(out).toEqual(["token [redacted] out\n"]);
    expect(err).toEqual(["token [redacted] err\n"]);
    expect(session.redact(`a${TOKEN}b${TOKEN}`)).toBe("a[redacted]b[redacted]");
  });

  it("uses the brain token without --operator", () => {
    const { io } = capture();
    const session = openConsoleSession(
      io,
      deps({}, { "/home/op/.agro/brain-token": `${TOKEN}\n`, "/home/op/.agro/brain-console-url": "https://brain.example\n" }),
      false,
    );
    if (!session.ok) throw new Error(session.error);
    expect(session.authority).toBe("brain");
    expect(session.config).toEqual({ url: "https://brain.example", token: TOKEN, source: "file" });
  });

  it("returns the error when no credentials exist", () => {
    const { io } = capture();
    expect(openConsoleSession(io, deps({}), true)).toEqual({ ok: false, error: CONSOLE_CONFIG_MISSING });
  });
});

describe("callApi failure body", () => {
  it("keeps the parsed body of an HTTP failure", async () => {
    const body = { error: { code: "REVISION_CONFLICT", message: "stale", revision: 4 } };
    const fetch = (async () => new Response(JSON.stringify(body), { status: 409 })) as typeof globalThis.fetch;
    expect(await callApi({ fetch }, CONFIG, "GET", "/api/x")).toEqual({
      ok: false,
      status: 409,
      code: "REVISION_CONFLICT",
      message: "HTTP 409 REVISION_CONFLICT: stale",
      body,
    });
  });

  it("has no body on a network failure", async () => {
    const fetch = (async () => {
      throw new Error("offline");
    }) as typeof globalThis.fetch;
    const result = await callApi({ fetch }, CONFIG, "GET", "/api/x");
    expect(result).toEqual({ ok: false, message: "request failed: offline" });
    expect("body" in result).toBe(false);
  });
});
