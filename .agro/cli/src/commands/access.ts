import { ACCESS_VERBS, isHelpFlag, isOneOf } from "../command-table.js";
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
}

const EXIT_INVALID = 2;
const EXIT_DENIED = 3;
const EXIT_UNAVAILABLE = 4;

const DEFAULT_DEPS: AccessDeps = {
  channel: async () => {
    throw new NoAccessChannelError();
  },
};

function accessHelp(bin: string): string {
  return `Usage:
  ${bin} access issue <number> [--json]

\`issue\` reads the number, the state, and the title of one issue. <number> is
a decimal number from 1 to ${MAX_ISSUE_NUMBER}. The access service selects the
repository. The command takes no repository, URL, or access token.
\`--json\` prints one JSON object with number, title, and state.

This node has no access channel yet, so each valid read exits ${EXIT_UNAVAILABLE}.

Exit status:
  0  the issue is on stdout
  ${EXIT_INVALID}  the input is invalid, and no request was sent
  ${EXIT_DENIED}  the access service denied the read
  ${EXIT_UNAVAILABLE}  the access service is unavailable, or its answer is invalid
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
    return { ok: false, error: `<number> must be a decimal number from 1 to ${MAX_ISSUE_NUMBER}` };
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

export async function runAccess(
  args: string[],
  io: ConsoleIO = PROCESS_IO,
  overrides: Partial<AccessDeps> = {},
  bin = "agro",
): Promise<number> {
  const { channel } = { ...DEFAULT_DEPS, ...overrides };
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
  const parsed = parseIssueArgs(rest);
  if (!parsed.ok) return fail(prefix, parsed.error, EXIT_INVALID);

  const request = issueReadRequest(parsed.number);
  let answer: unknown;
  try {
    answer = await channel(request);
  } catch (error) {
    const problem = error instanceof NoAccessChannelError ? "this node has no access channel" : "the access service is unavailable";
    return fail(prefix, problem, EXIT_UNAVAILABLE);
  }
  const result = parseIssueReadAnswer(answer, issueReadRequest(parsed.number));
  if (!result.ok) {
    return result.error === "denied"
      ? fail(prefix, "the access service denied the read", EXIT_DENIED)
      : fail(prefix, "the access service is unavailable", EXIT_UNAVAILABLE);
  }
  io.stdout(`${render(result.issue, parsed.json)}\n`);
  return 0;
}
