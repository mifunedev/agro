import { parseArgs } from "node:util";
import { ACCESS_VERBS, isHelpFlag, isOneOf, type ParseResult } from "../command-table.js";
import {
  ACCESS_PORT,
  AccessHelperError,
  GIT_PORT,
  startAccessHelper,
  type AccessHelper,
  type AccessHelperOptions,
} from "../lib/access-channel.js";
import {
  AccessSetupError,
  isGithubAccount,
  proxyExceptions,
  readAccessStatus,
  removeAccess,
  REVOKE_ADVICE,
  setUpAccess,
  type AccessStatus,
} from "../lib/access-setup.js";
import type { ConsoleIO } from "../lib/console-api.js";
import { PROCESS_IO } from "../lib/console-noun-args.js";

export interface AccessDeps {
  startHelper: (options: AccessHelperOptions) => Promise<AccessHelper>;
  signals: Pick<NodeJS.EventEmitter, "on" | "off">;
  env: NodeJS.ProcessEnv;
}

type SetupArgs = { remove: true } | { remove: false; account: string; clearLogins: boolean };

const EXIT_FAILED = 1;
const EXIT_INVALID = 2;
const STOP_SIGNALS = ["SIGTERM", "SIGINT"] as const;

const DEFAULT_DEPS: AccessDeps = { startHelper: startAccessHelper, signals: process, env: process.env };

function accessHelp(bin: string): string {
  return `Usage:
  ${bin} access setup --account <account> [--clear-logins]
  ${bin} access setup --remove
  ${bin} access status [--json]
  ${bin} access listen

\`setup\` connects git and gh on this node to the access helper. The node needs
no GitHub token. <account> is the GitHub user or organization that owns the
repositories. If a GitHub login exists, the command changes nothing and prints
where the login is.
  --clear-logins  remove the github.com logins of gh and git, then continue
  --remove        remove the settings that \`setup\` wrote

\`status\` shows if the helper runs, if Console is connected, and if git and gh
are set up. --json prints one object.

\`listen\` runs the access helper in the foreground until SIGTERM or SIGINT.
Console starts the helper on a node and connects to 127.0.0.1:${ACCESS_PORT}.
The helper sends the requests of git and gh through that connection:
  git  the HTTP proxy 127.0.0.1:${GIT_PORT}, only for http://github.com/
  gh   the socket \${AGRO_HOME:-~/.agro}/run/access.sock
The helper removes each access token from a request. Without a connection
from Console, git and gh get status 503.

Exit status:
  0  success; for \`status\`, all four parts are ready
  ${EXIT_FAILED}  the command failed or refused, or a part is not ready
  ${EXIT_INVALID}  the input is invalid
`;
}

async function runHelper({ startHelper, signals }: AccessDeps, log: (line: string) => void): Promise<void> {
  let stop = (): void => {};
  const stopped = new Promise<void>((resolve) => {
    stop = resolve;
  });
  for (const signal of STOP_SIGNALS) signals.on(signal, stop);
  try {
    const helper = await startHelper({ log });
    await stopped;
    await helper.close();
  } finally {
    for (const signal of STOP_SIGNALS) signals.off(signal, stop);
  }
}

function parseSetupArgs(args: string[]): ParseResult<SetupArgs> {
  const usage = { ok: false, error: "expected --account <account> [--clear-logins], or --remove" } as const;
  try {
    const { values } = parseArgs({
      args,
      options: { account: { type: "string" }, "clear-logins": { type: "boolean" }, remove: { type: "boolean" } },
    });
    const { account, remove, "clear-logins": clearLogins = false } = values;
    if (remove) return account === undefined && !clearLogins ? { ok: true, args: { remove } } : usage;
    if (account === undefined) return usage;
    if (!isGithubAccount(account)) return { ok: false, error: "--account needs the name of a GitHub account" };
    return { ok: true, args: { remove: false, account, clearLogins } };
  } catch {
    return usage;
  }
}

function runSetup(args: SetupArgs, env: NodeJS.ProcessEnv): string[] {
  if (args.remove) {
    return [removeAccess(env) ? "removed the settings of git and gh" : "nothing to remove"];
  }
  const { changed, clearedLogin, disabledHelpers } = setUpAccess(env, args.account, args.clearLogins);
  return [
    ...(clearedLogin ? [`removed the GitHub login. ${REVOKE_ADVICE}`] : []),
    ...disabledHelpers.map((helper) => `kept ${helper} for other hosts; git does not use it for github.com`),
    `git and gh ${changed ? "now" : "already"} use Console for the account ${args.account}`,
  ];
}

function statusText(status: AccessStatus, exceptions: string[], bin: string): string {
  const { helper, connector, git, gh, account } = status;
  const setup = `not set up; run \`${bin} access setup --account ${account ?? "<account>"}\``;
  const gitProblem =
    exceptions.length > 0 ? `not set up; remove the entry for github.com from ${exceptions.join(" and ")}` : setup;
  const rows = [
    ["helper", helper ? "running" : `not running; connect this computer in Console, or run \`${bin} access listen\``],
    ["connector", connector ? "live" : `not live; connect this computer in Console, then run \`${bin} access status\``],
    ["git", git ? "set up" : gitProblem],
    ["gh", gh ? "set up" : setup],
    ["account", account ?? "-"],
  ];
  return rows.map(([name, text]) => `${name.padEnd(11)}${text}\n`).join("");
}

export async function runAccess(
  args: string[],
  io: ConsoleIO = PROCESS_IO,
  overrides: Partial<AccessDeps> = {},
  bin = "agro",
): Promise<number> {
  const deps: AccessDeps = { ...DEFAULT_DEPS, ...overrides };
  const [verb, ...rest] = args;
  const fail = (prefix: string, error: string, code: number): number => {
    io.stderr(`${prefix}: ${error}\n`);
    return code;
  };
  if (isHelpFlag(verb)) {
    io.stdout(accessHelp(bin));
    return 0;
  }
  if (!isOneOf(ACCESS_VERBS, verb)) {
    const problem = verb === undefined ? "a subcommand is required" : "unknown subcommand";
    return fail(`${bin} access`, `${problem}; expected ${ACCESS_VERBS.join(", ")}`, EXIT_INVALID);
  }
  if (rest.some((token) => token === "--help" || token === "-h")) {
    io.stdout(accessHelp(bin));
    return 0;
  }

  const prefix = `${bin} access ${verb}`;
  const print = (line: string): void => io.stdout(`${prefix}: ${line}\n`);
  try {
    if (verb === "setup") {
      const parsed = parseSetupArgs(rest);
      if (!parsed.ok) return fail(prefix, parsed.error, EXIT_INVALID);
      for (const line of runSetup(parsed.args, deps.env)) print(line);
      return 0;
    }
    if (verb === "status") {
      const json = rest[0] === "--json";
      if (rest.length > (json ? 1 : 0)) return fail(prefix, "the command takes only --json", EXIT_INVALID);
      const status = await readAccessStatus(deps.env);
      io.stdout(json ? `${JSON.stringify(status)}\n` : statusText(status, proxyExceptions(deps.env), bin));
      return status.helper && status.connector && status.git && status.gh ? 0 : EXIT_FAILED;
    }
    if (rest.length > 0) return fail(prefix, "the command takes no argument", EXIT_INVALID);
    await runHelper(deps, print);
    return 0;
  } catch (error) {
    if (error instanceof AccessHelperError || error instanceof AccessSetupError) {
      return fail(prefix, error.message, EXIT_FAILED);
    }
    throw error;
  }
}
