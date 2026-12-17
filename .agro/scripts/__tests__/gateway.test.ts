import { execFileSync, spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { runSecretSet } from "../../cli/src/commands/secret.js";
import { loadRequiredBotScopes } from "../slack-preflight.mjs";

const ROOT = join(import.meta.dirname, "../../..");
const GATEWAY = join(ROOT, ".agro/scripts/gateway.sh");
const REQUIRED_BOT_SCOPES = loadRequiredBotScopes(join(ROOT, ".pi/install/slack-manifest.yaml"));

let defaultSlackApiUrl = "";
let defaultSlackServer: Server | null = null;
const extraSlackServers: Server[] = [];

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

function spawnBashAsync(
  args: string[],
  options: { env: NodeJS.ProcessEnv; cwd?: string },
): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn("bash", args, {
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
    child.on("close", (status) => resolve({ status, stdout, stderr }));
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
  await Promise.all(
    extraSlackServers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
        }),
    ),
  );
});

function gateway(): string {
  return readFileSync(GATEWAY, "utf8");
}

describe("gateway client-session launcher", () => {
  it("parses as valid bash", () => {
    execFileSync("bash", ["-n", GATEWAY]);
  });

  it("runs the pi backend under the self-healing supervisor", () => {
    expect(gateway()).toContain(".devcontainer/client-slack-supervise.sh");
  });

  it("runs the hermes backend via `hermes gateway run`", () => {
    expect(gateway()).toContain("hermes gateway run");
  });

  it("pins the hermes backend to the harness runtime home and cwd", () => {
    expect(gateway()).toContain("HERMES_GATEWAY_HOME:-$HARNESS/.hermes");
    expect(gateway()).toContain("HERMES_GATEWAY_CWD:-$HARNESS");
    expect(gateway()).toContain("/usr/local/bin/hermes");
    expect(gateway()).toContain("ensure_hermes_gateway_cwd");
  });

  it("does not rewrite Hermes credentials during startup", () => {
    expect(gateway()).not.toContain("sync_hermes_teams_env_aliases");
  });

  it("matches session names EXACTLY (no client-slack-hermes prefix collision)", () => {
    expect(gateway()).toContain("grep -Fxq");
    expect(gateway()).not.toMatch(/^\s*tmux has-session/m);
  });

  it("collapses slack and msg-bridge into deprecated aliases for pi", () => {
    expect(gateway()).toContain("msg-bridge");
    expect(gateway()).not.toContain("open_msg_bridge");
    expect(gateway()).not.toContain("msg_bridge_usage");
  });

  it("reconciles the installed bridge when the reviewed fork pin changes", () => {
    expect(gateway()).toContain('FORK_PIN="github:ryaneggz/pi-messenger-bridge#468f02c8fc4a53779bb5dc737b3ecd63e7e24c21"');
    expect(gateway()).toContain(".agro-pin");
    expect(gateway()).toContain('installed_pin" != "$FORK_PIN');
    expect(gateway()).toContain('printf \'%s\\n\' "$FORK_PIN" >"$bridge_pin_file"');
  });
});


const bridgeEntry = process.env.AGRO_LOCAL_BRIDGE_ENTRY;

it.skipIf(bridgeEntry === undefined)("routes delayed Slack replies through the local bridge build", async () => {
  if (!bridgeEntry || !isAbsolute(bridgeEntry) || !existsSync(bridgeEntry)) {
    throw new Error(`Expected an absolute path to a local bridge build: ${bridgeEntry}`);
  }
  const dependency = (name: string) => join(dirname(bridgeEntry), `${name}.js`);
  const post = vi.fn();
  const subscribe = vi.fn<(handler: (message: object) => void) => void>();
  const manager = vi.fn(() => ({
    TransportManager: class {
      onMessage = subscribe;
      onError = vi.fn();
      getAllTransports = () => [];
      sendTyping = async () => {};
      sendMessage = post;
    },
  }));
  const config = vi.fn(() => ({ loadConfig: () => ({ showWidget: false, autoConnect: false }) }));
  vi.doMock(dependency("transports/manager"), manager);
  vi.doMock(dependency("config"), config);
  vi.doMock(dependency("auth/challenge-auth"), () => ({ ChallengeAuth: class {} }));
  for (const name of ["lock", "ui/main-menu", "ui/status-widget", "transports/slack", "transports/telegram",
    "transports/discord", "transports/matrix", "transports/whatsapp"]) {
    vi.doMock(dependency(name), () => ({}));
  }
  const { default: bridge } = await import(bridgeEntry);
  expect(manager).toHaveBeenCalled();
  expect(config).toHaveBeenCalled();
  const handlers: Record<string, (event: object, ctx: object) => unknown> = {};
  const on = (name: string, handler: typeof handlers[string]) => { handlers[name] = handler; };
  const emit = async (name: string, event = {}) => handlers[name](event, { ui: { setWidget: vi.fn(), notify: vi.fn() } });
  const sendMessage = vi.fn<(message: object) => void>();
  bridge({ on, events: { on }, registerCommand: vi.fn(), sendMessage });
  await emit("session_start");
  const inbound = subscribe.mock.calls[0][0];
  async function start(message?: object) {
    await emit("turn_start");
    if (message) await emit("message_start", { message });
  }
  function end(text: string, call?: object) {
    return emit("turn_end", { message: { role: "assistant", stopReason: call ? "toolUse" : "stop",
      content: [{ type: "text", text }, ...(call ? [call] : [])] } });
  }
  async function monitor(monitorId: string, reply: string, status: string) {
    const loopId = `1${monitorId}`;
    const input = { command: "check", onDone: "continue" };
    const toolCallId = `call${monitorId}`;
    await emit("monitor:started", { monitorId, command: input.command, timestamp: Date.now() });
    const text = `Monitor #${monitorId} started: check\nProgress: MonitorList shows the live output tail; monitor:output is rate-limited (monitorId: ${monitorId})\nInactivity timeout: 300s\nCompletion wake loop #${loopId}: fires when the monitor completes — no polling needed`;
    await emit("tool_result", { toolName: "MonitorCreate", toolCallId, input, isError: false, content: [{ type: "text", text }],
      details: { kind: "monitor", action: "create", tone: "success", summary: `Monitor #${monitorId} running · check` } });
    await end("internal", { type: "toolCall", name: "MonitorCreate", id: toolCallId, arguments: input });
    await start();
    await end(reply);
    await emit("agent_end");
    await emit("monitor:finished", { monitorId, status });
    await start({ role: "custom", customType: "pi-loop", display: false, content: "internal notice",
      details: { loopId, recurring: false, timestamp: Date.now(),
        trigger: { type: "event", source: "monitor:done", filter: JSON.stringify({ monitorId }) } } });
  }
  let id = 0;
  for (const chatId of ["C123", "D123"]) {
    const isGroupChat = chatId === "C123";
    const thread = isGroupChat ? "100.001" : undefined;
    for (const result of ["success", "blocked"]) {
      post.mockClear();
      inbound({ chatId, threadId: "100.001", isGroupChat, transport: "slack", username: "test", messageId: String(id), content: "task" });
      await start({ role: "custom", ...sendMessage.mock.lastCall![0] });
      await monitor(String(++id), "ack", "completed");
      expect(post.mock.calls).toEqual([[chatId, "slack", "ack", thread]]);
      await monitor(String(++id), "working", result === "blocked" ? "error" : "completed");
      await end(result);
      await start({ role: "user", content: "local" });
      await end("private");
      expect(post.mock.calls).toEqual([[chatId, "slack", "ack", thread], [chatId, "slack", result, thread]]);
    }
  }
});

const hermesFixtures: string[] = [];
afterEach(() => hermesFixtures.splice(0).forEach(path => rmSync(path, { recursive: true, force: true })));

function hermesFixture(workspaceName = "workspace with spaces") {
  const temp = mkdtempSync(join(tmpdir(), "gateway-hermes-"));
  hermesFixtures.push(temp);
  const harness = join(temp, workspaceName);
  const home = join(harness, ".hermes");
  const bin = join(temp, "bin");
  mkdirSync(join(harness, ".devcontainer"), { recursive: true });
  mkdirSync(home);
  mkdirSync(bin);
  const configLog = join(temp, "config-call");
  const launchLog = join(temp, "launch-call");
  const tmuxLog = join(temp, "tmux-call");
  writeFileSync(join(bin, "hermes"), `#!/usr/bin/env bash
if [ "$1" = config ]; then
  printf '%s\\n' "$HERMES_HOME" "$@" > "$CONFIG_LOG"
  exit "\${CONFIG_EXIT:-0}"
fi
printf '%s\\n' "$HERMES_HOME" "$HERMES_GATEWAY_CWD" "$PWD" "$@" > "$LAUNCH_LOG"
`, { mode: 0o755 });
  writeFileSync(join(bin, "tmux"), `#!/usr/bin/env bash
case "$1" in
  ls|pipe-pane) exit 0 ;;
  new-session)
    printf '%s\\n' "$@" > "$TMUX_LOG"
    bash -c "\${!#}"
    ;;
esac
`, { mode: 0o755 });
  writeFileSync(join(harness, ".devcontainer/client-slack-supervise.sh"), '#!/usr/bin/env bash\nexec bash -c "$SUPERVISE_CMD"\n', { mode: 0o755 });
  const env: NodeJS.ProcessEnv = {
    PATH: `${bin}:${process.env.PATH}`, HOME: join(temp, "user"), HARNESS: harness,
    TMPDIR: temp, CONFIG_LOG: configLog, LAUNCH_LOG: launchLog, TMUX_LOG: tmuxLog,
  };
  return { harness, home, env, configLog, launchLog, tmuxLog,
    launch: (extra: NodeJS.ProcessEnv = {}) => spawnSync("bash", [GATEWAY, "hermes", "--restart"], { encoding: "utf8", env: { ...env, ...extra }, cwd: temp }) };
}

