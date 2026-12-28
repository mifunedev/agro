import { execFileSync, spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { loadRequiredBotScopes } from "../slack-preflight.mjs";

const ROOT = join(import.meta.dirname, "../../..");
const SLACK_LOCK = join(ROOT, ".agro/scripts/slack-lock.sh");
const GATEWAY = join(ROOT, ".agro/scripts/gateway.sh");
const SUPERVISOR = join(ROOT, ".devcontainer/client-slack-supervise.sh");
const REQUIRED_BOT_SCOPES = loadRequiredBotScopes(join(ROOT, ".pi/install/slack-manifest.yaml"));

const tempDirs: string[] = [];
const spawnedPids: number[] = [];
let slackApiUrl = "";
let slackServer: Server | null = null;

beforeAll(async () => {
  slackServer = createServer((req, res) => {
    if (req.url === "/auth.test") {
      res.writeHead(200, {
        "content-type": "application/json",
        "x-oauth-scopes": REQUIRED_BOT_SCOPES.join(","),
      });
      res.end(JSON.stringify({ ok: true, team: "agro-test", user: "agro" }));
      return;
    }
    if (req.url === "/apps.connections.open") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, url: "wss://wss-primary.slack.com/link/?ticket=test" }));
      return;
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "not_found" }));
  });
  await new Promise<void>((resolve, reject) => {
    slackServer!.on("error", reject);
    slackServer!.listen(0, "127.0.0.1", () => {
      const addr = slackServer!.address();
      if (!addr || typeof addr === "string") {
        reject(new Error("Expected TCP address"));
        return;
      }
      slackApiUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  if (slackServer) {
    await new Promise<void>((resolve) => slackServer!.close(() => resolve()));
    slackServer = null;
  }
});

afterEach(() => {
  for (const pid of spawnedPids.splice(0)) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {}
  }
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function makeTempDir(prefix = "slack-lock-"): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function deadPid(): number {
  const child = spawnSync("bash", ["-c", "exit 0"]);
  return child.pid;
}

function spawnBash(
  script: string,
  env: NodeJS.ProcessEnv,
): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn("bash", ["-c", script], {
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

async function waitForCondition(check: () => boolean, timeoutMs = 5000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (check()) return true;
    await new Promise((r) => setTimeout(r, 25));
  }
  return check();
}

function parseMeta(metaPath: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync(metaPath, "utf8").split("\n")) {
    const eq = line.indexOf("=");
    if (eq > 0) out[line.slice(0, eq)] = line.slice(eq + 1);
  }
  return out;
}

function gatewayLockFixture() {
  const temp = makeTempDir("slack-lock-gw-");
  const harness = join(temp, "harness");
  const home = join(temp, "home");
  const bin = join(temp, "bin");
  const tmuxLog = join(temp, "tmux-calls");
  const piLog = join(temp, "pi-calls");
  const sessionsFile = join(temp, "tmux-sessions");
  mkdirSync(join(harness, ".devcontainer"), { recursive: true });
  mkdirSync(join(harness, ".agro", "scripts"), { recursive: true });
  mkdirSync(join(harness, ".pi"), { recursive: true });
  mkdirSync(home, { recursive: true });
  mkdirSync(bin, { recursive: true });
  writeFileSync(sessionsFile, "");

  writeFileSync(
    join(harness, ".pi", "msg-bridge.json"),
    JSON.stringify({ autoConnect: true, auth: { trustedUsers: [] } }),
  );
  cpSync(join(ROOT, ".devcontainer/seed-msg-bridge.sh"), join(harness, ".devcontainer/seed-msg-bridge.sh"));
  cpSync(SLACK_LOCK, join(harness, ".agro/scripts/slack-lock.sh"));
  cpSync(SUPERVISOR, join(harness, ".devcontainer/client-slack-supervise.sh"));

  writeFileSync(
    join(bin, "tmux"),
    [
      "#!/usr/bin/env bash",
      'printf "%s\\n" "$*" >> "$TMUX_LOG"',
      'case "$1" in',
      '  ls) cat "$SESSIONS_FILE" ;;',
      '  kill-session) grep -Fxv "$3" "$SESSIONS_FILE" > "$SESSIONS_FILE.next" || true; mv "$SESSIONS_FILE.next" "$SESSIONS_FILE" ;;',
      '  new-session) printf "%s\\n" "$4" >> "$SESSIONS_FILE"; bash -c "${!#}" ;;',
      "  pipe-pane) exit 0 ;;",
      "esac",
      "exit 0",
      "",
    ].join("\n"),
    { mode: 0o755 },
  );
  writeFileSync(
    join(bin, "pi"),
    [
      "#!/usr/bin/env bash",
      'printf "pid=%s lock_exists=%s bridge_lock_exists=%s\\n" "$$" "$([ -d "$HOME/.pi/gateway/slack.owner.lock" ] && echo yes || echo no)" "$([ -e "$HOME/.pi/msg-bridge.lock" ] && echo yes || echo no)" >> "$PI_LOG"',
      "exit 0",
      "",
    ].join("\n"),
    { mode: 0o755 },
  );
  writeFileSync(join(bin, "npm"), "#!/usr/bin/env bash\nexit 0\n", { mode: 0o755 });

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH ?? ""}`,
    HOME: home,
    HARNESS: harness,
    TMUX_LOG: tmuxLog,
    PI_LOG: piLog,
    SESSIONS_FILE: sessionsFile,
    SLACK_API_BASE_URL: slackApiUrl,
    PI_SLACK_APP_TOKEN: "xapp-lock-test",
    PI_SLACK_BOT_TOKEN: "xoxb-lock-test",
  };
  delete env.HERDR_TAB;
  delete env.HERDR_PANE;
  delete env.HERDR_WORKSPACE;

  return { temp, harness, home, bin, tmuxLog, piLog, sessionsFile, env };
}

describe("US-009: atomic Slack ownership lock (slack-lock.sh)", () => {
  it("parses as valid bash", () => {
    execFileSync("bash", ["-n", SLACK_LOCK]);
  });

  it("allows exactly one winner under concurrent mkdir contention and prints active owner metadata to losers", async () => {
    const home = makeTempDir("slack-lock-race-");
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      HOME: home,
      HERDR_TAB: "tab-race",
    };

    const racerScript = `
      . "${SLACK_LOCK}"
      if slack_lock_acquire foreground "$$"; then
        echo "WON:$$"
        sleep 0.6
        slack_lock_release "$$"
        exit 0
      fi
      exit 1
    `;

    const results = await Promise.all(Array.from({ length: 8 }, () => spawnBash(racerScript, env)));
    const winners = results.filter((r) => r.status === 0);
    const losers = results.filter((r) => r.status !== 0);

    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(7);

    const winnerPid = winners[0].stdout.trim().replace(/^WON:/, "");
    expect(winnerPid).toMatch(/^\d+$/);

    for (const loser of losers) {
      expect(loser.stderr).toContain("mode=foreground");
      expect(loser.stderr).toContain(`pid=${winnerPid}`);
      expect(loser.stderr).toContain("owner=herdr:tab-race");
      expect(loser.stderr).toContain("started_at=");
    }

    expect(existsSync(join(home, ".pi", "gateway", "slack.owner.lock"))).toBe(false);
  });

  it("writes mode, pid, owner, and UTC started_at metadata inside slack.owner.lock", () => {
    const home = makeTempDir("slack-lock-meta-");
    const result = spawnSync(
      "bash",
      [
        "-c",
        `. "${SLACK_LOCK}" && slack_lock_acquire foreground "$$" && cat "$HOME/.pi/gateway/slack.owner.lock/meta" && slack_lock_release "$$"`,
      ],
      {
        encoding: "utf8",
        env: { ...process.env, HOME: home, HERDR_PANE: "pane-42" },
      },
    );
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("mode=foreground");
    expect(result.stdout).toMatch(/^pid=\d+$/m);
    expect(result.stdout).toContain("owner=herdr:pane-42");
    expect(result.stdout).toMatch(/^started_at=\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/m);
  });

  it("reclaims a stale dead-PID lock atomically under concurrent contention", async () => {
    const home = makeTempDir("slack-lock-stale-");
    const lockDir = join(home, ".pi", "gateway", "slack.owner.lock");
    mkdirSync(lockDir, { recursive: true });
    const stalePid = deadPid();
    writeFileSync(
      join(lockDir, "meta"),
      `mode=foreground\npid=${stalePid}\nowner=herdr:dead\nstarted_at=2026-01-01T00:00:00Z\n`,
    );

    const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, HERDR_TAB: "tab-reclaim" };
    const racerScript = `
      . "${SLACK_LOCK}"
      if slack_lock_acquire foreground "$$"; then
        echo "RECLAIMED:$$"
        sleep 0.5
        slack_lock_release "$$"
        exit 0
      fi
      exit 1
    `;

    const results = await Promise.all(Array.from({ length: 6 }, () => spawnBash(racerScript, env)));
    const winners = results.filter((r) => r.status === 0);
    const losers = results.filter((r) => r.status !== 0);

    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(5);
    const winnerPid = winners[0].stdout.trim().replace(/^RECLAIMED:/, "");
    expect(winnerPid).not.toBe(String(stalePid));
    for (const loser of losers) {
      expect(loser.stderr).toContain(`pid=${winnerPid}`);
      expect(loser.stderr).toContain("owner=herdr:tab-reclaim");
    }
  });
});

describe("US-009: gateway.sh foreground vs --headless ownership lock", () => {
  it("runs `gateway slack` in foreground without tmux, removes msg-bridge.lock after lock acquire, and releases lock on exit", async () => {
    const t = gatewayLockFixture();
    mkdirSync(join(t.home, ".pi"), { recursive: true });
    writeFileSync(join(t.home, ".pi", "msg-bridge.lock"), "stale-bridge-lock\n");

    const result = await spawnBash(`bash "${GATEWAY}" slack`, { ...t.env, HERDR_TAB: "tab-fg" });
    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(t.tmuxLog)).toBe(false);
    expect(readFileSync(t.piLog, "utf8")).toContain("lock_exists=yes bridge_lock_exists=no");
    expect(existsSync(join(t.home, ".pi", "gateway", "slack.owner.lock"))).toBe(false);
    expect(existsSync(join(t.home, ".pi", "msg-bridge.lock"))).toBe(false);
  });

  it.each([
    ["foreground", ["slack"]],
    ["headless", ["slack", "--headless"]],
  ])("preserves slack.owner.lock and msg-bridge.lock when a live owner blocks %s launch", async (_label, args) => {
    const t = gatewayLockFixture();
    const lockDir = join(t.home, ".pi", "gateway", "slack.owner.lock");
    mkdirSync(lockDir, { recursive: true });
    const metaContent = [
      "mode=foreground",
      `pid=${process.pid}`,
      "owner=herdr:live-owner",
      "started_at=2026-04-16T12:00:00Z",
      "",
    ].join("\n");
    writeFileSync(join(lockDir, "meta"), metaContent);
    writeFileSync(join(t.home, ".pi", "msg-bridge.lock"), "active-bridge-lock\n");

    const result = await spawnBash(`bash "${GATEWAY}" ${args.join(" ")}`, t.env);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("mode=foreground");
    expect(result.stderr).toContain(`pid=${process.pid}`);
    expect(result.stderr).toContain("owner=herdr:live-owner");
    expect(result.stderr).toContain("started_at=2026-04-16T12:00:00Z");
    expect(readFileSync(join(lockDir, "meta"), "utf8")).toBe(metaContent);
    expect(readFileSync(join(t.home, ".pi", "msg-bridge.lock"), "utf8")).toBe("active-bridge-lock\n");
    expect(existsSync(t.piLog)).toBe(false);
    expect(existsSync(t.tmuxLog)).toBe(false);
  });

  it("starts client-slack-pi tmux session only when --headless is passed", async () => {
    const t = gatewayLockFixture();
    const result = await spawnBash(`bash "${GATEWAY}" slack --headless`, t.env);
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(t.tmuxLog, "utf8")).toContain("new-session -d -s client-slack-pi");
    expect(readFileSync(t.piLog, "utf8")).toContain("lock_exists=yes bridge_lock_exists=no");
    expect(existsSync(join(t.home, ".pi", "gateway", "slack.owner.lock"))).toBe(false);
  });

  it("explicitly releases slack.owner.lock on --headless --stop and --headless --restart even if supervisor died without running its trap", async () => {
    const t = gatewayLockFixture();
    const lockDir = join(t.home, ".pi", "gateway", "slack.owner.lock");
    mkdirSync(lockDir, { recursive: true });
    writeFileSync(
      join(lockDir, "meta"),
      `mode=headless\npid=${process.pid}\nowner=client-slack-pi\nstarted_at=2026-04-16T12:00:00Z\n`,
    );
    writeFileSync(t.sessionsFile, "client-slack-pi\n");

    const stopRes = await spawnBash(`bash "${GATEWAY}" slack --headless --stop`, t.env);
    expect(stopRes.status, stopRes.stderr).toBe(0);
    expect(existsSync(lockDir)).toBe(false);

    mkdirSync(lockDir, { recursive: true });
    writeFileSync(
      join(lockDir, "meta"),
      `mode=headless\npid=${process.pid}\nowner=client-slack-pi\nstarted_at=2026-04-16T12:00:00Z\n`,
    );
    writeFileSync(t.sessionsFile, "client-slack-pi\n");

    const restartRes = await spawnBash(`bash "${GATEWAY}" slack --headless --restart`, t.env);
    expect(restartRes.status, restartRes.stderr).toBe(0);
    expect(readFileSync(t.tmuxLog, "utf8")).toContain("kill-session -t client-slack-pi");
    expect(readFileSync(t.piLog, "utf8")).toContain("lock_exists=yes");
    expect(existsSync(lockDir)).toBe(false);
  });
});

describe("US-009: client-slack-supervise.sh supervisor PID lock and signal traps", () => {
  it.each(["SIGINT", "SIGTERM", "SIGHUP"] as const)(
    "records supervisor PID in slack.owner.lock and releases it on %s",
    async (signal) => {
      const temp = makeTempDir("slack-sup-sig-");
      const home = join(temp, "home");
      const bin = join(temp, "bin");
      const log = join(temp, "supervisor.log");
      mkdirSync(join(home, ".pi"), { recursive: true });
      mkdirSync(bin, { recursive: true });
      writeFileSync(join(home, ".pi", "msg-bridge.lock"), "stale-lock\n");
      writeFileSync(join(bin, "pi"), "#!/usr/bin/env bash\nexec sleep 30\n", { mode: 0o755 });

      const child = spawn("bash", [SUPERVISOR], {
        env: {
          ...process.env,
          HOME: home,
          HARNESS: ROOT,
          PATH: `${bin}:${process.env.PATH ?? ""}`,
          LOG: log,
          GATEWAY_HEARTBEAT_INTERVAL: "60",
        },
        stdio: ["ignore", "pipe", "pipe"],
      });
      if (child.pid) spawnedPids.push(child.pid);

      const metaPath = join(home, ".pi", "gateway", "slack.owner.lock", "meta");
      const acquired = await waitForCondition(() => existsSync(metaPath), 5000);
      expect(acquired).toBe(true);

      const bridgeLock = join(home, ".pi", "msg-bridge.lock");
      expect(await waitForCondition(() => !existsSync(bridgeLock), 5000)).toBe(true);

      const meta = parseMeta(metaPath);
      expect(meta.mode).toBe("headless");
      expect(meta.pid).toBe(String(child.pid));
      expect(meta.owner).toBe("client-slack-pi");
      expect(meta.started_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
      expect(existsSync(join(home, ".pi", "msg-bridge.lock"))).toBe(false);

      const exited = new Promise<number | null>((resolve) => {
        child.on("close", (code) => resolve(code));
      });
      child.kill(signal);
      await exited;

      expect(existsSync(join(home, ".pi", "gateway", "slack.owner.lock"))).toBe(false);
    },
  );

  it("releases slack.owner.lock on clean exit (EXIT trap)", async () => {
    const temp = makeTempDir("slack-sup-exit-");
    const home = join(temp, "home");
    const bin = join(temp, "bin");
    const log = join(temp, "supervisor.log");
    const observedMeta = join(temp, "observed-meta");
    mkdirSync(join(home, ".pi"), { recursive: true });
    mkdirSync(bin, { recursive: true });
    writeFileSync(
      join(bin, "pi"),
      `#!/usr/bin/env bash\ncat "$HOME/.pi/gateway/slack.owner.lock/meta" > "${observedMeta}"\nexit 0\n`,
      { mode: 0o755 },
    );

    const res = spawnSync("bash", [SUPERVISOR], {
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: home,
        HARNESS: ROOT,
        PATH: `${bin}:${process.env.PATH ?? ""}`,
        LOG: log,
        GATEWAY_HEARTBEAT_INTERVAL: "60",
      },
    });
    expect(res.status, res.stderr).toBe(0);
    expect(readFileSync(observedMeta, "utf8")).toContain("mode=headless");
    expect(existsSync(join(home, ".pi", "gateway", "slack.owner.lock"))).toBe(false);
  });

  it("preserves slack.owner.lock and msg-bridge.lock when another live owner holds the lock", () => {
    const temp = makeTempDir("slack-sup-busy-");
    const home = join(temp, "home");
    const bin = join(temp, "bin");
    const lockDir = join(home, ".pi", "gateway", "slack.owner.lock");
    mkdirSync(lockDir, { recursive: true });
    mkdirSync(bin, { recursive: true });
    const metaContent = `mode=foreground\npid=${process.pid}\nowner=herdr:busy\nstarted_at=2026-04-16T12:00:00Z\n`;
    writeFileSync(join(lockDir, "meta"), metaContent);
    writeFileSync(join(home, ".pi", "msg-bridge.lock"), "do-not-delete\n");
    writeFileSync(join(bin, "pi"), "#!/usr/bin/env bash\nexit 0\n", { mode: 0o755 });

    const res = spawnSync("bash", [SUPERVISOR], {
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: home,
        HARNESS: ROOT,
        PATH: `${bin}:${process.env.PATH ?? ""}`,
        LOG: join(temp, "supervisor.log"),
      },
    });
    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain(`pid=${process.pid}`);
    expect(res.stderr).toContain("owner=herdr:busy");
    expect(readFileSync(join(lockDir, "meta"), "utf8")).toBe(metaContent);
    expect(readFileSync(join(home, ".pi", "msg-bridge.lock"), "utf8")).toBe("do-not-delete\n");
  });
});

