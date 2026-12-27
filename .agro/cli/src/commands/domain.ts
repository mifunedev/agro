import { DOMAIN_VERBS } from "../command-table.js";
import { confirmDestroy, formatTable, type ConsoleIO, type ConsoleNode } from "../lib/console-api.js";
import { appLabel } from "../lib/console-apps.js";
import { addDomain, listDomains, removeDomain, verifyDomain, type ConsoleDomain, type DomainChecks } from "../lib/console-domains.js";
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

export type DomainDeps = NounDeps;

type DomainVerb = (typeof DOMAIN_VERBS)[number];

function domainHelp(bin: string): string {
  return `Usage:
  ${bin} domain add <domain> --node <node> [--app <app>] [--operator] [--json]
  ${bin} domain list --node <node> [--operator] [--json]
  ${bin} domain verify <domain> --node <node> [--operator] [--json]
  ${bin} domain remove <domain> --node <node> [--yes] [--operator] [--json]

A domain is your own hostname for an app of a console node. Without --app,
\`add\` attaches the domain to the default app of the node. \`add\` prints a
CNAME record and a TXT record: create both at your DNS provider, then run
\`verify\`. \`verify\` exits 0 only when the console finds both records. The
domain serves traffic only when its state is active and the app is public.
\`remove\` asks for confirmation; \`--yes\` or \`-y\` skips the question.
Without a terminal on stdin and stdout, or with \`--json\`, it needs \`--yes\`.

${operatorAuthorityHelp(bin)}`;
}

const DOMAIN_NOUN: ConsoleNoun<DomainVerb> = {
  name: "domain",
  operand: "<domain>",
  verbs: DOMAIN_VERBS,
  specs: {
    add: { positional: true, values: ["--app"], switches: [] },
    list: { positional: false, values: [], switches: [] },
    verify: { positional: true, values: [], switches: [] },
    remove: { positional: true, values: [], switches: ["--yes", "-y"] },
  },
  confirmed: ["remove"],
  help: domainHelp,
  check: (verb, args) => (verb !== "list" && args.positional === undefined ? "<domain> is required" : undefined),
};

function domainJson(node: ConsoleNode, domain: ConsoleDomain): Record<string, unknown> {
  return {
    node: node.id,
    domain: domain.hostname,
    app: domain.app,
    state: domain.state,
    error: domain.error,
    cname: domain.cname,
    txt: domain.txt,
  };
}

function records(domain: ConsoleDomain): string {
  const cname = domain.cname === null ? "-" : `${domain.cname.name} -> ${domain.cname.target}`;
  const txt = domain.txt === null ? "-" : `${domain.txt.name} = ${domain.txt.value}`;
  return `  CNAME ${cname}\n  TXT ${txt}\n`;
}

function expected(domain: ConsoleDomain, checks: DomainChecks): string {
  const txt = checks.txt ? "" : `  TXT ${domain.txt?.name ?? "-"}: expected ${domain.txt?.value ?? "-"}\n`;
  const cname = checks.cname ? "" : `  CNAME ${domain.cname?.name ?? domain.hostname}: expected ${domain.cname?.target ?? "-"}\n`;
  return `${txt}${cname}`;
}

export async function runDomain(
  args: string[],
  io: ConsoleIO = PROCESS_IO,
  overrides: Partial<DomainDeps> = {},
  bin = "agro",
): Promise<number> {
  const deps = { ...nounDeps(), ...overrides };
  const start = startNoun(DOMAIN_NOUN, args, io, deps, bin);
  if (!start.ok) return start.code;
  const { verb, prefix, io: safe, config } = start;
  const hostname = start.args.positional ?? "";
  const { node: nodeArg, json, yes } = start.args;
  const nodeRef = normalizeHandRef(nodeArg);

  if (verb === "list") {
    const listed = await listDomains(deps, config, nodeArg);
    if (!listed.ok) return failed(safe, prefix, listed.error);
    const { node, domains } = listed.value;
    if (json) {
      safe.stdout(`${JSON.stringify(domains.map((item) => domainJson(node, item)))}\n`);
      return 0;
    }
    const rows = domains.map((item) => [item.hostname, appLabel(item.app), item.state, dash(item.error)]);
    safe.stdout(formatTable(["DOMAIN", "APP", "STATE", "ERROR"], rows));
    return 0;
  }

  if (verb === "add") {
    const app = start.args.values.get("--app");
    const added = await addDomain(deps, config, nodeArg, { hostname, ...(app === undefined ? {} : { app }) });
    if (!added.ok) return failed(safe, prefix, added.error);
    const { node, domain } = added.value;
    const verify = `${bin} domain verify ${domain.hostname} --node ${nodeRef}`;
    const notice = `the domain serves traffic only when its state is active and app ${appLabel(domain.app)} is public; create both records, then run ${verify}\n`;
    if (json) {
      safe.stdout(`${JSON.stringify(domainJson(node, domain))}\n`);
      safe.stderr(notice);
      return 0;
    }
    const subject = `domain ${domain.hostname} to app ${appLabel(domain.app)} on node ${nodeRef}`;
    safe.stdout(`added ${subject}\n  state: ${domain.state}\n${records(domain)}${notice}`);
    return 0;
  }

  if (verb === "verify") {
    const verified = await verifyDomain(deps, config, nodeArg, hostname);
    if (!verified.ok) {
      const stale = verified.domain === undefined ? "" : expected(verified.domain, { txt: false, cname: true });
      safe.stderr(`${prefix}: ${verified.error}\n${stale}`);
      return 1;
    }
    const { node, domain, checks } = verified.value;
    const passed = checks.txt && checks.cname;
    if (json) safe.stdout(`${JSON.stringify({ ...domainJson(node, domain), checks })}\n`);
    if (!passed) {
      const subject = `domain ${domain.hostname} (state: ${domain.state})`;
      safe.stderr(`${prefix}: the console did not find each DNS record of ${subject}\n${expected(domain, checks)}`);
      return 1;
    }
    if (!json) safe.stdout(`verified domain ${domain.hostname} on node ${nodeRef}: TXT and CNAME found\n  state: ${domain.state}\n`);
    return 0;
  }

  const subject = `domain ${hostname} on node ${nodeRef}`;
  const question = `Remove domain ${hostname} from node ${nodeRef}?`;
  if (!(await confirmDestroy(safe, deps.confirm, { prefix, yes, question, subject }))) return 1;
  const removed = await removeDomain(deps, config, nodeArg, hostname);
  if (!removed.ok) return failed(safe, prefix, removed.error);
  if (json) {
    safe.stdout(`${JSON.stringify(domainJson(removed.value.node, removed.value.domain))}\n`);
    return 0;
  }
  safe.stdout(`removed domain ${removed.value.domain.hostname} from node ${nodeRef}\n`);
  return 0;
}
