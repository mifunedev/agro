import { isHelpFlag, isOneOf } from "../command-table.js";
import { confirmDestroy, formatTable, type ConsoleFetchDeps, type ConsoleIO, type ConsoleNode } from "../lib/console-api.js";
import {
  appLabel,
  createApp,
  deleteApp,
  listApps,
  planPromotion,
  promoteApp,
  publishApp,
  unpublishApp,
  type ConsoleApp,
  type PromoteDeps,
} from "../lib/console-apps.js";
import { consoleSessionDeps, openConsoleSession, type ConsoleSessionDeps } from "../lib/console-session.js";
import { normalizeHandRef } from "../lib/hands/console-provider.js";
import * as prompt from "../lib/prompt.js";

export interface AppDeps extends PromoteDeps, ConsoleSessionDeps {
  confirm: (question: string) => Promise<boolean>;
  interactive: () => boolean;
}

const APP_VERBS = ["create", "list", "publish", "unpublish", "delete", "promote"] as const;
type AppVerb = (typeof APP_VERBS)[number];

interface VerbSpec {
  app: boolean;
  values: readonly string[];
  switches: readonly string[];
}

const COMMON_VALUES = ["--node"] as const;
const COMMON_SWITCHES = ["--operator", "--json"] as const;

const VERB_SPECS: Readonly<Record<AppVerb, VerbSpec>> = {
  create: { app: true, values: ["--port"], switches: [] },
  list: { app: false, values: [], switches: [] },
  publish: { app: true, values: [], switches: [] },
  unpublish: { app: true, values: [], switches: [] },
  delete: { app: true, values: [], switches: ["--yes", "-y"] },
  promote: { app: true, values: ["--to"], switches: ["--yes", "-y"] },
};

const KNOWN_VALUES = new Set<string>([...COMMON_VALUES, ...Object.values(VERB_SPECS).flatMap((spec) => spec.values)]);
const KNOWN_SWITCHES = new Set<string>([...COMMON_SWITCHES, ...Object.values(VERB_SPECS).flatMap((spec) => spec.switches)]);
const FLAG_ALIASES: Readonly<Record<string, string>> = { "-y": "--yes" };
const POSITIVE_INTEGER = /^[1-9]\d*$/;

interface AppArgs {
  app: string;
  node: string;
  port?: number;
  to?: string;
  operator: boolean;
  json: boolean;
  yes: boolean;
}

type Parsed = { ok: true; args: AppArgs } | { ok: false; error: string };

function appHelp(bin: string): string {
  return `Usage:
  ${bin} app create [<app>] --node <node> --port <port> [--operator] [--json]
  ${bin} app list --node <node> [--operator] [--json]
  ${bin} app publish [<app>] --node <node> [--operator] [--json]
  ${bin} app unpublish [<app>] --node <node> [--operator] [--json]
  ${bin} app delete [<app>] --node <node> [--yes] [--operator] [--json]
  ${bin} app promote [<app>] --node <node> --to <fork> [--yes] [--operator] [--json]

An app is a port of a console node behind an HTTPS hostname. Without <app>,
each verb acts on the default app of the node. \`create\` makes a private app.
\`publish\` makes it public and \`unpublish\` makes it private again.
\`promote\` moves the app and its domains to a fork of the node; the console
offers no promotion back. \`delete\` and \`promote\` ask for confirmation;
\`--yes\` or \`-y\` skips the question.

Each verb reads the app revision before a write and sends each write once.
A conflict asks you to run the command again. The verbs use the credentials
of \`${bin} node\`: the brain token, or \`${bin} auth login\` with \`--operator\`.
`;
}

