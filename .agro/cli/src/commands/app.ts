import { APP_VERBS } from "../command-table.js";
import { confirmDestroy, formatTable, type ConsoleIO, type ConsoleNode } from "../lib/console-api.js";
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
import {
  dash,
  failed,
  nounDeps,
  operatorAuthorityHelp,
  PROCESS_IO,
  startNoun,
  type ConsoleNoun,
  type NounDeps,
} from "../lib/console-noun-args.js";
import { normalizeHandRef } from "../lib/hands/console-provider.js";

export interface AppDeps extends PromoteDeps, NounDeps {}

type AppVerb = (typeof APP_VERBS)[number];

const POSITIVE_INTEGER = /^[1-9]\d*$/;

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
\`--yes\` or \`-y\` skips the question. Without a terminal on stdin and stdout,
or with \`--json\`, they need \`--yes\`.

Each verb reads the app revision before a write. Only \`promote\` sends its
write again, every 2 seconds for up to 20 seconds while the console reports a
pending probe. A conflict asks you to run the command again.

${operatorAuthorityHelp(bin)}`;
}

const APP_NOUN: ConsoleNoun<AppVerb> = {
  name: "app",
  operand: "<app>",
  verbs: APP_VERBS,
  specs: {
    create: { positional: true, values: ["--port"], switches: [] },
    list: { positional: false, values: [], switches: [] },
    publish: { positional: true, values: [], switches: [] },
    unpublish: { positional: true, values: [], switches: [] },
    delete: { positional: true, values: [], switches: ["--yes", "-y"] },
    promote: { positional: true, values: ["--to"], switches: ["--yes", "-y"] },
  },
  confirmed: ["delete", "promote"],
  help: appHelp,
  check: (verb, args) => {
    if (verb === "promote" && !args.values.has("--to")) return "--to <fork> is required";
    if (verb !== "create") return undefined;
    const port = args.values.get("--port");
    if (port === undefined) return "--port <port> is required";
    return POSITIVE_INTEGER.test(port) ? undefined : "--port must be a positive integer";
  },
};

function defaultDeps(): AppDeps {
  return {
    ...nounDeps(),
    sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
    now: () => Date.now(),
  };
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

export async function runApp(
  args: string[],
  io: ConsoleIO = PROCESS_IO,
  overrides: Partial<AppDeps> = {},
  bin = "agro",
): Promise<number> {
  const deps = { ...defaultDeps(), ...overrides };
  const start = startNoun(APP_NOUN, args, io, deps, bin);
  if (!start.ok) return start.code;
  const { verb, prefix, io: safe, config } = start;
  const name = start.args.positional ?? "";
  const { node: nodeArg, json, yes } = start.args;
  const nodeRef = normalizeHandRef(nodeArg);
  const subject = `app ${appLabel(name)} on node ${nodeRef}`;

  if (verb === "list") {
    const listed = await listApps(deps, config, nodeArg);
    if (!listed.ok) return failed(safe, prefix, listed.error);
    const { node, apps } = listed.value;
    if (json) {
      safe.stdout(`${JSON.stringify(apps.map((item) => appJson(node, item)))}\n`);
      return 0;
    }
    const rows = apps.map((item) => [appLabel(item.name), dash(item.port), item.state, item.visibility, dash(item.url)]);
    safe.stdout(formatTable(["APP", "PORT", "STATE", "VISIBILITY", "URL"], rows));
    return 0;
  }

  if (verb === "create") {
    const port = Number(start.args.values.get("--port"));
    const created = await createApp(deps, config, nodeArg, { ...(name === "" ? {} : { name }), port });
    if (!created.ok) return failed(safe, prefix, created.error);
    const publish = `${bin} app publish${name === "" ? "" : ` ${name}`} --node ${nodeRef}`;
    const notice = `the app is private; run ${publish} to make it public\n`;
    if (json) {
      safe.stdout(`${JSON.stringify(appJson(created.value.node, created.value.app))}\n`);
      safe.stderr(notice);
      return 0;
    }
    safe.stdout(`created ${subject}\n${appDetail(created.value.app)}${notice}`);
    return 0;
  }

  if (verb === "promote") {
    const toArg = start.args.values.get("--to")!;
    const plan = await planPromotion(deps, config, nodeArg, toArg, name);
    if (!plan.ok) return failed(safe, prefix, plan.error);
    const fork = normalizeHandRef(toArg);
    const route = `app ${appLabel(name)} from node ${nodeRef} to fork ${fork}`;
    const question = `Promote ${route}? The console offers no promotion back to node ${nodeRef}.`;
    if (!(await confirmDestroy(safe, deps.confirm, { prefix, yes, question, subject }))) return 1;
    const promoted = await promoteApp(deps, config, plan.value, { node: nodeArg, to: toArg });
    if (!promoted.ok) {
      const checks = (promoted.checks ?? []).map(({ check, result }) => `  ${check}: ${result}\n`).join("");
      safe.stderr(`${prefix}: ${promoted.error}\n${checks}`);
      return 1;
    }
    const moved = promoted.value.app;
    if (json) {
      const { source, target } = plan.value;
      const record = { name: moved.name, from: source.id, to: target.id, visibility: moved.visibility, revision: moved.revision, url: moved.url };
      safe.stdout(`${JSON.stringify(record)}\n`);
      return 0;
    }
    safe.stdout(`promoted ${route}\n  url: ${dash(moved.url)}\n`);
    return 0;
  }

  if (verb === "delete") {
    const question = `Delete ${subject}?`;
    if (!(await confirmDestroy(safe, deps.confirm, { prefix, yes, question, subject }))) return 1;
  }
  const change = { publish: publishApp, unpublish: unpublishApp, delete: deleteApp }[verb];
  const changed = await change(deps, config, nodeArg, name);
  if (!changed.ok) return failed(safe, prefix, changed.error);
  if (json) {
    safe.stdout(`${JSON.stringify(appJson(changed.value.node, changed.value.app))}\n`);
    return 0;
  }
  const done = { publish: "published", unpublish: "unpublished", delete: "deleted" }[verb];
  safe.stdout(`${done} ${subject}\n${verb === "delete" ? "" : appDetail(changed.value.app)}`);
  return 0;
}
