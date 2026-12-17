import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { loadRequiredBotScopes } from "../slack-preflight.mjs";

const ROOT = join(import.meta.dirname, "../../..");
const GATEWAY = join(ROOT, ".agro/scripts/gateway.sh");
const WIZARD = join(ROOT, ".agro/scripts/slack-wizard.mjs");
const AGRO_DIST = join(ROOT, ".agro/cli/dist/agro.js");
const REQUIRED_BOT_SCOPES = loadRequiredBotScopes(join(ROOT, ".pi/install/slack-manifest.yaml"));

let defaultSlackApiUrl = "";
let defaultSlackServer: Server | null = null;
const extraSlackServers: Server[] = [];
const tempDirs: string[] = [];

function startSlackStub(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
  trackForCleanup = true,
): Promise<{ url: string; server: Server }> {
  return new Promise((resolve, reject) => {
    const server = createServer(handler);
    if (trackForCleanup) extraSlackServers.push(server);
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        reject(new Error("Expected TCP address"));
        return;
      }
      resolve({ url: `http://127.0.0.1:${addr.port}`, server });
    });
  });
}

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function spawnNonTty(
  args: string[],
  options: { env: NodeJS.ProcessEnv; cwd?: string; keepStdinOpen?: boolean },
): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn("bash", args, {
      env: options.env,
      cwd: options.cwd,
      stdio: [options.keepStdinOpen ? "pipe" : "ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr?.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

function spawnWithPty(
  args: string[],
  options: {
    env: NodeJS.ProcessEnv;
    cwd?: string;
    stdinTty?: boolean;
    stdoutTty?: boolean;
  },
): Promise<RunResult> {
  const stdinTty = options.stdinTty ?? true;
  const stdoutTty = options.stdoutTty ?? true;
  const pyScript = [
    "import errno, json, os, pty, select, subprocess, sys",
    "cfg = json.loads(sys.argv[1])",
    "cmd = cfg['cmd']",
    "stdin_tty = cfg['stdin_tty']",
    "stdout_tty = cfg['stdout_tty']",
    "master_fd, slave_fd = pty.openpty()",
    "stdin_arg = slave_fd if stdin_tty else subprocess.DEVNULL",
    "stdout_arg = slave_fd if stdout_tty else subprocess.PIPE",
    "proc = subprocess.Popen(cmd, stdin=stdin_arg, stdout=stdout_arg, stderr=subprocess.PIPE, close_fds=True)",
    "os.close(slave_fd)",
    "out_chunks = []",
    "err_chunks = []",
    "fds = []",
    "if stdout_tty:",
    "    fds.append(master_fd)",
    "elif proc.stdout is not None:",
    "    fds.append(proc.stdout.fileno())",
    "err_fd = proc.stderr.fileno()",
    "fds.append(err_fd)",
    "while fds:",
    "    readable, _, _ = select.select(fds, [], [], 0.1)",
    "    for fd in readable:",
    "        try:",
    "            data = os.read(fd, 4096)",
    "        except OSError as exc:",
    "            if exc.errno == errno.EIO:",
    "                data = b''",
    "            else:",
    "                raise",
    "        if not data:",
    "            fds.remove(fd)",
    "            continue",
    "        if fd == err_fd:",
    "            err_chunks.append(data)",
    "        else:",
    "            out_chunks.append(data)",
    "    if proc.poll() is not None and not readable:",
    "        for fd in list(fds):",
    "            try:",
    "                while True:",
    "                    r, _, _ = select.select([fd], [], [], 0)",
    "                    if not r:",
    "                        break",
    "                    data = os.read(fd, 4096)",
    "                    if not data:",
    "                        break",
    "                    if fd == err_fd:",
    "                        err_chunks.append(data)",
    "                    else:",
    "                        out_chunks.append(data)",
    "            except OSError:",
    "                pass",
    "        break",
    "rc = proc.wait()",
    "os.close(master_fd)",
    "payload = {'status': rc, 'stdout': b''.join(out_chunks).decode('utf-8', 'replace'), 'stderr': b''.join(err_chunks).decode('utf-8', 'replace')}",
    "sys.stdout.write(json.dumps(payload))",
  ].join("\n");

  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      cmd: ["bash", ...args],
      stdin_tty: stdinTty,
      stdout_tty: stdoutTty,
    });
    const child = spawn("python3", ["-c", pyScript, payload], {
      env: options.env,
      cwd: options.cwd,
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
    child.on("close", (status) => {
      if (status !== 0) {
        reject(new Error(`python3 pty harness failed (exit ${status}): ${stderr}`));
        return;
      }
      resolve(JSON.parse(stdout) as RunResult);
    });
  });
}

beforeAll(async () => {
  const { url, server } = await startSlackStub((req, res) => {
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
  }, false);
  defaultSlackApiUrl = url;
  defaultSlackServer = server;
});

afterAll(async () => {
  if (defaultSlackServer) {
    await new Promise<void>((resolve) => defaultSlackServer!.close(() => resolve()));
    defaultSlackServer = null;
  }
});

afterEach(async () => {
  tempDirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
  await Promise.all(
    extraSlackServers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
        }),
    ),
  );
});

