import { dockerBrainImageRoute } from "./commands/self-upgrade.js";
import { sourceDocsUrl } from "./lib/docs.js";

export const RETIRED_VERBS = ["sandbox", "stop", "logs", "ps", "hands", "shell", "destroy"] as const;

export type RetiredVerb = (typeof RETIRED_VERBS)[number];

export function isRetiredVerb(value: string | undefined): value is RetiredVerb {
  return value !== undefined && (RETIRED_VERBS as readonly string[]).includes(value);
}

function sandboxRefusal(bin: string, sub: string | undefined): string {
  if (sub === "install") {
    return `${bin} sandbox install: removed. Create a brain on the host with \`${bin} node create --provider docker --profile brain\`.\n`;
  }
  if (sub === "list") return `${bin} sandbox list: removed. List nodes with \`${bin} node list\`.\n`;
  if (sub === "upgrade") {
    return (
      `${bin} sandbox upgrade: removed. \`${bin} node recreate <name>\` keeps the image of the node.\n` +
      `${bin} sandbox upgrade: to move a registry sandbox to a docker brain with a new image, run on the host: ` +
      `${bin} update --version <target>, then ${bin} node destroy <name> --keep-volume, ` +
      `then ${bin} node create --provider docker --name <name> --profile brain --volume <volume>\n` +
      `${bin} sandbox upgrade: to get a new image for a docker brain, run on the host: ${bin} update --version <target>, ` +
      `then ${dockerBrainImageRoute(bin, "<name>")}\n`
    );
  }
  return (
    `${bin} sandbox: removed. Use the node lifecycle doors:\n` +
    `  create a brain        ${bin} node create --provider docker --profile brain (on the host)\n` +
    `  list nodes            ${bin} node list\n` +
    `  get a new image       replace the node: ` +
    `${sourceDocsUrl("docs/lifecycle-commands.md")}#needs-image-a-release-that-needs-a-new-image\n`
  );
}

export function retiredVerbRefusal(bin: string, verb: RetiredVerb, sub: string | undefined): string {
  switch (verb) {
    case "sandbox":
      return sandboxRefusal(bin, sub);
    case "stop":
      return (
        `${bin} stop: removed. Stop and start a node with \`${bin} node pause <name>\` and \`${bin} node resume <name>\`.\n` +
        `${bin} stop: for a registry sandbox, run \`docker stop <name>\` and \`docker start <name>\` on the host, ` +
        `or \`${bin} restart <name>\`.\n`
      );
    case "logs":
      return (
        `${bin} logs: removed. No lifecycle door reads logs: Herdr panes and named tmux sessions hold the process ` +
        `output, and \`docker logs <name>\` on the host is a recovery path.\n`
      );
    case "ps":
      return `${bin} ps: removed. List nodes with \`${bin} node list\`.\n`;
    case "hands":
      return `${bin} hands: removed. Manage nodes with \`${bin} node <verb>\`.\n`;
    case "shell":
      return `${bin} shell: removed. Open a shell with \`${bin} node shell [name]\`.\n`;
    case "destroy":
      return `${bin} destroy: removed. Remove a node or a registry sandbox with \`${bin} node destroy <name>\`.\n`;
  }
}
