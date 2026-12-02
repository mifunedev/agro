import { configCheckout, type AgroConfig } from "./agro-config.js";
import { isSecretKey } from "./secrets.js";
import { AGRO_VERSION, officialImageRef } from "./version.js";

const RETIRED_KEYS = [
  "WORKTREES_DIR",
  "PROJECTS_DIR",
  "CRONS_DIR",
  "AGRO_PROJECT_ROOT",
  "INSTALL_DEEPAGENTS",
  "INSTALL_OPENCODE",
  "INSTALL_GROK_BUILD",
  "INSTALL_HERMES",
  "INSTALL_AGENT_BROWSER",
  "INSTALL_TAILSCALE",
  "SANDBOX_SSH_PASSWORD_AUTH",
  "SANDBOX_SSH_AUTHORIZED_KEYS",
  "HERMES_DASHBOARD",
  "HERMES_DASHBOARD_PORT",
  "CRON_AGENT_BIN",
  "SKIP_PNPM_INSTALL",
  "LANGFUSE_BASE_URL",
  "LANGFUSE_PRIVACY_PRESET",
] as const;

export interface RenderedVar {
  key: string;
  value: string;
}

function runsPrebuiltImage(config: AgroConfig): boolean {
  return config.image?.mode === "image";
}

function sandboxImageRef(config: AgroConfig): string | undefined {
  return config.image?.ref ?? (runsPrebuiltImage(config) ? officialImageRef(AGRO_VERSION) : undefined);
}

export function renderComposeVars(config: AgroConfig): RenderedVar[] {
  const out: RenderedVar[] = [];
  const put = (key: string, value: string | number | boolean | undefined): void => {
    if (value === undefined) return;
    out.push({ key, value: String(value) });
  };

  put("SANDBOX_NAME", config.name);
  put("AGRO_NODE_ID", config.nodeId);
  put("TZ", config.timezone);
  put("AGRO_HOME_MOUNT", config.storage?.homePath);
  put("AGRO_HOME_VOLUME", config.storage?.homeVolume);
  put("AGRO_REPO_DIR", configCheckout(config));

  put("GIT_USER_NAME", config.git?.userName);
  put("GIT_USER_EMAIL", config.git?.userEmail);

  put("DOCKER_SOCKET", config.access?.dockerSocket);
  put("AGRO_EGRESS", config.access?.egress);
  put("SANDBOX_SSH", config.access?.ssh);
  put("SANDBOX_SSH_PORT", config.access?.sshPort);

  put("AGRO_SANDBOX_IMAGE", sandboxImageRef(config));
  put("AGRO_PULL_POLICY", config.image?.pullPolicy);

  for (const { key, value } of out) {
    if (isSecretKey(key)) {
      throw new Error(`refusing to render secret ${key} from the sandbox config`);
    }
    if (RETIRED_KEYS.includes(key as (typeof RETIRED_KEYS)[number])) {
      throw new Error(`refusing to render retired variable ${key}`);
    }
    if (/[\r\n]/.test(value)) {
      throw new Error(`config value for ${key} must not contain a newline`);
    }
  }

  return out;
}

export function renderComposeEnv(config: AgroConfig): string {
  const vars = renderComposeVars(config);
  return vars.length === 0 ? "" : `${vars.map(({ key, value }) => `${key}=${value}`).join("\n")}\n`;
}