function wizardFixture(wizardBody?: string) {
  const temp = mkdtempSync(join(tmpdir(), "gateway-wizard-"));
  tempDirs.push(temp);
  const harness = join(temp, "harness");
  const home = join(temp, "home");
  const bin = join(temp, "bin");
  const npmLog = join(temp, "npm-calls");
  const tmuxLog = join(temp, "tmux-calls");
  const piEnv = join(temp, "pi-env.txt");
  const wizardLog = join(temp, "wizard-calls");
  mkdirSync(join(harness, ".devcontainer"), { recursive: true });
  mkdirSync(join(harness, ".agro", "scripts"), { recursive: true });
  mkdirSync(join(harness, ".pi"), { recursive: true });
  mkdirSync(home, { recursive: true });
  mkdirSync(bin, { recursive: true });

  writeFileSync(
    join(harness, ".pi", "msg-bridge.json"),
    JSON.stringify({ autoConnect: true, auth: { trustedUsers: [] } }),
  );
  cpSync(
    join(ROOT, ".devcontainer/seed-msg-bridge.sh"),
    join(harness, ".devcontainer/seed-msg-bridge.sh"),
  );
  writeFileSync(
    join(harness, ".agro", "scripts", "slack-wizard.mjs"),
    wizardBody ??
      [
        'import { writeFileSync } from "node:fs";',
        'writeFileSync(process.env.WIZARD_LOG, JSON.stringify({ argv: process.argv.slice(2), stdinIsTTY: Boolean(process.stdin.isTTY), stdoutIsTTY: Boolean(process.stdout.isTTY) }));',
        "process.exit(0);",
        "",
      ].join("\n"),
    { mode: 0o755 },
  );
  writeFileSync(
    join(bin, "tmux"),
    [
      "#!/usr/bin/env bash",
      'printf "%s\\n" "$*" >> "$TMUX_LOG"',
      'case "$1" in',
      "  ls) exit 0 ;;",
      "  has-session) exit 1 ;;",
      "  pipe-pane) exit 0 ;;",
      "  kill-session) exit 0 ;;",
      "esac",
      'bash -c "${!#}"',
      "",
    ].join("\n"),
    { mode: 0o755 },
  );
  writeFileSync(
    join(bin, "pi"),
    `#!/usr/bin/env bash\nprintf 'PI_SLACK_APP_TOKEN=%s\\nPI_SLACK_BOT_TOKEN=%s\\n' "$PI_SLACK_APP_TOKEN" "$PI_SLACK_BOT_TOKEN" > "$PI_ENV_FILE"\n`,
    { mode: 0o755 },
  );
  writeFileSync(
    join(bin, "npm"),
    '#!/usr/bin/env bash\nprintf "%s\\n" "$*" >> "$NPM_LOG"\nexit 0\n',
    { mode: 0o755 },
  );
  writeFileSync(
    join(harness, ".devcontainer", "client-slack-supervise.sh"),
    '#!/usr/bin/env bash\nexec pi --extension "${BRIDGE_ENTRY:-x}" --extension "${RECOVERY_ENTRY:-y}" --approve\n',
    { mode: 0o755 },
  );

  const baseEnv: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH ?? ""}`,
    HOME: home,
    HARNESS: harness,
    NPM_LOG: npmLog,
    TMUX_LOG: tmuxLog,
    PI_ENV_FILE: piEnv,
    WIZARD_LOG: wizardLog,
    SLACK_API_BASE_URL: defaultSlackApiUrl,
  };
  delete baseEnv.PI_SLACK_APP_TOKEN;
  delete baseEnv.PI_SLACK_BOT_TOKEN;

  return {
    temp,
    harness,
    home,
    npmLog,
    tmuxLog,
    piEnv,
    wizardLog,
    baseEnv,
    runNonTty: (args: string[], extra: NodeJS.ProcessEnv = {}, keepStdinOpen = false) =>
      spawnNonTty([GATEWAY, ...args], { env: { ...baseEnv, ...extra }, cwd: temp, keepStdinOpen }),
    runPty: (
      args: string[],
      extra: NodeJS.ProcessEnv = {},
      ptyOpts: { stdinTty?: boolean; stdoutTty?: boolean } = {},
    ) =>
      spawnWithPty([GATEWAY, ...args], {
        env: { ...baseEnv, ...extra },
        cwd: temp,
        ...ptyOpts,
      }),
  };
}

describe("US-006: avoid unattended prompts and route TTY setup", () => {
  it("fails fast in non-TTY when both tokens are missing without reading stdin", async () => {
    const t = wizardFixture();
    const result = await t.runNonTty(["slack"], {}, true);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("PI_SLACK_APP_TOKEN");
    expect(result.stderr).toContain("PI_SLACK_BOT_TOKEN");
    expect(result.stderr).toContain("agro secret set PI_SLACK_APP_TOKEN");
    expect(result.stderr).toContain("agro secret set PI_SLACK_BOT_TOKEN");
    expect(existsSync(t.wizardLog)).toBe(false);
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piEnv)).toBe(false);
  });

  it("prints only PI_SLACK_APP_TOKEN and remedy when only APP token is missing in non-TTY", async () => {
    const t = wizardFixture();
    const result = await t.runNonTty(["slack"], { PI_SLACK_BOT_TOKEN: "xoxb-only-bot" }, true);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("PI_SLACK_APP_TOKEN");
    expect(result.stderr).toContain("agro secret set PI_SLACK_APP_TOKEN");
    expect(result.stderr).not.toContain("PI_SLACK_BOT_TOKEN");
    expect(result.stdout + result.stderr).not.toContain("xoxb-only-bot");
    expect(existsSync(t.wizardLog)).toBe(false);
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piEnv)).toBe(false);
  });

  it("prints only PI_SLACK_BOT_TOKEN and remedy when only BOT token is missing in non-TTY", async () => {
    const t = wizardFixture();
    const result = await t.runNonTty(["slack"], { PI_SLACK_APP_TOKEN: "xapp-only-app" }, true);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("PI_SLACK_BOT_TOKEN");
    expect(result.stderr).toContain("agro secret set PI_SLACK_BOT_TOKEN");
    expect(result.stderr).not.toContain("PI_SLACK_APP_TOKEN");
    expect(result.stdout + result.stderr).not.toContain("xapp-only-app");
    expect(existsSync(t.wizardLog)).toBe(false);
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piEnv)).toBe(false);
  });

  it.each([
    { label: "stdin TTY only (stdout piped)", stdinTty: true, stdoutTty: false },
    { label: "stdout TTY only (stdin piped)", stdinTty: false, stdoutTty: true },
  ])("fails fast without invoking wizard when $label", async ({ stdinTty, stdoutTty }) => {
    const t = wizardFixture();
    const result = await t.runPty(["slack"], {}, { stdinTty, stdoutTty });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("PI_SLACK_APP_TOKEN");
    expect(result.stderr).toContain("PI_SLACK_BOT_TOKEN");
    expect(result.stderr).toContain("agro secret set");
    expect(existsSync(t.wizardLog)).toBe(false);
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piEnv)).toBe(false);
  });

  it("never prompts for `slack --headless` even inside a real TTY", async () => {
    const t = wizardFixture();
    const result = await t.runPty(["slack", "--headless"]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("PI_SLACK_APP_TOKEN");
    expect(result.stderr).toContain("PI_SLACK_BOT_TOKEN");
    expect(result.stderr).toContain("agro secret set PI_SLACK_APP_TOKEN");
    expect(result.stderr).toContain("agro secret set PI_SLACK_BOT_TOKEN");
    expect(existsSync(t.wizardLog)).toBe(false);
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piEnv)).toBe(false);
  });

  it("invokes slack-wizard.mjs in a foreground TTY when tokens are missing and launches after save", async () => {
    const wizardBody = [
      'import { writeFileSync } from "node:fs";',
      "const idx = process.argv.indexOf('--env-file');",
      "const envFile = idx >= 0 ? process.argv[idx + 1] : '';",
      'writeFileSync(process.env.WIZARD_LOG, JSON.stringify({ argv: process.argv.slice(2), stdinIsTTY: Boolean(process.stdin.isTTY), stdoutIsTTY: Boolean(process.stdout.isTTY) }));',
      'writeFileSync(envFile, "PI_SLACK_APP_TOKEN=xapp-wizard-saved\\nPI_SLACK_BOT_TOKEN=xoxb-wizard-saved\\n", { mode: 0o600 });',
      "process.exit(0);",
      "",
    ].join("\n");
    const t = wizardFixture(wizardBody);
    const result = await t.runPty(["slack"]);
    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(t.wizardLog)).toBe(true);
    const logged = JSON.parse(readFileSync(t.wizardLog, "utf8")) as {
      argv: string[];
      stdinIsTTY: boolean;
      stdoutIsTTY: boolean;
    };
    expect(logged.stdinIsTTY).toBe(true);
    expect(logged.stdoutIsTTY).toBe(true);
    expect(logged.argv).toEqual(["--env-file", join(t.harness, ".devcontainer", ".env")]);
    expect(readFileSync(t.piEnv, "utf8")).toBe(
      ["PI_SLACK_APP_TOKEN=xapp-wizard-saved", "PI_SLACK_BOT_TOKEN=xoxb-wizard-saved", ""].join("\n"),
    );
  });

  it("exits 0 without launching Pi when the wizard cancels cleanly", async () => {
    const t = wizardFixture();
    const result = await t.runPty(["slack"]);
    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(t.wizardLog)).toBe(true);
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piEnv)).toBe(false);
    expect(result.stdout).not.toContain("started");
  });

  it("exits nonzero without launching Pi when the wizard exits nonzero", async () => {
    const wizardBody = [
      'import { writeFileSync } from "node:fs";',
      'writeFileSync(process.env.WIZARD_LOG, "failed");',
      "process.exit(1);",
      "",
    ].join("\n");
    const t = wizardFixture(wizardBody);
    const result = await t.runPty(["slack"]);
    expect(result.status).not.toBe(0);
    expect(existsSync(t.wizardLog)).toBe(true);
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piEnv)).toBe(false);
  });

  it("skips the wizard when both tokens are present and valid in non-TTY", async () => {
    const t = wizardFixture();
    const result = await t.runNonTty(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-valid-nontty",
      PI_SLACK_BOT_TOKEN: "xoxb-valid-nontty",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(t.wizardLog)).toBe(false);
    expect(readFileSync(t.piEnv, "utf8")).toBe(
      ["PI_SLACK_APP_TOKEN=xapp-valid-nontty", "PI_SLACK_BOT_TOKEN=xoxb-valid-nontty", ""].join("\n"),
    );
  });

  it("skips the wizard without prompting when both tokens are present and valid in a TTY", async () => {
    const t = wizardFixture();
    const result = await t.runPty(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-valid-tty",
      PI_SLACK_BOT_TOKEN: "xoxb-valid-tty",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(t.wizardLog)).toBe(false);
    expect(readFileSync(t.piEnv, "utf8")).toBe(
      ["PI_SLACK_APP_TOKEN=xapp-valid-tty", "PI_SLACK_BOT_TOKEN=xoxb-valid-tty", ""].join("\n"),
    );
  });

  it("fails via US-005 in a TTY without launching Pi or modifying stored secrets when both tokens are invalid", async () => {
    const { url } = await startSlackStub((req, res) => {
      if (req.url === "/auth.test") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "invalid_auth" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, url: "wss://example.invalid" }));
    });

    const t = wizardFixture();
    const envPath = join(t.harness, ".env");
    const originalEnvContent = "PI_SLACK_APP_TOKEN=xapp-stored-val\nPI_SLACK_BOT_TOKEN=xoxb-stored-bad\nOTHER_KEY=keep-me\n";
    writeFileSync(envPath, originalEnvContent, { mode: 0o600 });
    const originalBytes = readFileSync(envPath);

    const result = await t.runPty(["slack"], { SLACK_API_BASE_URL: url });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("auth.test");
    expect(result.stderr).toContain("rejected credentials");
    expect(result.stderr).toContain("agro secret set PI_SLACK_BOT_TOKEN");
    expect(result.stdout + result.stderr).not.toContain("xapp-");
    expect(result.stdout + result.stderr).not.toContain("xoxb-");
    expect(existsSync(t.wizardLog)).toBe(false);
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piEnv)).toBe(false);
    expect(readFileSync(envPath)).toEqual(originalBytes);
  });
});

interface InteractiveStep {
  waitFor: string;
  send: string;
}

interface InteractiveRunResult extends RunResult {
  remainingSteps: number;
}

function spawnInteractivePty(
  cmd: string[],
  options: {
    env: NodeJS.ProcessEnv;
    cwd?: string;
    steps: InteractiveStep[];
    timeoutSec?: number;
  },
): Promise<InteractiveRunResult> {
  const pyScript = [
    "import errno, json, os, pty, select, subprocess, sys, time",
    "cfg = json.loads(sys.argv[1])",
    "cmd = cfg['cmd']",
    "steps = cfg['steps']",
    "timeout = cfg['timeout']",
    "child_env = cfg['env']",
    "master_fd, slave_fd = pty.openpty()",
    "proc = subprocess.Popen(cmd, stdin=slave_fd, stdout=slave_fd, stderr=subprocess.PIPE, env=child_env, close_fds=True)",
    "os.close(slave_fd)",
    "out_chunks = []",
    "err_chunks = []",
    "decoded_out = ''",
    "cursor = 0",
    "step_idx = 0",
    "fds = [master_fd, proc.stderr.fileno()]",
    "err_fd = proc.stderr.fileno()",
    "deadline = time.monotonic() + timeout",
    "while fds:",
    "    if time.monotonic() > deadline:",
    "        proc.kill()",
    "        break",
    "    readable, _, _ = select.select(fds, [], [], 0.05)",
    "    for fd in readable:",
    "        try:",
    "            data = os.read(fd, 4096)",
    "        except OSError as exc:",
    "            if exc.errno == errno.EIO:",
    "                data = b''",
    "            else:",
    "                raise",
    "        if not data:",
    "            fds.remove(fd)",
    "            continue",
    "        if fd == err_fd:",
    "            err_chunks.append(data)",
    "        else:",
    "            out_chunks.append(data)",
    "            decoded_out += data.decode('utf-8', 'replace')",
    "    while step_idx < len(steps):",
    "        needle = steps[step_idx]['waitFor']",
    "        pos = decoded_out.find(needle, cursor)",
    "        if pos == -1:",
    "            break",
    "        cursor = pos + len(needle)",
    "        os.write(master_fd, steps[step_idx]['send'].encode('utf-8'))",
    "        step_idx += 1",
    "    if proc.poll() is not None and not readable:",
    "        for fd in list(fds):",
    "            try:",
    "                while True:",
    "                    r, _, _ = select.select([fd], [], [], 0)",
    "                    if not r:",
    "                        break",
    "                    data = os.read(fd, 4096)",
    "                    if not data:",
    "                        break",
    "                    if fd == err_fd:",
    "                        err_chunks.append(data)",
    "                    else:",
    "                        out_chunks.append(data)",
    "            except OSError:",
    "                pass",
    "        break",
    "rc = proc.wait()",
    "os.close(master_fd)",
    "payload = {",
    "    'status': rc,",
    "    'stdout': b''.join(out_chunks).decode('utf-8', 'replace'),",
    "    'stderr': b''.join(err_chunks).decode('utf-8', 'replace'),",
    "    'remainingSteps': len(steps) - step_idx,",
    "}",
    "sys.stdout.write(json.dumps(payload))",
  ].join("\n");

  return new Promise((resolve, reject) => {
    const childEnv: Record<string, string> = {};
    for (const [k, v] of Object.entries(options.env)) {
      if (v !== undefined) childEnv[k] = v;
    }
    const payload = JSON.stringify({
      cmd,
      steps: options.steps,
      timeout: options.timeoutSec ?? 10,
      env: childEnv,
    });
    const child = spawn("python3", ["-c", pyScript, payload], {
      env: process.env,
      cwd: options.cwd,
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
    child.on("close", (status) => {
      if (status !== 0) {
        reject(new Error(`python3 interactive pty harness failed (exit ${status}): ${stderr}`));
        return;
      }
      resolve(JSON.parse(stdout) as InteractiveRunResult);
    });
  });
}

function wizardBaseEnv(extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    SLACK_API_BASE_URL: defaultSlackApiUrl,
    ...extra,
  };
  if (!("PI_SLACK_APP_TOKEN" in extra)) delete env.PI_SLACK_APP_TOKEN;
  if (!("PI_SLACK_BOT_TOKEN" in extra)) delete env.PI_SLACK_BOT_TOKEN;
  if (!("NO_COLOR" in extra)) delete env.NO_COLOR;
  return env;
}

describe("US-007: guide first-time configuration", () => {
  it("guides first-run setup for both missing keys with step progress, Slack paths, masked input, and US-005 validation", async () => {
    const receivedAuth: Array<{ url: string; auth: string }> = [];
    const { url } = await startSlackStub((req, res) => {
      receivedAuth.push({ url: req.url ?? "", auth: String(req.headers.authorization ?? "") });
      if (req.url === "/apps.connections.open") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, url: "wss://wss-primary.slack.com/link/?ticket=test" }));
        return;
      }
      if (req.url === "/auth.test") {
        res.writeHead(200, {
          "content-type": "application/json",
          "x-oauth-scopes": REQUIRED_BOT_SCOPES.join(","),
        });
        res.end(JSON.stringify({ ok: true, team: "agro-test", user: "agro" }));
        return;
      }
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "not_found" }));
    });

    const temp = mkdtempSync(join(tmpdir(), "slack-wizard-us007-"));
    tempDirs.push(temp);
    const envFile = join(temp, ".env");
    const appSecret = "xapp-1-secret-first-run-app";
    const botSecret = "xoxb-1-secret-first-run-bot";

    const result = await spawnInteractivePty(["node", "--", WIZARD, "--env-file", envFile], {
      env: wizardBaseEnv({ SLACK_API_BASE_URL: url }),
      cwd: temp,
      steps: [
        { waitFor: "Enter PI_SLACK_APP_TOKEN", send: `${appSecret}\r` },
        { waitFor: "Enter PI_SLACK_BOT_TOKEN", send: `${botSecret}\r` },
        { waitFor: "Save to", send: "n" },
      ],
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.remainingSteps).toBe(0);
    expect(result.stdout).toContain("Step 1 of 2");
    expect(result.stdout).toContain("Step 2 of 2");
    expect(result.stdout).toContain("Basic Information -> App-Level Tokens");
    expect(result.stdout).toContain("OAuth & Permissions -> Bot User OAuth Token");
    expect(result.stdout).toContain("*".repeat(appSecret.length));
    expect(result.stdout).toContain("*".repeat(botSecret.length));
    expect(result.stdout + result.stderr).not.toContain(appSecret);
    expect(result.stdout + result.stderr).not.toContain(botSecret);
    expect(result.stdout + result.stderr).not.toContain("secret-first-run");
    expect(receivedAuth).toEqual([
      { url: "/apps.connections.open", auth: `Bearer ${appSecret}` },
      { url: "/auth.test", auth: `Bearer ${botSecret}` },
    ]);
  });

  it("prompts only for PI_SLACK_APP_TOKEN when PI_SLACK_BOT_TOKEN is already present", async () => {
    const temp = mkdtempSync(join(tmpdir(), "slack-wizard-us007-"));
    tempDirs.push(temp);
    const envFile = join(temp, ".env");
    const appSecret = "xapp-partial-only-app";

    const result = await spawnInteractivePty(["node", "--", WIZARD, "--env-file", envFile], {
      env: wizardBaseEnv({ PI_SLACK_BOT_TOKEN: "xoxb-existing-bot" }),
      cwd: temp,
      steps: [
        { waitFor: "Enter PI_SLACK_APP_TOKEN", send: `${appSecret}\r` },
        { waitFor: "Save to", send: "n" },
      ],
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.remainingSteps).toBe(0);
    expect(result.stdout).toContain("Step 1 of 1");
    expect(result.stdout).toContain("PI_SLACK_APP_TOKEN");
    expect(result.stdout).toContain("Basic Information -> App-Level Tokens");
    expect(result.stdout).not.toContain("PI_SLACK_BOT_TOKEN");
    expect(result.stdout).not.toContain("OAuth & Permissions -> Bot User OAuth Token");
    expect(result.stdout + result.stderr).not.toContain(appSecret);
    expect(result.stdout + result.stderr).not.toContain("xoxb-existing-bot");
  });

  it("prompts only for PI_SLACK_BOT_TOKEN when PI_SLACK_APP_TOKEN is already present", async () => {
    const temp = mkdtempSync(join(tmpdir(), "slack-wizard-us007-"));
    tempDirs.push(temp);
    const envFile = join(temp, ".env");
    const botSecret = "xoxb-partial-only-bot";

    const result = await spawnInteractivePty(["node", "--", WIZARD, "--env-file", envFile], {
      env: wizardBaseEnv({ PI_SLACK_APP_TOKEN: "xapp-existing-app" }),
      cwd: temp,
      steps: [
        { waitFor: "Enter PI_SLACK_BOT_TOKEN", send: `${botSecret}\r` },
        { waitFor: "Save to", send: "n" },
      ],
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.remainingSteps).toBe(0);
    expect(result.stdout).toContain("Step 1 of 1");
    expect(result.stdout).toContain("PI_SLACK_BOT_TOKEN");
    expect(result.stdout).toContain("OAuth & Permissions -> Bot User OAuth Token");
    expect(result.stdout).not.toContain("PI_SLACK_APP_TOKEN");
    expect(result.stdout).not.toContain("Basic Information -> App-Level Tokens");
    expect(result.stdout + result.stderr).not.toContain(botSecret);
    expect(result.stdout + result.stderr).not.toContain("xapp-existing-app");
  });

  it("supports backspace editing in masked input and validates the corrected token", async () => {
    const expectedApp = "xapp-backspace-clean";
    let receivedToken = "";
    const { url } = await startSlackStub((req, res) => {
      receivedToken = String(req.headers.authorization ?? "");
      if (req.url === "/apps.connections.open" && receivedToken === `Bearer ${expectedApp}`) {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, url: "wss://example.invalid" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "invalid_auth" }));
    });

    const temp = mkdtempSync(join(tmpdir(), "slack-wizard-us007-"));
    tempDirs.push(temp);
    const envFile = join(temp, ".env");

    const result = await spawnInteractivePty(["node", "--", WIZARD, "--env-file", envFile], {
      env: wizardBaseEnv({ SLACK_API_BASE_URL: url, PI_SLACK_BOT_TOKEN: "xoxb-existing" }),
      cwd: temp,
      steps: [
        { waitFor: "Enter PI_SLACK_APP_TOKEN", send: `${expectedApp}XY\x7f\x7f\r` },
        { waitFor: "Save to", send: "n" },
      ],
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.remainingSteps).toBe(0);
    expect(receivedToken).toBe(`Bearer ${expectedApp}`);
    expect(result.stdout + result.stderr).not.toContain(expectedApp);
  });

  it("lets the operator retry a failed key without re-entering an already-validated key", async () => {
    const appCalls: string[] = [];
    const botCalls: string[] = [];
    const { url } = await startSlackStub((req, res) => {
      const auth = String(req.headers.authorization ?? "");
      if (req.url === "/apps.connections.open") {
        appCalls.push(auth);
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, url: "wss://example.invalid" }));
        return;
      }
      if (req.url === "/auth.test") {
        botCalls.push(auth);
        if (auth === "Bearer xoxb-good-retry") {
          res.writeHead(200, {
            "content-type": "application/json",
            "x-oauth-scopes": REQUIRED_BOT_SCOPES.join(","),
          });
          res.end(JSON.stringify({ ok: true, team: "agro-test", user: "agro" }));
          return;
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "invalid_auth" }));
        return;
      }
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "not_found" }));
    });

    const temp = mkdtempSync(join(tmpdir(), "slack-wizard-us007-"));
    tempDirs.push(temp);
    const envFile = join(temp, ".env");

    const result = await spawnInteractivePty(["node", "--", WIZARD, "--env-file", envFile], {
      env: wizardBaseEnv({ SLACK_API_BASE_URL: url }),
      cwd: temp,
      steps: [
        { waitFor: "Enter PI_SLACK_APP_TOKEN", send: "xapp-good-once\r" },
        { waitFor: "Enter PI_SLACK_BOT_TOKEN", send: "xoxb-bad-attempt\r" },
        { waitFor: "Retry PI_SLACK_BOT_TOKEN", send: "r" },
        { waitFor: "Enter PI_SLACK_BOT_TOKEN", send: "xoxb-good-retry\r" },
        { waitFor: "Save to", send: "n" },
      ],
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.remainingSteps).toBe(0);
    expect(appCalls).toEqual(["Bearer xapp-good-once"]);
    expect(botCalls).toEqual(["Bearer xoxb-bad-attempt", "Bearer xoxb-good-retry"]);
    expect(result.stdout).toContain("auth.test");
    expect(result.stdout).toContain("rejected credentials");
    expect(result.stdout + result.stderr).not.toContain("xapp-good-once");
    expect(result.stdout + result.stderr).not.toContain("xoxb-bad-attempt");
    expect(result.stdout + result.stderr).not.toContain("xoxb-good-retry");
  });

  it.each([
    { label: "Ctrl-C", key: "\x03" },
    { label: "Escape", key: "\x1b" },
  ])("exits 0 cleanly with zero writes when canceled via $label", async ({ key }) => {
    const temp = mkdtempSync(join(tmpdir(), "slack-wizard-us007-"));
    tempDirs.push(temp);
    const envFile = join(temp, ".env");

    const result = await spawnInteractivePty(["node", "--", WIZARD, "--env-file", envFile], {
      env: wizardBaseEnv(),
      cwd: temp,
      steps: [{ waitFor: "Enter PI_SLACK_APP_TOKEN", send: `xapp-partial${key}` }],
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.remainingSteps).toBe(0);
    expect(result.stdout.toLowerCase()).toContain("cancel");
    expect(result.stdout + result.stderr).not.toContain("xapp-partial");
    expect(existsSync(envFile)).toBe(false);
  });

  it("exits 0 cleanly when cancel is selected at the retry prompt", async () => {
    const { url } = await startSlackStub((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "invalid_auth" }));
    });

    const temp = mkdtempSync(join(tmpdir(), "slack-wizard-us007-"));
    tempDirs.push(temp);
    const envFile = join(temp, ".env");

    const result = await spawnInteractivePty(["node", "--", WIZARD, "--env-file", envFile], {
      env: wizardBaseEnv({ SLACK_API_BASE_URL: url, PI_SLACK_BOT_TOKEN: "xoxb-existing" }),
      cwd: temp,
      steps: [
        { waitFor: "Enter PI_SLACK_APP_TOKEN", send: "xapp-bad-cancel\r" },
        { waitFor: "Retry PI_SLACK_APP_TOKEN", send: "c" },
      ],
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.remainingSteps).toBe(0);
    expect(result.stdout.toLowerCase()).toContain("cancel");
    expect(result.stdout + result.stderr).not.toContain("xapp-bad-cancel");
    expect(existsSync(envFile)).toBe(false);
  });

  it("honors NO_COLOR=1 by emitting plain text with zero ANSI escape sequences", async () => {
    let botAttempt = 0;
    const { url } = await startSlackStub((req, res) => {
      if (req.url === "/apps.connections.open") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, url: "wss://example.invalid" }));
        return;
      }
      if (req.url === "/auth.test") {
        botAttempt += 1;
        if (botAttempt === 1) {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "invalid_auth" }));
          return;
        }
        res.writeHead(200, {
          "content-type": "application/json",
          "x-oauth-scopes": REQUIRED_BOT_SCOPES.join(","),
        });
        res.end(JSON.stringify({ ok: true, team: "agro-test", user: "agro" }));
        return;
      }
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "not_found" }));
    });

    const temp = mkdtempSync(join(tmpdir(), "slack-wizard-us007-"));
    tempDirs.push(temp);
    const envFile = join(temp, ".env");

    const result = await spawnInteractivePty(["node", "--", WIZARD, "--env-file", envFile], {
      env: wizardBaseEnv({ SLACK_API_BASE_URL: url, NO_COLOR: "1" }),
      cwd: temp,
      steps: [
        { waitFor: "Enter PI_SLACK_APP_TOKEN", send: "xapp-nocolor-app\r" },
        { waitFor: "Enter PI_SLACK_BOT_TOKEN", send: "xoxb-nocolor-bad\r" },
        { waitFor: "Retry PI_SLACK_BOT_TOKEN", send: "r" },
        { waitFor: "Enter PI_SLACK_BOT_TOKEN", send: "xoxb-nocolor-good\r" },
        { waitFor: "Save to", send: "n" },
      ],
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.remainingSteps).toBe(0);
    expect(result.stdout).not.toMatch(/\x1b\[/);
    expect(result.stderr).not.toMatch(/\x1b\[/);
    expect(result.stdout).toContain("Step 1 of 2");
    expect(result.stdout).toContain("Step 2 of 2");
  });
});

function realWizardGatewayFixture() {
  const t = wizardFixture();
  rmSync(join(t.harness, ".agro", "scripts", "slack-wizard.mjs"), { force: true });
  return t;
}

describe("US-008: confirm or cancel setup", () => {
  it.each([
    { label: "n", key: "n" },
    { label: "Enter (default No)", key: "\r" },
    { label: "Ctrl-C", key: "\x03" },
    { label: "Escape", key: "\x1b" },
  ])("displays resolved storage file path and exits 0 with zero writes when declined via $label", async ({ key }) => {
    const temp = mkdtempSync(join(tmpdir(), "slack-wizard-us008-"));
    tempDirs.push(temp);
    const harness = join(temp, "harness");
    const home = join(temp, "home");
    mkdirSync(join(harness, ".agro"), { recursive: true });
    mkdirSync(home, { recursive: true });
    const envFile = join(harness, ".env");
    const originalContent = "OTHER_KEY=keep-me\n";
    writeFileSync(envFile, originalContent, { mode: 0o600 });
    const originalBytes = readFileSync(envFile);

    const appSecret = "xapp-decline-app-secret";
    const botSecret = "xoxb-decline-bot-secret";

    const result = await spawnInteractivePty(["node", "--", WIZARD, "--env-file", envFile], {
      env: wizardBaseEnv({ HOME: home, AGRO_BIN: AGRO_DIST }),
      cwd: harness,
      steps: [
        { waitFor: "Enter PI_SLACK_APP_TOKEN", send: `${appSecret}\r` },
        { waitFor: "Enter PI_SLACK_BOT_TOKEN", send: `${botSecret}\r` },
        { waitFor: "Save to", send: key },
      ],
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.remainingSteps).toBe(0);
    expect(result.stdout).toContain(envFile);
    expect(result.stdout).toContain("PI_SLACK_APP_TOKEN");
    expect(result.stdout).toContain("PI_SLACK_BOT_TOKEN");
    expect(result.stdout.toLowerCase()).toContain("cancel");
    expect(result.stdout + result.stderr).not.toContain(appSecret);
    expect(result.stdout + result.stderr).not.toContain(botSecret);
    expect(readFileSync(envFile)).toEqual(originalBytes);
    expect(existsSync(join(home, ".pi", "msg-bridge.json"))).toBe(false);
  });

  it("persists validated keys via agro secret set with mode 0600 and preserves unrelated keys on confirm", async () => {
    const temp = mkdtempSync(join(tmpdir(), "slack-wizard-us008-"));
    tempDirs.push(temp);
    const harness = join(temp, "harness");
    mkdirSync(join(harness, ".agro"), { recursive: true });
    const envFile = join(harness, ".env");
    writeFileSync(envFile, "OTHER_KEY=keep-me\nGH_TOKEN=ghp_unrelated_keep\n", { mode: 0o644 });

    const appSecret = "xapp-confirm-app-secret";
    const botSecret = "xoxb-confirm-bot-secret";

    const result = await spawnInteractivePty(["node", "--", WIZARD, "--env-file", envFile], {
      env: wizardBaseEnv({ AGRO_BIN: AGRO_DIST }),
      cwd: harness,
      steps: [
        { waitFor: "Enter PI_SLACK_APP_TOKEN", send: `${appSecret}\r` },
        { waitFor: "Enter PI_SLACK_BOT_TOKEN", send: `${botSecret}\r` },
        { waitFor: "Save to", send: "y" },
      ],
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.remainingSteps).toBe(0);
    expect(result.stdout).toContain(envFile);
    expect(result.stdout + result.stderr).not.toContain(appSecret);
    expect(result.stdout + result.stderr).not.toContain(botSecret);

    const saved = readFileSync(envFile, "utf8");
    expect(saved).toContain("OTHER_KEY=keep-me");
    expect(saved).toContain("GH_TOKEN=ghp_unrelated_keep");
    expect(saved).toContain(`PI_SLACK_APP_TOKEN=${appSecret}`);
    expect(saved).toContain(`PI_SLACK_BOT_TOKEN=${botSecret}`);
    expect(statSync(envFile).mode & 0o777).toBe(0o600);
  });

  it("falls back to repo .agro/cli/dist/agro.js when agro is not on PATH", async () => {
    const temp = mkdtempSync(join(tmpdir(), "slack-wizard-us008-"));
    tempDirs.push(temp);
    const harness = join(temp, "harness");
    mkdirSync(join(harness, ".agro"), { recursive: true });
    const envFile = join(harness, ".env");

    const appSecret = "xapp-fallback-app-secret";
    const botSecret = "xoxb-fallback-bot-secret";
    const filteredPath = (process.env.PATH ?? "")
      .split(":")
      .filter((dir) => dir && !existsSync(join(dir, "agro")))
      .join(":");
    const env = wizardBaseEnv({ PATH: filteredPath });
    delete env.AGRO_BIN;

    const result = await spawnInteractivePty([process.execPath, "--", WIZARD, "--env-file", envFile], {
      env,
      cwd: harness,
      steps: [
        { waitFor: "Enter PI_SLACK_APP_TOKEN", send: `${appSecret}\r` },
        { waitFor: "Enter PI_SLACK_BOT_TOKEN", send: `${botSecret}\r` },
        { waitFor: "Save to", send: "y" },
      ],
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.remainingSteps).toBe(0);
    expect(existsSync(envFile)).toBe(true);
    const saved = readFileSync(envFile, "utf8");
    expect(saved).toContain(`PI_SLACK_APP_TOKEN=${appSecret}`);
    expect(saved).toContain(`PI_SLACK_BOT_TOKEN=${botSecret}`);
    expect(statSync(envFile).mode & 0o777).toBe(0o600);
  });

  it("canceling at confirmation via gateway.sh slack exits 0 with zero writes and does not launch Pi", async () => {
    const t = realWizardGatewayFixture();
    const envFile = join(t.harness, ".env");
    writeFileSync(envFile, "UNRELATED=stay\n", { mode: 0o600 });
    const originalBytes = readFileSync(envFile);

    const result = await spawnInteractivePty(["bash", GATEWAY, "slack"], {
      env: { ...t.baseEnv, AGRO_BIN: AGRO_DIST },
      cwd: t.temp,
      steps: [
        { waitFor: "Enter PI_SLACK_APP_TOKEN", send: "xapp-gw-cancel-app\r" },
        { waitFor: "Enter PI_SLACK_BOT_TOKEN", send: "xoxb-gw-cancel-bot\r" },
        { waitFor: "Save to", send: "n" },
      ],
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.remainingSteps).toBe(0);
    expect(result.stdout).toContain(envFile);
    expect(result.stdout).not.toContain("started");
    expect(readFileSync(envFile)).toEqual(originalBytes);
    expect(existsSync(join(t.home, ".pi", "msg-bridge.json"))).toBe(false);
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piEnv)).toBe(false);
  });

  it("saves via agro secret set, continues directly to Pi launch, and skips setup on the next run", async () => {
    const t = realWizardGatewayFixture();
    const appSecret = "xapp-e2e-launch-app";
    const botSecret = "xoxb-e2e-launch-bot";

    const first = await spawnInteractivePty(["bash", GATEWAY, "slack"], {
      env: { ...t.baseEnv, AGRO_BIN: AGRO_DIST },
      cwd: t.temp,
      steps: [
        { waitFor: "Enter PI_SLACK_APP_TOKEN", send: `${appSecret}\r` },
        { waitFor: "Enter PI_SLACK_BOT_TOKEN", send: `${botSecret}\r` },
        { waitFor: "Save to", send: "y" },
      ],
    });

    expect(first.status, first.stderr).toBe(0);
    expect(first.remainingSteps).toBe(0);
    expect(first.stdout).toContain(join(t.harness, ".devcontainer", ".env"));
    expect(first.stdout + first.stderr).not.toContain(appSecret);
    expect(first.stdout + first.stderr).not.toContain(botSecret);

    const storedEnvPath = join(t.harness, ".env");
    expect(existsSync(storedEnvPath)).toBe(true);
    expect(statSync(storedEnvPath).mode & 0o777).toBe(0o600);
    expect(readFileSync(t.piEnv, "utf8")).toBe(
      [`PI_SLACK_APP_TOKEN=${appSecret}`, `PI_SLACK_BOT_TOKEN=${botSecret}`, ""].join("\n"),
    );
    expect(existsSync(join(t.home, ".pi", "msg-bridge.json"))).toBe(true);

    rmSync(t.piEnv, { force: true });

    const second = await spawnInteractivePty(["bash", GATEWAY, "slack"], {
      env: { ...t.baseEnv, AGRO_BIN: AGRO_DIST },
      cwd: t.temp,
      steps: [],
    });

    expect(second.status, second.stderr).toBe(0);
    expect(second.stdout).not.toContain("Slack Setup Wizard");
    expect(second.stdout).not.toContain("Enter PI_SLACK");
    expect(second.stdout).not.toContain("Save to");
    expect(readFileSync(t.piEnv, "utf8")).toBe(
      [`PI_SLACK_APP_TOKEN=${appSecret}`, `PI_SLACK_BOT_TOKEN=${botSecret}`, ""].join("\n"),
    );
  });

  it("exits nonzero with a redacted error and does not launch Pi when agro secret set fails", async () => {
    const t = realWizardGatewayFixture();
    const failingAgro = join(t.temp, "failing-agro");
    writeFileSync(
      failingAgro,
      [
        "#!/usr/bin/env bash",
        "read -r secret_val || true",
        'echo "write failed for $3 value=$secret_val" >&2',
        "exit 1",
        "",
      ].join("\n"),
      { mode: 0o755 },
    );

    const appSecret = "xapp-fail-save-app";
    const botSecret = "xoxb-fail-save-bot";

    const result = await spawnInteractivePty(["bash", GATEWAY, "slack"], {
      env: { ...t.baseEnv, AGRO_BIN: failingAgro },
      cwd: t.temp,
      steps: [
        { waitFor: "Enter PI_SLACK_APP_TOKEN", send: `${appSecret}\r` },
        { waitFor: "Enter PI_SLACK_BOT_TOKEN", send: `${botSecret}\r` },
        { waitFor: "Save to", send: "y" },
      ],
    });

    expect(result.status).not.toBe(0);
    expect(result.remainingSteps).toBe(0);
    expect(result.stderr).toContain("PI_SLACK_APP_TOKEN");
    expect(result.stderr).toContain("agro secret set");
    expect(result.stderr).toContain("[REDACTED]");
    expect(result.stdout + result.stderr).not.toContain(appSecret);
    expect(result.stdout + result.stderr).not.toContain(botSecret);
    expect(result.stderr).not.toContain("xapp-");
    expect(result.stderr).not.toContain("xoxb-");
    expect(existsSync(t.piEnv)).toBe(false);
    expect(existsSync(join(t.home, ".pi", "msg-bridge.json"))).toBe(false);
  });
});
