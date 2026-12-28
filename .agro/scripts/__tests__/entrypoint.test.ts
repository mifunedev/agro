import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../../..");
const ENTRYPOINT = join(ROOT, ".devcontainer/entrypoint.sh");

function entrypoint(): string {
  return readFileSync(ENTRYPOINT, "utf8");
}

describe("devcontainer entrypoint home mount ownership", () => {
  it("repairs the whole home mount with the sandbox user's current numeric uid/gid", () => {
    const text = entrypoint();

    expect(text).toContain("sandbox_ownership()");
    expect(text).toContain('$(id -u "$NODE_USER")');
    expect(text).toContain('$(id -g "$NODE_USER")');
    expect(text).toContain('owner="$(sandbox_ownership)"');
    expect(text).toContain('find "$NODE_HOME" -path "$AGRO_PROJECT_ROOT" -prune -o');
    expect(text).toContain('-exec chown -h "$owner" {} +');
    expect(text).toContain('chmod 700 "$NODE_HOME/.ssh"');
  });

  it("resolves the login user and the home from uid 1000 before any use", () => {
    const text = entrypoint();
    const resolve = text.indexOf('NODE_ACCOUNT="$(node_account)"');

    expect(text).toContain("getent passwd 1000 ||");
    expect(text).toContain('NODE_USER="${NODE_ACCOUNT%%:*}"');
    expect(text).toContain('NODE_HOME="$(printf \'%s\\n\' "$NODE_ACCOUNT" | cut -d: -f6)"');
    expect(resolve).toBeGreaterThan(-1);
    expect(resolve).toBeLessThan(text.indexOf("sandbox_ownership() {"));
    expect(text).not.toMatch(/gosu sandbox\b|id -[ug] sandbox\b|-o sandbox\b|\/home\/sandbox|usermod [^\n]* sandbox$/m);
  });

  it("prunes the checkout rather than relying on -xdev, which the home mount defeats", () => {
    const text = entrypoint();

    expect(text).not.toContain("-xdev");
    expect(text).not.toContain('chown -hR "$owner" "$NODE_HOME/$dir"');
  });

  it("seeds the home mount from the image before host UID reconciliation", () => {
    const text = entrypoint();
    const seedFn = text.indexOf("# >>> seed_home >>>");
    const seedCall = text.indexOf('seed_home "$NODE_HOME"');
    const uidSync = text.indexOf('usermod -u "$HOST_UID" "$NODE_USER"');

    expect(seedFn).toBeGreaterThan(-1);
    expect(text).toContain('if [ -e "$dest/$name" ] || [ -L "$dest/$name" ]; then');
    expect(text).toContain('find . -mindepth 1 -maxdepth 1');
    expect(text).toContain('${AGRO_HOME_SEED_SRC:-/opt/home-seed}');
    expect(seedCall).toBeGreaterThan(seedFn);
    expect(uidSync).toBeGreaterThan(seedCall);
  });

  it("runs home mount repair after host UID reconciliation", () => {
    const text = entrypoint();
    const uidSync = text.indexOf('usermod -u "$HOST_UID" "$NODE_USER"');
    expect(uidSync).toBeGreaterThan(-1);
    const secondRepair = text.indexOf('if [ -n "${SANDBOX_PASSWORD:-}" ]; then');

    expect(secondRepair).toBeGreaterThan(uidSync);
    const postUidSync = text.slice(secondRepair);
    const secondRepairCall = postUidSync.indexOf("repair_home_mount_ownership");
    const linkProviders = postUidSync.indexOf('bash "$CONTROL_DIR/scripts/link-providers.sh" --init');
    const hermesBlock = postUidSync.indexOf('if command -v hermes >/dev/null 2>&1; then');
    expect(secondRepairCall).toBeGreaterThan(-1);
    expect(linkProviders).toBeGreaterThan(secondRepairCall);
    expect(hermesBlock).toBeGreaterThan(linkProviders);
  });

  it("does not swallow host UID reconciliation failures", () => {
    const text = entrypoint();
    const block = text.slice(
      text.indexOf("uid_reconcile_step() {"),
      text.indexOf('if [ -n "${SANDBOX_PASSWORD:-}" ]; then'),
    );

    expect(block).toContain("uid_reconcile_step()");
    expect(block).toContain("WARNING: failed to");
    const reconBranch = block.slice(
      block.indexOf('if [ -d "$CHECKOUT_CONTROL_DIR" ]; then'),
      block.indexOf('echo "[entrypoint] no checkout bind at $HARNESS_DIR'),
    );
    expect(reconBranch).not.toContain("2>/dev/null || true");
    expect(reconBranch).toContain('groupmod -g "$HOST_GID" "$NODE_USER"');
    expect(reconBranch).not.toContain('groupmod -g "$HOST_GID" "$NODE_USER" 2>/dev/null');
    expect(reconBranch).not.toContain('usermod -u "$HOST_UID" "$NODE_USER" 2>/dev/null');
  });

  it("sets the sandbox password when SANDBOX_PASSWORD is non-empty, else locks it with a named recovery command", () => {
    const text = entrypoint();
    const start = text.indexOf('if [ -n "${SANDBOX_PASSWORD:-}" ]; then');
    expect(start).toBeGreaterThan(-1);
    const end = text.indexOf("repair_home_mount_ownership", start);
    expect(end).toBeGreaterThan(start);
    const block = text.slice(start, end);

    expect(block).toContain('echo "$NODE_USER:${SANDBOX_PASSWORD}" | chpasswd');
    expect(block).toContain("WARNING: failed to set sandbox password");
    expect(block).toContain('passwd -l "$NODE_USER"');
    expect(block).toContain("WARNING: failed to lock sandbox password");
    expect(block).toContain("agro secret set SANDBOX_PASSWORD");
  });

  it("runs the password step after host UID reconciliation and before home mount repair", () => {
    const text = entrypoint();
    const uidSync = text.indexOf('usermod -u "$HOST_UID" "$NODE_USER"');
    const passwordStep = text.indexOf('if [ -n "${SANDBOX_PASSWORD:-}" ]; then');
    const repair = text.indexOf("repair_home_mount_ownership", passwordStep);

    expect(uidSync).toBeGreaterThan(-1);
    expect(passwordStep).toBeGreaterThan(uidSync);
    expect(repair).toBeGreaterThan(passwordStep);
  });

  it("aligns the sandbox user with the docker socket GID without swallowing failures", () => {
    const text = entrypoint();
    const start = text.indexOf("SOCK=/var/run/docker.sock");
    const block = text.slice(start, text.indexOf("\nfi\n", start));

    expect(start).toBeGreaterThan(text.indexOf("uid_reconcile_step() {"));
    expect(block).toContain('if getent group "$SOCK_GID" >/dev/null 2>&1; then');
    expect(block).toContain('usermod -aG "$SOCK_GROUP" "$NODE_USER"');
    expect(block).toContain('groupmod -g "$SOCK_GID" docker');
    expect(block).toContain("uid_reconcile_step");
    expect(block).not.toContain("2>/dev/null ||");
    expect(block).not.toContain("|| true");
  });

  it("prints UID sync success only after reconciliation commands report success", () => {
    const text = entrypoint();
    const block = text.slice(
      text.indexOf("uid_reconcile_step() {"),
      text.indexOf('if [ -n "${SANDBOX_PASSWORD:-}" ]; then'),
    );
    const usermod = block.indexOf('uid_reconcile_step "set $NODE_USER UID to host UID $HOST_UID" usermod -u "$HOST_UID" "$NODE_USER"');
    const success = block.indexOf("$NODE_USER UID synced to host");
    const incomplete = block.indexOf("$NODE_USER UID/GID reconciliation incomplete");

    expect(usermod).toBeGreaterThan(-1);
    expect(success).toBeGreaterThan(usermod);
    expect(incomplete).toBeGreaterThan(success);
    expect(block).toContain("if [ \"$UID_GID_SYNC_OK\" = \"true\" ]; then");
  });
});