describe("Hermes gateway workspace contract", () => {
  it.each(["auth.json", ".env", "config.yaml"])("rejects configured default home (%s) before config or tmux", file => {
    const t = hermesFixture();
    const fallback = join(t.env.HOME!, ".hermes");
    mkdirSync(fallback, { recursive: true });
    writeFileSync(join(fallback, file), "private-default-fixture\n");
    const result = t.launch();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(fallback);
    expect(result.stderr).toContain("explicitly select");
    expect(result.stderr).not.toContain("private-default-fixture");
    expect(existsSync(t.configLog)).toBe(false);
    expect(existsSync(t.tmuxLog)).toBe(false);
    expect(readFileSync(join(fallback, file), "utf8")).toBe("private-default-fixture\n");
  });

  it.each(["HERMES_HOME", "HERMES_GATEWAY_HOME"])("accepts deliberate %s selection with configured default home", key => {
    const t = hermesFixture();
    const fallback = join(t.env.HOME!, ".hermes");
    mkdirSync(fallback, { recursive: true });
    writeFileSync(join(fallback, "auth.json"), "fixture-state\n");
    expect(t.launch({ [key]: t.home }).status).toBe(0);
  });

  it("launches a workspace path containing a single quote as data", () => {
    const t = hermesFixture("workspace 'quoted");
    const result = t.launch();
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(t.launchLog, "utf8")).toBe([t.home, t.harness, t.harness, "gateway", "run", ""].join("\n"));
  });

  it("rejects a foreign inherited home before configuration or launch", () => {
    const t = hermesFixture();
    const before = "CLIENT_ID=fixture-client\nCLIENT_SECRET=fixture-secret\n";
    writeFileSync(join(t.home, ".env"), before);
    const result = t.launch({ HERMES_HOME: join(t.harness, "foreign") });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("unset HERMES_HOME");
    expect(existsSync(t.configLog)).toBe(false);
    expect(existsSync(t.tmuxLog)).toBe(false);
    expect(readFileSync(join(t.home, ".env"), "utf8")).toBe(before);
  });

  it.each(["file", "environment"])("rejects legacy-only Teams keys from %s before config or tmux", source => {
    const t = hermesFixture();
    const legacy = { CLIENT_ID: "private-client", CLIENT_SECRET: "private-secret", TENANT_ID: "private-tenant" };
    const before = "# Keep these bytes\r\nexport CLIENT_ID = 'private-client'\r\nCLIENT_SECRET=private-secret\r\nTENANT_ID=private-tenant\r\n";
    writeFileSync(join(t.home, ".env"), source === "file" ? before : "# untouched\n");
    const bytes = readFileSync(join(t.home, ".env"));
    const result = t.launch(source === "environment" ? legacy : {});
    expect(result.status).toBe(1);
    for (const key of ["TEAMS_CLIENT_ID", "TEAMS_CLIENT_SECRET", "TEAMS_TENANT_ID"]) expect(result.stderr).toContain(key);
    for (const value of Object.values(legacy)) expect(result.stdout + result.stderr).not.toContain(value);
    expect(existsSync(t.configLog)).toBe(false);
    expect(existsSync(t.tmuxLog)).toBe(false);
    expect(readFileSync(join(t.home, ".env"))).toEqual(bytes);
  });

  it.each(["", "''", '""'])("rejects empty canonical Teams assignments (%j) before config or tmux", empty => {
    const t = hermesFixture();
    const legacy = { CLIENT_ID: "private-client", CLIENT_SECRET: "private-secret", TENANT_ID: "private-tenant" };
    const before = Object.entries(legacy).map(([key, value]) => `${key}=${value}\r\nexport TEAMS_${key} = ${empty}\r\n`).join("");
    writeFileSync(join(t.home, ".env"), before);
    const bytes = readFileSync(join(t.home, ".env"));
    const result = t.launch();
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(Object.keys(legacy).map(key => `[gateway] legacy Teams key ${key} requires TEAMS_${key}.\n`).join("")
      + "[gateway] configure the required TEAMS_* keys in the selected home's .env or environment, then retry.\n"
      + "[gateway] gateway startup does not copy credential values or rewrite .env.\n");
    for (const value of Object.values(legacy)) expect(result.stdout + result.stderr).not.toContain(value);
    expect(existsSync(t.configLog)).toBe(false);
    expect(existsSync(t.tmuxLog)).toBe(false);
    expect(readFileSync(join(t.home, ".env"))).toEqual(bytes);
  });

  it.each(["file", "environment", "mixed"])("respects canonical Teams keys from %s without rewriting legacy keys", source => {
    const t = hermesFixture();
    const canonical = { TEAMS_CLIENT_ID: "canonical-client", TEAMS_CLIENT_SECRET: "canonical-secret", TEAMS_TENANT_ID: "canonical-tenant" };
    const pairs = Object.entries(canonical);
    const inFile = source === "environment" ? [] : source === "mixed" ? pairs.slice(0, 1) : pairs;
    const inEnv = source === "file" ? {} : source === "mixed" ? Object.fromEntries(pairs.slice(1)) : canonical;
    const before = "CLIENT_ID=unrelated-client\nCLIENT_SECRET=unrelated-secret\nTENANT_ID=unrelated-tenant\n" + inFile.map(([key, value]) => `export ${key} = '${value}'\r\n`).join("");
    writeFileSync(join(t.home, ".env"), before);
    const result = t.launch(inEnv);
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(join(t.home, ".env"), "utf8")).toBe(before);
    expect(result.stdout + result.stderr).not.toContain("canonical-secret");
  });

  it("rejects partial canonical Teams keys rather than silently losing a legacy credential", () => {
    const t = hermesFixture();
    writeFileSync(join(t.home, ".env"), "CLIENT_ID=legacy\nCLIENT_SECRET=private-secret\nTEAMS_CLIENT_ID=canonical\n");
    const result = t.launch();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("TEAMS_CLIENT_SECRET");
    expect(result.stderr).not.toContain("private-secret");
    expect(existsSync(t.configLog)).toBe(false);
    expect(existsSync(t.tmuxLog)).toBe(false);
  });

  it("preserves unrelated runtime files", () => {
    const t = hermesFixture();
    const files = [".env", "auth.json", "memories/MEMORY.md", "skills/custom/SKILL.md", "sessions/state.json"];
    for (const file of files) {
      mkdirSync(join(t.home, file, ".."), { recursive: true });
      writeFileSync(join(t.home, file), file === ".env" ? "CLIENT_ID=fixture-client\nCLIENT_SECRET=fixture-secret\nTEAMS_CLIENT_ID=canonical-client\nTEAMS_CLIENT_SECRET=canonical-secret\n" : "fixture-state\n");
    }
    const before = files.map(file => readFileSync(join(t.home, file)));
    expect(t.launch().status).toBe(0);
    files.forEach((file, i) => expect(readFileSync(join(t.home, file))).toEqual(before[i]));
  });

  it("returns configuration errors before starting tmux", () => {
    const t = hermesFixture();
    const result = t.launch({ CONFIG_EXIT: "7" });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("could not configure terminal.cwd");
    expect(existsSync(t.tmuxLog)).toBe(false);
    expect(result.stdout).not.toContain("session started");
  });

  it("keeps explicit gateway home and cwd overrides", () => {
    const t = hermesFixture();
    const overrideHome = join(t.harness, "selected runtime");
    const overrideCwd = join(t.harness, "selected cwd");
    mkdirSync(overrideCwd);
    const result = t.launch({ HERMES_HOME: "/foreign/inherited", HERMES_GATEWAY_HOME: overrideHome, HERMES_GATEWAY_CWD: overrideCwd });
    expect(result.status).toBe(0);
    expect(readFileSync(t.configLog, "utf8")).toBe([overrideHome, "config", "set", "terminal.cwd", overrideCwd, ""].join("\n"));
    expect(readFileSync(t.launchLog, "utf8")).toBe([overrideHome, overrideCwd, overrideCwd, "gateway", "run", ""].join("\n"));
  });

  it("rejects invalid gateway cwd before configuration or tmux", () => {
    const t = hermesFixture();
    const result = t.launch({ HERMES_GATEWAY_CWD: "relative/missing" });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("terminal cwd must be an existing absolute directory");
    expect(existsSync(t.configLog)).toBe(false);
    expect(existsSync(t.tmuxLog)).toBe(false);
  });

  it("configures cwd through Hermes before launching with an explicit home", () => {
    const t = hermesFixture();
    const result = t.launch();
    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(t.configLog)).toBe(true);
    expect(readFileSync(t.configLog, "utf8")).toBe([t.home, "config", "set", "terminal.cwd", t.harness, ""].join("\n"));
    expect(readFileSync(t.launchLog, "utf8")).toBe([t.home, t.harness, t.harness, "gateway", "run", ""].join("\n"));
  });
});

interface PiFixture {
  harness: string;
  home: string;
  bin: string;
  tmuxArgs: string;
  piEnv: string;
  pwned: string;
}

function piFixture(): PiFixture {
  const temp = mkdtempSync(join(tmpdir(), "gateway-pi-"));
  const fixture: PiFixture = {
    harness: join(temp, "harness"),
    home: join(temp, "home"),
    bin: join(temp, "bin"),
    tmuxArgs: join(temp, "tmux-args.txt"),
    piEnv: join(temp, "pi-env.txt"),
    pwned: join(temp, "pwned"),
  };
  const { harness, home, bin } = fixture;
  mkdirSync(join(harness, ".devcontainer"), { recursive: true });
  mkdirSync(join(harness, ".agro", "scripts"), { recursive: true });
  mkdirSync(join(harness, ".pi"), { recursive: true });
  mkdirSync(home, { recursive: true });
  mkdirSync(bin);

  writeFileSync(
    join(harness, ".pi", "msg-bridge.json"),
    JSON.stringify({ autoConnect: true, auth: { trustedUsers: [] } }),
  );
  cpSync(
    join(ROOT, ".devcontainer/seed-msg-bridge.sh"),
    join(harness, ".devcontainer/seed-msg-bridge.sh"),
  );
  writeFileSync(
    join(bin, "tmux"),
    [
      "#!/usr/bin/env bash",
      'case "$1" in',
      "  ls) exit 0 ;;",
      "  has-session) exit 1 ;;",
      "  pipe-pane) exit 0 ;;",
      "  kill-session) exit 0 ;;",
      "esac",
      "printf '%s\\n' \"$@\" > \"$TMUX_ARGS_FILE\"",
      "",
    ].join("\n"),
    { mode: 0o755 },
  );
  writeFileSync(
    join(bin, "pi"),
    `#!/usr/bin/env bash\nprintf 'PI_SLACK_APP_TOKEN=%s\nPI_SLACK_BOT_TOKEN=%s\n' "$PI_SLACK_APP_TOKEN" "$PI_SLACK_BOT_TOKEN" > "$PI_ENV_FILE"\n`,
    { mode: 0o755 },
  );
  writeFileSync(join(bin, "npm"), "#!/usr/bin/env bash\nexit 0\n", { mode: 0o755 });
  writeFileSync(
    join(harness, ".devcontainer", "client-slack-supervise.sh"),
    '#!/usr/bin/env bash\nexec pi --extension "${BRIDGE_ENTRY:-x}" --extension "${RECOVERY_ENTRY:-y}" --approve\n',
    { mode: 0o755 },
  );
  return fixture;
}

