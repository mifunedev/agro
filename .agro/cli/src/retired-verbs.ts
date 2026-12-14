export const RETIRED_VERBS = ["sandbox", "stop", "logs", "ps"] as const;

export type RetiredVerb = (typeof RETIRED_VERBS)[number];

export function isRetiredVerb(value: string | undefined): value is RetiredVerb {
  return value !== undefined && (RETIRED_VERBS as readonly string[]).includes(value);
}

function sandboxRefusal(bin: string, sub: string | undefined): string {
  if (sub === "install") {
    return `${bin} sandbox install: removed. Create a brain on the host with \`${bin} hands create --provider docker --docker-socket\`.\n`;
  }
  if (sub === "list") return `${bin} sandbox list: removed. List nodes with \`${bin} hands list\`.\n`;
  if (sub === "upgrade") {
    return `${bin} sandbox upgrade: removed. Change the baselayer with \`${bin} hands recreate <name>\`.\n`;
  }
  return (
    `${bin} sandbox: removed. Use the node lifecycle doors:\n` +
    `  create a brain        ${bin} hands create --provider docker --docker-socket (on the host)\n` +
    `  list nodes            ${bin} hands list\n` +
    `  change the baselayer  ${bin} hands recreate <name>\n`
  );
}

export function retiredVerbRefusal(bin: string, verb: RetiredVerb, sub: string | undefined): string {
  switch (verb) {
    case "sandbox":
      return sandboxRefusal(bin, sub);
    case "stop":
      return (
        `${bin} stop: removed. Stop and start a node with \`${bin} hands pause <name>\` and \`${bin} hands resume <name>\`.\n` +
        `${bin} stop: for a registry sandbox, run \`docker stop <name>\` and \`docker start <name>\` on the host, ` +
        `or \`${bin} restart <name>\`.\n`
      );
    case "logs":
      return (
        `${bin} logs: removed. No lifecycle door reads logs: Herdr panes and named tmux sessions hold the process ` +
        `output, and \`docker logs <name>\` on the host is a recovery path.\n`
      );
    case "ps":
      return `${bin} ps: removed. List nodes with \`${bin} hands list\`.\n`;
  }
}
