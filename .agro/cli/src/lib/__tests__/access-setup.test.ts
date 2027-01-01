import { execFile, execFileSync } from "node:child_process";
import { once } from "node:events";
import {
  accessSync,
  appendFileSync,
  constants,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer as createHttpServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runAccess } from "../../commands/access.js";

const CANARY = "canary-7f3a";
const PLACEHOLDER = "agro-broker-placeholder";
const SETUP = ["setup", "--account", "acme"];
const CLOSED_PORT = "http://127.0.0.1:1";

function isExecutable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function findOnPath(tool: string): string | undefined {
  return (process.env.PATH ?? "").split(delimiter).map((folder) => join(folder, tool)).find(isExecutable);
}

const GIT = findOnPath("git") ?? "git";
const GH_BINARIES = [
  ...new Set([findOnPath("gh"), ...(process.env.AGRO_TEST_GH_BINARIES ?? "").split(":")].filter(Boolean)),
] as string[];

let root: string;
let bin: string;
let env: NodeJS.ProcessEnv;
let gitconfig: string;
let include: string;
let socketPath: string;
let ghFolder: string;
let hosts: string;
let ghConfig: string;
const closers: Array<() => unknown> = [];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "setup-"));
  vi.stubEnv("TMPDIR", root);
  const home = join(root, "home");
  bin = join(root, "bin");
  ghFolder = join(home, "gh");
  mkdirSync(ghFolder, { recursive: true });
  mkdirSync(bin);
  symlinkSync(GIT, join(bin, "git"));
  if (GH_BINARIES.length > 0) symlinkSync(GH_BINARIES[0], join(bin, "gh"));
  env = {
    PATH: `${bin}:/usr/bin:/bin`,
    HOME: home,
    GH_CONFIG_DIR: ghFolder,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
    ...proxyEnv(CLOSED_PORT),
  };
  gitconfig = join(home, ".gitconfig");
  include = join(home, ".agro", "access.gitconfig");
  socketPath = join(home, ".agro", "run", "access.sock");
  hosts = join(ghFolder, "hosts.yml");
  ghConfig = join(ghFolder, "config.yml");
});

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

function proxyEnv(url: string): NodeJS.ProcessEnv {
  return { HTTP_PROXY: url, HTTPS_PROXY: url, http_proxy: url, https_proxy: url };
}

async function access(args: string[], extraEnv: NodeJS.ProcessEnv = {}) {
  let stdout = "";
  let stderr = "";
  const io = {
    stdout: (text: string) => { stdout += text; },
    stderr: (text: string) => { stderr += text; },
  };
  const code = await runAccess(args, io, { env: { ...env, ...extraEnv } });
  expect(stdout + stderr).not.toContain(CANARY);
  return { code, stdout, stderr };
}

function snapshot(): Record<string, string> {
  const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  return Object.fromEntries(
    files.map((entry) => {
      const path = join(entry.parentPath, entry.name);
      return [path, `${statSync(path, { bigint: true }).mtimeNs} ${readFileSync(path, "utf8")}`];
    }),
  );
}

function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: "/", env, encoding: "utf8" }).trimEnd();
}

function includeLines(): number {
  return readFileSync(gitconfig, "utf8").split("\n").filter((line) => line.includes(include)).length;
}

function ghLogin(accounts: string[]): string {
  const users = accounts.map((name) => `        ${name}:\n            oauth_token: ${CANARY}\n`).join("");
  return `github.com:\n    users:\n${users}    user: ${accounts[0]}\n    oauth_token: ${CANARY}\n`;
}

async function listenOn(server: Server, where: string | number): Promise<void> {
  if (typeof where === "string") {
    mkdirSync(dirname(where), { recursive: true });
    server.listen(where);
  } else {
    server.listen(where, "127.0.0.1");
  }
  await once(server, "listening");
  closers.push(() => {
    server.close();
    server.closeAllConnections();
  });
}

async function serveStatus(connected: boolean): Promise<void> {
  await listenOn(createHttpServer((_request, response) => response.end(JSON.stringify({ connected }))), socketPath);
}

async function startRedirectProxy() {
  const requests: Array<{ line: string; authorization: string | undefined }> = [];
  const record = ({ method, url, headers }: IncomingMessage) => {
    requests.push({ line: `${method} ${url}`, authorization: headers.authorization });
  };
  const server = createHttpServer((request, response) => {
    record(request);
    const location = (request.url ?? "").replace(/^http:/, "https:");
    response.writeHead(301, { location }).end();
  });
  server.on("connect", (request, socket) => {
    record(request);
    socket.destroy();
  });
  await listenOn(server, 0);
  return { requests, env: proxyEnv(`http://127.0.0.1:${(server.address() as AddressInfo).port}`) };
}