async function launchPi({ harness, home, bin, tmuxArgs, piEnv, pwned }: PiFixture): Promise<string> {
  const env = { ...process.env };
  delete env.PI_SLACK_APP_TOKEN;
  delete env.PI_SLACK_BOT_TOKEN;
  const path = `${bin}:${process.env.PATH ?? ""}`;

  const launchResult = await spawnBashAsync([GATEWAY, "pi", "--headless"], {
    env: {
      ...env,
      HOME: home,
      HARNESS: harness,
      PATH: path,
      TMUX_ARGS_FILE: tmuxArgs,
      PI_ENV_FILE: piEnv,
      PWNED: pwned,
      SLACK_API_BASE_URL: defaultSlackApiUrl,
    },
  });
  expect(launchResult.status, launchResult.stderr).toBe(0);

  const tmuxLines = readFileSync(tmuxArgs, "utf8").trim().split("\n");
  const tmuxCommand = tmuxLines[tmuxLines.length - 1] ?? "";
  execFileSync("bash", ["-c", tmuxCommand], {
    env: { ...env, HOME: harness, PATH: path, PI_ENV_FILE: piEnv, PWNED: pwned },
  });
  return tmuxCommand;
}

describe("gateway pi: launches client-slack-pi handling tokens as data", () => {
  it("hands the PI_SLACK_* tokens to the supervisor as data — never evaluates them", async () => {
    const fixture = piFixture();
    writeFileSync(
      join(fixture.harness, ".devcontainer", ".env"),
      ["PI_SLACK_APP_TOKEN=xapp token; touch $PWNED", "PI_SLACK_BOT_TOKEN=xoxb'quoted"].join("\n"),
    );

    const tmuxCommand = await launchPi(fixture);
    expect(tmuxCommand).toContain("bash -c");
    expect(tmuxCommand).toContain("client-slack-supervise.sh");
    expect(tmuxCommand).not.toContain("xapp token; touch $PWNED");
    expect(tmuxCommand).not.toContain("xoxb'quoted");

    expect(readFileSync(fixture.piEnv, "utf8")).toBe(
      ["PI_SLACK_APP_TOKEN=xapp token; touch $PWNED", "PI_SLACK_BOT_TOKEN=xoxb'quoted", ""].join("\n"),
    );
    expect(existsSync(fixture.pwned)).toBe(false);

    const seeded = join(fixture.home, ".pi/msg-bridge.json");
    expect(existsSync(seeded)).toBe(true);
    expect(readFileSync(seeded, "utf8")).toContain("autoConnect");
  });

  it("reads the tokens `agro secret set` writes when .devcontainer/.env is absent", async () => {
    const fixture = piFixture();
    const values = { PI_SLACK_APP_TOKEN: "xapp-test", PI_SLACK_BOT_TOKEN: "xoxb-test" };
    for (const [key, value] of Object.entries(values)) {
      const io = { stdout: () => {}, stderr: () => {}, askSecret: async () => value };
      expect(await runSecretSet(key, { bin: "agro", cwd: fixture.harness }, io)).toBe(0);
    }
    expect(existsSync(join(fixture.harness, ".devcontainer", ".env"))).toBe(false);

    await launchPi(fixture);

    expect(readFileSync(fixture.piEnv, "utf8")).toBe(
      ["PI_SLACK_APP_TOKEN=xapp-test", "PI_SLACK_BOT_TOKEN=xoxb-test", ""].join("\n"),
    );
  });
});

function openclawFixture({ executable = true } = {}) {
  const temp = mkdtempSync(join(tmpdir(), "gateway-openclaw-"));
  hermesFixtures.push(temp);
  const harness = join(temp, "workspace 'quoted");
  const bin = join(temp, "bin");
  mkdirSync(join(harness, ".devcontainer"), { recursive: true });
  mkdirSync(bin);
  const sessions = join(temp, "sessions");
  const tmuxLog = join(temp, "tmux-calls");
  const launchLog = join(temp, "launch-call");
  const stateDir = join(temp, "gateway-state");
  writeFileSync(sessions, "");
  if (executable) {
    writeFileSync(join(bin, "openclaw"), `#!/usr/bin/env bash
printf '%s\\n' "$OPENCLAW_STATE_DIR" "$PWD" "$@" > "$LAUNCH_LOG"
`, { mode: 0o755 });
  }
  writeFileSync(join(bin, "tmux"), `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$TMUX_LOG"
case "$1" in
  ls) cat "$SESSIONS" ;;
  kill-session) grep -Fxv "$3" "$SESSIONS" > "$SESSIONS.next"; mv "$SESSIONS.next" "$SESSIONS" ;;
  new-session) printf '%s\\n' "$4" >> "$SESSIONS"; bash -c "\${!#}" ;;
esac
exit 0
`, { mode: 0o755 });
  writeFileSync(join(harness, ".devcontainer/client-slack-supervise.sh"), '#!/usr/bin/env bash\nprintf "%s\\n" "$GATEWAY_BACKEND" "$LOG" > "$SUPERVISOR_LOG"\nexec bash -c "$SUPERVISE_CMD"\n', { mode: 0o755 });
  const env: NodeJS.ProcessEnv = {
    PATH: `${bin}:/usr/bin:/bin`, HOME: join(temp, "user"), HARNESS: harness, TMPDIR: temp,
    SESSIONS: sessions, TMUX_LOG: tmuxLog, LAUNCH_LOG: launchLog, SUPERVISOR_LOG: join(temp, "supervisor"),
    GATEWAY_STATE_DIR: stateDir,
  };
  const run = (args: string[], extra: NodeJS.ProcessEnv = {}) =>
    spawnSync("bash", [GATEWAY, ...args], { encoding: "utf8", env: { ...env, ...extra }, cwd: temp });
  const tmuxCalls = () => existsSync(tmuxLog) ? readFileSync(tmuxLog, "utf8").trim().split("\n") : [];
  const live = () => readFileSync(sessions, "utf8").trim().split("\n").filter(Boolean);
  return { temp, harness, sessions, launchLog, stateDir, env, run, tmuxCalls, live };
}