describe("devcontainer entrypoint seed_home", () => {
  const scratch: string[] = [];
  afterEach(() => {
    for (const dir of scratch.splice(0)) {
      spawnSync("chmod", ["-R", "u+rwx", dir]);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  function fencedSeedHome(): string {
    const match = entrypoint().match(/^# >>> seed_home >>>\n([\s\S]*?)^# <<< seed_home <<<$/m);
    expect(match, "seed_home must sit inside its fence").not.toBeNull();
    return match![1];
  }

  function sim() {
    const dir = mkdtempSync(join(tmpdir(), "agro-seed-home-"));
    scratch.push(dir);
    const src = join(dir, "seed");
    mkdirSync(join(src, ".oh-my-zsh"), { recursive: true });
    writeFileSync(join(src, ".zshrc"), "baked\n");
    writeFileSync(join(src, ".oh-my-zsh/marker"), "baked\n");
    mkdirSync(join(src, ".ssh"));
    chmodSync(join(src, ".ssh"), 0o755);
    writeFileSync(join(src, ".ssh/known_hosts"), "baked\n");
    const seed = (dest: string, source = src) =>
      spawnSync("bash", ["-c", `set -e\n${fencedSeedHome()}\nseed_home "$1"`, "seed", dest], {
        encoding: "utf8",
        env: { ...process.env, AGRO_HOME_SEED_SRC: source },
      });
    return { dir, src, seed };
  }

  const mode = (path: string) => (statSync(path).mode & 0o777).toString(8);

  it("fills an empty home mount with the baked entries and their modes", () => {
    const { dir, seed } = sim();
    const dest = join(dir, "home");
    expect(seed(dest).status).toBe(0);
    expect(readFileSync(join(dest, ".zshrc"), "utf8")).toBe("baked\n");
    expect(existsSync(join(dest, ".oh-my-zsh/marker"))).toBe(true);
    expect(mode(join(dest, ".ssh"))).toBe("755");
    expect(existsSync(join(dest, ".ssh/known_hosts"))).toBe(true);
  });

  it("never clobbers an existing entry and still backfills missing ones", () => {
    const { dir, seed } = sim();
    const dest = join(dir, "home");
    mkdirSync(join(dest, ".ssh"), { recursive: true });
    chmodSync(join(dest, ".ssh"), 0o700);
    writeFileSync(join(dest, ".zshrc"), "mine\n");
    expect(seed(dest).status).toBe(0);
    expect(readFileSync(join(dest, ".zshrc"), "utf8")).toBe("mine\n");
    expect(mode(join(dest, ".ssh"))).toBe("700");
    expect(existsSync(join(dest, ".ssh/known_hosts"))).toBe(false);
    expect(existsSync(join(dest, ".oh-my-zsh/marker"))).toBe(true);
  });

  it("is idempotent across boots", () => {
    const { dir, seed } = sim();
    const dest = join(dir, "home");
    expect(seed(dest).status).toBe(0);
    expect(seed(dest).status).toBe(0);
    expect(readFileSync(join(dest, ".zshrc"), "utf8")).toBe("baked\n");
  });

  it("is a no-op when the image carries no seed", () => {
    const { dir, seed } = sim();
    expect(seed(join(dir, "home"), join(dir, "absent")).status).toBe(0);
  });

  it.skipIf(process.getuid?.() === 0)("reports a home mount it cannot write", () => {
    const { dir, seed } = sim();
    const dest = join(dir, "home");
    mkdirSync(dest);
    chmodSync(dest, 0o500);
    expect(seed(dest).status).not.toBe(0);
  });
});

describe("devcontainer entrypoint control dir", () => {
  it("detects a checkout bind through agro_control_dir", () => {
    const text = entrypoint();
    const detect = text.indexOf('if mountpoint -q "$HARNESS_DIR" 2>/dev/null; then');
    const resolve = text.indexOf('CHECKOUT_CONTROL_DIR="$(agro_control_dir "$HARNESS_DIR")"');
    const branch = text.indexOf('if [ -d "$CHECKOUT_CONTROL_DIR" ]; then');
    expect(detect).toBeGreaterThan(-1);
    expect(resolve).toBeGreaterThan(detect);
    expect(branch).toBeGreaterThan(resolve);
    expect(text).not.toContain("refusing to boot; resolve the conflict");
  });

  it("resolves CONTROL_DIR once after flavor detection and routes every control-plane path through it", () => {
    const text = entrypoint();
    const assignment = 'CONTROL_DIR="$(agro_control_dir "$HARNESS")"';
    expect(text.split(assignment).length - 1).toBe(1);
    const assigned = text.indexOf(assignment);
    expect(assigned).toBeGreaterThan(text.indexOf('seed_workspace_volume "$AGRO_PROJECT_ROOT"'));
    for (const use of [
      'bash "$CONTROL_DIR/scripts/link-providers.sh" --init',
      'bash "$CONTROL_DIR/scripts/provision-python.sh"',
      'BANNER_SOURCE_LINE="source ${CONTROL_DIR}/install/banner.sh 2>/dev/null"',
    ]) {
      expect(text.indexOf(use), use).toBeGreaterThan(assigned);
    }
    const body = text.slice(text.indexOf("uid_reconcile_step() {"));
    expect(body).not.toMatch(/\$HARNESS\/\.agro\//);
    expect(body).not.toMatch(/\$\{AGRO_PROJECT_ROOT\}\/\.agro\//);
  });

  it("resolves the CLI executable through agro_env BIN with agro as the default", () => {
    const text = entrypoint();
    expect(text).toContain('CLI_BIN="$(agro_env_value BIN)"');
    expect(text).toContain('[ -n "$CLI_BIN" ] || CLI_BIN=agro');
    expect(text).toContain('gosu "$NODE_USER" "$CLI_BIN" config show');
    expect(text).not.toContain("${AGRO_BIN:-");
  });

  it("resolves the control dir at run time in the compose healthchecks", () => {
    for (const file of [".devcontainer/docker-compose.yml", ".devcontainer/docker-compose.image-only.yml"]) {
      const compose = readFileSync(join(ROOT, file), "utf8");
      const test = compose.split("\n").find((line) => /^\s*test:/.test(line)) ?? "";
      expect(test, file).toContain(
        '["CMD", "bash", "-c", "exec bash ${AGRO_NODE_HOME:-/home/mifune}/harness/.agro/scripts/sandbox-healthcheck.sh"]',
      );
    }
  });
});

describe("devcontainer entrypoint never runs control-plane scripts as root", () => {
  const PROVISION_CALL =
    'gosu "$NODE_USER" env HOME="$NODE_HOME" AGRO_PROJECT_ROOT="$HARNESS" bash "$CONTROL_DIR/scripts/provision-python.sh"';

  it("starts provision-python.sh through gosu as the node user in the link-providers form", () => {
    const text = entrypoint();
    expect(text).toContain('gosu "$NODE_USER" env AGRO_PROJECT_ROOT="$HARNESS" bash "$CONTROL_DIR/scripts/link-providers.sh" --init');
    expect(text).toContain(`if ! ${PROVISION_CALL}; then`);
  });

  it("creates and owns the uv directories as root before provisioning", () => {
    const text = entrypoint();
    const repair = text.slice(text.indexOf("repair_home_mount_ownership() {"));
    const body = repair.slice(0, repair.indexOf("\n}\n"));
    for (const dir of [
      ".local",
      ".local/bin",
      ".local/share",
      ".local/share/uv",
      ".local/share/uv/tools",
      ".local/share/uv/python",
      ".cache",
      ".cache/uv",
    ]) {
      expect(body, dir).toMatch(new RegExp(`"\\$NODE_HOME/${dir.replace(/\./g, "\\.")}"( |$)`, "m"));
    }
    expect(body).toContain('install -d -o "$NODE_USER" -g "$NODE_USER"');
    expect(body).toContain('-exec chown -h "$owner" {} +');
    const repaired = text.lastIndexOf("\nrepair_home_mount_ownership\n");
    expect(repaired).toBeGreaterThan(-1);
    expect(text.indexOf(PROVISION_CALL)).toBeGreaterThan(repaired);
  });

  it("runs no $CONTROL_DIR script directly as root", () => {
    const bare = /^[ \t]*(if ! )?(bash|sh|source|\.) "?\$\{?CONTROL_DIR/m;
    expect(entrypoint()).not.toMatch(bare);
  });

  it("does not place the agent-writable gateway.sh on root's PATH", () => {
    expect(entrypoint()).not.toContain("/usr/local/bin/gateway");
  });
});

describe("devcontainer entrypoint Slack boot policy (no autostart)", () => {
  it("does not autostart gateway.sh pi or client-slack-pi on container boot", () => {
    const text = entrypoint();
    expect(text).not.toContain("gateway.sh pi");
    expect(text).not.toContain("client-slack-pi");
  });

  it("no longer extracts tokens inline (that logic moved into gateway.sh)", () => {
    const text = entrypoint();
    expect(text).not.toContain("SLACK_RUNTIME_ENV=$(mktemp");
    expect(text).not.toContain("shell_quote");
  });
});

describe("client-slack bridge supervisor", () => {
  const SUPERVISOR = join(ROOT, ".devcontainer/client-slack-supervise.sh");

  it("parses as valid bash", () => {
    execFileSync("bash", ["-n", SUPERVISOR]);
  });

  it("restarts pi on stale-ctx and crash, clears the lock, stops on a clean exit", () => {
    const text = readFileSync(SUPERVISOR, "utf8");
    expect(text).toContain("This extension ctx is stale after session");
    expect(text).toContain('kill "$PI_PID"; exit 0; } )');
    expect(text).toContain('wait "$WD"');
    expect(text).not.toContain("pkill -f");
    expect(text).toContain('SLACK_PROMPT_FILE="${SLACK_PROMPT_FILE:-$HARNESS/.pi/slack-prompt.md}"');
    expect(text).toContain(
      'pi_args=(--extension "$BRIDGE_ENTRY" --extension "$RECOVERY_ENTRY" --append-system-prompt "$SLACK_PROMPT_FILE" --approve)',
    );
    expect(text).toContain('if [ -n "${PI_SESSION:-}" ]; then');
    expect(text).toContain('pi_args+=(--session "$PI_SESSION")');
    expect(text).toContain('elif [ "${PI_CONTINUE:-0}" = "1" ]; then');
    expect(text).toContain("pi_args+=(--continue)");
    const piLine = text.split("\n").find((l) => /^\s*pi "\$\{pi_args\[@\]\}"/.test(l)) ?? "";
    expect(piLine).not.toBe("");
    expect(piLine).not.toContain("--mode rpc");
    expect(piLine).not.toContain("tee");
    expect(piLine).toContain('2>>"$STDERR_LOG"');
    expect(piLine).toContain("<&0 &");
    expect(text).toContain("bridge-recovery");
    expect(text).toContain("rc=$?");
    expect(text).toContain('rm -f "$LOCK"');
    expect(text).toMatch(/\$rc"?\s+-eq\s+0/);
    expect(text).toContain("break");
    expect(text).toContain("restarting in 3s");
  });

  it("is referenced by gateway.sh and not autostarted by entrypoint", () => {
    const gateway = readFileSync(join(ROOT, ".agro/scripts/gateway.sh"), "utf8");
    expect(gateway).toContain(".devcontainer/client-slack-supervise.sh");
    expect(entrypoint()).not.toContain("gateway.sh pi");
  });
});

describe("devcontainer entrypoint tailscaled start", () => {
  const RUN_DIR_LINE = 'install -d -o "$NODE_USER" -g "$NODE_USER" -m 0755 /var/run/tailscale 2>/dev/null || true';
  const CALL = 'gosu "$NODE_USER" bash -lc "exec bash \\"$CONTROL_DIR\\"/scripts/tailscaled.sh"';
  const BOOT_LOG = "/tmp/agro-tailscaled-boot.log";
  const GUARD = 'if [ -f "$CONTROL_DIR/scripts/tailscaled.sh" ]; then';
  const LAUNCH = `start_tailscaled >${BOOT_LOG} 2>&1 </dev/null &`;
  const LAUNCHED = `[entrypoint] tailscaled start launched; log: ${BOOT_LOG}`;
  const dirs: string[] = [];
  const pids: number[] = [];

  afterEach(() => {
    for (const pid of pids.splice(0)) {
      try {
        process.kill(pid);
      } catch {}
    }
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  function block(log: string): string {
    const text = entrypoint();
    const start = text.indexOf(RUN_DIR_LINE);
    const launch = text.indexOf(LAUNCH, start);
    const end = text.indexOf("\nfi\n", launch);
    return text.slice(start, end + "\nfi\n".length).replaceAll(BOOT_LOG, log);
  }

  function readLog(log: string, until: (text: string) => boolean): string {
    const deadline = Date.now() + 5000;
    let text = "";
    while (Date.now() < deadline) {
      text = existsSync(log) ? readFileSync(log, "utf8") : "";
      if (until(text)) return text;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
    return text;
  }

  function boot(script: string | null): { status: number | null; output: string; ms: number; log: string; dir: string } {
    const dir = mkdtempSync(join(tmpdir(), "entrypoint-tailscaled-"));
    dirs.push(dir);
    const bin = join(dir, "bin");
    const control = join(dir, "control");
    const log = join(dir, "boot.log");
    mkdirSync(bin);
    mkdirSync(join(control, "scripts"), { recursive: true });
    writeFileSync(join(bin, "gosu"), '#!/bin/sh\n[ "$1 $2 $3" = "mifune bash -lc" ] || exit 97\nexec bash -c "$4"\n');
    chmodSync(join(bin, "gosu"), 0o755);
    for (const tool of ["bash", "install", "sleep"]) {
      symlinkSync(execFileSync("bash", ["-c", 'command -v "$1"', "_", tool], { encoding: "utf8" }).trim(), join(bin, tool));
    }
    if (script !== null) writeFileSync(join(control, "scripts/tailscaled.sh"), script);
    const started = Date.now();
    const result = spawnSync(join(bin, "bash"), ["-c", `set -e\n${block(log)}echo BOOT_CONTINUED\n`], {
      encoding: "utf8",
      env: { PATH: bin, HOME: dir, CONTROL_DIR: control, NODE_USER: "mifune" },
      timeout: 20000,
    });
    return { status: result.status, output: `${result.stdout}${result.stderr}`, ms: Date.now() - started, log, dir };
  }

  it("launches tailscaled.sh as the sandbox user in the background after creating /var/run/tailscale", () => {
    const text = entrypoint();
    const runDir = text.indexOf(RUN_DIR_LINE);
    expect(runDir).toBeGreaterThan(-1);
    expect(text).toContain(`if ! ${CALL}; then`);
    expect(text.indexOf(CALL)).toBeGreaterThan(runDir);
    expect(text.indexOf(GUARD)).toBeGreaterThan(text.indexOf(CALL));
    expect(text.indexOf(LAUNCH)).toBeGreaterThan(text.indexOf(GUARD));
  });

  it("does not wait for a slow tailscaled.sh", () => {
    const { status, output, ms, log, dir } = boot(`#!/usr/bin/env bash\necho $$ >"${"$HOME"}/script.pid"\nexec sleep 30\n`);
    const pidFile = join(dir, "script.pid");
    readLog(pidFile, (text) => text.trim() !== "");
    if (existsSync(pidFile)) pids.push(Number(readFileSync(pidFile, "utf8").trim()));
    expect(status).toBe(0);
    expect(ms).toBeLessThan(2000);
    expect(output).toBe(`${LAUNCHED.replace(BOOT_LOG, log)}\nBOOT_CONTINUED\n`);
  });

  it("skips the start without a failure line when the control dir has no tailscaled.sh", () => {
    const { status, output, log } = boot(null);
    expect(status).toBe(0);
    expect(output).toBe("BOOT_CONTINUED\n");
    expect(existsSync(log)).toBe(false);
  });

  it("logs one entrypoint failure line and continues the boot when tailscaled.sh fails", () => {
    const { status, output, log } = boot("#!/usr/bin/env bash\necho broken >&2\nexit 1\n");
    expect(status).toBe(0);
    expect(output).toContain("BOOT_CONTINUED");
    const text = readLog(log, (t) => t.includes("[entrypoint]"));
    expect(text).toBe("broken\n[entrypoint] tailscaled failed to start\n");
  });

  it("logs only the script's skip line when tailscaled is not installed", () => {
    const { status, output, log } = boot(readFileSync(join(ROOT, ".agro/scripts/tailscaled.sh"), "utf8"));
    expect(status).toBe(0);
    expect(output).toContain("BOOT_CONTINUED");
    expect(readLog(log, (t) => t.endsWith("\n"))).toBe("tailscaled: not installed; skipping daemon start\n");
  });
});

describe("devcontainer bootstrap supervision", () => {
  const BOOTSTRAP_UNIT = join(ROOT, ".devcontainer/agro-bootstrap.service");

  it("owns no cron supervision — systemd does", () => {
    const text = entrypoint();

    for (const retired of [
      "cron-watchdog",
      "cron-system",
      "system-cron",
      "CRON_WATCHDOG_INTERVAL",
    ]) {
      expect(text).not.toContain(retired);
    }
  });

  it("runs no root pnpm install at boot", () => {
    expect(entrypoint()).not.toContain("pnpm install");
  });

  it("runs as a finite bootstrap oneshot and only execs a command when one is given", () => {
    const unit = readFileSync(BOOTSTRAP_UNIT, "utf8");

    expect(unit).toContain("Type=oneshot");
    expect(unit).toContain("RemainAfterExit=yes");
    expect(unit).toContain("ExecStart=/usr/local/bin/entrypoint.sh");
    expect(unit).toContain("KillMode=process");
    expect(entrypoint()).toContain('if [ "$#" -gt 0 ]; then\n  exec "$@"\nfi');
  });
});

describe("msg-bridge seed/merge (seed-msg-bridge.sh)", () => {
  const SEED_SCRIPT = join(ROOT, ".devcontainer/seed-msg-bridge.sh");

  function runSeed(seedJson: unknown, runtimeJson?: string): unknown {
    const home = mkdtempSync(join(tmpdir(), "seed-msg-bridge-"));
    const seed = join(home, "seed.json");
    writeFileSync(seed, JSON.stringify(seedJson));
    const dest = join(home, ".pi/msg-bridge.json");
    if (runtimeJson !== undefined) {
      mkdirSync(join(home, ".pi"), { recursive: true });
      writeFileSync(dest, runtimeJson);
    }
    execFileSync("bash", [SEED_SCRIPT, seed], { env: { ...process.env, HOME: home } });
    return { dest, raw: readFileSync(dest, "utf8") };
  }

  it("parses as valid bash", () => {
    execFileSync("bash", ["-n", SEED_SCRIPT]);
  });

  it("installs the tracked seed verbatim on first boot", () => {
    const { raw } = runSeed({ autoConnect: true, showWidget: true, auth: { trustedUsers: [] } }) as {
      raw: string;
    };
    const dest = JSON.parse(raw);
    expect(dest.showWidget).toBe(true);
    expect(dest.auth.trustedUsers).toEqual([]);
  });

  it("preserves operator grants on reboot while adopting non-grant seed structure", () => {
    const { raw } = runSeed(
      { autoConnect: true, showWidget: true, auth: { trustedUsers: [] } },
      JSON.stringify({
        autoConnect: false,
        auth: {
          trustedUsers: ["slack:UOPERATOR"],
          channels: { CCHANNEL: { enabled: true } },
        },
      }),
    ) as { raw: string };
    const merged = JSON.parse(raw);
    expect(merged.auth.trustedUsers).toEqual(["slack:UOPERATOR"]);
    expect(merged.auth.channels).toHaveProperty("CCHANNEL");
    expect(merged.showWidget).toBe(true);
  });

  it("leaves a malformed runtime file untouched (never clobbers on jq failure)", () => {
    const malformed = "{ not valid json ";
    const home = mkdtempSync(join(tmpdir(), "seed-msg-bridge-"));
    const seed = join(home, "seed.json");
    writeFileSync(seed, JSON.stringify({ autoConnect: true, auth: { trustedUsers: [] } }));
    const dest = join(home, ".pi/msg-bridge.json");
    mkdirSync(join(home, ".pi"), { recursive: true });
    writeFileSync(dest, malformed);
    const result = spawnSync("bash", [SEED_SCRIPT, seed], {
      env: { ...process.env, HOME: home },
      encoding: "utf8",
    });
    expect(result.status).not.toBe(0);
    expect(readFileSync(dest, "utf8")).toBe(malformed);
  });
});
