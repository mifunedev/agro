import { isHelpFlag, isOneOf } from "../command-table.js";
import type { ConsoleConfig, ConsoleFetchDeps, ConsoleIO } from "./console-api.js";
import { consoleSessionDeps, openConsoleSession, type ConsoleSessionDeps } from "./console-session.js";
import * as prompt from "./prompt.js";

export interface NounDeps extends ConsoleFetchDeps, ConsoleSessionDeps {
  confirm: (question: string) => Promise<boolean>;
  interactive: () => boolean;
}

export interface NounVerbSpec {
  positional: boolean;
  values: readonly string[];
  switches: readonly string[];
}

export interface NounArgs {
  positional?: string;
  node: string;
  values: ReadonlyMap<string, string>;
  operator: boolean;
  json: boolean;
  yes: boolean;
}

export interface ConsoleNoun<V extends string> {
  name: string;
  operand: string;
  verbs: readonly V[];
  specs: Readonly<Record<V, NounVerbSpec>>;
  confirmed: readonly V[];
  help: (bin: string) => string;
  check: (verb: V, args: NounArgs) => string | undefined;
}

export type NounStart<V extends string> =
  | { ok: false; code: number }
  | { ok: true; verb: V; args: NounArgs; prefix: string; io: ConsoleIO; config: ConsoleConfig };

const COMMON_VALUES = ["--node"] as const;
const COMMON_SWITCHES = ["--operator", "--json"] as const;
const FLAG_ALIASES: Readonly<Record<string, string>> = { "-y": "--yes" };

export const PROCESS_IO: ConsoleIO = {
  stdout: (s) => process.stdout.write(s),
  stderr: (s) => process.stderr.write(s),
};

export function nounDeps(): NounDeps {
  return {
    fetch: (input, init) => globalThis.fetch(input, init),
    ...consoleSessionDeps(),
    confirm: (question) => prompt.confirm(question, false),
    interactive: () => process.stdin.isTTY === true && process.stdout.isTTY === true,
  };
}

export function operatorAuthorityHelp(bin: string): string {
  return `The verbs need operator authority. They use AGRO_CONSOLE_TOKEN when it is
set. Otherwise they use the brain token of the node, which the console refuses
for these verbs, or else the credentials of \`${bin} auth login\`. On a node with
a brain token, add \`--operator\` to skip the brain token.
`;
}

export function failed(io: ConsoleIO, prefix: string, error: string): number {
  io.stderr(`${prefix}: ${error}\n`);
  return 1;
}

export function dash(value: string | number | null): string {
  return value === null ? "-" : String(value);
}

type Parsed = { ok: true; args: NounArgs } | { ok: false; error: string };

function parseNounArgs<V extends string>(noun: ConsoleNoun<V>, verb: V, tokens: string[], command: string): Parsed {
  const spec = noun.specs[verb];
  const all: NounVerbSpec[] = Object.values(noun.specs);
  const knownValues = new Set<string>([...COMMON_VALUES, ...all.flatMap((each) => each.values)]);
  const knownSwitches = new Set<string>([...COMMON_SWITCHES, ...all.flatMap((each) => each.switches)]);
  const allowed = [...COMMON_VALUES, ...COMMON_SWITCHES, ...spec.values, ...spec.switches];
  const values = new Map<string, string>();
  const switches = new Set<string>();
  const positionals: string[] = [];
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (token === "") return { ok: false, error: `${noun.operand} is empty` };
    if (!token.startsWith("-")) {
      positionals.push(token);
      continue;
    }
    const equals = token.indexOf("=");
    const name = equals === -1 ? token : token.slice(0, equals);
    const canonical = FLAG_ALIASES[name] ?? name;
    if (!knownValues.has(name) && !knownSwitches.has(name)) return { ok: false, error: `unknown flag ${name}` };
    if (!allowed.includes(name)) return { ok: false, error: `${name} does not apply to ${command}` };
    if (values.has(canonical) || switches.has(canonical)) return { ok: false, error: `${canonical} given twice` };
    if (knownSwitches.has(name)) {
      if (equals !== -1) return { ok: false, error: `${name} takes no value` };
      switches.add(canonical);
      continue;
    }
    const value = equals === -1 ? tokens[++index] : token.slice(equals + 1);
    if (value === undefined || value === "" || value.startsWith("-")) return { ok: false, error: `${name} needs a value` };
    values.set(canonical, value);
  }
  const extra = spec.positional ? positionals[1] : positionals[0];
  if (extra !== undefined) return { ok: false, error: `unexpected argument "${extra}"` };
  const node = values.get("--node");
  if (node === undefined) return { ok: false, error: "--node <node> is required" };
  return {
    ok: true,
    args: {
      ...(positionals[0] === undefined ? {} : { positional: positionals[0] }),
      node,
      values,
      operator: switches.has("--operator"),
      json: switches.has("--json"),
      yes: switches.has("--yes"),
    },
  };
}

export function startNoun<V extends string>(
  noun: ConsoleNoun<V>,
  argv: string[],
  io: ConsoleIO,
  deps: NounDeps,
  bin: string,
): NounStart<V> {
  const [verb, ...rest] = argv;
  if (verb === undefined || isHelpFlag(verb)) {
    io.stdout(noun.help(bin));
    return { ok: false, code: verb === undefined ? 1 : 0 };
  }
  if (!isOneOf(noun.verbs, verb)) {
    io.stderr(`${bin} ${noun.name}: unknown subcommand "${verb}" — expected ${noun.verbs.join(", ")}\n`);
    return { ok: false, code: 1 };
  }
  if (rest.some((token) => token === "--help" || token === "-h")) {
    io.stdout(noun.help(bin));
    return { ok: false, code: 0 };
  }
  const prefix = `${bin} ${noun.name} ${verb}`;
  const parsed = parseNounArgs(noun, verb, rest, prefix);
  if (!parsed.ok) return { ok: false, code: failed(io, prefix, parsed.error) };
  const { args } = parsed;
  const refused = noun.check(verb, args);
  if (refused !== undefined) return { ok: false, code: failed(io, prefix, refused) };
  if (noun.confirmed.includes(verb) && !args.yes) {
    if (args.json) return { ok: false, code: failed(io, prefix, `${verb} --json needs --yes or -y, because stdout carries only JSON`) };
    if (!deps.interactive()) return { ok: false, code: failed(io, prefix, `${verb} needs --yes or -y in a non-interactive run`) };
  }
  const session = openConsoleSession(io, deps, args.operator);
  if (!session.ok) {
    io.stderr(`${session.error}\n`);
    return { ok: false, code: 2 };
  }
  return { ok: true, verb, args, prefix, io: session.io, config: session.config };
}