describe("gateway openclaw: client-openclaw tmux session", () => {
  it("holds --bind loopback in the run command because a container refuses bind=auto with exit 78", () => {
    expect(gateway()).toContain("gateway run --bind loopback");
  });

  it("never installs a daemon", () => {
    expect(gateway()).not.toMatch(/gateway install|install-daemon/);
  });

  it("names openclaw in the usage text", () => {
    const t = openclawFixture();
    expect(t.run(["--help"]).stdout).toContain("<hermes|openclaw>");
  });

  it("starts `openclaw gateway run --bind loopback` in client-openclaw with the checkout state dir", () => {
    const t = openclawFixture();
    const result = t.run(["openclaw", "--restart"]);
    expect(result.status, result.stderr).toBe(0);
    expect(t.live()).toEqual(["client-openclaw"]);
    expect(t.tmuxCalls().some(c => c.startsWith("new-session -d -s client-openclaw "))).toBe(true);
    expect(readFileSync(t.launchLog, "utf8")).toBe(
      [join(t.harness, ".openclaw"), t.harness, "gateway", "run", "--bind", "loopback", ""].join("\n"));
    expect(readFileSync(t.env.SUPERVISOR_LOG!, "utf8")).toBe(["openclaw", "/tmp/client-openclaw.log", ""].join("\n"));
    expect(result.stdout).toContain("tmux attach -t client-openclaw");
  });

  it("does not start a second session when client-openclaw is live", () => {
    const t = openclawFixture();
    writeFileSync(t.sessions, "client-openclaw\n");
    const result = t.run(["openclaw", "--attach"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("client-openclaw already running");
    expect(t.tmuxCalls().some(c => c.startsWith("new-session"))).toBe(false);
    expect(t.tmuxCalls()).toContain("attach -t client-openclaw");
  });

  it("restarts client-openclaw only", () => {
    const t = openclawFixture();
    writeFileSync(t.sessions, "client-slack-pi\nclient-slack-hermes\nclient-openclaw\n");
    const result = t.run(["openclaw", "--restart"]);
    expect(result.status, result.stderr).toBe(0);
    const kills = t.tmuxCalls().filter(c => c.startsWith("kill-session"));
    expect(kills).toEqual(["kill-session -t client-openclaw"]);
    expect(t.tmuxCalls().some(c => c.startsWith("new-session -d -s client-openclaw "))).toBe(true);
    expect(t.live()).toEqual(["client-slack-pi", "client-slack-hermes", "client-openclaw"]);
  });

  it("stops client-openclaw only", () => {
    const t = openclawFixture();
    writeFileSync(t.sessions, "client-slack-pi\nclient-slack-hermes\nclient-openclaw\n");
    const result = t.run(["openclaw", "--stop"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("stopped client-openclaw");
    expect(t.tmuxCalls().filter(c => c.startsWith("kill-session"))).toEqual(["kill-session -t client-openclaw"]);
    expect(t.live()).toEqual(["client-slack-pi", "client-slack-hermes"]);
  });

  it("lists client-openclaw with its state", () => {
    const t = openclawFixture();
    expect(t.run(["status"]).stdout).toContain("· client-openclaw  stopped   (gateway openclaw)");
    writeFileSync(t.sessions, "client-openclaw\n");
    expect(t.run(["status"]).stdout).toContain("✓ client-openclaw  running   (tmux attach -t client-openclaw)");
    mkdirSync(t.stateDir, { recursive: true });
    writeFileSync(join(t.stateDir, "openclaw.state"), "backend=openclaw\nbridge_token=n/a\nlaunches=1\n");
    writeFileSync(join(t.stateDir, "openclaw.heartbeat"), `${Math.floor(Date.now() / 1000)}\n`);
    const status = t.run(["status"]).stdout;
    expect(status).toContain("✓ client-openclaw  healthy   (tmux attach -t client-openclaw)");
    expect(status).toContain("· client-slack-pi  stopped");
    expect(status).toContain("· client-slack-hermes  stopped");
  });

  it("exits nonzero before tmux starts a session when openclaw is absent", () => {
    const t = openclawFixture({ executable: false });
    const result = t.run(["openclaw", "--restart"]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("'openclaw' not found");
    expect(t.tmuxCalls().some(c => c.startsWith("new-session"))).toBe(false);
    expect(t.live()).toEqual([]);
  });

  it("refuses a conflicting OPENCLAW_STATE_DIR before tmux starts a session", () => {
    const t = openclawFixture();
    const result = t.run(["openclaw", "--restart"], { OPENCLAW_STATE_DIR: join(t.temp, "foreign") });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("conflicting OPENCLAW_STATE_DIR");
    expect(t.tmuxCalls().some(c => c.startsWith("new-session"))).toBe(false);
    expect(existsSync(t.launchLog)).toBe(false);
  });

  it("accepts an inherited OPENCLAW_STATE_DIR that names the checkout state dir", () => {
    const t = openclawFixture();
    const result = t.run(["openclaw", "--restart"], { OPENCLAW_STATE_DIR: join(t.harness, ".openclaw") });
    expect(result.status, result.stderr).toBe(0);
    expect(t.live()).toEqual(["client-openclaw"]);
  });
});

function slackFixture({ includePi = true } = {}) {
  const temp = mkdtempSync(join(tmpdir(), "gateway-slack-"));
  hermesFixtures.push(temp);
  const harness = join(temp, "harness");
  const home = join(temp, "home");
  const bin = join(temp, "bin");
  const npmLog = join(temp, "npm-calls");
  const tmuxLog = join(temp, "tmux-calls");
  const piEnv = join(temp, "pi-env.txt");
  mkdirSync(join(harness, ".devcontainer"), { recursive: true });
  mkdirSync(join(harness, ".agro", "scripts"), { recursive: true });
  mkdirSync(join(harness, ".pi"), { recursive: true });
  mkdirSync(home, { recursive: true });
  mkdirSync(bin);

  writeFileSync(
    join(harness, ".pi", "msg-bridge.json"),
    JSON.stringify({ autoConnect: true, auth: { trustedUsers: [] } }),
  );
  cpSync(
    join(ROOT, ".devcontainer/seed-msg-bridge.sh"),
    join(harness, ".devcontainer/seed-msg-bridge.sh"),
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
      "  attach) exit 0 ;;",
      "esac",
      'bash -c "${!#}"',
      "",
    ].join("\n"),
    { mode: 0o755 },
  );
  if (includePi) {
    writeFileSync(
      join(bin, "pi"),
      `#!/usr/bin/env bash\nprintf 'PI_SLACK_APP_TOKEN=%s\\nPI_SLACK_BOT_TOKEN=%s\\n' "$PI_SLACK_APP_TOKEN" "$PI_SLACK_BOT_TOKEN" > "$PI_ENV_FILE"\n`,
      { mode: 0o755 },
    );
  }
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

  const path = includePi ? `${bin}:${process.env.PATH ?? ""}` : `${bin}:/usr/bin:/bin`;
  const baseEnv: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: path,
    HOME: home,
    HARNESS: harness,
    NPM_LOG: npmLog,
    TMUX_LOG: tmuxLog,
    PI_ENV_FILE: piEnv,
    SLACK_API_BASE_URL: defaultSlackApiUrl,
  };
  delete baseEnv.PI_SLACK_APP_TOKEN;
  delete baseEnv.PI_SLACK_BOT_TOKEN;

  const run = (args: string[], extra: NodeJS.ProcessEnv = {}) =>
    spawnBashAsync([GATEWAY, ...args], { env: { ...baseEnv, ...extra }, cwd: temp });

  return { harness, home, bin, npmLog, tmuxLog, piEnv, run };
}

describe("gateway slack: routes Slack to Pi", () => {
  it("lists pi, session flags, --headless, and deprecated aliases in gateway --help", async () => {
    const t = slackFixture();
    const result = await t.run(["--help"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("gateway pi [--headless] [--session <id|path>|--resume [id|path]|--continue]");
    expect(result.stdout).toContain("gateway pi --headless [--attach|--restart|--stop]");
    expect(result.stdout).toContain("gateway slack [--headless]");
    expect(result.stdout).toContain("gateway msg-bridge [--headless]");
  });

  it("routes `gateway slack` to Pi in foreground without invoking tmux", async () => {
    const t = slackFixture();
    const result = await t.run(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-route-test",
      PI_SLACK_BOT_TOKEN: "xoxb-route-test",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(t.tmuxLog)).toBe(false);
    expect(readFileSync(t.piEnv, "utf8")).toBe(
      ["PI_SLACK_APP_TOKEN=xapp-route-test", "PI_SLACK_BOT_TOKEN=xoxb-route-test", ""].join("\n"),
    );
  });

  it("accepts `gateway slack --headless` and launches client-slack-pi in tmux", async () => {
    const t = slackFixture();
    const result = await t.run(["slack", "--headless"], {
      PI_SLACK_APP_TOKEN: "xapp-headless-test",
      PI_SLACK_BOT_TOKEN: "xoxb-headless-test",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(t.tmuxLog, "utf8")).toContain("new-session -d -s client-slack-pi");
    expect(readFileSync(t.piEnv, "utf8")).toBe(
      ["PI_SLACK_APP_TOKEN=xapp-headless-test", "PI_SLACK_BOT_TOKEN=xoxb-headless-test", ""].join("\n"),
    );
  });

  it("rejects an unknown provider with usage on stderr, exit 2, and no process launch", async () => {
    const t = slackFixture();
    const result = await t.run(["foo"]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("unknown client/command: foo");
    expect(result.stderr).toContain("Usage:");
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.tmuxLog)).toBe(false);
  });

  it("rejects an unknown option on slack with usage on stderr, exit 2, and no process launch", async () => {
    const t = slackFixture();
    const result = await t.run(["slack", "--bogus"]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("unknown option: --bogus");
    expect(result.stderr).toContain("Usage:");
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.tmuxLog)).toBe(false);
  });

  it("exits nonzero naming pi on stderr before bridge install or launch when pi is absent from PATH", async () => {
    const t = slackFixture({ includePi: false });
    const result = await t.run(["slack"]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("'pi' not found");
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piEnv)).toBe(false);
    const tmuxCalls = existsSync(t.tmuxLog) ? readFileSync(t.tmuxLog, "utf8") : "";
    expect(tmuxCalls).not.toContain("new-session");
  });
});

function bareSetupFixture() {
  const temp = mkdtempSync(join(tmpdir(), "gateway-bare-"));
  hermesFixtures.push(temp);
  const harness = join(temp, "workspace");
  const home = join(temp, "home");
  const bin = join(temp, "bin");
  const tmp = join(temp, "tmp");
  const callLog = join(temp, "tool-calls");
  mkdirSync(harness, { recursive: true });
  mkdirSync(home, { recursive: true });
  mkdirSync(bin, { recursive: true });
  mkdirSync(tmp, { recursive: true });

  for (const tool of ["tmux", "npm", "hermes", "openclaw"]) {
    writeFileSync(
      join(bin, tool),
      `#!/usr/bin/env bash\nprintf '%s %s\\n' ${tool} "$*" >> "$CALL_LOG"\nexit 99\n`,
      { mode: 0o755 },
    );
  }

  const baseEnv: NodeJS.ProcessEnv = {
    PATH: `${bin}:/usr/bin:/bin`,
    HOME: home,
    HARNESS: harness,
    TMPDIR: tmp,
    CALL_LOG: callLog,
  };

  const run = (args: string[], extra: NodeJS.ProcessEnv = {}) =>
    spawnSync("bash", [GATEWAY, ...args], { encoding: "utf8", env: { ...baseEnv, ...extra }, cwd: temp });

  return { temp, harness, home, tmp, callLog, run };
}

describe("gateway hermes & openclaw: bare native setup guidance", () => {
  it("prints `hermes gateway setup` with resolved HERMES_HOME and HERMES_GATEWAY_CWD and zero side effects", () => {
    const t = bareSetupFixture();
    const result = t.run(["hermes"]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("hermes gateway setup");
    expect(result.stdout).toContain(`HERMES_HOME=${join(t.harness, ".hermes")}`);
    expect(result.stdout).toContain(`HERMES_GATEWAY_CWD=${t.harness}`);
    expect(existsSync(t.callLog)).toBe(false);
    expect(readdirSync(t.harness)).toEqual([]);
    expect(readdirSync(t.home)).toEqual([]);
    expect(readdirSync(t.tmp)).toEqual([]);
  });

  it("respects HERMES_GATEWAY_HOME and HERMES_GATEWAY_CWD overrides in bare hermes guidance", () => {
    const t = bareSetupFixture();
    const overrideHome = join(t.harness, "custom-hermes");
    const overrideCwd = join(t.harness, "custom-cwd");
    const result = t.run(["hermes"], {
      HERMES_GATEWAY_HOME: overrideHome,
      HERMES_GATEWAY_CWD: overrideCwd,
    });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("hermes gateway setup");
    expect(result.stdout).toContain(`HERMES_HOME=${overrideHome}`);
    expect(result.stdout).toContain(`HERMES_GATEWAY_CWD=${overrideCwd}`);
    expect(existsSync(t.callLog)).toBe(false);
    expect(readdirSync(t.harness)).toEqual([]);
    expect(readdirSync(t.home)).toEqual([]);
    expect(readdirSync(t.tmp)).toEqual([]);
  });

  it("prints `openclaw configure` with resolved OPENCLAW_STATE_DIR and zero side effects", () => {
    const t = bareSetupFixture();
    const result = t.run(["openclaw"]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("openclaw configure");
    expect(result.stdout).toContain(`OPENCLAW_STATE_DIR=${join(t.harness, ".openclaw")}`);
    expect(existsSync(t.callLog)).toBe(false);
    expect(readdirSync(t.harness)).toEqual([]);
    expect(readdirSync(t.home)).toEqual([]);
    expect(readdirSync(t.tmp)).toEqual([]);
  });

  it("keeps explicit --attach, --restart, and --stop tmux lifecycle handling on hermes", () => {
    const t = hermesFixture();
    const sessions = join(t.env.TMPDIR!, "hermes-sessions");
    const tmuxCallsFile = join(t.env.TMPDIR!, "hermes-tmux-calls");
    writeFileSync(sessions, "");
    const bin = join(t.env.TMPDIR!, "bin");
    writeFileSync(join(bin, "tmux"), `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$TMUX_CALLS"
case "$1" in
  ls) cat "$SESSIONS" ;;
  kill-session) grep -Fxv "$3" "$SESSIONS" > "$SESSIONS.next"; mv "$SESSIONS.next" "$SESSIONS" ;;
  new-session) printf '%s\\n' "$4" >> "$SESSIONS"; bash -c "\${!#}" ;;
esac
exit 0
`, { mode: 0o755 });

    const run = (args: string[]) =>
      spawnSync("bash", [GATEWAY, ...args], {
        encoding: "utf8",
        env: { ...t.env, SESSIONS: sessions, TMUX_CALLS: tmuxCallsFile },
        cwd: t.env.TMPDIR,
      });

    const attachResult = run(["hermes", "--attach"]);
    expect(attachResult.status, attachResult.stderr).toBe(0);
    expect(readFileSync(tmuxCallsFile, "utf8")).toContain("new-session -d -s client-slack-hermes ");
    expect(readFileSync(tmuxCallsFile, "utf8")).toContain("attach -t client-slack-hermes");

    const restartResult = run(["hermes", "--restart"]);
    expect(restartResult.status, restartResult.stderr).toBe(0);
    expect(readFileSync(tmuxCallsFile, "utf8")).toContain("kill-session -t client-slack-hermes");

    const stopResult = run(["hermes", "--stop"]);
    expect(stopResult.status, stopResult.stderr).toBe(0);
    expect(stopResult.stdout).toContain("stopped client-slack-hermes");
    expect(readFileSync(sessions, "utf8").trim()).toBe("");
  });
});

function deadPid(): number {
  const child = spawnSync("bash", ["-c", "exit 0"]);
  return child.pid;
}

function writeOwnerLock(
  home: string,
  meta: { mode: "foreground" | "headless"; pid: number; owner: string; started_at: string },
) {
  const lockDir = join(home, ".pi", "gateway", "slack.owner.lock");
  mkdirSync(lockDir, { recursive: true });
  writeFileSync(
    join(lockDir, "meta"),
    [
      `mode=${meta.mode}`,
      `pid=${meta.pid}`,
      `owner=${meta.owner}`,
      `started_at=${meta.started_at}`,
      "",
    ].join("\n"),
  );
  return lockDir;
}

describe("gateway US-003: canonical pi, deprecated aliases, status ownership, and headless-only flags", () => {
  it("runs canonical `gateway pi` without a deprecation warning on stderr", async () => {
    const t = slackFixture();
    const result = await t.run(["pi"], {
      PI_SLACK_APP_TOKEN: "xapp-canonical-test",
      PI_SLACK_BOT_TOKEN: "xoxb-canonical-test",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).not.toContain("deprecated");
    expect(readFileSync(t.piEnv, "utf8")).toBe(
      ["PI_SLACK_APP_TOKEN=xapp-canonical-test", "PI_SLACK_BOT_TOKEN=xoxb-canonical-test", ""].join("\n"),
    );
  });

  it.each(["slack", "msg-bridge", "msgbridge"])(
    "routes deprecated `%s` directly to pi with a deprecation notice on stderr",
    async (alias) => {
      const t = slackFixture();
      const result = await t.run([alias], {
        PI_SLACK_APP_TOKEN: "xapp-alias-test",
        PI_SLACK_BOT_TOKEN: "xoxb-alias-test",
      });
      expect(result.status, result.stderr).toBe(0);
      expect(result.stderr).toContain("deprecated");
      expect(result.stderr).toContain("agro gateway pi");
      expect(readFileSync(t.piEnv, "utf8")).toBe(
        ["PI_SLACK_APP_TOKEN=xapp-alias-test", "PI_SLACK_BOT_TOKEN=xoxb-alias-test", ""].join("\n"),
      );
    },
  );

  it("allows deprecated `msg-bridge --headless` and prints deprecation notice to stderr", async () => {
    const t = slackFixture();
    const result = await t.run(["msg-bridge", "--headless"], {
      PI_SLACK_APP_TOKEN: "xapp-headless-alias",
      PI_SLACK_BOT_TOKEN: "xoxb-headless-alias",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toContain("deprecated");
    expect(result.stderr).toContain("agro gateway pi");
    expect(readFileSync(t.piEnv, "utf8")).toBe(
      ["PI_SLACK_APP_TOKEN=xapp-headless-alias", "PI_SLACK_BOT_TOKEN=xoxb-headless-alias", ""].join("\n"),
    );
  });

  it.each(["foreground", "headless"] as const)(
    "reports live %s pi owner metadata in `gateway status` with exit 0",
    async (mode) => {
      const t = slackFixture();
      writeOwnerLock(t.home, {
        mode,
        pid: process.pid,
        owner: mode === "foreground" ? "herdr:tab-1" : "tmux:client-slack-pi",
        started_at: "2026-04-16T12:00:00Z",
      });
      const result = await t.run(["status"]);
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toContain("✓ pi  running");
      expect(result.stdout).toContain(`mode=${mode}`);
      expect(result.stdout).toContain(`pid=${process.pid}`);
      expect(result.stdout).toContain(mode === "foreground" ? "owner=herdr:tab-1" : "owner=tmux:client-slack-pi");
      expect(result.stdout).toContain("started_at=2026-04-16T12:00:00Z");
    },
  );

  it("reports stopped with no active owner when slack.owner.lock is absent", async () => {
    const t = slackFixture();
    const result = await t.run(["status"]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("· client-slack-pi  stopped   (gateway pi)");
    expect(result.stdout).not.toContain("owner=");
    expect(result.stdout).not.toContain("mode=");
  });

  it("reports stopped with no active owner when slack.owner.lock has a dead PID (stale lock)", async () => {
    const t = slackFixture();
    const stalePid = deadPid();
    writeOwnerLock(t.home, {
      mode: "foreground",
      pid: stalePid,
      owner: "herdr:stale-tab",
      started_at: "2026-04-16T10:00:00Z",
    });
    const result = await t.run(["status"]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("stopped");
    expect(result.stdout).not.toContain("herdr:stale-tab");
    expect(result.stdout).not.toContain(`pid=${stalePid}`);
  });

  it("continues reporting live hermes and openclaw tmux sessions in `gateway status`", () => {
    const t = openclawFixture();
    writeFileSync(t.sessions, "client-slack-hermes\nclient-openclaw\n");
    const result = t.run(["status"]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("✓ client-slack-hermes  running");
    expect(result.stdout).toContain("✓ client-openclaw  running");
    expect(result.stdout).toContain("stopped");
  });

  it.each([
    ["slack", "--attach"],
    ["slack", "--restart"],
    ["slack", "--stop"],
    ["pi", "--attach"],
    ["pi", "--restart"],
    ["pi", "--stop"],
    ["msg-bridge", "--attach"],
    ["msg-bridge", "--restart"],
    ["msg-bridge", "--stop"],
  ])("rejects `%s %s` without --headless, prints guidance to stderr, and touches no process", async (cmd, flag) => {
    const t = slackFixture();
    const result = await t.run([cmd, flag]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("--headless");
    expect(existsSync(t.tmuxLog)).toBe(false);
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piEnv)).toBe(false);
  });

  it.each([
    ["slack", "--attach"],
    ["slack", "--restart"],
    ["slack", "--stop"],
    ["pi", "--stop"],
    ["msg-bridge", "--restart"],
  ])("rejects `%s --headless %s` when a live foreground owner holds slack.owner.lock", async (cmd, flag) => {
    const t = slackFixture();
    const lockDir = writeOwnerLock(t.home, {
      mode: "foreground",
      pid: process.pid,
      owner: "herdr:active-tab",
      started_at: "2026-04-16T12:00:00Z",
    });
    const result = await t.run([cmd, "--headless", flag]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("foreground");
    expect(existsSync(t.tmuxLog)).toBe(false);
    expect(existsSync(join(lockDir, "meta"))).toBe(true);
    expect(() => process.kill(process.pid, 0)).not.toThrow();
  });

  it("allows `slack --headless --stop` when owner is headless", async () => {
    const t = slackFixture();
    writeOwnerLock(t.home, {
      mode: "headless",
      pid: process.pid,
      owner: "tmux:client-slack-pi",
      started_at: "2026-04-16T12:00:00Z",
    });
    const result = await t.run(["slack", "--headless", "--stop"]);
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(t.tmuxLog, "utf8")).toContain("ls");
  });
});

describe("gateway US-004: independent Slack token resolution", () => {
  it("resolves APP token from env and BOT token from secret file independently", async () => {
    const t = slackFixture();
    writeFileSync(
      join(t.harness, ".env"),
      "PI_SLACK_BOT_TOKEN=xoxb-from-file\n",
      { mode: 0o600 },
    );
    const result = await t.run(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-from-env",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(t.piEnv, "utf8")).toBe(
      ["PI_SLACK_APP_TOKEN=xapp-from-env", "PI_SLACK_BOT_TOKEN=xoxb-from-file", ""].join("\n"),
    );
  });

  it("resolves APP token from secret file and BOT token from env independently", async () => {
    const t = slackFixture();
    writeFileSync(
      join(t.harness, ".env"),
      "PI_SLACK_APP_TOKEN=xapp-from-file\n",
      { mode: 0o600 },
    );
    const result = await t.run(["slack"], {
      PI_SLACK_BOT_TOKEN: "xoxb-from-env",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(t.piEnv, "utf8")).toBe(
      ["PI_SLACK_APP_TOKEN=xapp-from-file", "PI_SLACK_BOT_TOKEN=xoxb-from-env", ""].join("\n"),
    );
  });

  it("overrides secret file values per key when process environment also defines them", async () => {
    const t = slackFixture();
    writeFileSync(
      join(t.harness, ".env"),
      [
        "PI_SLACK_APP_TOKEN=xapp-file-stale",
        "PI_SLACK_BOT_TOKEN=xoxb-file-stale",
        "",
      ].join("\n"),
      { mode: 0o600 },
    );
    const result = await t.run(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-env-override",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(t.piEnv, "utf8")).toBe(
      ["PI_SLACK_APP_TOKEN=xapp-env-override", "PI_SLACK_BOT_TOKEN=xoxb-file-stale", ""].join("\n"),
    );
  });

  it("overrides both keys from env when both sources define both keys", async () => {
    const t = slackFixture();
    writeFileSync(
      join(t.harness, ".env"),
      [
        "PI_SLACK_APP_TOKEN=xapp-file-value",
        "PI_SLACK_BOT_TOKEN=xoxb-file-value",
        "",
      ].join("\n"),
      { mode: 0o600 },
    );
    const result = await t.run(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-env-value",
      PI_SLACK_BOT_TOKEN: "xoxb-env-value",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(t.piEnv, "utf8")).toBe(
      ["PI_SLACK_APP_TOKEN=xapp-env-value", "PI_SLACK_BOT_TOKEN=xoxb-env-value", ""].join("\n"),
    );
  });

  it("reads both tokens from secret file, stripping surrounding quotes and CR", async () => {
    const t = slackFixture();
    writeFileSync(
      join(t.harness, ".env"),
      "PI_SLACK_APP_TOKEN=\"xapp-quoted-cr\"\r\nPI_SLACK_BOT_TOKEN='xoxb-quoted-cr'\r\n",
      { mode: 0o600 },
    );
    const result = await t.run(["slack"]);
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(t.piEnv, "utf8")).toBe(
      ["PI_SLACK_APP_TOKEN=xapp-quoted-cr", "PI_SLACK_BOT_TOKEN=xoxb-quoted-cr", ""].join("\n"),
    );
  });

  it("fails before launching Pi when ~/.pi/msg-bridge.json contains malformed JSON", async () => {
    const t = slackFixture();
    const dest = join(t.home, ".pi", "msg-bridge.json");
    mkdirSync(join(t.home, ".pi"), { recursive: true });
    writeFileSync(dest, "{broken", { mode: 0o600 });
    const result = await t.run(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-test",
      PI_SLACK_BOT_TOKEN: "xoxb-test",
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(dest);
    expect(readFileSync(dest, "utf8")).toBe("{broken");
    expect(existsSync(t.piEnv)).toBe(false);
  });
});

describe("gateway US-005: pre-launch Slack preflight checks", () => {
  it("blocks bridge install and Pi launch when auth.test rejects credentials", async () => {
    const { url } = await startSlackStub((req, res) => {
      if (req.url === "/auth.test") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "invalid_auth" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, url: "wss://example.invalid" }));
    });

    const t = slackFixture();
    const result = await t.run(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-1-valid-token",
      PI_SLACK_BOT_TOKEN: "xoxb-invalid-token",
      SLACK_API_BASE_URL: url,
    });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("auth.test");
    expect(result.stderr).toContain("rejected credentials");
    expect(result.stdout + result.stderr).not.toContain("xapp-");
    expect(result.stdout + result.stderr).not.toContain("xoxb-");
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piEnv)).toBe(false);
    const tmuxCalls = existsSync(t.tmuxLog) ? readFileSync(t.tmuxLog, "utf8") : "";
    expect(tmuxCalls).not.toContain("new-session");
  });

  it("blocks bridge install and Pi launch when apps.connections.open reports socket_mode_not_enabled", async () => {
    const { url } = await startSlackStub((req, res) => {
      if (req.url === "/auth.test") {
        res.writeHead(200, {
          "content-type": "application/json",
          "x-oauth-scopes": REQUIRED_BOT_SCOPES.join(","),
        });
        res.end(JSON.stringify({ ok: true, team: "agro-test" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "socket_mode_not_enabled" }));
    });

    const t = slackFixture();
    const result = await t.run(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-1-no-socket",
      PI_SLACK_BOT_TOKEN: "xoxb-valid-token",
      SLACK_API_BASE_URL: url,
    });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("apps.connections.open");
    expect(result.stderr).toContain("Socket Mode");
    expect(result.stdout + result.stderr).not.toContain("xapp-");
    expect(result.stdout + result.stderr).not.toContain("xoxb-");
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piEnv)).toBe(false);
    const tmuxCalls = existsSync(t.tmuxLog) ? readFileSync(t.tmuxLog, "utf8") : "";
    expect(tmuxCalls).not.toContain("new-session");
  });

  it("blocks bridge install and Pi launch when auth.test is missing manifest bot scopes", async () => {
    const { url } = await startSlackStub((req, res) => {
      if (req.url === "/auth.test") {
        res.writeHead(200, {
          "content-type": "application/json",
          "x-oauth-scopes": "chat:write,users:read",
        });
        res.end(JSON.stringify({ ok: true, team: "agro-test" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, url: "wss://example.invalid" }));
    });

    const t = slackFixture();
    const result = await t.run(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-1-valid-token",
      PI_SLACK_BOT_TOKEN: "xoxb-partial-scopes",
      SLACK_API_BASE_URL: url,
    });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("auth.test");
    expect(result.stderr).toContain("im:history");
    expect(result.stdout + result.stderr).not.toContain("xapp-");
    expect(result.stdout + result.stderr).not.toContain("xoxb-");
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piEnv)).toBe(false);
    const tmuxCalls = existsSync(t.tmuxLog) ? readFileSync(t.tmuxLog, "utf8") : "";
    expect(tmuxCalls).not.toContain("new-session");
  });
});

const FORK_PIN = "github:ryaneggz/pi-messenger-bridge#468f02c8fc4a53779bb5dc737b3ecd63e7e24c21";

describe("gateway US-010: foreground Pi launch, bridge pin check, and failure lock release", () => {
  it("skips npm install when bridge entry exists and .agro-pin matches FORK_PIN", async () => {
    const t = slackFixture();
    const bridgeDir = join(t.harness, ".pi", "bridge");
    const bridgeEntry = join(bridgeDir, "node_modules", "pi-messenger-bridge", "dist", "index.js");
    mkdirSync(join(bridgeDir, "node_modules", "pi-messenger-bridge", "dist"), { recursive: true });
    writeFileSync(bridgeEntry, "export {};\n");
    writeFileSync(join(bridgeDir, ".agro-pin"), `${FORK_PIN}\n`);

    const result = await t.run(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-pin-skip",
      PI_SLACK_BOT_TOKEN: "xoxb-pin-skip",
    });

    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.tmuxLog)).toBe(false);
    expect(result.stdout).not.toContain("client-slack-pi started");
  });

  it("installs bridge at FORK_PIN and writes .agro-pin when bridge entry is absent", async () => {
    const t = slackFixture();
    const bridgeDir = join(t.harness, ".pi", "bridge");
    mkdirSync(bridgeDir, { recursive: true });
    writeFileSync(join(bridgeDir, ".agro-pin"), `${FORK_PIN}\n`);

    const result = await t.run(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-pin-missing-entry",
      PI_SLACK_BOT_TOKEN: "xoxb-pin-missing-entry",
    });

    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(t.npmLog)).toBe(true);
    expect(readFileSync(t.npmLog, "utf8")).toContain(`install --prefix ${bridgeDir} --no-fund --no-audit ${FORK_PIN}`);
    expect(readFileSync(join(bridgeDir, ".agro-pin"), "utf8").trim()).toBe(FORK_PIN);
  });

  it("reinstalls bridge at FORK_PIN and updates .agro-pin when .agro-pin mismatches", async () => {
    const t = slackFixture();
    const bridgeDir = join(t.harness, ".pi", "bridge");
    const bridgeEntry = join(bridgeDir, "node_modules", "pi-messenger-bridge", "dist", "index.js");
    mkdirSync(join(bridgeDir, "node_modules", "pi-messenger-bridge", "dist"), { recursive: true });
    writeFileSync(bridgeEntry, "export {};\n");
    writeFileSync(join(bridgeDir, ".agro-pin"), "github:ryaneggz/pi-messenger-bridge#oldpin0000\n");

    const result = await t.run(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-pin-mismatch",
      PI_SLACK_BOT_TOKEN: "xoxb-pin-mismatch",
    });

    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(t.npmLog)).toBe(true);
    expect(readFileSync(t.npmLog, "utf8")).toContain(`install --prefix ${bridgeDir} --no-fund --no-audit ${FORK_PIN}`);
    expect(readFileSync(join(bridgeDir, ".agro-pin"), "utf8").trim()).toBe(FORK_PIN);
  });

  it("passes exact --extension BRIDGE_ENTRY --extension RECOVERY_ENTRY --append-system-prompt SLACK_PROMPT_FILE --approve args to pi in foreground without tmux", async () => {
    const t = slackFixture();
    const piArgsFile = join(t.harness, "pi-args.txt");
    writeFileSync(
      join(t.bin, "pi"),
      `#!/usr/bin/env bash\nprintf '%s\\n' "$@" > "${piArgsFile}"\nexit 0\n`,
      { mode: 0o755 },
    );

    const result = await t.run(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-args-test",
      PI_SLACK_BOT_TOKEN: "xoxb-args-test",
    });

    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(t.tmuxLog)).toBe(false);
    expect(result.stdout).not.toContain("client-slack-pi started");
    expect(readFileSync(piArgsFile, "utf8").trim().split("\n")).toEqual([
      "--extension",
      join(t.harness, ".pi", "bridge", "node_modules", "pi-messenger-bridge", "dist", "index.js"),
      "--extension",
      join(t.harness, ".pi", "bridge-recovery", "index.ts"),
      "--append-system-prompt",
      join(t.harness, ".pi", "slack-prompt.md"),
      "--approve",
    ]);
  });

  it("exports SLACK_PROMPT_FILE into the headless supervisor environment", async () => {
    const t = slackFixture();
    const promptEnvFile = join(t.harness, "prompt-env.txt");
    writeFileSync(
      join(t.harness, ".devcontainer", "client-slack-supervise.sh"),
      `#!/usr/bin/env bash\nprintf '%s\\n' "$SLACK_PROMPT_FILE" > "${promptEnvFile}"\nexec pi --extension "\${BRIDGE_ENTRY:-x}" --extension "\${RECOVERY_ENTRY:-y}" --append-system-prompt "\${SLACK_PROMPT_FILE:-z}" --approve\n`,
      { mode: 0o755 },
    );

    const result = await t.run(["slack", "--headless"], {
      PI_SLACK_APP_TOKEN: "xapp-headless-prompt",
      PI_SLACK_BOT_TOKEN: "xoxb-headless-prompt",
    });

    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(promptEnvFile, "utf8").trim()).toBe(join(t.harness, ".pi", "slack-prompt.md"));
  });

  it("prints failure to stderr, releases slack.owner.lock, exits nonzero, and prints no readiness message when npm install fails", async () => {
    const t = slackFixture();
    const lockDuringNpm = join(t.harness, "lock-during-npm");
    writeFileSync(
      join(t.bin, "npm"),
      [
        "#!/usr/bin/env bash",
        `[ -d "$HOME/.pi/gateway/slack.owner.lock" ] && echo yes > "${lockDuringNpm}" || echo no > "${lockDuringNpm}"`,
        "exit 1",
        "",
      ].join("\n"),
      { mode: 0o755 },
    );

    const result = await t.run(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-npm-fail",
      PI_SLACK_BOT_TOKEN: "xoxb-npm-fail",
    });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("npm install failed");
    expect(result.stdout + result.stderr).not.toContain("client-slack-pi started");
    expect(readFileSync(lockDuringNpm, "utf8").trim()).toBe("yes");
    expect(existsSync(join(t.home, ".pi", "gateway", "slack.owner.lock"))).toBe(false);
    expect(existsSync(join(t.harness, ".pi", "bridge", ".agro-pin"))).toBe(false);
    expect(existsSync(t.piEnv)).toBe(false);
    expect(existsSync(t.tmuxLog)).toBe(false);
  });

  it("prints failure to stderr, releases slack.owner.lock, exits nonzero, and prints no readiness message when foreground pi exits nonzero", async () => {
    const t = slackFixture();
    const lockDuringPi = join(t.harness, "lock-during-pi");
    writeFileSync(
      join(t.bin, "pi"),
      [
        "#!/usr/bin/env bash",
        `[ -d "$HOME/.pi/gateway/slack.owner.lock" ] && echo yes > "${lockDuringPi}" || echo no > "${lockDuringPi}"`,
        "exit 42",
        "",
      ].join("\n"),
      { mode: 0o755 },
    );

    const result = await t.run(["slack"], {
      PI_SLACK_APP_TOKEN: "xapp-pi-fail",
      PI_SLACK_BOT_TOKEN: "xoxb-pi-fail",
    });

    expect(result.status).toBe(42);
    expect(result.stderr).toContain("42");
    expect(result.stdout + result.stderr).not.toContain("client-slack-pi started");
    expect(readFileSync(lockDuringPi, "utf8").trim()).toBe("yes");
    expect(existsSync(join(t.home, ".pi", "gateway", "slack.owner.lock"))).toBe(false);
    expect(existsSync(t.tmuxLog)).toBe(false);
  });
});

