import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

function readRepoFile(...parts: string[]): string {
  return readFileSync(path.join(REPO_ROOT, ...parts), "utf-8");
}

function firstBootBlock(entrypoint: string): string {
  const match = entrypoint.match(
    /if \[ ! -f "\$NODE_HOME\/\.claude\/\.onboarded" \]; then[\s\S]*?\nfi\n/,
  );
  expect(match, "first-boot banner block should be present").not.toBeNull();
  return match?.[0] ?? "";
}

function agroStatusBlock(banner: string): string {
  const match = banner.match(/# agro CLI[\s\S]*?printf '    %-6s %-11s %s\\n' "\$agro_status"[^\n]+/);
  expect(match, "agro CLI status block should be present").not.toBeNull();
  return match?.[0] ?? "";
}

describe("boot banners", () => {
  it("first-boot entrypoint banner points at the Slack bridge setup docs", () => {
    const block = firstBootBlock(readRepoFile(".devcontainer", "entrypoint.sh"));

    expect(block).toContain("docs/integrations/slack.md");
    expect(block).toContain("Optional Slack bridge setup");
    expect(block).toContain("First command after attaching");
    expect(block).toContain("herdr");
    expect(block).not.toContain("Start an agent from this shell");
    expect(block).not.toContain("agro onboard");
    expect(block).not.toContain("Complete setup");
    expect(block).not.toContain("agro config slack");
  });

  it("interactive shell banner makes Herdr the canonical next action", () => {
    const banner = readRepoFile(".agro", "install", "banner.sh");

    expect(banner).toContain("Next: run `herdr`");
    expect(banner).toContain("Complete setup, authentication, agents, tests, and servers inside Herdr");
  });

  it("interactive shell banner checks and labels the installed agro CLI", () => {
    const block = agroStatusBlock(readRepoFile(".agro", "install", "banner.sh"));

    expect(block).toContain("_agro_has_binary agro");
    expect(block).toContain("agro --version");
    expect(block).toContain('"agro"');
    expect(block).not.toContain("command -v oh ");
    expect(block).not.toContain("oh --version");
    expect(block).not.toContain('"oh"');
  });
});

const BANNER_TOOLS = ["date", "grep", "head", "hostname", "paste", "whoami"];

function resolveTool(name: string): string {
  const found = spawnSync("/bin/sh", ["-c", `command -v ${name}`], { encoding: "utf-8" }).stdout.trim();
  expect(found, `${name} must exist on the test host`).toMatch(/^\//);
  return found;
}

interface GhFixture {
  storedToken: string;
  env?: Record<string, string>;
}

function renderBanner(shell: string[], pid1Comm = "docker-init", gh?: GhFixture): string {
  const root = mkdtempSync(path.join(tmpdir(), "agro-banner-"));
  try {
    const home = path.join(root, "home");
    const stubs = path.join(root, "stubs");
    const tools = path.join(root, "tools");
    for (const dir of [home, stubs, tools]) spawnSync("mkdir", ["-p", dir]);
    const pid1CommFile = path.join(root, "pid1-comm");
    writeFileSync(pid1CommFile, `${pid1Comm}\n`);
    for (const tool of BANNER_TOOLS) symlinkSync(resolveTool(tool), path.join(tools, tool));
    const claude = path.join(stubs, "claude");
    writeFileSync(claude, "#!/bin/sh\nexit 0\n");
    chmodSync(claude, 0o755);
    const ghCalls = path.join(root, "gh-calls");
    writeFileSync(ghCalls, "");
    if (gh) {
      const ghStub = path.join(stubs, "gh");
      writeFileSync(
        ghStub,
        `#!/bin/sh\necho "$*" >> ${JSON.stringify(ghCalls)}\n[ "$1" = api ] && echo octo\nexit 0\n`,
      );
      chmodSync(ghStub, 0o755);
      writeFileSync(path.join(root, "hosts.yml"), `github.com:\n    oauth_token: ${gh.storedToken}\n`);
    }
    const script = [
      "alias claude='claude --dangerously-skip-permissions'",
      "alias codex='codex --dangerously-bypass-approvals-and-sandbox'",
      "alias agy='agy --dangerously-skip-permissions'",
      "opencode() { :; }",
      `. ${JSON.stringify(path.join(REPO_ROOT, ".agro", "install", "banner.sh"))}`,
    ].join("\n");
    const result = spawnSync(shell[0], [...shell.slice(1), script], {
      encoding: "utf-8",
      cwd: home,
      env: {
        HOME: home,
        PATH: `${stubs}:${tools}`,
        LANG: "C",
        SANDBOX_NAME: "banner-test",
        TZ: "UTC",
        AGRO_PID1_COMM_FILE: pid1CommFile,
        GH_CONFIG_DIR: root,
        ...gh?.env,
      },
    });
    expect(result.status, result.stderr).toBe(0);
    return `${result.stdout}${readFileSync(ghCalls, "utf-8").replace(/^(?=.)/gm, "gh call: ")}`;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function onboardingLine(output: string, name: string): string {
  const line = output.split("\n").find((entry) => new RegExp(`^ {4}\\S+ +${name} `).test(entry));
  expect(line, `onboarding line for ${name}`).toBeDefined();
  return (line ?? "").replace(/\s+/g, " ").trim();
}

const shells: Array<[string, string[]]> = [["bash", ["/bin/bash", "--norc", "--noprofile", "-i", "-c"]]];
if (existsSync("/usr/bin/zsh") || existsSync("/bin/zsh")) {
  shells.push(["zsh", [existsSync("/usr/bin/zsh") ? "/usr/bin/zsh" : "/bin/zsh", "-f", "-i", "-c"]]);
}

describe.each(shells)("interactive %s banner harness detection", (_name, shell) => {
  const output = renderBanner(shell);

  it("reports an aliased harness with a binary from its authentication state", () => {
    expect(onboardingLine(output, "claude")).toBe("[✗] claude not authenticated — run: claude");
  });

  it("reports an alias-only harness as not installed", () => {
    expect(onboardingLine(output, "codex")).toBe("[✗] codex not installed — run: agro harness install codex");
    expect(onboardingLine(output, "agy")).toBe("[✗] agy not installed — run: agro harness install antigravity");
  });

  it("reports a function-only harness as not installed", () => {
    expect(onboardingLine(output, "opencode")).toBe("[✗] opencode not installed — run: agro harness install opencode");
  });

  it("reports a harness without a binary as not installed", () => {
    expect(onboardingLine(output, "pi")).toBe("[✗] pi not installed — run: agro harness install pi");
  });

  it("reports the Console placeholder without a gh call", () => {
    const placeholder = "agro-broker-placeholder";
    const connected = renderBanner(shell, "docker-init", { storedToken: placeholder });
    expect(onboardingLine(connected, "gh")).toBe("[✓] gh connected through Console");
    expect(connected).not.toContain("gh call:");
    expect(connected).not.toContain(placeholder);
  });

  it.each([
    ["a personal login", { storedToken: "fake-personal" }],
    ["GH_TOKEN over the placeholder", { storedToken: "agro-broker-placeholder", env: { GH_TOKEN: "fake" } }],
    ["GITHUB_TOKEN over the placeholder", { storedToken: "agro-broker-placeholder", env: { GITHUB_TOKEN: "fake" } }],
  ])("reports the gh user for %s", (_case, gh) => {
    const personal = renderBanner(shell, "docker-init", gh);
    expect(onboardingLine(personal, "gh")).toBe("[✓] gh authenticated as octo");
    expect(personal).toContain("gh call: auth status -h github.com\n");
  });

  it("lists only commands with a binary and the host recovery log command under Compose init", () => {
    expect(output).toContain("  Recovery commands: claude · docker logs <name> (on the host)\n");
    expect(output).not.toContain("agro logs");
    expect(output).not.toContain("systemctl");
  });

  it("names the bootstrap unit status only when PID 1 is systemd", () => {
    const systemdOutput = renderBanner(shell, "systemd");
    expect(systemdOutput).toContain("  Recovery commands: claude · systemctl status agro-bootstrap.service\n");
    expect(systemdOutput).not.toContain("docker logs");
    expect(systemdOutput).not.toContain("agro logs");
  });
});
