import { ACCESS_VERBS, isHelpFlag, isOneOf } from "../command-table.js";
import {
  ACCESS_PORT,
  AccessHelperError,
  localAccessChannel,
  startAccessHelper,
  type AccessHelper,
  type AccessHelperOptions,
} from "../lib/access-channel.js";
import {
  issueReadRequest,
  MAX_ISSUE_NUMBER,
  NoAccessChannelError,
  parseIssueNumber,
  parseIssueReadAnswer,
  type AccessChannel,
  type AccessIssue,
} from "../lib/access-schema.js";
import type { ConsoleIO } from "../lib/console-api.js";
import { PROCESS_IO } from "../lib/console-noun-args.js";

export interface AccessDeps {
  channel: AccessChannel;
  startHelper: (options: AccessHelperOptions) => Promise<AccessHelper>;
  signals: Pick<NodeJS.EventEmitter, "on" | "off">;
}

const EXIT_NOT_STARTED = 1;
const EXIT_INVALID = 2;
const EXIT_DENIED = 3;
const EXIT_UNAVAILABLE = 4;
const STOP_SIGNALS = ["SIGTERM", "SIGINT"] as const;

const DEFAULT_DEPS: AccessDeps = {
  channel: localAccessChannel(),
  startHelper: startAccessHelper,
  signals: process,
};

function accessHelp(bin: string): string {
  return `Usage:
  ${bin} access issue <number> [--json]
  ${bin} access listen

\`issue\` reads the number, the state, and the title of one issue. <number> is
an integer from 1 to ${MAX_ISSUE_NUMBER}. The access service selects the
repository. The command takes no repository, URL, or access token.
\`--json\` prints one JSON object with number, title, and state.

\`listen\` runs the access helper in the foreground until SIGTERM or SIGINT.
Console starts the helper on a node and connects to 127.0.0.1:${ACCESS_PORT}.
\`issue\` reaches the helper through \${AGRO_HOME:-~/.agro}/run/access.sock.

Exit status of \`issue\`:
  0  the issue is on stdout
  ${EXIT_INVALID}  the input is invalid, and no request was sent
  ${EXIT_DENIED}  the access service denied the read
  ${EXIT_UNAVAILABLE}  the node has no access channel, the access service is unavailable,
     or its answer is invalid

Exit status of \`listen\`:
  0  a signal stopped the helper
  ${EXIT_NOT_STARTED}  the helper did not start
  ${EXIT_INVALID}  the input is invalid
`;
}

type Parsed = { ok: true; number: number; json: boolean } | { ok: false; error: string };

function parseIssueArgs(tokens: string[]): Parsed {
  const flags = tokens.filter((token) => token.startsWith("-"));
  const operands = tokens.filter((token) => !token.startsWith("-"));
  if (flags.some((flag) => flag !== "--json")) return { ok: false, error: "unknown flag; only --json is valid" };
  if (flags.length > 1) return { ok: false, error: "--json given twice" };
  if (operands.length === 0) return { ok: false, error: "<number> is required" };
  if (operands.length > 1) return { ok: false, error: "unexpected argument; give one issue number" };
  const number = parseIssueNumber(operands[0]);
  if (number === undefined) {
    return { ok: false, error: `<number> must be an integer from 1 to ${MAX_ISSUE_NUMBER}` };
  }
  return { ok: true, number, json: flags.length === 1 };
}

function escapeControls(text: string): string {
  return text.replace(
    /[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/gu,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

function render({ number, title, state }: AccessIssue, json: boolean): string {
  return escapeControls(json ? JSON.stringify({ number, title, state }) : `${number} ${state} ${title}`);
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
  if (verb === "listen") {
    if (rest.length > 0) return fail(prefix, "the command takes no argument", EXIT_INVALID);
    try {
      await runHelper(deps, (line) => io.stdout(`${prefix}: ${line}\n`));
      return 0;
    } catch (error) {
      if (error instanceof AccessHelperError) return fail(prefix, error.message, EXIT_NOT_STARTED);
      throw error;
    }
  }

  const parsed = parseIssueArgs(rest);
  if (!parsed.ok) return fail(prefix, parsed.error, EXIT_INVALID);

  const request = issueReadRequest(parsed.number);
  let answer: unknown;
  try {
    answer = await deps.channel(request);
  } catch (error) {
    const problem = error instanceof NoAccessChannelError ? "this node has no access channel" : "the access service is unavailable";
    return fail(prefix, problem, EXIT_UNAVAILABLE);
  }
  const result = parseIssueReadAnswer(answer, parsed.number);
  if (!result.ok) {
    return result.error === "denied"
      ? fail(prefix, "the access service denied the read", EXIT_DENIED)
      : fail(prefix, "the access service is unavailable", EXIT_UNAVAILABLE);
  }
  io.stdout(`${render(result.issue, parsed.json)}\n`);
  return 0;
}
