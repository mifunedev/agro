import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { accessSocketPath, AccessHelperError, GIT_PORT, readHelperStatus } from "./access-channel.js";
import { resolveUserStateHome } from "./layout.js";

const PLACEHOLDER = "agro-broker-placeholder";
const GIT_PROXY = `http://127.0.0.1:${GIT_PORT}`;
const TOKEN_VARIABLES = ["GH_TOKEN", "GITHUB_TOKEN"] as const;
const PROXY_EXCEPTION_VARIABLES = ["no_proxy", "NO_PROXY"] as const;
const REPOSITORY_VARIABLES = ["GIT_DIR", "GIT_WORK_TREE", "GIT_CONFIG"] as const;
const GITHUB_HOSTS = ["github.com", "gist.github.com"];
const NEW_SECTION = "agroaccess";

const ACCOUNT = /^(?=.{1,39}$)[a-z\d]+(?:-[a-z\d]+)*$/i;
const INCLUDED_ACCOUNT = /^\[url "http:\/\/github\.com\/([^/"]+)\/"\]$/m;
const HELPER_KEY = /^credential\.(?:(.*)\.)?helper$/s;
const CREDENTIAL_URL = /^(?:([^:/@]*):\/\/)?(?:([^@/]*)@)?([^/:]*)(?::(\d*))?(\/.*)?$/s;
const GITHUB_HEADER = /^["']?github\.com["']?\s*:\s*$/i;
const GITHUB_KEY = /(?:^|[\s{,])["']?github\.com["']?\s*:/i;
const GH_IDENTITY = /oauth_token|^users?\s*:/;
const GH_VERSION_KEY = /^["']?version["']?\s*:/m;
const SAFE_PROBLEM = /invalid config file .*|bad config line \d+ in file .*|could not lock config file .*/;

export const REVOKE_ADVICE =
  "Revoke the old token at GitHub: https://github.com/settings/tokens, " +
  "or https://github.com/settings/applications for a browser login";

type Env = NodeJS.ProcessEnv;
type Scheme = "http" | "https";

export class AccessSetupError extends Error {}

export interface AccessStatus {
  helper: boolean;
  connector: boolean;
  git: boolean;
  gh: boolean;
  account: string | null;
}

export interface SetupResult {
  changed: boolean;
  clearedLogin: boolean;
  disabledHelpers: string[];
}

interface Paths {
  socket: string;
  include: string;
  ghConfig: string;
  ghHosts: string;
}

interface GitEntry {
  scope: string;
  origin: string;
  key: string;
  value: string | undefined;
}

type GhEntry =
  | { kind: "none" }
  | { kind: "placeholder"; account: string }
  | { kind: "login"; accounts: string[] };

export function isGithubAccount(account: string): boolean {
  return ACCOUNT.test(account);
}

function coversGithub(exceptions = ""): boolean {
  return exceptions.toLowerCase().split(/[\s,]+/).some((exception) => {
    const name = exception.replace(/:\d*$/, "").replace(/^\.|\.$/g, "");
    return name === "*" || (name !== "" && ".github.com".endsWith(`.${name}`));
  });
}

export function proxyExceptions(env: Env): string[] {
  return PROXY_EXCEPTION_VARIABLES.filter((name) => coversGithub(env[name]));
}

function accessPaths(env: Env): Paths {
  const home = env.HOME || homedir();
  const ghFolder = resolve(env.GH_CONFIG_DIR || join(env.XDG_CONFIG_HOME || join(home, ".config"), "gh"));
  return {
    socket: accessSocketPath(env, home),
    include: join(resolveUserStateHome(env, home), "access.gitconfig"),
    ghConfig: join(ghFolder, "config.yml"),
    ghHosts: join(ghFolder, "hosts.yml"),
  };
}

function readText(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === "ENOENT") return undefined;
    throw new AccessSetupError(`cannot read ${path}: ${code}`);
  }
}

function writeWhole(path: string, content: string): void {
  const temporary = `${path}.tmp.${process.pid}`;
  try {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(temporary, content, { mode: 0o600 });
    renameSync(temporary, path);
  } catch (error) {
    rmSync(temporary, { force: true });
    throw new AccessSetupError(`cannot write ${path}: ${(error as NodeJS.ErrnoException).code}`);
  }
}

function tryRun(tool: "git" | "gh", args: string[], env: Env): { ok: boolean; stdout: string; stderr: string } {
  const childEnv: Env = { ...env, LC_ALL: "C" };
  for (const name of [...TOKEN_VARIABLES, ...REPOSITORY_VARIABLES]) delete childEnv[name];
  const { error, status, stdout, stderr } = spawnSync(tool, args, {
    cwd: "/",
    env: childEnv,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (error !== undefined) {
    const { code } = error as NodeJS.ErrnoException;
    throw new AccessSetupError(code === "ENOENT" ? `${tool} is not installed` : `cannot run ${tool}: ${code}`);
  }
  return { ok: status === 0, stdout, stderr };
}

function run(tool: "git" | "gh", args: string[], env: Env): string {
  const { ok, stdout, stderr } = tryRun(tool, args, env);
  if (ok) return stdout;
  const problem = SAFE_PROBLEM.exec(stderr)?.[0];
  throw new AccessSetupError(`\`${tool} ${args[0]}\` failed${problem === undefined ? "" : `: ${problem}`}`);
}

function includeContent(account: string): string {
  return `[url "http://github.com/${account}/"]
	insteadOf = https://github.com/${account}/
	insteadOf = git@github.com:${account}/
	insteadOf = ssh://git@github.com/${account}/
[http "http://github.com/"]
	proxy = ${GIT_PROXY}
	followRedirects = false
[credential "http://github.com"]
	helper =
[credential "https://github.com"]
	helper =
`;
}

function gitEntries(env: Env): GitEntry[] {
  const fields = run("git", ["config", "--list", "--includes", "--show-scope", "--show-origin", "-z"], env).split("\0");
  const entries: GitEntry[] = [];
  for (let index = 0; index + 2 < fields.length; index += 3) {
    const [scope, origin, setting] = fields.slice(index, index + 3);
    const end = setting.indexOf("\n");
    entries.push({
      scope,
      origin: origin.replace(/^file:/, ""),
      key: end === -1 ? setting : setting.slice(0, end),
      value: end === -1 ? undefined : setting.slice(end + 1),
    });
  }
  return entries;
}

function hostMatches(pattern: string, host: string): boolean {
  const wanted = host.split(".");
  const labels = pattern.toLowerCase().split(".");
  return labels.length === wanted.length && labels.every((label, index) => label === "*" || label === wanted[index]);
}

function credentialMatch(url: string | undefined, scheme: Scheme): "none" | "part" | "whole" {
  if (url === undefined) return "whole";
  const [, protocol, user, host = "", port, path] = CREDENTIAL_URL.exec(url) ?? [];
  if (protocol && protocol.toLowerCase() !== scheme) return "none";
  if (port && port !== (scheme === "http" ? "80" : "443")) return "none";
  if (host !== "" && !hostMatches(host, "github.com")) return "none";
  return user !== undefined || (path !== undefined && path !== "/") ? "part" : "whole";
}

function effectiveHelpers(entries: GitEntry[]): GitEntry[] {
  const effective = new Set<GitEntry>();
  for (const scheme of ["http", "https"] as const) {
    let helpers: GitEntry[] = [];
    for (const entry of entries) {
      const key = HELPER_KEY.exec(entry.key);
      const match = key === null ? "none" : credentialMatch(key[1], scheme);
      if (match === "none") continue;
      if (entry.value !== "") helpers.push(entry);
      else if (match === "whole") helpers = [];
    }
    for (const helper of helpers) effective.add(helper);
  }
  return [...effective];
}

function isRemovableHelper({ scope, key, value }: GitEntry): boolean {
  const url = HELPER_KEY.exec(key)?.[1];
  const host = url === undefined ? undefined : CREDENTIAL_URL.exec(url)?.[3];
  return scope === "global" && value !== "" && host !== undefined && GITHUB_HOSTS.includes(host.toLowerCase());
}

function describeEntry({ key, origin }: GitEntry): string {
  return `${key.replace(/[^/]*@/, "")} in ${origin}`;
}

function describeEntries(entries: GitEntry[]): string[] {
  return [...new Set(entries.map(describeEntry))];
}

function isGitSet(env: Env, { include }: Paths, account: string, entries = gitEntries(env)): boolean {
  const probe = `http://github.com/${account}/repository`;
  const answers = (args: string[], expected: string): boolean => {
    const { ok, stdout } = tryRun("git", args, env);
    return ok && stdout.trimEnd() === expected;
  };
  return (
    proxyExceptions(env).length === 0 &&
    entries.some(({ key, value }) => key === "include.path" && value === include) &&
    effectiveHelpers(entries).length === 0 &&
    answers(["config", "--get-urlmatch", "http.proxy", probe], GIT_PROXY) &&
    answers(["config", "--get-urlmatch", "http.followRedirects", probe], "false") &&
    ["https://github.com/", "git@github.com:", "ssh://git@github.com/"].every((base) =>
      answers(["ls-remote", "--get-url", `${base}${account}/repository`], probe),
    )
  );
}

function removeIncludeLines(env: Env, { include }: Paths): boolean {
  const lines = gitEntries(env).filter(
    ({ scope, key, value }) => scope === "global" && key === "include.path" && value === include,
  );
  for (const file of new Set(lines.map(({ origin }) => origin))) {
    run("git", ["config", "--file", file, "--fixed-value", "--unset-all", "include.path", include], env);
  }
  return lines.length > 0;
}

function appendIncludeLine(env: Env, { include }: Paths): void {
  run("git", ["config", "--global", `${NEW_SECTION}.path`, include], env);
  run("git", ["config", "--global", "--rename-section", NEW_SECTION, "include"], env);
}

function setUpGit(env: Env, paths: Paths, account: string): boolean {
  const content = includeContent(account);
  const previous = readText(paths.include);
  if (previous !== content) writeWhole(paths.include, content);
  if (isGitSet(env, paths, account)) return previous !== content;

  let hadLine = false;
  try {
    hadLine = removeIncludeLines(env, paths);
    appendIncludeLine(env, paths);
    const entries = gitEntries(env);
    if (isGitSet(env, paths, account, entries)) return true;
    const helpers = describeEntries(effectiveHelpers(entries));
    const cause = helpers.length > 0 ? helpers.join(", ") : "a rule for github.com in the git configuration";
    throw new AccessSetupError(`another git setting overrides the settings of AGRO: ${cause}`);
  } catch (error) {
    if (previous === undefined) rmSync(paths.include, { force: true });
    else writeWhole(paths.include, previous);
    removeIncludeLines(env, paths);
    if (hadLine) appendIncludeLine(env, paths);
    throw error;
  }
}

function readGhEntry({ ghHosts }: Paths): GhEntry {
  const lines = (readText(ghHosts) ?? "").split("\n").filter((line) => !/^\s*(?:#|$)/.test(line));
  const start = lines.findIndex((line) => GITHUB_HEADER.test(line));
  if (start === -1) return GITHUB_KEY.test(lines.join("\n")) ? { kind: "login", accounts: [] } : { kind: "none" };

  const length = lines.slice(start + 1).findIndex((line) => /^\S/.test(line));
  const rows = lines.slice(start + 1, length === -1 ? undefined : start + 1 + length).map((line) => ({
    indent: line.search(/\S/),
    text: line.trim().replace(/["']/g, ""),
  }));
  const active = rows.find(({ indent, text }) => indent === rows[0].indent && text.startsWith("user: "))?.text.slice(6);
  const users = rows.findIndex(({ text }) => text === "users:");
  const below = users === -1 ? [] : rows.slice(users + 1);
  const end = below.findIndex(({ indent }) => indent <= rows[users].indent);
  const names = below
    .slice(0, end === -1 ? undefined : end)
    .filter(({ indent }) => indent === below[0].indent)
    .map(({ text }) => text.replace(/:.*$/, ""));
  const inactive = names.filter((name) => name !== active);
  if (active !== undefined && inactive.length === 0) {
    const own = [`oauth_token: ${PLACEHOLDER}`, `user: ${active}`, "users:"];
    const identity = rows.map(({ text }) => text).filter((text) => GH_IDENTITY.test(text));
    if (identity.includes(own[0]) && identity.every((text) => own.includes(text))) {
      return { kind: "placeholder", account: active };
    }
  }
  return { kind: "login", accounts: active === undefined ? inactive : [...inactive, active] };
}

function missingGhVersion(config: string): string {
  if (GH_VERSION_KEY.test(config)) return "";
  return `${config === "" || config.endsWith("\n") ? "" : "\n"}version: "1"\n`;
}

function readGhSetting(env: Env, { ghConfig, ghHosts }: Paths, name: string): string {
  const config = readText(ghConfig) ?? "";
  let folder: string | undefined;
  try {
    folder = mkdtempSync(join(tmpdir(), "agro-gh-"));
    writeFileSync(join(folder, "config.yml"), config + missingGhVersion(config), { mode: 0o600 });
    symlinkSync(ghHosts, join(folder, "hosts.yml"));
    return run("gh", ["config", "get", name], { ...env, GH_CONFIG_DIR: folder }).trimEnd();
  } catch (error) {
    if (!(error instanceof AccessSetupError)) {
      throw new AccessSetupError(`cannot check the settings of gh: ${(error as NodeJS.ErrnoException).code}`);
    }
    throw new AccessSetupError(folder ? error.message.replaceAll(folder, dirname(ghConfig)) : error.message);
  } finally {
    if (folder !== undefined) rmSync(folder, { recursive: true, force: true });
  }
}

function preventGhMigration({ ghConfig }: Paths): boolean {
  const version = missingGhVersion(readText(ghConfig) ?? "");
  if (version === "") return false;
  try {
    mkdirSync(dirname(ghConfig), { recursive: true });
    appendFileSync(ghConfig, version, { mode: 0o600 });
  } catch (error) {
    throw new AccessSetupError(`cannot write ${ghConfig}: ${(error as NodeJS.ErrnoException).code}`);
  }
  return true;
}

function isGhSocketSet(env: Env, paths: Paths): boolean {
  if (!readText(paths.ghConfig)?.includes(paths.socket)) return false;
  return readGhSetting(env, paths, "http_unix_socket") === paths.socket;
}

function checkGh(env: Env, paths: Paths): void {
  readGhSetting(env, paths, "git_protocol");
}

function writeGhEntry(env: Env, account: string): void {
  run("gh", ["config", "set", "-h", "github.com", "oauth_token", PLACEHOLDER], env);
  run("gh", ["config", "set", "-h", "github.com", "user", account], env);
}

function logOutLocally(env: Env, account: string): void {
  const args = ["auth", "logout", "--hostname=github.com", `--user=${account}`];
  const { stderr } = tryRun("gh", [...args, "--no-revoke"], env);
  if (stderr.includes("unknown flag: --no-revoke")) tryRun("gh", args, env);
}

function clearGhLogin(env: Env, paths: Paths, account: string): void {
  const advice = readGhEntry(paths).kind === "login" ? `. ${REVOKE_ADVICE}` : "";
  const logOutAll = (): void => {
    const entry = readGhEntry(paths);
    const accounts = entry.kind === "login" ? entry.accounts : entry.kind === "placeholder" ? [entry.account] : [];
    for (const name of accounts) logOutLocally(env, name);
  };
  logOutAll();
  if (readGhEntry(paths).kind !== "none") {
    writeGhEntry(env, account);
    logOutAll();
  }
  if (readGhEntry(paths).kind !== "none") {
    throw new AccessSetupError(`gh did not remove the github.com entry in ${paths.ghHosts}; remove it by hand${advice}`);
  }
}

function clearGitHelpers(env: Env, entries: GitEntry[]): void {
  const settings = new Map(entries.map((entry) => [`${entry.origin}\0${entry.key}`, entry]));
  for (const { origin, key } of settings.values()) run("git", ["config", "--file", origin, "--unset-all", key], env);
}

function setUpGh(env: Env, paths: Paths, account: string): boolean {
  const entry = readGhEntry(paths);
  const sameAccount = entry.kind === "placeholder" && entry.account === account;
  const sameSocket = isGhSocketSet(env, paths);
  if (!sameSocket) run("gh", ["config", "set", "http_unix_socket", paths.socket], env);
  if (!sameAccount) {
    if (entry.kind === "placeholder") clearGhLogin(env, paths, entry.account);
    writeGhEntry(env, account);
    if (readGhEntry(paths).kind !== "placeholder") {
      throw new AccessSetupError(`gh did not store the placeholder in ${paths.ghHosts}`);
    }
  }
  return !sameSocket || !sameAccount;
}

export function setUpAccess(env: Env, account: string, clearLogins: boolean): SetupResult {
  const exceptions = proxyExceptions(env);
  if (exceptions.length > 0) {
    throw new AccessSetupError(
      `${exceptions.join(" and ")} covers github.com, so git does not use the proxy of AGRO. ` +
        "Remove the entry from the variable, then run the command again",
    );
  }
  const paths = accessPaths(env);
  const entries = gitEntries(env);
  const helpers = effectiveHelpers(entries);
  const ghEntry = readGhEntry(paths);
  const variables = TOKEN_VARIABLES.filter((name) => env[name]);

  if (clearLogins && variables.length > 0) {
    throw new AccessSetupError(
      `${variables.join(" and ")} has a value, and --clear-logins cannot remove a variable. ` +
        "Remove the variable from your shell and its startup files, then run the command again",
    );
  }
  const logins = [
    ...(ghEntry.kind === "login" ? [`gh: ${paths.ghHosts}`] : []),
    ...describeEntries(helpers).map((place) => `git: ${place}`),
    ...variables.map((name) => `environment: ${name}`),
  ];
  if (!clearLogins && logins.length > 0) {
    throw new AccessSetupError(
      `a GitHub login exists on this node:\n${logins.map((login) => `  ${login}\n`).join("")}` +
        "Nothing changed. To remove the logins, run the command again with --clear-logins",
    );
  }
  checkGh(env, paths);

  const gitChanged = setUpGit(env, paths, account);
  const versionAdded = preventGhMigration(paths);
  const removable = clearLogins ? entries.filter(isRemovableHelper) : [];
  clearGitHelpers(env, removable);
  if (ghEntry.kind === "login") clearGhLogin(env, paths, account);
  const ghChanged = setUpGh(env, paths, account);
  const clearedLogin = removable.length > 0 || ghEntry.kind === "login";
  return {
    changed: gitChanged || versionAdded || ghChanged || clearedLogin,
    clearedLogin,
    disabledHelpers: describeEntries(helpers.filter((helper) => !removable.includes(helper))),
  };
}

export function removeAccess(env: Env): boolean {
  const paths = accessPaths(env);
  const ghEntry = readGhEntry(paths);
  const socketSet = isGhSocketSet(env, paths);
  if (ghEntry.kind === "placeholder") checkGh(env, paths);

  const hadLine = removeIncludeLines(env, paths);
  const hadFile = readText(paths.include) !== undefined;
  rmSync(paths.include, { force: true });
  if (socketSet || ghEntry.kind === "placeholder") preventGhMigration(paths);
  if (socketSet) run("gh", ["config", "set", "http_unix_socket", ""], env);
  if (ghEntry.kind === "placeholder") clearGhLogin(env, paths, ghEntry.account);
  return hadLine || hadFile || socketSet || ghEntry.kind === "placeholder";
}

function holds(check: () => boolean): boolean {
  try {
    return check();
  } catch (error) {
    if (error instanceof AccessSetupError) return false;
    throw error;
  }
}

async function helperStatus(socket: string): Promise<Pick<AccessStatus, "helper" | "connector">> {
  try {
    const status = await readHelperStatus(socket);
    return status === "absent" ? { helper: false, connector: false } : { helper: true, connector: status.connected };
  } catch (error) {
    if (error instanceof AccessHelperError) return { helper: false, connector: false };
    throw error;
  }
}

export async function readAccessStatus(env: Env): Promise<AccessStatus> {
  const paths = accessPaths(env);
  let account: string | null = null;
  const git = holds(() => {
    account = INCLUDED_ACCOUNT.exec(readText(paths.include) ?? "")?.[1] ?? null;
    return account !== null && isGitSet(env, paths, account);
  });
  const gh = holds(() => readGhEntry(paths).kind === "placeholder" && isGhSocketSet(env, paths));
  return { ...(await helperStatus(paths.socket)), git, gh, account };
}
