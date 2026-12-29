import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../../..");
const SUPERVISOR = process.env.SLACK_SUPERVISOR_SCRIPT ?? join(ROOT, ".devcontainer/client-slack-supervise.sh");
const MARKER_NAME = "SLACK_WATCHER_TEST_MARKER";
const WATCHER_COMMANDS = ["tail", "tee", "sed", "grep"];
const TEST_TIMEOUT_MS = 40_000;
const POLL = { timeout: 10_000 };
const LOG_MAX_BYTES = 4000;
const STALE_ERROR = "[Slack] Error: Error: This extension ctx is stale after session replacement or reload.";
const COLORED_STALE_ERROR = STALE_ERROR.replace("ctx is", "\x1b[31mctx is\x1b[0m") + "\r\n";

const PI_STUB = `#!${process.execPath}
const { appendFileSync, readFileSync, unlinkSync, writeSync } = require("node:fs");
const { STUB_DIR } = process.env;
process.title = "pi";
process.on("SIGTERM", () => process.exit(0));
appendFileSync(STUB_DIR + "/pi.pids", process.pid + "\\n");
const launch = readFileSync(STUB_DIR + "/pi.pids", "utf8").trim().split("\\n").length;
const commandFile = STUB_DIR + "/command." + launch;
setInterval(() => {
  try {
    const { stderr, exit } = JSON.parse(readFileSync(commandFile, "utf8"));
    unlinkSync(commandFile);
    if (stderr) writeSync(2, stderr);
    if (exit !== undefined) process.exit(exit);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}, 50);
`;

const SLEEP_STUB = `#!/usr/bin/env bash
if [ "$*" = 3 ]; then set -- 0.1; fi
exec "$REAL_SLEEP" "$@"
`;

const PKILL_STUB = `#!/usr/bin/env bash
case "$1" in
  -P) exec "$REAL_PKILL" "$@" ;;
  -f)
    printf '%s\\n' "$*" >>"$STUB_DIR/pkill.log"
    pid=$(tail -n 1 "$STUB_DIR/pi.pids")
    tr '\\0' ' ' <"/proc/$pid/cmdline" | grep -qE -- "$2" && kill "$pid"
    ;;
  *) exit 2 ;;
esac
`;

interface MarkedProcess {
  pid: number;
  command: string;
  args: string[];
}

interface Supervisor {
  child: ChildProcess;
  closed: Promise<number | null>;
  dir: string;
  home: string;
  log: string;
  marker: string;
}

const started: Supervisor[] = [];

function realCommand(name: string): string {
  const result = spawnSync("bash", ["-c", `type -P ${name}`], { encoding: "utf8" });
  expect(result.status, `${name} is on PATH`).toBe(0);
  return result.stdout.trim();
}

function markedProcesses(marker: string): MarkedProcess[] {
  return readdirSync("/proc")
    .filter((entry) => /^\d+$/.test(entry))
    .flatMap((entry) => {
      try {
        const environ = readFileSync(`/proc/${entry}/environ`, "utf8").split("\0");
        if (!environ.includes(`${MARKER_NAME}=${marker}`)) return [];
        return [
          {
            pid: Number(entry),
            command: readFileSync(`/proc/${entry}/comm`, "utf8").trim(),
            args: readFileSync(`/proc/${entry}/cmdline`, "utf8").split("\0"),
          },
        ];
      } catch {
        return [];
      }
    });
}

function watcherCommands(marker: string): string[] {
  return markedProcesses(marker)
    .map(({ command }) => command)
    .filter((command) => WATCHER_COMMANDS.includes(command))
    .sort();
}

function stderrLog({ log }: Supervisor): string {
  return `${log}.stderr`;
}

function watcherTails(supervisor: Supervisor): number[] {
  return markedProcesses(supervisor.marker)
    .filter(
      ({ command, args }) =>
        command === "tail" && (args.includes(supervisor.log) || args.includes(stderrLog(supervisor))),
    )
    .map(({ pid }) => pid);
}

