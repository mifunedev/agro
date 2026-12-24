
import {
  claudeCodeTracingWriter,
  codexTracingWriter,
  piTracingWriter,
} from "../tracing/harness-writers.js";
import type { TracingWriter } from "../tracing/writer.js";
import { nodeHome } from "../node-user.js";

export type HarnessKind = "installable" | "on-demand";

export interface HarnessEntry {
  readonly id: string;
  readonly title: string;
  readonly binary: string;
  readonly installArgv: readonly string[];
  readonly installUser: "root" | "sandbox";
  readonly verifyArgv: readonly string[];
  readonly uninstallArgv: readonly string[] | null;
  readonly docsPath: string;
  readonly kind: HarnessKind;
  readonly bypassPermissionsFlag?: string;
  readonly tracingWriter?: TracingWriter;
}

export function sandboxHarnessPrefix(user: string): string {
  return `${nodeHome(user)}/.local`;
}

export const HARNESS_PREFIX_TOKEN = "{{prefix}}";

export const HARNESS_CATALOG: readonly HarnessEntry[] = [
  {
    id: "claude",
    title: "Claude Code",
    binary: "claude",
    installArgv: [
      "npm",
      "--prefix",
      HARNESS_PREFIX_TOKEN,
      "install",
      "-g",
      "@anthropic-ai/claude-code",
    ],
    installUser: "sandbox",
    verifyArgv: ["claude", "--version"],
    uninstallArgv: ["npm", "--prefix", HARNESS_PREFIX_TOKEN, "uninstall", "-g", "@anthropic-ai/claude-code"],
    docsPath: "docs/harnesses/claude-code.md",
    kind: "installable",
    bypassPermissionsFlag: "--permission-mode bypassPermissions",
    tracingWriter: claudeCodeTracingWriter,
  },
  {
    id: "codex",
    title: "Codex",
    binary: "codex",
    installArgv: [
      "npm",
      "--prefix",
      HARNESS_PREFIX_TOKEN,
      "install",
      "-g",
      "@openai/codex",
    ],
    installUser: "sandbox",
    verifyArgv: ["codex", "--version"],
    uninstallArgv: ["npm", "--prefix", HARNESS_PREFIX_TOKEN, "uninstall", "-g", "@openai/codex"],
    docsPath: "docs/harnesses/codex.md",
    kind: "installable",
    tracingWriter: codexTracingWriter,
  },
  {
    id: "pi",
    title: "Pi",
    binary: "pi",
    installArgv: [
      "npm",
      "--prefix",
      HARNESS_PREFIX_TOKEN,
      "install",
      "-g",
      "--ignore-scripts",
      "@earendil-works/pi-coding-agent",
    ],
    installUser: "sandbox",
    verifyArgv: ["pi", "--version"],
    uninstallArgv: ["npm", "--prefix", HARNESS_PREFIX_TOKEN, "uninstall", "-g", "@earendil-works/pi-coding-agent"],
    docsPath: "docs/harnesses/pi.md",
    kind: "installable",
    tracingWriter: piTracingWriter,
  },
  {
    id: "roder",
    title: "Roder",
    binary: "roder",
    installArgv: [
      "npm",
      "--prefix",
      HARNESS_PREFIX_TOKEN,
      "install",
      "-g",
      "--ignore-scripts",
      "@roderai/roder@0.3.26",
    ],
    installUser: "sandbox",
    verifyArgv: ["roder", "--version"],
    uninstallArgv: ["npm", "--prefix", HARNESS_PREFIX_TOKEN, "uninstall", "-g", "@roderai/roder"],
    docsPath: "docs/harnesses/roder.md",
    kind: "installable",
  },
  {
    id: "opencode",
    title: "OpenCode",
    binary: "opencode",
    installArgv: [
      "npm",
      "--prefix",
      HARNESS_PREFIX_TOKEN,
      "install",
      "-g",
      "opencode-ai",
    ],
    installUser: "sandbox",
    verifyArgv: ["opencode", "--version"],
    uninstallArgv: ["npm", "--prefix", HARNESS_PREFIX_TOKEN, "uninstall", "-g", "opencode-ai"],
    docsPath: "docs/harnesses/opencode.md",
    kind: "installable",
  },
  {
    id: "openclaw",
    title: "OpenClaw",
    binary: "openclaw",
    installArgv: [
      "npm",
      "--prefix",
      HARNESS_PREFIX_TOKEN,
      "install",
      "-g",
      "--allow-scripts=openclaw",
      "openclaw@2026.9.9",
    ],
    installUser: "sandbox",
    verifyArgv: ["openclaw", "--version"],
    uninstallArgv: ["npm", "--prefix", HARNESS_PREFIX_TOKEN, "uninstall", "-g", "openclaw"],
    docsPath: "docs/harnesses/openclaw.md",
    kind: "installable",
  },
  {
    id: "grok",
    title: "Grok Build",
    binary: "grok",
    installArgv: [
      "bash",
      "-lc",
      `curl -fsSL https://x.ai/cli/install.sh | GROK_BIN_DIR="${HARNESS_PREFIX_TOKEN}/bin" bash -s 0.2.39 && rm -f "${HARNESS_PREFIX_TOKEN}/bin/agent"`,
    ],
    installUser: "sandbox",
    verifyArgv: ["grok", "--version"],
    uninstallArgv: ["rm", "-rf", `${HARNESS_PREFIX_TOKEN}/bin/grok`],
    docsPath: "docs/harnesses/grok-build.md",
    kind: "installable",
  },
  {
    id: "hermes",
    title: "Hermes",
    binary: "hermes",
    installArgv: [
      "bash",
      "-lc",
      `curl -fsSL https://hermes-agent.nousresearch.com/install.sh | HERMES_INSTALL_DIR="${HARNESS_PREFIX_TOKEN}/lib/hermes-agent" bash -s -- --skip-setup --skip-browser && "${HARNESS_PREFIX_TOKEN}/bin/hermes" pm install --extra slack --extra teams`,
    ],
    installUser: "sandbox",
    verifyArgv: ["hermes", "--version"],
    uninstallArgv: ["rm", "-rf", `${HARNESS_PREFIX_TOKEN}/bin/hermes`, `${HARNESS_PREFIX_TOKEN}/lib/hermes-agent`],
    docsPath: "docs/harnesses/hermes.md",
    kind: "installable",
  },
  {
    id: "muse",
    title: "Muse Code",
    binary: "muse",
    installArgv: [
      "bash",
      "-lc",
      `set -o pipefail; curl -fsSL https://dev.meta.ai/install.sh | MUSE_INSTALL_DIR="${HARNESS_PREFIX_TOKEN}/bin" MUSE_NO_MODIFY_PATH=1 MUSE_LOGIN=0 bash`,
    ],
    installUser: "sandbox",
    verifyArgv: ["muse", "--version"],
    uninstallArgv: ["rm", "-rf", `${HARNESS_PREFIX_TOKEN}/bin/muse`],
    docsPath: "docs/harnesses/muse-code.md",
    kind: "installable",
  },
  {
    id: "antigravity",
    title: "Antigravity CLI",
    binary: "agy",
    installArgv: [
      "bash",
      "-lc",
      `set -o pipefail; curl -fsSL https://antigravity.google/cli/install.sh | gzip -cdf | bash -s -- --dir "${HARNESS_PREFIX_TOKEN}/bin"`,
    ],
    installUser: "sandbox",
    verifyArgv: ["agy", "--version"],
    uninstallArgv: ["rm", "-rf", `${HARNESS_PREFIX_TOKEN}/bin/agy`],
    docsPath: "docs/harnesses/antigravity-cli.md",
    kind: "installable",
    bypassPermissionsFlag: "--dangerously-skip-permissions",
  },
  {
    id: "fx",
    title: "fx",
    binary: "fx",
    installArgv: [
      "bash",
      "-lc",
      `set -o pipefail; curl -fsSL https://fx.sh/setup.sh | FX_INSTALL_DIR="${HARNESS_PREFIX_TOKEN}/bin" bash -s v0.0.13`,
    ],
    installUser: "sandbox",
    verifyArgv: ["fx", "--version"],
    uninstallArgv: ["rm", "-f", `${HARNESS_PREFIX_TOKEN}/bin/fx`],
    docsPath: "docs/harnesses/fx.md",
    kind: "installable",
  },
  {
    id: "prime-agent",
    title: "Prime Agent",
    binary: "prime-agent",
    installArgv: [
      "bash",
      "-lc",
      `set -o pipefail; curl -fsSL https://app.primeintellect.ai/prime-agent/install.sh | PRIME_AGENT_VERSION=0.10.0 PRIME_AGENT_RUST_PREFIX="${HARNESS_PREFIX_TOKEN}" PRIME_AGENT_UV_BIN_DIR="${HARNESS_PREFIX_TOKEN}/bin" sh`,
    ],
    installUser: "sandbox",
    verifyArgv: ["prime-agent", "--version"],
    uninstallArgv: ["rm", "-rf", `${HARNESS_PREFIX_TOKEN}/bin/prime-agent`, `${HARNESS_PREFIX_TOKEN}/share/prime-agent`],
    docsPath: "docs/harnesses/prime-agent.md",
    kind: "installable",
  },
  {
    id: "pi-roam",
    title: "Pi Roam",
    binary: "pi-roam",
    installArgv: [
      "bash",
      "-lc",
      `set -o pipefail; curl -fsSL https://pi.dev/roam/install.sh | XDG_DATA_HOME="${HARNESS_PREFIX_TOKEN}/share" sh -s -- --yes --no-enroll && mkdir -p "${HARNESS_PREFIX_TOKEN}/bin" && ln -sfn "${HARNESS_PREFIX_TOKEN}/share/pi/install/current/bin/pi-roam" "${HARNESS_PREFIX_TOKEN}/bin/pi-roam"`,
    ],
    installUser: "sandbox",
    verifyArgv: ["pi-roam", "--version"],
    uninstallArgv: [
      "bash",
      "-lc",
      `if [ -x "${HARNESS_PREFIX_TOKEN}/bin/pi-roam" ]; then "${HARNESS_PREFIX_TOKEN}/bin/pi-roam" stop >/dev/null 2>&1 || true; fi; rm -rf "${HARNESS_PREFIX_TOKEN}/bin/pi-roam" "${HARNESS_PREFIX_TOKEN}/share/pi/install"`,
    ],
    docsPath: "docs/harnesses/pi-roam.md",
    kind: "installable",
  },
  {
    id: "t3code",
    title: "T3 Code",
    binary: "t3",
    installArgv: ["npx", "--yes", "t3@latest", "--version"],
    installUser: "sandbox",
    verifyArgv: ["npx", "--no-install", "t3", "--version"],
    uninstallArgv: null,
    docsPath: "docs/harnesses/t3code.md",
    kind: "on-demand",
  },
];