describe("US-010: EXIT, INT, and TERM traps release slack.owner.lock only when recorded pid matches", () => {
  it("preserves slack.owner.lock on foreground gateway.sh exit if a different PID owns the lock", async () => {
    const t = gatewayLockFixture();
    const otherMeta = `mode=foreground\npid=${process.pid}\nowner=herdr:other-owner\nstarted_at=2026-04-16T12:00:00Z\n`;
    writeFileSync(
      join(t.bin, "pi"),
      [
        "#!/usr/bin/env bash",
        `printf 'mode=foreground\\npid=%s\\nowner=herdr:other-owner\\nstarted_at=2026-04-16T12:00:00Z\\n' "${process.pid}" > "$HOME/.pi/gateway/slack.owner.lock/meta"`,
        "exit 0",
        "",
      ].join("\n"),
      { mode: 0o755 },
    );

    const result = await spawnBash(`bash "${GATEWAY}" slack`, t.env);
    expect(result.status, result.stderr).toBe(0);
    const metaPath = join(t.home, ".pi", "gateway", "slack.owner.lock", "meta");
    expect(existsSync(metaPath)).toBe(true);
    expect(readFileSync(metaPath, "utf8")).toBe(otherMeta);
  });

  it.each(["EXIT", "SIGINT", "SIGTERM"] as const)(
    "releases slack.owner.lock on %s when recorded pid matches owning process",
    async (trigger) => {
      const home = makeTempDir("slack-trap-own-");
      const lockDir = join(home, ".pi", "gateway", "slack.owner.lock");
      const metaPath = join(lockDir, "meta");
      const readyFile = join(home, "ready");

      const script =
        trigger === "EXIT"
          ? `
            . "${SLACK_LOCK}"
            slack_lock_acquire foreground "$$" || exit 1
            trap 'slack_lock_release "$$"' EXIT
            trap 'slack_lock_release "$$"; exit 130' INT
            trap 'slack_lock_release "$$"; exit 143' TERM
            exit 0
          `
          : `
            . "${SLACK_LOCK}"
            slack_lock_acquire foreground "$$" || exit 1
            trap 'kill "$S" 2>/dev/null || true; slack_lock_release "$$"' EXIT
            trap 'kill "$S" 2>/dev/null || true; slack_lock_release "$$"; exit 130' INT
            trap 'kill "$S" 2>/dev/null || true; slack_lock_release "$$"; exit 143' TERM
            touch "${readyFile}"
            sleep 30 </dev/null >/dev/null 2>&1 &
            S=$!
            wait "$S"
          `;

      if (trigger === "EXIT") {
        const res = await spawnBash(script, { ...process.env, HOME: home });
        expect(res.status, res.stderr).toBe(0);
        expect(existsSync(lockDir)).toBe(false);
        return;
      }

      const child = spawn("bash", ["-c", script], {
        env: { ...process.env, HOME: home },
        stdio: ["ignore", "pipe", "pipe"],
      });
      if (child.pid) spawnedPids.push(child.pid);

      expect(await waitForCondition(() => existsSync(readyFile) && existsSync(metaPath), 5000)).toBe(true);
      expect(parseMeta(metaPath).pid).toBe(String(child.pid));

      const exited = new Promise<number | null>((resolve) => child.on("close", resolve));
      child.kill(trigger);
      const code = await exited;
      expect(code).toBe(trigger === "SIGINT" ? 130 : 143);
      expect(existsSync(lockDir)).toBe(false);
    },
  );

  it.each(["EXIT", "SIGINT", "SIGTERM"] as const)(
    "preserves slack.owner.lock on %s when recorded pid belongs to a different owner",
    async (trigger) => {
      const home = makeTempDir("slack-trap-foreign-");
      const lockDir = join(home, ".pi", "gateway", "slack.owner.lock");
      const metaPath = join(lockDir, "meta");
      const readyFile = join(home, "ready");
      const foreignMeta = `mode=foreground\npid=${process.pid}\nowner=herdr:foreign\nstarted_at=2026-04-16T12:00:00Z\n`;
      const writeForeign = `printf 'mode=foreground\\npid=%s\\nowner=herdr:foreign\\nstarted_at=2026-04-16T12:00:00Z\\n' "${process.pid}" > "${metaPath}"`;

      const script =
        trigger === "EXIT"
          ? `
            . "${SLACK_LOCK}"
            slack_lock_acquire foreground "$$" || exit 1
            trap 'slack_lock_release "$$"' EXIT
            trap 'slack_lock_release "$$"; exit 130' INT
            trap 'slack_lock_release "$$"; exit 143' TERM
            ${writeForeign}
            exit 0
          `
          : `
            . "${SLACK_LOCK}"
            slack_lock_acquire foreground "$$" || exit 1
            trap 'kill "$S" 2>/dev/null || true; slack_lock_release "$$"' EXIT
            trap 'kill "$S" 2>/dev/null || true; slack_lock_release "$$"; exit 130' INT
            trap 'kill "$S" 2>/dev/null || true; slack_lock_release "$$"; exit 143' TERM
            ${writeForeign}
            touch "${readyFile}"
            sleep 30 </dev/null >/dev/null 2>&1 &
            S=$!
            wait "$S"
          `;

      if (trigger === "EXIT") {
        const res = await spawnBash(script, { ...process.env, HOME: home });
        expect(res.status, res.stderr).toBe(0);
        expect(existsSync(metaPath)).toBe(true);
        expect(readFileSync(metaPath, "utf8")).toBe(foreignMeta);
        return;
      }

      const child = spawn("bash", ["-c", script], {
        env: { ...process.env, HOME: home },
        stdio: ["ignore", "pipe", "pipe"],
      });
      if (child.pid) spawnedPids.push(child.pid);

      expect(await waitForCondition(() => existsSync(readyFile), 5000)).toBe(true);

      const exited = new Promise<number | null>((resolve) => child.on("close", resolve));
      child.kill(trigger);
      const code = await exited;
      expect(code).toBe(trigger === "SIGINT" ? 130 : 143);
      expect(existsSync(metaPath)).toBe(true);
      expect(readFileSync(metaPath, "utf8")).toBe(foreignMeta);
    },
  );
});

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function waitForExit(child: ReturnType<typeof spawn>, timeoutMs = 4000): Promise<number | null> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out after ${timeoutMs}ms waiting for process ${child.pid} to exit`)), timeoutMs);
    child.once("close", (code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}

describe("US-011: Herdr owner metadata and foreground gateway.sh signal cleanup", () => {
  it.each([
    ["HERDR_TAB_ID", "wE:t4"],
    ["HERDR_PANE_ID", "wE:p5"],
    ["HERDR_WORKSPACE_ID", "wE"],
  ])("resolves %s in slack_owner_resolve when legacy HERDR_* vars are unset", (envKey, envVal) => {
    const env: NodeJS.ProcessEnv = { ...process.env };
    for (const k of ["HERDR_TAB", "HERDR_PANE", "HERDR_WORKSPACE", "HERDR_TAB_ID", "HERDR_PANE_ID", "HERDR_WORKSPACE_ID"]) {
      delete env[k];
    }
    env[envKey] = envVal;

    const res = spawnSync("bash", ["-c", `. "${SLACK_LOCK}" && slack_owner_resolve foreground`], {
      encoding: "utf8",
      env,
    });
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout).toBe(`herdr:${envVal}`);
  });

  it.each(["SIGINT", "SIGTERM"] as const)(
    "forwards %s to foreground pi, leaves no orphan pi, releases slack.owner.lock, and allows immediate restart",
    async (signal) => {
      const t = gatewayLockFixture();
      const piPidFile = join(t.temp, "pi.pid");
      writeFileSync(
        join(t.bin, "pi"),
        [
          "#!/usr/bin/env bash",
          `printf '%s\\n' "$$" > "${piPidFile}"`,
          "exec sleep 30",
          "",
        ].join("\n"),
        { mode: 0o755 },
      );

      const env: NodeJS.ProcessEnv = { ...t.env, HERDR_TAB_ID: "wE:t11" };
      delete env.HERDR_PANE_ID;
      delete env.HERDR_WORKSPACE_ID;

      const child = spawn("bash", [GATEWAY, "slack"], {
        env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      if (child.pid) spawnedPids.push(child.pid);

      const lockDir = join(t.home, ".pi", "gateway", "slack.owner.lock");
      const metaPath = join(lockDir, "meta");
      expect(await waitForCondition(() => existsSync(piPidFile) && existsSync(metaPath), 5000)).toBe(true);

      const piPid = Number(readFileSync(piPidFile, "utf8").trim());
      expect(Number.isInteger(piPid) && piPid > 0).toBe(true);
      spawnedPids.push(piPid);
      expect(isProcessAlive(piPid)).toBe(true);

      const meta = parseMeta(metaPath);
      expect(meta.mode).toBe("foreground");
      expect(meta.pid).toBe(String(child.pid));
      expect(meta.owner).toBe("herdr:wE:t11");

      const exitPromise = waitForExit(child, 4000);
      child.kill(signal);
      const code = await exitPromise;
      expect(code).toBe(signal === "SIGINT" ? 130 : 143);
      expect(existsSync(lockDir)).toBe(false);
      expect(await waitForCondition(() => !isProcessAlive(piPid), 2000)).toBe(true);

      const restartLog = join(t.temp, "restart.log");
      writeFileSync(
        join(t.bin, "pi"),
        `#!/usr/bin/env bash\necho restarted > "${restartLog}"\nexit 0\n`,
        { mode: 0o755 },
      );
      const nextRun = await spawnBash(`bash "${GATEWAY}" slack`, env);
      expect(nextRun.status, nextRun.stderr).toBe(0);
      expect(readFileSync(restartLog, "utf8").trim()).toBe("restarted");
      expect(existsSync(lockDir)).toBe(false);
    },
  );

  it.each(["SIGINT", "SIGTERM"] as const)(
    "preserves slack.owner.lock on foreground gateway.sh %s when recorded pid belongs to a different owner",
    async (signal) => {
      const t = gatewayLockFixture();
      const piPidFile = join(t.temp, "pi.pid");
      const lockDir = join(t.home, ".pi", "gateway", "slack.owner.lock");
      const metaPath = join(lockDir, "meta");
      const foreignMeta = `mode=foreground\npid=${process.pid}\nowner=herdr:foreign-owner\nstarted_at=2026-04-16T12:00:00Z\n`;
      writeFileSync(
        join(t.bin, "pi"),
        [
          "#!/usr/bin/env bash",
          `printf 'mode=foreground\\npid=%s\\nowner=herdr:foreign-owner\\nstarted_at=2026-04-16T12:00:00Z\\n' "${process.pid}" > "${metaPath}"`,
          `printf '%s\\n' "$$" > "${piPidFile}"`,
          "exec sleep 30",
          "",
        ].join("\n"),
        { mode: 0o755 },
      );

      const child = spawn("bash", [GATEWAY, "slack"], {
        env: t.env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      if (child.pid) spawnedPids.push(child.pid);

      expect(await waitForCondition(() => existsSync(piPidFile), 5000)).toBe(true);
      const piPid = Number(readFileSync(piPidFile, "utf8").trim());
      spawnedPids.push(piPid);

      const exitPromise = waitForExit(child, 4000);
      child.kill(signal);
      const code = await exitPromise;
      expect(code).toBe(signal === "SIGINT" ? 130 : 143);
      expect(await waitForCondition(() => !isProcessAlive(piPid), 2000)).toBe(true);
      expect(existsSync(metaPath)).toBe(true);
      expect(readFileSync(metaPath, "utf8")).toBe(foreignMeta);
    },
  );
});
