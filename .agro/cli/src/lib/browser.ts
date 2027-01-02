import { spawn } from "node:child_process";

export interface BrowserContext {
  platform: NodeJS.Platform;
  env: Record<string, string | undefined>;
  stdoutIsTTY: boolean;
}

export interface BrowserCommand {
  program: string;
  args: string[];
}

export function browserCommand(url: string, context: BrowserContext): BrowserCommand | undefined {
  const { platform, env, stdoutIsTTY } = context;
  if (!stdoutIsTTY || env.SSH_CONNECTION !== undefined || env.SSH_TTY !== undefined) return undefined;
  if (platform === "darwin") return { program: "open", args: [url] };
  if (platform === "win32") return { program: "rundll32", args: ["url.dll,FileProtocolHandler", url] };
  return env.DISPLAY || env.WAYLAND_DISPLAY ? { program: "xdg-open", args: [url] } : undefined;
}

function processContext(): BrowserContext {
  return { platform: process.platform, env: process.env, stdoutIsTTY: process.stdout.isTTY === true };
}

export function openInBrowser(url: string, context: BrowserContext = processContext()): void {
  const command = browserCommand(url, context);
  if (command === undefined) return;
  try {
    const child = spawn(command.program, command.args, { detached: true, shell: false, stdio: "ignore" });
    child.on("error", () => {});
    child.unref();
  } catch {
    return;
  }
}