function hasReachedLogEnd(pid: number, supervisor: Supervisor): boolean {
  try {
    return readdirSync(`/proc/${pid}/fd`).some((fd) => {
      const target = readlinkSync(`/proc/${pid}/fd/${fd}`);
      if (target !== supervisor.log && target !== stderrLog(supervisor)) return false;
      const position = /^pos:\s*(\d+)/m.exec(readFileSync(`/proc/${pid}/fdinfo/${fd}`, "utf8"));
      return Number(position?.[1]) === statSync(target).size;
    });
  } catch {
    return false;
  }
}

function bridgePids({ dir }: Supervisor): number[] {
  const path = join(dir, "pi.pids");
  return existsSync(path) ? readFileSync(path, "utf8").trim().split("\n").map(Number) : [];
}

function commandBridge({ dir }: Supervisor, launch: number, command: { stderr?: string; exit?: number }): void {
  const path = join(dir, `command.${launch}`);
  writeFileSync(`${path}.tmp`, JSON.stringify(command));
  renameSync(`${path}.tmp`, path);
}

function staleDetections({ log }: Supervisor): number {
  return readFileSync(log, "utf8").split("[bridge-supervisor] stale-ctx detected").length - 1;
}

function startSupervisor(): Supervisor {
  const dir = mkdtempSync(join(tmpdir(), "slack-watcher-"));
  const home = join(dir, "home");
  const bin = join(dir, "bin");
  const log = join(dir, "supervisor.log");
  const marker = randomUUID();
  mkdirSync(join(home, ".pi"), { recursive: true });
  mkdirSync(bin);
  writeFileSync(join(bin, "pi"), PI_STUB, { mode: 0o755 });
  writeFileSync(join(bin, "sleep"), SLEEP_STUB, { mode: 0o755 });
  writeFileSync(join(bin, "pkill"), PKILL_STUB, { mode: 0o755 });

  const child = spawn("bash", [SUPERVISOR], {
    env: {
      PATH: `${bin}:${process.env.PATH ?? ""}`,
      HOME: home,
      HARNESS: ROOT,
      LOG: log,
      GATEWAY_HEARTBEAT_INTERVAL: "2",
      GATEWAY_LOG_MAX_BYTES: String(LOG_MAX_BYTES),
      STUB_DIR: dir,
      REAL_SLEEP: realCommand("sleep"),
      REAL_PKILL: realCommand("pkill"),
      [MARKER_NAME]: marker,
    },
    stdio: "ignore",
  });
  const closed = new Promise<number | null>((resolve) => child.on("close", resolve));
  const supervisor = { child, closed, dir, home, log, marker };
  started.push(supervisor);
  return supervisor;
}

async function waitForLaunch(supervisor: Supervisor, launch: number, earlierTails: number[]): Promise<number[]> {
  await expect
    .poll(
      () =>
        bridgePids(supervisor).length === launch &&
        watcherTails(supervisor).some((pid) => !earlierTails.includes(pid) && hasReachedLogEnd(pid, supervisor)),
      { ...POLL, message: `bridge launch ${launch} has a watcher` },
    )
    .toBe(true);
  return watcherTails(supervisor);
}

function killMarkedProcesses(marker: string): number {
  const remaining = markedProcesses(marker);
  for (const { pid } of remaining) {
    try {
      process.kill(pid, "SIGKILL");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
    }
  }
  return remaining.length;
}