async function waitForFile(check: () => boolean, timeoutMs = 5000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (check()) return true;
    await new Promise((r) => setTimeout(r, 25));
  }
  return check();
}

function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

describe("gateway US-011: persistent foreground session across reconnects and exit/signal recovery", () => {
  it("preserves caller stdin for foreground pi so interactive input reaches pi", async () => {
    const t = slackFixture();
    const stdinOut = join(t.harness, "pi-stdin.txt");
    writeFileSync(
      join(t.bin, "pi"),
      [
        "#!/usr/bin/env bash",
        "IFS= read -r line",
        `printf '%s\\n' "$line" > "${stdinOut}"`,
        "exit 0",
        "",
      ].join("\n"),
      { mode: 0o755 },
    );

    const env: NodeJS.ProcessEnv = {
      ...process.env,
      PATH: `${t.bin}:${process.env.PATH ?? ""}`,
      HOME: t.home,
      HARNESS: t.harness,
      SLACK_API_BASE_URL: defaultSlackApiUrl,
      PI_SLACK_APP_TOKEN: "xapp-stdin-test",
      PI_SLACK_BOT_TOKEN: "xoxb-stdin-test",
    };

    const exitCode = await new Promise<number | null>((resolve, reject) => {
      const child = spawn("bash", [GATEWAY, "slack"], {
        env,
        stdio: ["pipe", "pipe", "pipe"],
      });
      child.on("error", reject);
      child.on("close", resolve);
      child.stdin.end("hello-from-herdr\n");
    });

    expect(exitCode).toBe(0);
    expect(readFileSync(stdinOut, "utf8")).toBe("hello-from-herdr\n");
    expect(existsSync(join(t.home, ".pi", "gateway", "slack.owner.lock"))).toBe(false);
  });

  it("keeps the same Pi PID, single Slack lock, and consistent gateway status across client disconnect/reconnect", async () => {
    const t = slackFixture();
    const realTmux = execFileSync("which", ["tmux"], { encoding: "utf8" }).trim();
    const socketName = `agro-us011-${process.pid}-${Date.now()}`;
    const sessionName = "herdr-sim";
    const piPidFile = join(t.harness, "pi.pid");
    const piPidsLog = join(t.harness, "pi-pids.log");
    const piTtyFile = join(t.harness, "pi-tty.txt");

    writeFileSync(
      join(t.bin, "pi"),
      [
        "#!/usr/bin/env bash",
        `[ -t 0 ] && echo yes > "${piTtyFile}" || echo no > "${piTtyFile}"`,
        `printf '%s\\n' "$$" > "${piPidFile}"`,
        `printf '%s\\n' "$$" >> "${piPidsLog}"`,
        "exec sleep 60",
        "",
      ].join("\n"),
      { mode: 0o755 },
    );

    const sessionEnv: NodeJS.ProcessEnv = {
      ...process.env,
      PATH: `${t.bin}:${process.env.PATH ?? ""}`,
      HOME: t.home,
      HARNESS: t.harness,
      SLACK_API_BASE_URL: defaultSlackApiUrl,
      PI_SLACK_APP_TOKEN: "xapp-reconnect-test",
      PI_SLACK_BOT_TOKEN: "xoxb-reconnect-test",
      HERDR_TAB_ID: "wE:t11",
      TERM: "xterm-256color",
    };
    delete sessionEnv.HERDR_TAB;
    delete sessionEnv.HERDR_PANE;
    delete sessionEnv.HERDR_WORKSPACE;
    delete sessionEnv.HERDR_PANE_ID;
    delete sessionEnv.HERDR_WORKSPACE_ID;
    delete sessionEnv.TMUX;
    delete sessionEnv.TMUX_PANE;

    const lockDir = join(t.home, ".pi", "gateway", "slack.owner.lock");
    const metaPath = join(lockDir, "meta");

    const attachAndDisconnect = () => {
      const pyScript = [
        "import os, pty, select, subprocess, sys, time",
        "tmux_bin, sock, sess = sys.argv[1], sys.argv[2], sys.argv[3]",
        "pid, fd = pty.fork()",
        "if pid == 0:",
        "    os.execv(tmux_bin, [tmux_bin, '-L', sock, 'attach-session', '-t', sess])",
        "attached = False",
        "deadline = time.time() + 3.0",
        "while time.time() < deadline:",
        "    r, _, _ = select.select([fd], [], [], 0.05)",
        "    if r:",
        "        try:",
        "            os.read(fd, 4096)",
        "        except OSError:",
        "            break",
        "    out = subprocess.run([tmux_bin, '-L', sock, 'list-clients', '-t', sess], capture_output=True, text=True).stdout.strip()",
        "    if out:",
        "        attached = True",
        "        break",
        "subprocess.run([tmux_bin, '-L', sock, 'detach-client', '-s', sess], capture_output=True)",
        "os.close(fd)",
        "try:",
        "    os.waitpid(pid, 0)",
        "except ChildProcessError:",
        "    pass",
        "sys.exit(0 if attached else 1)",
      ].join("\n");
      const res = spawnSync("python3", ["-c", pyScript, realTmux, socketName, sessionName], {
        encoding: "utf8",
        env: sessionEnv,
        timeout: 5000,
      });
      expect(res.status, res.stderr).toBe(0);
    };

    try {
      const startRes = spawnSync(
        realTmux,
        ["-L", socketName, "new-session", "-d", "-s", sessionName, `bash "${GATEWAY}" slack`],
        { encoding: "utf8", env: sessionEnv },
      );
      expect(startRes.status, startRes.stderr).toBe(0);

      expect(await waitForFile(() => existsSync(piPidFile) && existsSync(metaPath), 5000)).toBe(true);
      expect(readFileSync(piTtyFile, "utf8").trim()).toBe("yes");

      const initialPiPid = Number(readFileSync(piPidFile, "utf8").trim());
      expect(Number.isInteger(initialPiPid) && initialPiPid > 0).toBe(true);
      expect(isPidAlive(initialPiPid)).toBe(true);

      const metaBefore = readFileSync(metaPath, "utf8");
      const ownerPid = metaBefore.match(/^pid=(\d+)$/m)?.[1] ?? "";
      const startedAt = metaBefore.match(/^started_at=(.+)$/m)?.[1] ?? "";
      expect(ownerPid).toMatch(/^\d+$/);
      expect(startedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);

      const statusBefore = await t.run(["status"]);
      expect(statusBefore.status, statusBefore.stderr).toBe(0);
      expect(statusBefore.stdout).toContain("mode=foreground");
      expect(statusBefore.stdout).toContain(`pid=${ownerPid}`);
      expect(statusBefore.stdout).toContain("owner=herdr:wE:t11");
      expect(statusBefore.stdout).toContain(`started_at=${startedAt}`);

      attachAndDisconnect();
      attachAndDisconnect();

      expect(isPidAlive(initialPiPid)).toBe(true);
      expect(readFileSync(metaPath, "utf8")).toBe(metaBefore);
      expect(readFileSync(piPidsLog, "utf8").trim().split("\n")).toEqual([String(initialPiPid)]);

      const duplicate = await t.run(["slack"], {
        PI_SLACK_APP_TOKEN: "xapp-reconnect-test",
        PI_SLACK_BOT_TOKEN: "xoxb-reconnect-test",
        HERDR_TAB_ID: "wE:t99",
      });
      expect(duplicate.status).not.toBe(0);
      expect(duplicate.stderr).toContain("mode=foreground");
      expect(duplicate.stderr).toContain(`pid=${ownerPid}`);
      expect(duplicate.stderr).toContain("owner=herdr:wE:t11");
      expect(duplicate.stderr).toContain(`started_at=${startedAt}`);
      expect(readFileSync(piPidsLog, "utf8").trim().split("\n")).toEqual([String(initialPiPid)]);

      const statusAfter = await t.run(["status"]);
      expect(statusAfter.status, statusAfter.stderr).toBe(0);
      expect(statusAfter.stdout).toBe(statusBefore.stdout);
    } finally {
      spawnSync(realTmux, ["-L", socketName, "kill-server"], { encoding: "utf8" });
    }
  });

  it.each([
    ["clean exit", 0],
    ["error exit", 7],
  ] as const)(
    "releases slack.owner.lock on foreground pi %s so the next `gateway slack` starts cleanly",
    async (_label, exitCode) => {
      const t = slackFixture();
      const runsLog = join(t.harness, "pi-runs.log");
      writeFileSync(
        join(t.bin, "pi"),
        `#!/usr/bin/env bash\necho first >> "${runsLog}"\nexit ${exitCode}\n`,
        { mode: 0o755 },
      );

      const first = await t.run(["slack"], {
        PI_SLACK_APP_TOKEN: "xapp-exit-test",
        PI_SLACK_BOT_TOKEN: "xoxb-exit-test",
      });
      expect(first.status).toBe(exitCode);
      expect(existsSync(join(t.home, ".pi", "gateway", "slack.owner.lock"))).toBe(false);

      const stoppedStatus = await t.run(["status"]);
      expect(stoppedStatus.status, stoppedStatus.stderr).toBe(0);
      expect(stoppedStatus.stdout).toContain("stopped");

      writeFileSync(
        join(t.bin, "pi"),
        `#!/usr/bin/env bash\necho second >> "${runsLog}"\nexit 0\n`,
        { mode: 0o755 },
      );
      const second = await t.run(["slack"], {
        PI_SLACK_APP_TOKEN: "xapp-exit-test",
        PI_SLACK_BOT_TOKEN: "xoxb-exit-test",
      });
      expect(second.status, second.stderr).toBe(0);
      expect(readFileSync(runsLog, "utf8").trim().split("\n")).toEqual(["first", "second"]);
      expect(existsSync(join(t.home, ".pi", "gateway", "slack.owner.lock"))).toBe(false);
    },
  );
});

