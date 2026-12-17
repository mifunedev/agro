import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { loadRequiredBotScopes } from "../slack-preflight.mjs";

const ROOT = join(import.meta.dirname, "../../..");
const GATEWAY = join(ROOT, ".agro/scripts/gateway.sh");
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
