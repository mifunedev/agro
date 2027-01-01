export const CLIPBOARD_VERBS = ["start", "stop"] as const;
export const CONFIG_VERBS = ["show", "set", "repo"] as const;
export const CONFIG_INTEGRATIONS = ["langfuse"] as const;
export const SECRET_VERBS = ["set", "get", "list"] as const;
export const LANGFUSE_VERBS = ["apply", "status", "disable"] as const;
export const WORKSPACE_SUBCOMMANDS = ["create", "list"] as const;
export const INSTALLER_SUBCOMMANDS = ["list", "install", "status", "uninstall"] as const;
export const TOOL_SUBCOMMANDS = [...INSTALLER_SUBCOMMANDS, "setup"] as const;
export const EGRESS_VERBS = ["log", "reload"] as const;
export const HANDS_VERBS = ["list", "create", "fork", "recreate", "update", "pause", "resume", "cold-pause", "destroy", "describe", "exec", "fetch", "check", "lifecycle"] as const;
export const NODE_VERBS = [...HANDS_VERBS, "shell"] as const;
export const AUTH_VERBS = ["login", "status", "logout", "token"] as const;
export const APP_VERBS = ["create", "list", "publish", "unpublish", "delete", "promote"] as const;
export const DOMAIN_VERBS = ["add", "list", "verify", "remove"] as const;
export const ACCESS_VERBS = ["setup", "status", "listen"] as const;

export type ConfigVerb = (typeof CONFIG_VERBS)[number];
export type ConfigIntegration = (typeof CONFIG_INTEGRATIONS)[number];
export type SecretVerb = (typeof SECRET_VERBS)[number];
export type LangfuseVerb = (typeof LANGFUSE_VERBS)[number];
export type WorkspaceSubcommand = (typeof WORKSPACE_SUBCOMMANDS)[number];
export type InstallerSubcommand = (typeof INSTALLER_SUBCOMMANDS)[number];
export type EgressVerb = (typeof EGRESS_VERBS)[number];

export type ParseResult<T> =
  | { ok: true; args: T }
  | { ok: false; error: string; showHelp?: boolean };

export function isHelpFlag(arg: string | undefined): boolean {
  return arg === "--help" || arg === "-h" || arg === "help";
}

export function isOneOf<T extends string>(values: readonly T[], value: string | undefined): value is T {
  return value !== undefined && (values as readonly string[]).includes(value);
}

export const AGRO_COMMANDS: Readonly<Record<string, readonly string[] | null>> = Object.freeze({
  clipboard: CLIPBOARD_VERBS,
  config: [...CONFIG_VERBS, ...CONFIG_INTEGRATIONS],
  secret: SECRET_VERBS,
  langfuse: LANGFUSE_VERBS,
  update: null,
  "self-upgrade": null,
  vendor: null,
  restart: null,
  compose: null,
  workspace: WORKSPACE_SUBCOMMANDS,
  harness: INSTALLER_SUBCOMMANDS,
  tool: TOOL_SUBCOMMANDS,
  gateway: null,
  escalate: null,
  egress: EGRESS_VERBS,
  node: NODE_VERBS,
  auth: AUTH_VERBS,
  app: APP_VERBS,
  domain: DOMAIN_VERBS,
  access: ACCESS_VERBS,
});