afterEach(async () => {
  for (const { dir, marker } of started.splice(0)) {
    await expect.poll(() => killMarkedProcesses(marker), { ...POLL, message: "processes of the test" }).toBe(0);
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("client-slack-supervise.sh stale-ctx watcher", () => {
  it("keeps one watcher across bridge restarts and none after SIGTERM", async () => {
    const supervisor = startSupervisor();
    let tails: number[] = [];
    for (const launch of [1, 2, 3]) {
      tails = await waitForLaunch(supervisor, launch, tails);
      commandBridge(supervisor, launch, { exit: 1 });
    }
    await waitForLaunch(supervisor, 4, tails);

    await expect.poll(() => watcherCommands(supervisor.marker), POLL).toHaveLength(3);
    expect(watcherTails(supervisor)).toHaveLength(1);

    supervisor.child.kill("SIGTERM");
    expect(await supervisor.closed).toBe(143);
    await expect.poll(() => watcherCommands(supervisor.marker), POLL).toEqual([]);
  }, TEST_TIMEOUT_MS);

  it("leaves no watcher after a clean bridge exit", async () => {
    const supervisor = startSupervisor();
    await waitForLaunch(supervisor, 1, []);
    commandBridge(supervisor, 1, { exit: 0 });

    expect(await supervisor.closed).toBe(0);
    await expect.poll(() => watcherCommands(supervisor.marker), POLL).toEqual([]);
  }, TEST_TIMEOUT_MS);

  it("restarts the bridge after one stale-ctx error and still stops on a later clean exit", async () => {
    const supervisor = startSupervisor();
    const staleFile = join(supervisor.home, ".pi/gateway/pi.stale");
    const tails = await waitForLaunch(supervisor, 1, []);
    const [firstBridge] = bridgePids(supervisor);
    commandBridge(supervisor, 1, { stderr: `${STALE_ERROR}\n` });

    await expect.poll(() => bridgePids(supervisor), { ...POLL, message: "bridge launches" }).toHaveLength(2);
    expect(markedProcesses(supervisor.marker).map(({ pid }) => pid)).not.toContain(firstBridge);
    expect(existsSync(staleFile), "stale file exists").toBe(true);
    expect(staleDetections(supervisor)).toBe(1);
    expect(existsSync(join(supervisor.dir, "pkill.log")), "pkill -f was called").toBe(false);
    await expect.poll(() => readFileSync(supervisor.log, "utf8"), POLL).toContain(STALE_ERROR);

    await waitForLaunch(supervisor, 2, tails);
    commandBridge(supervisor, 2, { exit: 0 });
    expect(await supervisor.closed).toBe(0);
    expect(bridgePids(supervisor)).toHaveLength(2);
  }, TEST_TIMEOUT_MS);

  it("restarts the bridge when it exits 0 right after the stale-ctx error", async () => {
    const supervisor = startSupervisor();
    await waitForLaunch(supervisor, 1, []);
    commandBridge(supervisor, 1, { stderr: `${STALE_ERROR}\n`, exit: 0 });

    await expect.poll(() => bridgePids(supervisor), { ...POLL, message: "bridge launches" }).toHaveLength(2);
    expect(staleDetections(supervisor)).toBe(1);
  }, TEST_TIMEOUT_MS);

  it("ignores chat text in the log that quotes the full stale-ctx error", async () => {
    const supervisor = startSupervisor();
    await waitForLaunch(supervisor, 1, []);
    appendFileSync(supervisor.log, `${STALE_ERROR}\r\n${COLORED_STALE_ERROR}`);
    commandBridge(supervisor, 1, { exit: 0 });

    await expect
      .poll(
        () => ({
          detections: staleDetections(supervisor),
          launches: bridgePids(supervisor).length,
          status: supervisor.child.exitCode,
        }),
        POLL,
      )
      .toEqual({ detections: 0, launches: 1, status: 0 });
  }, TEST_TIMEOUT_MS);

  it("empties the stderr log above the limit and still acts on a later stale-ctx error", async () => {
    const supervisor = startSupervisor();
    await waitForLaunch(supervisor, 1, []);
    commandBridge(supervisor, 1, { stderr: `${"x".repeat(LOG_MAX_BYTES)}\n` });
    await expect.poll(() => readFileSync(supervisor.log, "utf8"), POLL).toContain("x".repeat(1000));
    await expect
      .poll(() => statSync(stderrLog(supervisor), { throwIfNoEntry: false })?.size, {
        ...POLL,
        message: "stderr log size",
      })
      .toBe(0);

    commandBridge(supervisor, 1, { stderr: `${STALE_ERROR}\n` });
    await expect.poll(() => bridgePids(supervisor), { ...POLL, message: "bridge launches" }).toHaveLength(2);
    expect(staleDetections(supervisor)).toBe(1);
  }, TEST_TIMEOUT_MS);
});
