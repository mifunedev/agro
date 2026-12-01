import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, symlinkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../../..");
const SCRIPT = join(ROOT, ".agro/scripts/tailscaled.sh");

const fixtures: string[] = [];
afterEach(() => fixtures.splice(0).forEach((path) => rmSync(path, { recursive: true, force: true })));

interface Options {
  answersAfter?: number;
  tailscaledIn?: "path" | "prefix" | "none";
  systemd?: boolean;
  sudoOk?: boolean;
  hasSession?: boolean;
  newSession?: "ok" | "raced" | "failed";
  existingUnit?: (tailscaled: string, home: string) => string;
  attempts?: number;
  decoy?: boolean;
  hang?: boolean;
  timeoutAs?: "timeout" | "gtimeout" | "none";
}

const TOOLS = ["bash", "cat", "cp", "id", "install", "mktemp", "rm", "sleep", "timeout", "touch"];
const toolPaths = Object.fromEntries(
  TOOLS.map((tool) => [tool, execFileSync("sh", ["-c", `command -v ${tool}`], { encoding: "utf8" }).trim()]),
);

function stub(path: string, body: string): void {
  writeFileSync(path, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(path, 0o755);
}

function run(opts: Options = {}) {
  const temp = mkdtempSync(join(tmpdir(), "tailscaled-"));
  fixtures.push(temp);
  const bin = join(temp, "bin");
  const home = join(temp, "home");
  const prefix = join(temp, "prefix");
  const log = join(temp, "calls.log");
  const counter = join(temp, "count");
  const installed = join(temp, "installed.unit");
  const unitPath = join(temp, "unit", "agro-tailscaled.service");
  const systemdDir = join(temp, "run-systemd");
  const tools = join(temp, "tools");
  const marker = join(temp, "session-created");
  const argvFile = join(temp, "new-session.argv");
  mkdirSync(bin);
  mkdirSync(tools);
  const timeoutAs = opts.timeoutAs ?? "timeout";
  for (const tool of TOOLS) {
    if (tool !== "timeout") symlinkSync(toolPaths[tool], join(tools, tool));
    else if (timeoutAs !== "none") symlinkSync(toolPaths[tool], join(tools, timeoutAs));
  }
  mkdirSync(home);
  mkdirSync(join(prefix, "bin"), { recursive: true });
  mkdirSync(join(temp, "unit"));
  if (opts.systemd) mkdirSync(systemdDir);

  stub(
    join(bin, "tailscale"),
    `echo "tailscale $*" >> "$CALL_LOG"
[ -n "$TAILSCALE_HANG" ] && exec sleep 30
n=$(( $(cat "$COUNTER" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$COUNTER"
[ "$n" -ge "$ANSWERS_AFTER" ]`,
  );
  for (const name of ["tmux", "sudo", "systemctl"]) {
    const extra =
      name === "tmux"
        ? `if [ "$1" = has-session ]; then [ -e "$SESSION_MARKER" ] && exit 0; exit "$HAS_SESSION_EXIT"; fi
printf '%s\\0' "$@" > "$NEW_SESSION_ARGV"
case "$NEW_SESSION" in raced) touch "$SESSION_MARKER"; exit 1 ;; failed) exit 1 ;; esac
exit 0`
        : name === "sudo"
          ? `[ "$2" = true ] && exit "$SUDO_TRUE_EXIT"
[ "$2" = install ] && cp "$5" "$INSTALLED"
exit 0`
          : "exit 0";
    stub(join(bin, name), `echo "${name} $*" >> "$CALL_LOG"\n${extra}`);
  }
  const where = opts.tailscaledIn ?? "path";
  const tailscaled = where === "prefix" ? join(prefix, "bin", "tailscaled") : join(bin, "tailscaled");
  if (where !== "none") stub(tailscaled, `echo "tailscaled $*" >> "$CALL_LOG"`);
  if (opts.decoy) stub(join(bin, "tailscaled"), `echo "decoy $*" >> "$CALL_LOG"`);
  if (opts.existingUnit) writeFileSync(unitPath, opts.existingUnit(tailscaled, home));

  const result = spawnSync(toolPaths.bash, [SCRIPT], {
    encoding: "utf8",
    timeout: 20_000,
    env: {
      ...(opts.hang ? { TAILSCALE_HANG: "1", TAILSCALED_LIVENESS_TIMEOUT: "1" } : {}),
      PATH: `${bin}:${tools}`,
      SESSION_MARKER: marker,
      NEW_SESSION_ARGV: argvFile,
      NEW_SESSION: opts.newSession ?? "ok",
      HOME: home,
      NPM_USER_PREFIX: prefix,
      CALL_LOG: log,
      COUNTER: counter,
      INSTALLED: installed,
      ANSWERS_AFTER: String(opts.answersAfter ?? 1),
      HAS_SESSION_EXIT: opts.hasSession ? "0" : "1",
      SUDO_TRUE_EXIT: opts.sudoOk === false ? "1" : "0",
      SYSTEMD_RUN_DIR: systemdDir,
      TAILSCALED_UNIT_PATH: unitPath,
      TAILSCALED_WAIT_ATTEMPTS: String(opts.attempts ?? 3),
    },
  });
  const calls = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
  const newSessionArgv = existsSync(argvFile) ? readFileSync(argvFile, "utf8").split("\0").slice(0, -1) : [];
  return { result, calls, newSessionArgv, temp, home, tailscaled, unitPath, installed: existsSync(installed) ? readFileSync(installed, "utf8") : undefined };
}

const user = execFileSync("id", ["-un"], { encoding: "utf8" }).trim();
const group = execFileSync("id", ["-gn"], { encoding: "utf8" }).trim();

function expectedUnit(tailscaled: string, home: string): string {
  return `[Unit]
Description=AGRO userspace Tailscale daemon
After=network-online.target
Wants=network-online.target
Conflicts=tailscaled.service
ConditionPathExists=${tailscaled}

[Service]
Type=simple
User=${user}
Group=${group}
WorkingDirectory=${home}
Environment=HOME=${home}
RuntimeDirectory=tailscale
RuntimeDirectoryMode=0755
ExecStartPre=/usr/bin/install -d -m 0700 ${home}/.tailscale
ExecStart=${tailscaled} --tun=userspace-networking --statedir=${home}/.tailscale
Restart=on-failure

[Install]
WantedBy=multi-user.target
`;
}

const startCalls = (calls: string[]) => calls.filter((c) => /^(tmux|sudo|systemctl) /.test(c));

describe("tailscaled.sh", () => {
  it("parses as valid bash", () => {
    execFileSync("bash", ["-n", SCRIPT]);
  });

  it("checks liveness with `tailscale version --daemon`, never `tailscale status`", () => {
    const text = readFileSync(SCRIPT, "utf8");
    expect(text).toContain("tailscale version --daemon");
    expect(text).not.toMatch(/tailscale\s+status/);
  });

  it("never runs tailscale up, login, or serve", () => {
    expect(readFileSync(SCRIPT, "utf8")).not.toMatch(/tailscale\s+(up|login|serve)\b/);
  });

  it("exits 0 without tmux, sudo, or systemctl when the daemon answers", () => {
    const { result, calls } = run({ answersAfter: 1, systemd: true });
    expect(result.status).toBe(0);
    expect(calls).toEqual(["tailscale version --daemon"]);
  });

  it("prints one line and exits 0 when no tailscaled binary is installed", () => {
    const { result, calls } = run({ answersAfter: 99, tailscaledIn: "none" });
    expect(result.status).toBe(0);
    expect(result.stdout.trim().split("\n")).toHaveLength(1);
    expect(startCalls(calls)).toEqual([]);
  });

  it("installs and enables the systemd unit with passwordless sudo", () => {
    const { result, calls, tailscaled, home, unitPath, installed } = run({ answersAfter: 2, systemd: true });
    expect(result.status).toBe(0);
    const sudo = startCalls(calls);
    expect(sudo[0]).toBe("sudo -n true");
    expect(sudo[1]).toMatch(new RegExp(`^sudo -n install -m 0644 \\S+ ${unitPath}$`));
    expect(sudo.slice(2)).toEqual([
      "sudo -n systemctl daemon-reload",
      "sudo -n systemctl enable --now agro-tailscaled.service",
    ]);
    expect(installed).toBe(expectedUnit(tailscaled, home));
    expect(calls.some((c) => c.startsWith("tmux "))).toBe(false);
  });

  it("skips install and daemon-reload when the unit text is unchanged", () => {
    const { result, calls } = run({ answersAfter: 2, systemd: true, existingUnit: expectedUnit });
    expect(result.status).toBe(0);
    expect(startCalls(calls)).toEqual(["sudo -n true", "sudo -n systemctl enable --now agro-tailscaled.service"]);
  });

  it("starts the tmux session when systemd is absent", () => {
    const { result, calls, newSessionArgv, tailscaled, home } = run({ answersAfter: 2, tailscaledIn: "prefix" });
    expect(result.status).toBe(0);
    expect(startCalls(calls).map((c) => c.split(" ").slice(0, 2).join(" "))).toEqual([
      "tmux has-session",
      "tmux new-session",
    ]);
    expect(calls[1]).toBe("tmux has-session -t =agent-tailscaled");
    expect(newSessionArgv.slice(0, 6)).toEqual(["new-session", "-d", "-s", "agent-tailscaled", "bash", "-c"]);
    expect(newSessionArgv.slice(7)).toEqual([
      "tailscaled",
      "2",
      tailscaled,
      "--tun=userspace-networking",
      `--statedir=${home}/.tailscale`,
    ]);
    expect(statSync(join(home, ".tailscale")).mode & 0o777).toBe(0o700);
  });

  it("runs tailscaled in a restart loop inside the tmux session", () => {
    const { newSessionArgv, temp } = run({ answersAfter: 2 });
    const runs = join(temp, "runs");
    const daemon = join(temp, "exiting-tailscaled");
    stub(
      daemon,
      `n=$(( $(cat "${runs}" 2>/dev/null || echo 0) + 1 )); echo "$n" > "${runs}"
echo "daemon run $n: $*"
[ "$n" -ge 2 ] && kill "$PPID"
exit 3`,
    );
    const [, , , , , flag, loop, name, , , ...args] = newSessionArgv;
    const loopRun = spawnSync(toolPaths.bash, [flag, loop, name, "0", daemon, ...args], {
      encoding: "utf8",
      timeout: 5_000,
      env: { PATH: Object.values(toolPaths).map((p) => p.replace(/\/[^/]+$/, "")).join(":") },
    });
    expect(loopRun.error).toBeUndefined();
    expect(readFileSync(runs, "utf8").trim()).toBe("2");
    expect(loopRun.stdout).toContain("daemon run 1: --tun=userspace-networking");
    expect(loopRun.stdout).toContain("tailscaled exited 3; restarting in 0s");
    expect(loopRun.stdout).toContain("daemon run 2:");
  });

  it("falls back to tmux when systemd exists but sudo needs a password", () => {
    const { result, calls } = run({ answersAfter: 2, systemd: true, sudoOk: false });
    expect(result.status).toBe(0);
    const starts = startCalls(calls);
    expect(starts[0]).toBe("sudo -n true");
    expect(starts.slice(1).every((c) => c.startsWith("tmux "))).toBe(true);
    expect(starts.some((c) => c.startsWith("tmux new-session"))).toBe(true);
  });

  it("starts no second tmux session when agent-tailscaled exists", () => {
    const { result, calls } = run({ answersAfter: 2, hasSession: true });
    expect(result.status).toBe(0);
    expect(startCalls(calls)).toEqual(["tmux has-session -t =agent-tailscaled"]);
  });

  it("tolerates a concurrent run that created the session first", () => {
    const { result, calls } = run({ answersAfter: 2, newSession: "raced" });
    expect(result.status).toBe(0);
    expect(startCalls(calls).map((c) => c.split(" ").slice(0, 2).join(" "))).toEqual([
      "tmux has-session",
      "tmux new-session",
      "tmux has-session",
    ]);
  });

  it("exits nonzero when tmux new-session fails and no session exists", () => {
    const { result, calls } = run({ answersAfter: 2, newSession: "failed" });
    expect(result.status).not.toBe(0);
    expect(calls.filter((c) => c === "tailscale version --daemon")).toHaveLength(1);
  });

  it("prefers the AGRO-installed tailscaled over an earlier PATH copy", () => {
    const { result, calls, tailscaled } = run({ answersAfter: 2, tailscaledIn: "prefix", decoy: true });
    expect(result.status).toBe(0);
    expect(calls.find((c) => c.startsWith("tmux new-session"))).toContain(` ${tailscaled} `);
  });

  it("bounds each liveness call so a stuck daemon cannot block the start", () => {
    const started = Date.now();
    const { result, calls } = run({ hang: true, attempts: 2 });
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(calls.filter((c) => c === "tailscale version --daemon")).toHaveLength(3);
  });

  it("bounds each liveness call with gtimeout when timeout is absent", () => {
    const started = Date.now();
    const { result, calls } = run({ hang: true, attempts: 2, timeoutAs: "gtimeout" });
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(calls.filter((c) => c === "tailscale version --daemon")).toHaveLength(3);
  });

  it("detects a running daemon without timeout or gtimeout and starts nothing", () => {
    const { result, calls } = run({ answersAfter: 1, systemd: true, timeoutAs: "none" });
    expect(result.status).toBe(0);
    expect(calls).toEqual(["tailscale version --daemon"]);
  });

  it("waits for the daemon and exits 0 on the first answer", () => {
    const { result, calls } = run({ answersAfter: 3, attempts: 5 });
    expect(result.status).toBe(0);
    expect(calls.filter((c) => c === "tailscale version --daemon")).toHaveLength(3);
  });

  it("prints the tmux debug command and exits 1 when the daemon never answers", () => {
    const { result, calls } = run({ answersAfter: 99, attempts: 2 });
    expect(result.status).toBe(1);
    expect(calls.filter((c) => c === "tailscale version --daemon")).toHaveLength(3);
    expect(result.stderr).toContain("tmux capture-pane -pt agent-tailscaled");
  });

  it("prints the journalctl debug command and exits 1 when the systemd daemon never answers", () => {
    const { result } = run({ answersAfter: 99, attempts: 2, systemd: true });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("journalctl -u agro-tailscaled.service");
  });

  it("runs no tailscale up, login, or serve in any path", () => {
    const all = [
      run({ answersAfter: 2, systemd: true }),
      run({ answersAfter: 2 }),
      run({ answersAfter: 99, attempts: 1 }),
    ].flatMap((r) => r.calls);
    expect(all.some((c) => /^tailscale (up|login|serve)/.test(c))).toBe(false);
  });
});
