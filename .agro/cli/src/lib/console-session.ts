import { readFileSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import {
  resolveHandsConsoleConfig,
  type ConsoleAuthority,
  type ConsoleConfig,
  type ConsoleIO,
} from "./console-api.js";
import { readConsoleCredentials, type ConsoleCredentials } from "./console-auth.js";
import { nodeHomeOf, readPasswd, type PasswdReader } from "./node-user.js";

export interface ConsoleSessionDeps {
  env: Record<string, string | undefined>;
  homeDir: () => string;
  readFile: (path: string) => string | undefined;
  readCredentials: () => ConsoleCredentials | undefined;
}

export type ConsoleSession =
  | { ok: false; error: string }
  | {
      ok: true;
      io: ConsoleIO;
      redact: (s: string) => string;
      config: ConsoleConfig;
      authority: ConsoleAuthority;
    };

export function brainHome(
  read: PasswdReader = readPasswd,
  home: () => string = homedir,
  uid: () => number = () => userInfo().uid,
  env: NodeJS.ProcessEnv = process.env,
): string {
  return nodeHomeOf(uid(), home(), read, env);
}

export function consoleSessionDeps(): ConsoleSessionDeps {
  return {
    env: process.env,
    homeDir: () => brainHome(),
    readFile: (path) => {
      try {
        return readFileSync(path, "utf8");
      } catch {
        return undefined;
      }
    },
    readCredentials: () => readConsoleCredentials(),
  };
}

function redactor(token: string): (s: string) => string {
  return (s) => s.split(token).join("[redacted]");
}

export function openConsoleSession(io: ConsoleIO, deps: ConsoleSessionDeps, operator: boolean): ConsoleSession {
  const resolved = resolveHandsConsoleConfig(deps.env, deps.homeDir, deps.readFile, deps.readCredentials, operator);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  const redact = redactor(resolved.config.token);
  return {
    ok: true,
    io: { stdout: (s) => io.stdout(redact(s)), stderr: (s) => io.stderr(redact(s)) },
    redact,
    config: resolved.config,
    authority: resolved.authority,
  };
}