export interface HarnessAlias {
  readonly canonical: string;
  readonly removedIn?: string;
}

export const HARNESS_ALIASES: Readonly<Record<string, HarnessAlias>> = {
  "claude-code": { canonical: "claude", removedIn: "0.29.0" },
  "grok-build": { canonical: "grok" },
  agy: { canonical: "antigravity" },
  "antigravity-cli": { canonical: "antigravity" },
  "muse-code": { canonical: "muse" },
};

export function findHarness(id: string): HarnessEntry | undefined {
  const canonical = Object.hasOwn(HARNESS_ALIASES, id) ? HARNESS_ALIASES[id].canonical : id;
  return HARNESS_CATALOG.find((h) => h.id === canonical);
}

export function harnessIds(): string[] {
  return HARNESS_CATALOG.map((h) => h.id);
}

function substitute(argv: readonly string[], prefix: string): string[] {
  return argv.map((part) => part.split(HARNESS_PREFIX_TOKEN).join(prefix));
}

export function resolveInstallArgv(entry: HarnessEntry, prefix: string): string[] {
  return substitute(entry.installArgv, prefix);
}

export function resolveVerifyArgv(entry: HarnessEntry, prefix: string): string[] {
  return substitute(entry.verifyArgv, prefix);
}

export function resolveUninstallArgv(
  entry: HarnessEntry,
  prefix: string,
): string[] | null {
  return entry.uninstallArgv === null ? null : substitute(entry.uninstallArgv, prefix);
}

export function harnessLaunchCommand(entry: HarnessEntry): string {
  return entry.bypassPermissionsFlag === undefined
    ? entry.binary
    : `${entry.binary} ${entry.bypassPermissionsFlag}`;
}

export function harnessBinPath(prefix: string): string {
  return `${prefix}/bin`;
}
