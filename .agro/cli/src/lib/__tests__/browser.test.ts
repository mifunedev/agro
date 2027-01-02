import { afterEach, describe, expect, it, vi } from "vitest";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { browserCommand, openBrowser, type BrowserContext } from "../browser.js";

vi.mock("node:child_process", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:child_process")>();
  return { ...original, spawn: vi.fn(original.spawn) };
});

const LINK = "https://console.example/device?code=BCDF-GHJK&next=$(id);%20x";

const cleanups: string[] = [];
afterEach(() => {
  vi.mocked(spawn).mockClear();
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
});

const desktop = (overrides: Partial<BrowserContext> = {}): BrowserContext => ({
  platform: "linux",
  env: { DISPLAY: ":0" },
  stdoutIsTTY: true,
  ...overrides,
});

describe("browserCommand", () => {
  it.each([
    ["darwin", {}, { program: "open", args: [LINK] }],
    ["win32", {}, { program: "rundll32", args: ["url.dll,FileProtocolHandler", LINK] }],
    ["linux", { DISPLAY: ":0" }, { program: "xdg-open", args: [LINK] }],
    ["linux", { WAYLAND_DISPLAY: "wayland-0" }, { program: "xdg-open", args: [LINK] }],
  ] as const)("selects the opener on %s with %o", (platform, env, expected) => {
    expect(browserCommand(LINK, desktop({ platform, env }))).toEqual(expected);
  });

  it.each(["darwin", "win32", "linux"] as const)("selects no opener on %s without a terminal or over SSH", (platform) => {
    const env = { DISPLAY: ":0" };
    expect(browserCommand(LINK, desktop({ platform, stdoutIsTTY: false }))).toBeUndefined();
    expect(browserCommand(LINK, desktop({ platform, env: { ...env, SSH_CONNECTION: "a 1 b 22" } }))).toBeUndefined();
    expect(browserCommand(LINK, desktop({ platform, env: { ...env, SSH_TTY: "/dev/pts/1" } }))).toBeUndefined();
  });

  it("selects no opener on Linux without a display", () => {
    expect(browserCommand(LINK, desktop({ env: {} }))).toBeUndefined();
    expect(browserCommand(LINK, desktop({ env: { DISPLAY: "", WAYLAND_DISPLAY: "" } }))).toBeUndefined();
  });
});

describe("openBrowser", () => {
  it("passes each argument unchanged to a detached program without a shell", async () => {
    const dir = mkdtempSync(join(tmpdir(), "agro-browser-"));
    cleanups.push(dir);
    const record = join(dir, "argv.json");
    const script = "require('node:fs').writeFileSync(process.argv[1], JSON.stringify(process.argv.slice(2)))";
    openBrowser({ program: process.execPath, args: ["-e", script, record, LINK] });
    await vi.waitFor(() => expect(JSON.parse(readFileSync(record, "utf8"))).toEqual([LINK]), { timeout: 10_000 });
    expect(vi.mocked(spawn).mock.calls[0][2]).toEqual({ detached: true, shell: false, stdio: "ignore" });
  });

  it("ignores a missing program", async () => {
    openBrowser({ program: "/nonexistent/agro-opener", args: [LINK] });
    const child = vi.mocked(spawn).mock.results[0].value as ReturnType<typeof spawn>;
    const error = await new Promise<NodeJS.ErrnoException>((done) => child.once("error", done));
    expect(error.code).toBe("ENOENT");
    expect(child.listenerCount("error")).toBe(1);
  });
});