function launch(file: string, args: string[], childEnv: NodeJS.ProcessEnv, cwd = "/") {
  return new Promise<{ code: number; output: string }>((resolve) => {
    execFile(file, args, { cwd, env: childEnv, encoding: "utf8" }, (error, stdout, stderr) => {
      resolve({ code: error === null ? 0 : Number(error.code), output: stdout + stderr });
    });
  });
}

describe("agro access setup refusals", () => {
  const helperInGitconfig = (key: string) => {
    git("config", "--global", key, `!echo ${CANARY}`);
    return `git: ${key} in ${gitconfig}`;
  };
  const loginInHosts = (text: string) => () => {
    writeFileSync(hosts, text);
    return `gh: ${hosts}`;
  };

  it.each<[string, () => string]>([
    ["a gh login", loginInHosts(ghLogin(["bob"]))],
    ["an old gh login without a user", loginInHosts(`github.com:\n    oauth_token: ${CANARY}\n`)],
    ["a gh login with its token in a keyring", loginInHosts("github.com:\n    users:\n        bob:\n    user: bob\n")],
    ["a quoted gh login", loginInHosts(`"github.com":\n  oauth_token: ${CANARY}\n`)],
    ["a gh login in flow style", loginInHosts(`{"github.com": {oauth_token: ${CANARY}}}\n`)],
    ["a placeholder next to a second account", loginInHosts(
      `github.com:\n    oauth_token: ${PLACEHOLDER}\n    user: acme\n    users:\n        acme:\n        bob:\n`,
    )],
    ["a placeholder above another token", loginInHosts(
      `github.com:\n    oauth_token: ${PLACEHOLDER}\n    user: acme\n    users:\n        acme:\n            oauth_token: ${CANARY}\n`,
    )],
    ["a placeholder above a second account in flow style", loginInHosts(
      `github.com:\n    oauth_token: ${PLACEHOLDER}\n    user: acme\n    users: {acme: {}, bob: {}}\n`,
    )],
    ["a generic helper", () => helperInGitconfig("credential.helper")],
    ["a github.com helper", () => helperInGitconfig("credential.https://github.com.helper")],
    ["a helper for one path", () => helperInGitconfig("credential.https://github.com/acme.helper")],
    ["a wildcard helper", () => helperInGitconfig("credential.https://*.com.helper")],
  ])("refuses %s, changes nothing and names the place", async (_name, prepare) => {
    const place = prepare();
    const before = snapshot();
    const result = await access(SETUP);
    expect(result).toMatchObject({ code: 1, stdout: "" });
    expect(result.stderr).toContain(`  ${place}\n`);
    expect(result.stderr).toContain("--clear-logins");
    expect(snapshot()).toEqual(before);
  });

  it("names a helper of the system configuration", async () => {
    const system = join(root, "system.gitconfig");
    writeFileSync(system, `[credential]\n\thelper = !echo ${CANARY}\n`);
    const result = await access(SETUP, { GIT_CONFIG_NOSYSTEM: "0", GIT_CONFIG_SYSTEM: system });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(`git: credential.helper in ${system}`);
  });

  it("hides a credential in the key of a helper", async () => {
    git("config", "--global", `credential.https://bob:${CANARY}@github.com.helper`, "store");
    const result = await access(SETUP);
    expect(result.stderr).toContain("git: credential.https://github.com.helper in ");
  });

  it.each(["GH_TOKEN", "GITHUB_TOKEN"])("refuses a value in %s, also with --clear-logins", async (name) => {
    writeFileSync(hosts, ghLogin(["bob"]));
    const before = snapshot();
    const plain = await access(SETUP, { [name]: CANARY });
    expect(plain.code).toBe(1);
    expect(plain.stderr).toContain(`environment: ${name}`);
    const clearing = await access([...SETUP, "--clear-logins"], { [name]: CANARY });
    expect(clearing.code).toBe(1);
    expect(clearing.stderr).toContain(`${name} has a value`);
    expect(snapshot()).toEqual(before);
  });

  it.each([
    ["NO_PROXY", "*"],
    ["no_proxy", "github.com"],
    ["NO_PROXY", "localhost,.GitHub.com"],
    ["no_proxy", "localhost com"],
    ["NO_PROXY", "localhost, .com:80"],
  ])("refuses %s=%s, also with --clear-logins", async (name, value) => {
    const before = snapshot();
    for (const args of [SETUP, [...SETUP, "--clear-logins"]]) {
      const result = await access(args, { [name]: value });
      expect(result).toMatchObject({ code: 1, stdout: "" });
      expect(result.stderr).toContain(name);
      expect(result.stderr).not.toContain("login");
    }
    expect(snapshot()).toEqual(before);
  });

  it.each(["git", "gh"])("names %s when it is missing", async (tool) => {
    rmSync(join(bin, tool), { force: true });
    const before = snapshot();
    const result = await access(SETUP, { PATH: bin });
    expect(result).toEqual({ code: 1, stdout: "", stderr: `agro access setup: ${tool} is not installed\n` });
    expect(snapshot()).toEqual(before);
  });

  it("keeps a malformed git configuration unchanged", async () => {
    writeFileSync(gitconfig, `[credential\n${CANARY}\n`);
    const before = snapshot();
    const result = await access(SETUP);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(gitconfig);
    expect(snapshot()).toEqual(before);
  });
});