function sessionArgsFixture() {
  const t = slackFixture();
  const piArgsFile = join(t.harness, "pi-args.txt");
  const supervisorLog = join(t.harness, "supervisor.log");
  cpSync(
    join(ROOT, ".devcontainer/client-slack-supervise.sh"),
    join(t.harness, ".devcontainer/client-slack-supervise.sh"),
  );
  cpSync(
    join(ROOT, ".agro/scripts/slack-lock.sh"),
    join(t.harness, ".agro/scripts/slack-lock.sh"),
  );
  writeFileSync(
    join(t.bin, "pi"),
    `#!/usr/bin/env bash\nprintf '%s\\0' "$@" > "${piArgsFile}"\nexit 0\n`,
    { mode: 0o755 },
  );
  const readPiArgs = () =>
    readFileSync(piArgsFile, "utf8").split("\0").filter((_, idx, arr) => idx < arr.length - 1);
  const baseTokens: NodeJS.ProcessEnv = {
    PI_SLACK_APP_TOKEN: "xapp-session-test",
    PI_SLACK_BOT_TOKEN: "xoxb-session-test",
    LOG: supervisorLog,
    GATEWAY_HEARTBEAT_INTERVAL: "60",
  };
  const basePiArgs = [
    "--extension",
    join(t.harness, ".pi", "bridge", "node_modules", "pi-messenger-bridge", "dist", "index.js"),
    "--extension",
    join(t.harness, ".pi", "bridge-recovery", "index.ts"),
    "--append-system-prompt",
    join(t.harness, ".pi", "slack-prompt.md"),
    "--approve",
  ];
  return { ...t, piArgsFile, readPiArgs, baseTokens, basePiArgs };
}

