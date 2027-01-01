import { ACCESS_VERBS, isHelpFlag, isOneOf } from "../command-table.js";
import {
  ACCESS_PORT,
  AccessHelperError,
  GIT_PORT,
  startAccessHelper,
  type AccessHelper,
  type AccessHelperOptions,
} from "../lib/access-channel.js";
import type { ConsoleIO } from "../lib/console-api.js";
import { PROCESS_IO } from "../lib/console-noun-args.js";

export interface AccessDeps {
  startHelper: (options: AccessHelperOptions) => Promise<AccessHelper>;
  signals: Pick<NodeJS.EventEmitter, "on" | "off">;
}

const EXIT_NOT_STARTED = 1;
const EXIT_INVALID = 2;
const STOP_SIGNALS = ["SIGTERM", "SIGINT"] as const;

const DEFAULT_DEPS: AccessDeps = { startHelper: startAccessHelper, signals: process };

function accessHelp(bin: string): string {
  return `Usage:
  ${bin} access listen

\`listen\` runs the access helper in the foreground until SIGTERM or SIGINT.
Console starts the helper on a node and connects to 127.0.0.1:${ACCESS_PORT}.
The helper sends the requests of git and gh through that connection:
  git  the HTTP proxy 127.0.0.1:${GIT_PORT}, only for http://github.com/
  gh   the socket \${AGRO_HOME:-~/.agro}/run/access.sock
The helper removes each access token from a request. Without a connection
from Console, git and gh get status 503.

Exit status:
  0  a signal stopped the helper
  ${EXIT_NOT_STARTED}  the helper did not start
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
  if (rest.length > 0) return fail(prefix, "the command takes no argument", EXIT_INVALID);
  try {
    await runHelper(deps, (line) => io.stdout(`${prefix}: ${line}\n`));
    return 0;
  } catch (error) {
    if (error instanceof AccessHelperError) return fail(prefix, error.message, EXIT_NOT_STARTED);
    throw error;
  }
}