describe.skipIf(GH_BINARIES.length === 0)("agro access setup with gh", () => {
  it.each([
    ["config.yml", []],
    ["hosts.yml", []],
    ["config.yml", ["--clear-logins"]],
    ["hosts.yml", ["--clear-logins"]],
  ])("keeps a malformed %s unchanged with %j", async (name, options) => {
    const path = join(ghFolder, name);
    writeFileSync(path, `a: [${CANARY}\n`);
    const before = snapshot();
    const result = await access([...SETUP, ...options]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(path);
    expect(snapshot()).toEqual(before);
  });

  it("writes the settings of git and gh", async () => {
    expect(await access(SETUP)).toMatchObject({ code: 0, stderr: "" });
    expect(readFileSync(include, "utf8")).toBe(`[url "http://github.com/acme/"]
	insteadOf = https://github.com/acme/
	insteadOf = git@github.com:acme/
	insteadOf = ssh://git@github.com/acme/
[http "http://github.com/"]
	proxy = http://127.0.0.1:17894
	followRedirects = false
[credential "http://github.com"]
	helper =
[credential "https://github.com"]
	helper =
`);
    expect(git("config", "--global", "--get-all", "include.path")).toBe(include);
    expect(readFileSync(ghConfig, "utf8")).toContain(`\nhttp_unix_socket: ${socketPath}\n`);
    const tokens = readFileSync(hosts, "utf8").split("\n").filter((line) => line.includes("token"));
    expect(tokens).toEqual([`    oauth_token: ${PLACEHOLDER}`]);
  });

  it("uses AGRO_HOME and the configuration folder of the person", async () => {
    const agroHome = join(root, "state");
    const configHome = join(root, "xdg");
    const own = { AGRO_HOME: agroHome, XDG_CONFIG_HOME: configHome, GH_CONFIG_DIR: undefined };
    expect((await access(SETUP, own)).code).toBe(0);
    expect(existsSync(join(agroHome, "access.gitconfig"))).toBe(true);
    expect(readFileSync(join(configHome, "gh", "config.yml"), "utf8")).toContain(join(agroHome, "run", "access.sock"));
  });

  it("changes nothing in a second run, also with another host name", async () => {
    await access(SETUP, { HOSTNAME: "3f1c9a7be042" });
    const before = snapshot();
    const second = await access(SETUP, { HOSTNAME: "laptop" });
    expect(second).toMatchObject({ code: 0, stderr: "" });
    expect(second.stdout).toContain("already");
    expect(snapshot()).toEqual(before);
  });

  it("keeps its placeholder apart from a login after a change of another gh setting", async () => {
    await access(SETUP);
    const set = ["config", "set", "-h", "github.com", "git_protocol", "https"];
    expect(await launch("gh", set, env)).toMatchObject({ code: 0 });
    expect(readFileSync(hosts, "utf8")).toContain("git_protocol: https");
    expect((await access(SETUP)).stdout).toContain("already");
    expect(JSON.parse((await access(["status", "--json"])).stdout).gh).toBe(true);
    expect((await access(["setup", "--remove"])).code).toBe(0);
    expect(readFileSync(hosts, "utf8")).not.toContain("github.com");
  });

  it("accepts a proxy exception that does not cover github.com", async () => {
    const exceptions = { NO_PROXY: "localhost,127.0.0.1", no_proxy: "notgithub.com hub.com" };
    expect((await access(SETUP, exceptions)).code).toBe(0);
    expect(JSON.parse((await access(["status", "--json"], exceptions)).stdout).git).toBe(true);
  });

  it("reports git as not set up when a proxy exception covers github.com", async () => {
    await access(SETUP);
    const exception = { no_proxy: "github.com" };
    expect(JSON.parse((await access(["status", "--json"], exception)).stdout).git).toBe(false);
    expect((await access(["status"], exception)).stdout).toMatch(/^git .*no_proxy/m);
  });

  it("tells to revoke the token when gh cannot remove the login", async () => {
    writeFileSync(hosts, `{"github.com": {oauth_token: ${CANARY}}}\n`);
    const result = await access([...SETUP, "--clear-logins"]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(`in ${hosts}; remove it by hand`);
    expect(result.stderr).toContain("Revoke the old token at GitHub: https://github.com/settings/tokens");
  });

  it("replaces the account", async () => {
    await access(SETUP);
    expect((await access(["setup", "--account", "demo"])).code).toBe(0);
    expect(readFileSync(include, "utf8") + readFileSync(hosts, "utf8")).not.toContain("acme");
    expect(readFileSync(hosts, "utf8")).toContain("user: demo");
    expect(includeLines()).toBe(1);
  });

  it("keeps the gh settings of another host", async () => {
    const other = `ghe.example:\n    oauth_token: ${CANARY}\n    user: bob\n`;
    writeFileSync(hosts, other);
    expect((await access(SETUP)).code).toBe(0);
    expect((await access(["setup", "--remove"])).code).toBe(0);
    expect(readFileSync(hosts, "utf8")).toBe(other);
  });

  it.each([
    ["two accounts", ghLogin(["bob", "amy"])],
    ["an old login", `github.com:\n    oauth_token: ${CANARY}\n    user: bob\n    git_protocol: https\n`],
    ["an old login without a user", `github.com:\n    oauth_token: ${CANARY}\n`],
    ["a setting without a login", "github.com:\n    git_protocol: ssh\n"],
    ["a keyring login", "github.com:\n    users:\n        bob:\n        amy:\n    user: bob\n"],
  ])("clears %s of gh", async (_name, text) => {
    writeFileSync(hosts, text);
    const result = await access([...SETUP, "--clear-logins"]);
    expect(result).toMatchObject({ code: 0, stderr: "" });
    expect(result.stdout).toContain("Revoke the old token at GitHub");
    expect(readFileSync(hosts, "utf8")).not.toMatch(/canary|bob|amy/);
    expect((await access(SETUP)).stdout).toContain("already");
  });

  it("clears an old login without a request", async () => {
    writeFileSync(hosts, `github.com:\n    oauth_token: ${CANARY}\n`);
    writeFileSync(ghConfig, "git_protocol: https\n");
    const proxy = await startRedirectProxy();
    expect(await access([...SETUP, "--clear-logins"], proxy.env)).toMatchObject({ code: 0, stderr: "" });
    expect(proxy.requests).toEqual([]);
  });

  it("starts no migration of another host for status and removal", async () => {
    await access(SETUP);
    const other = `ghe.example:\n    oauth_token: ${CANARY}\n`;
    writeFileSync(hosts, readFileSync(hosts, "utf8") + other);
    writeFileSync(ghConfig, readFileSync(ghConfig, "utf8").replace(/^version:.*\n/m, ""));
    const before = snapshot();
    const proxy = await startRedirectProxy();
    expect(JSON.parse((await access(["status", "--json"], proxy.env)).stdout).gh).toBe(true);
    expect(snapshot()).toEqual(before);
    expect(await access(["setup", "--remove"], proxy.env)).toMatchObject({ code: 0, stderr: "" });
    expect(readFileSync(hosts, "utf8")).toBe(other);
    expect(proxy.requests).toEqual([]);
  });

  it("keeps a symlinked config.yml and its settings", async () => {
    const target = join(root, "dotfiles.yml");
    writeFileSync(target, "git_protocol: ssh\neditor: demo-editor");
    symlinkSync(target, ghConfig);
    expect((await access(SETUP)).code).toBe(0);
    expect(readlinkSync(ghConfig)).toBe(target);
    const lines = readFileSync(target, "utf8").split("\n");
    expect(lines).toEqual(expect.arrayContaining(["git_protocol: ssh", "editor: demo-editor", 'version: "1"']));
  });

  it("clears the GitHub helpers and disables a generic helper below an include section", async () => {
    writeFileSync(
      gitconfig,
      `[include]
	path = other.gitconfig
[credential "https://github.com"]
	helper =
	helper = !echo ${CANARY}
[credential "https://gist.github.com"]
	helper = !echo ${CANARY}
[credential]
	helper = store --file ${CANARY}
`,
    );
    const result = await access([...SETUP, "--clear-logins"]);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Revoke the old token at GitHub");
    expect(result.stdout).toContain("https://github.com/settings/tokens");
    expect(result.stdout).toContain("https://github.com/settings/applications");
    expect(result.stdout).toContain(`kept credential.helper in ${gitconfig}`);
    const text = readFileSync(gitconfig, "utf8");
    expect(text).not.toContain("github.com");
    expect(text).toContain(`helper = store --file ${CANARY}`);
    expect(text.indexOf(include)).toBeGreaterThan(text.indexOf("helper = store"));
    expect((await access(SETUP)).stdout).toContain("already");
  });

  it("moves its include line below a helper that came later", async () => {
    await access(SETUP);
    git("config", "--global", "credential.helper", "store");
    expect(JSON.parse((await access(["status", "--json"])).stdout).git).toBe(false);
    expect((await access(SETUP)).code).toBe(1);
    expect((await access([...SETUP, "--clear-logins"])).code).toBe(0);
    expect(includeLines()).toBe(1);
    expect(JSON.parse((await access(["status", "--json"])).stdout).git).toBe(true);
  });

  it("restores git and keeps the logins when a helper stays effective", async () => {
    writeFileSync(hosts, ghLogin(["bob"]));
    writeFileSync(gitconfig, `[credential "https://github.com"]\n\thelper = !echo ${CANARY}\n`);
    const read = () => [gitconfig, hosts].map((path) => readFileSync(path, "utf8"));
    const before = read();
    const result = await access([...SETUP, "--clear-logins"], {
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "credential.helper",
      GIT_CONFIG_VALUE_0: `!echo ${CANARY}`,
    });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("credential.helper in command line:");
    expect(read()).toEqual(before);
    expect(existsSync(include)).toBe(false);
  });

  it("calls no git helper when gh logs out", async () => {
    const marker = join(root, "helper-called");
    const helper = `[credential]\n\thelper = "!f() { touch ${marker}; }; f"\n`;
    writeFileSync(gitconfig, helper);
    writeFileSync(hosts, ghLogin(["bob"]));
    expect((await access([...SETUP, "--clear-logins"])).code).toBe(0);
    expect((await access(["setup", "--account", "demo"])).code).toBe(0);
    expect(existsSync(marker)).toBe(false);
    appendFileSync(gitconfig, helper);
    expect((await access(["setup", "--remove"])).code).toBe(0);
    expect(existsSync(marker)).toBe(false);
  });

  it("removes its settings, and a second removal exits 0", async () => {
    writeFileSync(gitconfig, "[user]\n\tname = Demo\n");
    await access(SETUP);
    expect(await access(["setup", "--remove"])).toMatchObject({ code: 0, stderr: "" });
    expect(existsSync(include)).toBe(false);
    expect(readFileSync(gitconfig, "utf8")).toBe("[user]\n\tname = Demo\n");
    expect(readFileSync(hosts, "utf8")).not.toContain("github.com");
    expect(readFileSync(ghConfig, "utf8")).not.toContain(socketPath);
    const before = snapshot();
    const second = await access(["setup", "--remove"]);
    expect(second.code).toBe(0);
    expect(second.stdout).toContain("nothing to remove");
    expect(snapshot()).toEqual(before);
  });

  it("keeps a login and a socket of the person on removal", async () => {
    writeFileSync(hosts, ghLogin(["bob"]));
    writeFileSync(ghConfig, 'version: "1"\nhttp_unix_socket: /run/other.sock\n');
    const before = snapshot();
    expect((await access(["setup", "--remove"])).code).toBe(0);
    expect(snapshot()).toEqual(before);
  });

  describe("agro access status", () => {
    const status = async () => {
      const { code, stdout, stderr } = await access(["status", "--json"]);
      expect(stderr).toBe("");
      expect(stdout.trimEnd().split("\n")).toHaveLength(1);
      return { code, ...JSON.parse(stdout) };
    };

    it("exits 0 only with a live connector and both settings", async () => {
      const none = { code: 1, helper: false, connector: false, git: false, gh: false, account: null };
      expect(await status()).toEqual(none);
      await access(SETUP);
      const ready = { code: 0, helper: true, connector: true, git: true, gh: true, account: "acme" };
      expect(await status()).toEqual({ ...ready, code: 1, helper: false, connector: false });
      await serveStatus(true);
      expect(await status()).toEqual(ready);

      const config = readFileSync(ghConfig, "utf8");
      writeFileSync(ghConfig, config.replace(socketPath, "/run/other.sock"));
      expect(await status()).toEqual({ ...ready, code: 1, gh: false });
      writeFileSync(ghConfig, config);
      const placeholder = readFileSync(hosts, "utf8");
      writeFileSync(hosts, placeholder.replace(PLACEHOLDER, CANARY));
      expect(await status()).toEqual({ ...ready, code: 1, gh: false });
      writeFileSync(hosts, placeholder);

      const settings = readFileSync(include, "utf8");
      for (const line of settings.split("\n").filter((text) => /^\t(?!helper)/.test(text))) {
        writeFileSync(include, settings.replace(`${line}\n`, ""));
        expect(await status(), line).toEqual({ ...ready, code: 1, git: false });
      }
    });

    it("needs a live connector and names the next command", async () => {
      await serveStatus(false);
      const fresh = await access(["status"]);
      expect(fresh.code).toBe(1);
      expect(fresh.stdout).toMatch(/^helper +running$/m);
      expect(fresh.stdout).toMatch(/^connector .*connect this computer in Console/m);
      expect(fresh.stdout).toMatch(/^git .*agro access setup --account <account>/m);
      expect(fresh.stdout).toMatch(/^gh .*agro access setup --account <account>/m);
      await access(SETUP);
      expect(await status()).toEqual({ code: 1, helper: true, connector: false, git: true, gh: true, account: "acme" });
    });
  });

  it("sends no credential when git push gets a redirect without the proxy of AGRO", async () => {
    const marker = join(root, "helper-called");
    git("config", "--global", "credential.helper", `!f() { touch ${marker}; echo username=bob; echo password=${CANARY}; }; f`);
    expect((await access([...SETUP, "--clear-logins"])).code).toBe(0);
    writeFileSync(include, readFileSync(include, "utf8").replace(/^\tproxy = .*\n/m, ""));

    const proxy = await startRedirectProxy();
    const work = join(root, "work");
    git("init", "-q", "-b", "work", work);
    git("-C", work, "-c", "user.name=Demo", "-c", "user.email=demo@example.com", "commit", "-q", "--allow-empty", "-m", "demo");
    const pushEnv = { ...env, ...proxy.env };
    const push = await launch("git", ["push", "https://github.com/acme/demo.git", "work"], pushEnv, work);
    expect(push.code).not.toBe(0);
    expect(proxy.requests).toEqual([
      { line: "GET http://github.com/acme/demo.git/info/refs?service=git-receive-pack", authorization: undefined },
    ]);
    expect(existsSync(marker)).toBe(false);
  });

  it.each(GH_BINARIES)("sends each request of %s to the socket with only the placeholder", async (binary) => {
    rmSync(join(bin, "gh"));
    symlinkSync(binary, join(bin, "gh"));
    writeFileSync(ghConfig, "git_protocol: https\n");

    const requests: Array<{ target: string; authorization: string | undefined }> = [];
    const pullRequests = { totalCount: 0, nodes: [], pageInfo: { hasNextPage: false, endCursor: "" } };
    const server = createHttpServer((request, response) => {
      const { method, url, headers } = request;
      requests.push({ target: `${method} ${headers.host}${url}`, authorization: headers.authorization });
      request.resume();
      const body = url === "/graphql" ? { data: { repository: { pullRequests } } } : { login: "acme" };
      response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
    });
    await listenOn(server, socketPath);

    expect((await access(SETUP)).code).toBe(0);
    expect(requests).toEqual([]);

    const gh = (...args: string[]) => launch(binary, args, env);
    expect(await gh("api", "user")).toMatchObject({ code: 0 });
    expect(requests.map(({ target }) => target)).toEqual(["GET api.github.com/user"]);
    expect(await gh("pr", "list", "-R", "acme/demo")).toMatchObject({ code: 0 });
    const beforeStatus = requests.length;
    expect(await gh("auth", "status")).toMatchObject({ code: 0 });
    expect(beforeStatus).toBeGreaterThan(1);
    expect(requests.length).toBeGreaterThan(beforeStatus);
    expect(new Set(requests.map(({ authorization }) => authorization))).toEqual(new Set([`token ${PLACEHOLDER}`]));
    expect((await access(SETUP)).stdout).toContain("already");
  });
});