describe("gateway pi: session reattachment flags (--session, --resume, --continue)", () => {
  it.each([
    ["--session <id>", ["pi", "--session", "sess-123"], ["--session", "sess-123"]],
    ["--session=<id>", ["pi", "--session=sess-456"], ["--session", "sess-456"]],
    ["--session with spaces", ["pi", "--session", "/tmp/my sessions/abc 123.jsonl"], ["--session", "/tmp/my sessions/abc 123.jsonl"]],
    ["--session= with spaces", ["pi", "--session=/tmp/my sessions/eq 456.jsonl"], ["--session", "/tmp/my sessions/eq 456.jsonl"]],
    ["--resume <id>", ["pi", "--resume", "sess-789"], ["--session", "sess-789"]],
    ["--resume=<id>", ["pi", "--resume=sess-abc"], ["--session", "sess-abc"]],
    ["-r <id>", ["pi", "-r", "sess-short"], ["--session", "sess-short"]],
    ["bare --resume", ["pi", "--resume"], ["--resume"]],
    ["bare -r", ["pi", "-r"], ["--resume"]],
    ["--continue", ["pi", "--continue"], ["--continue"]],
    ["-c", ["pi", "-c"], ["--continue"]],
  ])("forwards %s in foreground mode without deprecation warning", async (_label, args, expectedTail) => {
    const t = sessionArgsFixture();
    const result = await t.run(args, t.baseTokens);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).not.toContain("deprecated");
    expect(existsSync(t.tmuxLog)).toBe(false);
    expect(t.readPiArgs()).toEqual([...t.basePiArgs, ...expectedTail]);
  });

  it.each([
    ["--headless --session <id>", ["pi", "--headless", "--session", "hl-123"], ["--session", "hl-123"]],
    ["--headless --session=<id>", ["pi", "--headless", "--session=hl-456"], ["--session", "hl-456"]],
    [
      "--headless --session with spaces",
      ["pi", "--headless", "--session", "/tmp/headless sessions/s 1.jsonl"],
      ["--session", "/tmp/headless sessions/s 1.jsonl"],
    ],
    ["--headless --resume <id>", ["pi", "--headless", "--resume", "hl-789"], ["--session", "hl-789"]],
    ["--headless --resume=<id>", ["pi", "--headless", "--resume=hl-abc"], ["--session", "hl-abc"]],
    ["--headless -r <id>", ["pi", "--headless", "-r", "hl-short"], ["--session", "hl-short"]],
    ["--headless --continue", ["pi", "--headless", "--continue"], ["--continue"]],
    ["--headless -c", ["pi", "--headless", "-c"], ["--continue"]],
    ["--headless --restart --session <id>", ["pi", "--headless", "--restart", "--session", "hl-restart"], ["--session", "hl-restart"]],
    [
      "--headless --restart --attach --session <id>",
      ["pi", "--headless", "--restart", "--attach", "--session", "hl-restart-attach"],
      ["--session", "hl-restart-attach"],
    ],
  ])("forwards %s through client-slack-supervise.sh in headless mode", async (_label, args, expectedTail) => {
    const t = sessionArgsFixture();
    const result = await t.run(args, t.baseTokens);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).not.toContain("deprecated");
    expect(readFileSync(t.tmuxLog, "utf8")).toContain("new-session -d -s client-slack-pi");
    expect(t.readPiArgs()).toEqual([...t.basePiArgs, ...expectedTail]);
  });

  it.each(["slack", "msg-bridge", "msgbridge"])(
    "forwards --session through deprecated alias `%s` with deprecation warning toward `agro gateway pi`",
    async (alias) => {
      const t = sessionArgsFixture();
      const result = await t.run([alias, "--session", "alias-sess"], t.baseTokens);
      expect(result.status, result.stderr).toBe(0);
      expect(result.stderr).toContain("deprecated");
      expect(result.stderr).toContain("agro gateway pi");
      expect(t.readPiArgs()).toEqual([...t.basePiArgs, "--session", "alias-sess"]);
    },
  );

  it.each([
    ["--headless --resume", ["pi", "--headless", "--resume"]],
    ["--headless -r", ["pi", "--headless", "-r"]],
    ["--resume --headless", ["pi", "--resume", "--headless"]],
    ["--headless --restart --resume", ["pi", "--headless", "--restart", "--resume"]],
  ])("rejects bare %s in headless mode with exit 2 and no side effects", async (_label, args) => {
    const t = sessionArgsFixture();
    const result = await t.run(args, t.baseTokens);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("interactive");
    expect(existsSync(t.tmuxLog)).toBe(false);
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piArgsFile)).toBe(false);
  });

  it.each([
    ["missing --session value (trailing)", ["pi", "--session"]],
    ["missing --session value (flag next)", ["pi", "--session", "--headless"]],
    ["empty --session=", ["pi", "--session="]],
    ["flag-like --session=-x", ["pi", "--session=-x"]],
    ["empty --resume=", ["pi", "--resume="]],
    ["flag-like --resume=-x", ["pi", "--resume=-x"]],
    ["--session + --continue", ["pi", "--session", "a", "--continue"]],
    ["--resume <id> + --continue", ["pi", "--resume", "a", "--continue"]],
    ["--session + --resume <id>", ["pi", "--session", "a", "--resume", "b"]],
    ["--session + bare --resume", ["pi", "--session", "a", "--resume"]],
    ["duplicate --session", ["pi", "--session", "a", "--session", "b"]],
    ["duplicate --continue/-c", ["pi", "--continue", "-c"]],
    ["duplicate --resume/-r", ["pi", "--resume", "-r"]],
    ["--stop + --session", ["pi", "--headless", "--stop", "--session", "a"]],
    ["--stop + --continue", ["pi", "--headless", "--stop", "--continue"]],
    ["--stop + --resume <id>", ["pi", "--headless", "--stop", "--resume", "a"]],
    ["--attach without --restart + --session", ["pi", "--headless", "--attach", "--session", "a"]],
    ["--attach without --restart + --continue", ["pi", "--headless", "--attach", "--continue"]],
    ["--attach without --restart + --resume <id>", ["pi", "--headless", "--attach", "--resume", "a"]],
    ["hermes + --session", ["hermes", "--session", "a"]],
    ["hermes + --continue", ["hermes", "--continue"]],
    ["hermes + --resume <id>", ["hermes", "--resume", "a"]],
    ["openclaw + --session", ["openclaw", "--session", "a"]],
    ["openclaw + --continue", ["openclaw", "--continue"]],
    ["openclaw + --resume", ["openclaw", "--resume"]],
  ])("rejects invalid flag combination (%s) with exit 2 before touching locks or launching processes", async (_label, args) => {
    const t = sessionArgsFixture();
    const result = await t.run(args, t.baseTokens);
    expect(result.status).toBe(2);
    expect(result.stderr.length).toBeGreaterThan(0);
    expect(existsSync(t.tmuxLog)).toBe(false);
    expect(existsSync(t.npmLog)).toBe(false);
    expect(existsSync(t.piArgsFile)).toBe(false);
  });
});