function parseAppArgs(verb: AppVerb, tokens: string[], bin: string): Parsed {
  const spec = VERB_SPECS[verb];
  const values = new Map<string, string>();
  const switches = new Set<string>();
  const positionals: string[] = [];
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (!token.startsWith("-")) {
      positionals.push(token);
      continue;
    }
    const equals = token.indexOf("=");
    const name = equals === -1 ? token : token.slice(0, equals);
    const canonical = FLAG_ALIASES[name] ?? name;
    if (!KNOWN_VALUES.has(name) && !KNOWN_SWITCHES.has(name)) return { ok: false, error: `unknown flag ${name}` };
    const allowed = [...COMMON_VALUES, ...COMMON_SWITCHES, ...spec.values, ...spec.switches];
    if (!allowed.includes(name)) return { ok: false, error: `${name} does not apply to ${bin} app ${verb}` };
    if (values.has(canonical) || switches.has(canonical)) return { ok: false, error: `${canonical} given twice` };
    if (KNOWN_SWITCHES.has(name)) {
      if (equals !== -1) return { ok: false, error: `${name} takes no value` };
      switches.add(canonical);
      continue;
    }
    const value = equals === -1 ? tokens[++index] : token.slice(equals + 1);
    if (value === undefined || value === "" || value.startsWith("-")) return { ok: false, error: `${name} needs a value` };
    values.set(canonical, value);
  }
  const extra = spec.app ? positionals[1] : positionals[0];
  if (extra !== undefined) return { ok: false, error: `unexpected argument "${extra}"` };
  const node = values.get("--node");
  if (node === undefined) return { ok: false, error: "--node <node> is required" };
  const args: AppArgs = {
    app: positionals[0] ?? "",
    node,
    operator: switches.has("--operator"),
    json: switches.has("--json"),
    yes: switches.has("--yes"),
  };
  if (verb === "promote") {
    const to = values.get("--to");
    return to === undefined ? { ok: false, error: "--to <fork> is required" } : { ok: true, args: { ...args, to } };
  }
  if (verb !== "create") return { ok: true, args };
  const port = values.get("--port");
  if (port === undefined) return { ok: false, error: "--port <port> is required" };
  if (!POSITIVE_INTEGER.test(port)) return { ok: false, error: "--port must be a positive integer" };
  return { ok: true, args: { ...args, port: Number(port) } };
}

function defaultDeps(): AppDeps {
  return {
    fetch: (input, init) => globalThis.fetch(input, init),
    ...consoleSessionDeps(),
    confirm: (question) => prompt.confirm(question, false),
    interactive: () => process.stdin.isTTY === true,
    sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
    now: () => Date.now(),
  };
}

const CONFIRMED_VERBS: readonly AppVerb[] = ["delete", "promote"];

const PROCESS_IO: ConsoleIO = {
  stdout: (s) => process.stdout.write(s),
  stderr: (s) => process.stderr.write(s),
};

function failed(io: ConsoleIO, prefix: string, error: string): number {
  io.stderr(`${prefix}: ${error}\n`);
  return 1;
}

function dash(value: string | number | null): string {
  return value === null ? "-" : String(value);
}

function appJson(node: ConsoleNode, app: ConsoleApp): Record<string, unknown> {
  return {
    node: node.id,
    name: app.name,
    port: app.port,
    state: app.state,
    unavailableReason: app.unavailableReason,
    visibility: app.visibility,
    revision: app.revision,
    url: app.url,
  };
}

function appDetail(app: ConsoleApp): string {
  return [`  port: ${dash(app.port)}`, `  state: ${app.state}`, `  visibility: ${app.visibility}`, `  url: ${dash(app.url)}`]
    .map((line) => `${line}\n`)
    .join("");
}

function subject(args: AppArgs): string {
  return `app ${appLabel(args.app)} on node ${normalizeHandRef(args.node)}`;
}

export async function runApp(
  args: string[],
  io: ConsoleIO = PROCESS_IO,
  overrides: Partial<AppDeps> = {},
  bin = "agro",
): Promise<number> {
  const [verb, ...rest] = args;
  if (verb === undefined || isHelpFlag(verb)) {
    io.stdout(appHelp(bin));
    return verb === undefined ? 1 : 0;
  }
  if (!isOneOf(APP_VERBS, verb)) {
    io.stderr(`${bin} app: unknown subcommand "${verb}" — expected ${APP_VERBS.join(", ")}\n`);
    return 1;
  }
  if (rest.some((token) => token === "--help" || token === "-h")) {
    io.stdout(appHelp(bin));
    return 0;
  }
  const prefix = `${bin} app ${verb}`;
  const parsed = parseAppArgs(verb, rest, bin);
  if (!parsed.ok) return failed(io, prefix, parsed.error);
  const app = parsed.args;
  const deps = { ...defaultDeps(), ...overrides };
  if (CONFIRMED_VERBS.includes(verb) && !app.yes && !deps.interactive()) {
    return failed(io, prefix, `${verb} needs --yes or -y in a non-interactive run`);
  }
  const session = openConsoleSession(io, deps, app.operator);
  if (!session.ok) {
    io.stderr(`${session.error}\n`);
    return 2;
  }
  const safe = session.io;
  const { config } = session;
  const nodeRef = normalizeHandRef(app.node);

  if (verb === "list") {
    const listed = await listApps(deps, config, app.node);
    if (!listed.ok) return failed(safe, prefix, listed.error);
    const { node, apps } = listed.value;
    if (app.json) {
      safe.stdout(`${JSON.stringify(apps.map((item) => appJson(node, item)))}\n`);
      return 0;
    }
    const rows = apps.map((item) => [appLabel(item.name), dash(item.port), item.state, item.visibility, dash(item.url)]);
    safe.stdout(formatTable(["APP", "PORT", "STATE", "VISIBILITY", "URL"], rows));
    return 0;
  }

  if (verb === "create") {
    const created = await createApp(deps, config, app.node, { ...(app.app === "" ? {} : { name: app.app }), port: app.port! });
    if (!created.ok) return failed(safe, prefix, created.error);
    const publish = `${bin} app publish${app.app === "" ? "" : ` ${app.app}`} --node ${nodeRef}`;
    const notice = `the app is private; run ${publish} to make it public\n`;
    if (app.json) {
      safe.stdout(`${JSON.stringify(appJson(created.value.node, created.value.app))}\n`);
      safe.stderr(notice);
      return 0;
    }
    safe.stdout(`created ${subject(app)}\n${appDetail(created.value.app)}${notice}`);
    return 0;
  }

  if (verb === "promote") {
    const plan = await planPromotion(deps, config, app.node, app.to!, app.app);
    if (!plan.ok) return failed(safe, prefix, plan.error);
    const fork = normalizeHandRef(app.to!);
    const route = `app ${appLabel(app.app)} from node ${nodeRef} to fork ${fork}`;
    const question = `Promote ${route}? The console offers no promotion back to node ${nodeRef}.`;
    if (!(await confirmDestroy(safe, deps.confirm, { prefix, yes: app.yes, question, subject: subject(app) }))) return 1;
    const promoted = await promoteApp(deps, config, plan.value, { node: app.node, to: app.to! });
    if (!promoted.ok) {
      const checks = (promoted.checks ?? []).map(({ check, result }) => `  ${check}: ${result}\n`).join("");
      safe.stderr(`${prefix}: ${promoted.error}\n${checks}`);
      return 1;
    }
    const moved = promoted.value.app;
    if (app.json) {
      const { source, target } = plan.value;
      const json = { name: moved.name, from: source.id, to: target.id, visibility: moved.visibility, revision: moved.revision, url: moved.url };
      safe.stdout(`${JSON.stringify(json)}\n`);
      return 0;
    }
    safe.stdout(`promoted ${route}\n  url: ${dash(moved.url)}\n`);
    return 0;
  }

  if (verb === "delete") {
    const question = `Delete ${subject(app)}?`;
    if (!(await confirmDestroy(safe, deps.confirm, { prefix, yes: app.yes, question, subject: subject(app) }))) return 1;
  }
  const change = { publish: publishApp, unpublish: unpublishApp, delete: deleteApp }[verb];
  const changed = await change(deps, config, app.node, app.app);
  if (!changed.ok) return failed(safe, prefix, changed.error);
  if (app.json) {
    safe.stdout(`${JSON.stringify(appJson(changed.value.node, changed.value.app))}\n`);
    return 0;
  }
  const done = { publish: "published", unpublish: "unpublished", delete: "deleted" }[verb];
  safe.stdout(`${done} ${subject(app)}\n${verb === "delete" ? "" : appDetail(changed.value.app)}`);
  return 0;
}
