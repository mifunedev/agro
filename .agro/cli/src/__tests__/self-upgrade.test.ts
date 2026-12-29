import { afterEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  DEFAULT_ARTIFACT_URL,
  defaultDeps,
  INSTALL_MAPS_SINCE,
  PROBE_TIMEOUT_MS,
  ROLLBACK_FLOOR,
  runSelfUpgrade,
  type RunResult,
  type SelfUpgradeDeps,
} from "../commands/self-upgrade.js";
import { SAFETY_NET_VERSION } from "../lib/install-set.js";

vi.mock("../cli.js", async (importOriginal) => {
  const original = process.exit;
  process.exit = (() => {}) as never;
  const mod = await importOriginal<typeof import("../cli.js")>();
  await new Promise((r) => setTimeout(r, 0));
  process.exit = original;
  return mod;
});

const { parseSelfUpgradeArgs, printSelfUpgradeHelp } = await import("../cli.js");

const cleanups: string[] = [];

afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop() as string, { recursive: true, force: true });
});

function mkTmp(): string {
  const dir = mkdtempSync(join(tmpdir(), "agro-self-upgrade-"));
  cleanups.push(dir);
  return realpathSync(dir);
}

function writeExecutable(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  chmodSync(path, 0o755);
}

const OLD = "#!/usr/bin/env node\nconsole.log('1.0.0');\n";
const NEW = "#!/usr/bin/env node\nconsole.log('1.1.0');\n";

interface World {
  deps: SelfUpgradeDeps;
  out: () => string;
  err: () => string;
  npmCalls: string[][];
  npmCwds: (string | undefined)[];
  fetched: string[];
  io: { stdout: (s: string) => void; stderr: (s: string) => void };
}

interface WorldOptions {
  artifact?: string;
  npmResult?: RunResult;
  env?: NodeJS.ProcessEnv;
  globalPrefix?: string;
  currentVersion?: string;
  fetch?: SelfUpgradeDeps["fetch"];
  runNode?: SelfUpgradeDeps["runNode"];
}

function world(o: WorldOptions = {}): World {
  let stdout = "";
  let stderr = "";
  const npmCalls: string[][] = [];
  const npmCwds: (string | undefined)[] = [];
  const fetched: string[] = [];
  const base = defaultDeps(o.currentVersion ?? "1.0.0");
  const home = mkTmp();
  return {
    deps: {
      ...base,
      home,
      contractFile: join(home, "no-contract"),
      env: o.env ?? {},
      fetch: async (url) => {
        fetched.push(url);
        return o.fetch ? o.fetch(url) : Buffer.from(o.artifact ?? NEW);
      },
      npm: (args, cwd) => {
        npmCalls.push(args);
        npmCwds.push(cwd);
        if (args[0] === "prefix") return { status: 0, stdout: `${o.globalPrefix ?? "/nonexistent-global"}\n`, stderr: "" };
        return o.npmResult ?? { status: 0, stdout: "", stderr: "" };
      },
      runNode: o.runNode ?? base.runNode,
    },
    io: { stdout: (s) => (stdout += s), stderr: (s) => (stderr += s) },
    out: () => stdout,
    err: () => stderr,
    npmCalls,
    npmCwds,
    fetched,
  };
}

function npmTarget(): { prefix: string; target: string } {
  const prefix = mkTmp();
  const target = join(prefix, "lib", "node_modules", "@mifune", "agro", "dist", "agro.js");
  writeExecutable(target, OLD);
  return { prefix, target };
}

function standaloneTarget(content: string = OLD): { dir: string; target: string } {
  const dir = mkTmp();
  const target = join(dir, "bin", "agro");
  writeExecutable(target, content);
  return { dir: dirname(target), target };
}

const INSTALL = ["i", "-g", "@mifune/agro@latest"];

describe("self-upgrade — npm", () => {
  it("runs npm i -g @latest when the owning prefix is the global npm prefix", async () => {
    const { prefix, target } = npmTarget();
    const w = world({ globalPrefix: prefix });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(0);
    expect(w.npmCalls).toEqual([["prefix", "-g"], INSTALL]);
    expect(w.npmCwds).toEqual([w.deps.home, w.deps.home]);
    expect(w.out()).toBe("agro update: already at 1.0.0\n");
  });

  it("prints the version the upgraded target reports", async () => {
    const { prefix, target } = npmTarget();
    const w = world({ globalPrefix: prefix, currentVersion: "0.9.0" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(0);
    expect(w.out()).toBe("agro update: upgraded to 1.0.0\n");
  });

  it("compares the global prefix by realpath", async () => {
    const { prefix, target } = npmTarget();
    const link = join(mkTmp(), "global");
    symlinkSync(prefix, link);
    const w = world({ globalPrefix: link });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(0);
    expect(w.npmCalls).toEqual([["prefix", "-g"], INSTALL]);
  });

  it("uses the path before /node_modules/ when there is no lib directory", async () => {
    const prefix = mkTmp();
    const target = join(prefix, "node_modules", "@mifune", "agro", "dist", "agro.js");
    writeExecutable(target, OLD);
    const w = world({ globalPrefix: prefix });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(0);
    expect(w.npmCalls).toEqual([["prefix", "-g"], INSTALL]);
  });

  it("refuses a prefix that is not the global npm prefix and names both", async () => {
    const { prefix, target } = npmTarget();
    const globalPrefix = mkTmp();
    const w = world({ globalPrefix });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(1);
    expect(w.err()).toBe(`agro update: cannot upgrade ${target}; its prefix ${prefix} is not the global npm prefix ${globalPrefix}\n`);
    expect(w.npmCalls).toEqual([["prefix", "-g"]]);
  });

  it("exits 1, prints npm stderr, and names the prefix owner when npm fails with EACCES", async () => {
    const { prefix, target } = npmTarget();
    const w = world({ globalPrefix: prefix, npmResult: { status: 243, stdout: "", stderr: "npm ERR! EACCES\n" } });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(1);
    expect(w.err()).toContain("npm ERR! EACCES");
    expect(w.err()).toContain(`; re-run as the user who owns ${prefix}`);
  });

  it("dry-run checks the prefix, prints the npm command, and installs nothing", async () => {
    const { prefix, target } = npmTarget();
    const w = world({ globalPrefix: prefix });
    expect(await runSelfUpgrade({ dryRun: true, argv1: target }, w.deps, w.io)).toBe(0);
    expect(w.out()).toBe("agro update: [dry-run] would run npm i -g @mifune/agro@latest\n");
    expect(w.npmCalls).toEqual([["prefix", "-g"]]);
    expect(readFileSync(target, "utf8")).toBe(OLD);
  });

  it("pins the npm install to --version", async () => {
    const { prefix, target } = npmTarget();
    const w = world({ globalPrefix: prefix });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target, version: "1.2.3" }, w.deps, w.io)).toBe(0);
    expect(w.npmCalls).toEqual([["prefix", "-g"], ["i", "-g", "@mifune/agro@1.2.3"]]);
  });

  it("dry-run refuses a prefix that is not the global npm prefix", async () => {
    const { target } = npmTarget();
    const w = world({ globalPrefix: mkTmp() });
    expect(await runSelfUpgrade({ dryRun: true, argv1: target }, w.deps, w.io)).toBe(1);
    expect(w.out()).toBe("");
  });
});

describe("self-upgrade — standalone", () => {
  it("replaces the target with the artifact at mode 0755", async () => {
    const { dir, target } = standaloneTarget();
    chmodSync(target, 0o700);
    const w = world({ env: { AGRO_JS_URL: "https://example.test/agro.js" } });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(0);
    expect(w.fetched).toEqual(["https://example.test/agro.js"]);
    expect(readFileSync(target, "utf8")).toBe(NEW);
    expect(statSync(target).mode & 0o777).toBe(0o755);
    expect(readdirSync(dir)).toEqual(["agro"]);
    expect(w.out()).toContain("1.1.0");
  });

  it("downloads the default release URL when AGRO_JS_URL is unset", async () => {
    const { target } = standaloneTarget();
    const w = world();
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(0);
    expect(w.fetched).toEqual([DEFAULT_ARTIFACT_URL]);
    expect(DEFAULT_ARTIFACT_URL).toBe("https://github.com/mifunedev/agro/releases/latest/download/agro.js");
  });

  it("keeps a pinned absolute Node shebang", async () => {
    const pinned = `#!${process.execPath}`;
    const { target } = standaloneTarget(`${pinned}\nconsole.log('1.0.0');\n`);
    const w = world();
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(0);
    expect(readFileSync(target, "utf8")).toBe(`${pinned}\nconsole.log('1.1.0');\n`);
  });

  it("refuses an artifact without #! and leaves the target and directory unchanged", async () => {
    const { dir, target } = standaloneTarget();
    const w = world({ artifact: "<html>not found</html>\n" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(1);
    expect(readFileSync(target, "utf8")).toBe(OLD);
    expect(readdirSync(dir)).toEqual(["agro"]);
  });

  it("refuses an artifact whose --version fails and leaves the target and directory unchanged", async () => {
    const { dir, target } = standaloneTarget();
    const w = world({ artifact: "#!/usr/bin/env node\nprocess.exit(3);\n" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(1);
    expect(readFileSync(target, "utf8")).toBe(OLD);
    expect(readdirSync(dir)).toEqual(["agro"]);
  });

  function expectRejected(w: World, dir: string, target: string): void {
    expect(readFileSync(target, "utf8")).toBe(OLD);
    expect(readdirSync(dir)).toEqual(["agro"]);
    expect(w.out()).toBe("");
  }

  it("refuses an artifact whose --version is not SemVer", async () => {
    const { dir, target } = standaloneTarget();
    const w = world({ artifact: "#!/usr/bin/env node\nconsole.log('hello');\n" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(1);
    expect(w.err()).toBe(`agro update: invalid artifact from ${DEFAULT_ARTIFACT_URL}: --version printed "hello", not a SemVer version\n`);
    expectRejected(w, dir, target);
  });

  it("refuses an artifact lower than the running version and names both", async () => {
    const { dir, target } = standaloneTarget();
    const w = world({ artifact: "#!/usr/bin/env node\nconsole.log('0.9.0');\n" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(1);
    expect(w.err()).toBe(`agro update: ${DEFAULT_ARTIFACT_URL} offers 0.9.0, lower than the running 1.0.0; refusing to downgrade\n`);
    expectRejected(w, dir, target);
  });

  it("keeps the target when the artifact equals the running version", async () => {
    const { dir, target } = standaloneTarget();
    const w = world({ artifact: "#!/usr/bin/env node\nconsole.log('1.0.0+build.7');\n" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(0);
    expect(w.out()).toBe("agro update: already current (1.0.0+build.7)\n");
    expect(readFileSync(target, "utf8")).toBe(OLD);
    expect(readdirSync(dir)).toEqual(["agro"]);
  });

  it("fails like a non-zero exit when the --version probe times out", async () => {
    const { dir, target } = standaloneTarget();
    const w = world({ runNode: () => ({ status: null, stdout: "", stderr: "spawnSync node ETIMEDOUT" }) });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(1);
    expect(w.err()).toContain("ETIMEDOUT");
    expectRejected(w, dir, target);
    expect(PROBE_TIMEOUT_MS).toBe(30_000);
  });

  it("names the URL when the download fails", async () => {
    const { dir, target } = standaloneTarget();
    const w = world({
      fetch: async () => {
        throw new Error("getaddrinfo ENOTFOUND example.test");
      },
    });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(1);
    expect(w.err()).toBe(`agro update: download failed: ${DEFAULT_ARTIFACT_URL}: getaddrinfo ENOTFOUND example.test\n`);
    expectRejected(w, dir, target);
  });

  it.skipIf(process.getuid?.() === 0)("exits 1 before the download when the target directory is not writable", async () => {
    const { dir, target } = standaloneTarget();
    chmodSync(dir, 0o555);
    try {
      const w = world();
      expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(1);
      expect(w.err()).toBe(`agro update: ${dir} is not writable; re-run as the user who owns ${target}\n`);
      expect(w.fetched).toEqual([]);
      expect(readFileSync(target, "utf8")).toBe(OLD);
    } finally {
      chmodSync(dir, 0o755);
    }
  });

  it("refuses a symbolic link named agro", async () => {
    const { target } = standaloneTarget();
    const link = join(mkTmp(), "agro");
    symlinkSync(target, link);
    const w = world();
    expect(await runSelfUpgrade({ dryRun: false, argv1: link }, w.deps, w.io)).toBe(1);
    expect(w.err()).toBe(`agro update: cannot upgrade ${target}; upgrade it with the mechanism that installed it\n`);
    expect(w.fetched).toEqual([]);
    expect(readFileSync(target, "utf8")).toBe(OLD);
  });

  it("refuses --version, because the release artifact has no pin", async () => {
    const { target } = standaloneTarget();
    const w = world();
    expect(await runSelfUpgrade({ dryRun: false, argv1: target, version: "1.2.3" }, w.deps, w.io)).toBe(1);
    expect(w.err()).toBe(`agro update: cannot pin ${target} to 1.2.3; --version needs an npm or a user-space install\n`);
    expect(w.fetched).toEqual([]);
    expect(readFileSync(target, "utf8")).toBe(OLD);
  });

  it("dry-run prints the download URL and fetches nothing", async () => {
    const { dir, target } = standaloneTarget();
    const w = world();
    expect(await runSelfUpgrade({ dryRun: true, argv1: target }, w.deps, w.io)).toBe(0);
    expect(w.out()).toContain(DEFAULT_ARTIFACT_URL);
    expect(w.fetched).toEqual([]);
    expect(readFileSync(target, "utf8")).toBe(OLD);
    expect(readdirSync(dir)).toEqual(["agro"]);
  });
});

describe("self-upgrade — other targets", () => {
  function expectRefusal(w: World, target: string): void {
    expect(w.err()).toBe(`agro update: cannot upgrade ${target}; upgrade it with the mechanism that installed it\n`);
    expect(w.npmCalls).toEqual([]);
    expect(w.fetched).toEqual([]);
  }

  it("refuses a sandbox image path", async () => {
    const target = join(mkTmp(), "opt", "agro", "dist", "agro.js");
    writeExecutable(target, OLD);
    const w = world();
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(1);
    expectRefusal(w, target);
    expect(readFileSync(target, "utf8")).toBe(OLD);
  });

  it("includes the cause when realpath fails", async () => {
    const missing = join(mkTmp(), "missing", "agro");
    const w = world();
    expect(await runSelfUpgrade({ dryRun: false, argv1: missing }, w.deps, w.io)).toBe(1);
    expect(w.err()).toMatch(new RegExp(`^agro update: cannot upgrade ${missing} \\(ENOENT[^)]*\\); upgrade it with the mechanism that installed it\n$`));
    expect(w.npmCalls).toEqual([]);
    expect(w.fetched).toEqual([]);
  });

  it("refuses a checkout dist/agro.js and writes nothing", async () => {
    const root = mkTmp();
    const target = join(root, ".agro", "cli", "dist", "agro.js");
    writeExecutable(target, OLD);
    mkdirSync(join(root, ".agro", "cli", "src"));
    const w = world();
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(1);
    expectRefusal(w, target);
    expect(readFileSync(target, "utf8")).toBe(OLD);
    expect(readdirSync(dirname(target))).toEqual(["agro.js"]);
  });

  it("refuses an empty argv[1]", async () => {
    const w = world();
    expect(await runSelfUpgrade({ dryRun: false, argv1: undefined }, w.deps, w.io)).toBe(1);
    expectRefusal(w, "(empty argv[1])");
  });
});

describe("self-upgrade — the node contract file is not a staged trigger", () => {
  function onImage(o: WorldOptions = {}): World {
    const w = world(o);
    const contractFile = join(w.deps.home, "etc", "mifunetu-contract");
    mkdirSync(dirname(contractFile), { recursive: true });
    writeFileSync(contractFile, "1\n");
    w.deps.contractFile = contractFile;
    return w;
  }

  function binLink(w: World, target: string): string {
    const link = join(w.deps.home, ".local", "bin", "agro");
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(target, link);
    return link;
  }

  it("refuses a checkout dist/agro.js linked from ~/.local/bin/agro and keeps the link", async () => {
    const w = onImage();
    const target = join(w.deps.home, "checkout", ".agro", "cli", "dist", "agro.js");
    writeExecutable(target, OLD);
    const link = binLink(w, target);
    expect(await runSelfUpgrade({ dryRun: false, argv1: link }, w.deps, w.io)).toBe(1);
    expect(w.err()).toBe(`agro update: cannot upgrade ${target}; upgrade it with the mechanism that installed it\n`);
    expect(w.npmCalls).toEqual([]);
    expect(readlinkSync(link)).toBe(target);
    expect(existsSync(join(w.deps.home, ".agro", "cli"))).toBe(false);
    expect(existsSync(join(w.deps.home, ".agro", "install-set.json"))).toBe(false);
  });

  it("runs npm i -g for an npm-global CLI and keeps ~/.local/bin/agro", async () => {
    const { prefix, target } = npmTarget();
    const w = onImage({ globalPrefix: prefix });
    const link = binLink(w, target);
    expect(await runSelfUpgrade({ dryRun: false, argv1: target }, w.deps, w.io)).toBe(0);
    expect(w.npmCalls).toEqual([["prefix", "-g"], INSTALL]);
    expect(readlinkSync(link)).toBe(target);
    expect(existsSync(join(w.deps.home, ".agro", "cli"))).toBe(false);
    expect(existsSync(join(w.deps.home, ".agro", "install-set.json"))).toBe(false);
  });
});

const PROVENANCE = "https://slsa.dev/provenance/v1";

function integrityOf(version: string): string {
  return `sha512-${Buffer.from(version).toString("base64")}`;
}

interface FakePackage {
  version: string;
  prints?: string;
  contract?: number;
}

function writePackage(prefix: string, p: FakePackage): void {
  const pkg = join(prefix, "node_modules", "@mifune", "agro");
  writeExecutable(join(pkg, "dist", "agro.js"), `#!/usr/bin/env node\nconsole.log(${JSON.stringify(p.prints ?? p.version)});\n`);
  const manifest: Record<string, unknown> = { name: "@mifune/agro", version: p.version };
  if (p.contract !== undefined) manifest.agro = { baselayerContract: p.contract };
  writeFileSync(join(pkg, "package.json"), JSON.stringify(manifest));
  mkdirSync(join(prefix, "node_modules", ".bin"), { recursive: true });
  symlinkSync("../@mifune/agro/dist/agro.js", join(prefix, "node_modules", ".bin", "agro"));
  writeFileSync(
    join(prefix, "package-lock.json"),
    JSON.stringify({ packages: { "node_modules/@mifune/agro": { version: p.version, integrity: integrityOf(p.version) } } }),
  );
}

const GUARD = `cc-safety-net@${SAFETY_NET_VERSION}`;
const GUARD_TARGET = "../../.agro/cli/current/node_modules/.bin/cc-safety-net";

function writeGuard(prefix: string, version: string): void {
  const pkg = join(prefix, "node_modules", "cc-safety-net");
  writeExecutable(join(pkg, "dist", "index.js"), `#!/usr/bin/env node\nconsole.log(${JSON.stringify(version)});\n`);
  writeFileSync(join(pkg, "package.json"), JSON.stringify({ name: "cc-safety-net", version }));
  mkdirSync(join(prefix, "node_modules", ".bin"), { recursive: true });
  symlinkSync("../cc-safety-net/dist/index.js", join(prefix, "node_modules", ".bin", "cc-safety-net"));
}

interface Node {
  root: string;
  home: string;
  imageRoot: string;
  imageAgro: string;
  safetyNet: string;
}

function node(): Node {
  const root = mkTmp();
  const home = join(root, "home", "sandbox");
  mkdirSync(home, { recursive: true });
  const imageRoot = join(root, "opt", "agro");
  const imageAgro = join(imageRoot, "dist", "agro.js");
  writeExecutable(imageAgro, "#!/usr/bin/env node\nconsole.log('0.49.0');\n");
  const safetyNet = join(root, "usr", "local", "lib", "node_modules", "cc-safety-net", "index.js");
  writeExecutable(safetyNet, "module.exports = {};\n");
  return { root, home, imageRoot: `${imageRoot}/`, imageAgro, safetyNet };
}

function install(n: Node, version: string, previous: string | null = null, contract = 1): void {
  for (const v of previous === null ? [version] : [version, previous]) writePackage(join(n.home, ".agro", "cli", v), { version: v, contract });
  symlinkSync(version, join(n.home, ".agro", "cli", "current"));
  mkdirSync(join(n.home, ".local", "bin"), { recursive: true });
  symlinkSync("../../.agro/cli/current/node_modules/.bin/agro", join(n.home, ".local", "bin", "agro"));
  writeFileSync(
    join(n.home, ".agro", "install-set.json"),
    `${JSON.stringify({ version, integrity: integrityOf(version), provenance: PROVENANCE, previous, baselayerContract: contract }, null, 2)}\n`,
  );
}

interface StagedOptions {
  latest?: string;
  contracts?: Record<string, string>;
  installStatus?: number;
  failInstall?: string[];
  prints?: string;
  auditStatus?: number;
  auditOut?: string;
  nodeContract?: string;
  env?: NodeJS.ProcessEnv;
  currentVersion?: string;
  onInstall?: (prefix: string) => void;
  guard?: string | null;
}

interface Staged {
  deps: SelfUpgradeDeps;
  io: World["io"];
  out: () => string;
  err: () => string;
  npmCalls: { args: string[]; cwd?: string }[];
}

function staged(n: Node, o: StagedOptions = {}): Staged {
  let stdout = "";
  let stderr = "";
  const npmCalls: { args: string[]; cwd?: string }[] = [];
  const contractFile = join(n.root, "etc", "mifunetu-contract");
  if (o.nodeContract !== undefined) {
    mkdirSync(dirname(contractFile), { recursive: true });
    writeFileSync(contractFile, o.nodeContract);
  }
  const base = defaultDeps(o.currentVersion ?? "0.49.0");
  const ok = (text: string): RunResult => ({ status: 0, stdout: `${text}\n`, stderr: "" });
  return {
    deps: {
      ...base,
      env: o.env ?? {},
      home: n.home,
      contractFile,
      imageRoot: n.imageRoot,
      fetch: async () => {
        throw new Error("the staged path downloads no release artifact");
      },
      npm: (args, cwd) => {
        npmCalls.push(cwd === undefined ? { args } : { args, cwd });
        if (args[0] === "view") {
          const version = args[1].slice("@mifune/agro@".length);
          if (args[2] === "version") return ok(o.latest ?? "0.50.0");
          if (args[2] === "agro.baselayerContract") return ok(o.contracts?.[version] ?? "1");
          if (args[2] === "dist.attestations.provenance.predicateType") return ok(PROVENANCE);
        }
        if (args[0] === "i") {
          const prefix = args[2];
          const version = args[4].slice("@mifune/agro@".length);
          o.onInstall?.(prefix);
          if ((o.installStatus ?? 0) !== 0 || o.failInstall?.includes(version)) {
            writeFileSync(join(prefix, "partial"), "");
            return { status: o.installStatus ?? 1, stdout: "", stderr: "npm ERR! E404\n" };
          }
          writePackage(prefix, { version, prints: o.prints, contract: Number(o.contracts?.[version] ?? "1") });
          if (args.includes(GUARD) && o.guard !== null) writeGuard(prefix, o.guard ?? SAFETY_NET_VERSION);
          return ok(`added 1 package`);
        }
        if (args[0] === "audit") {
          return {
            status: o.auditStatus ?? 0,
            stdout: o.auditOut ?? "1 package has a verified registry signature\n1 package has a verified attestation\n",
            stderr: "",
          };
        }
        return { status: 1, stdout: "", stderr: `unexpected npm ${args.join(" ")}` };
      },
    },
    io: { stdout: (s) => (stdout += s), stderr: (s) => (stderr += s) },
    out: () => stdout,
    err: () => stderr,
    npmCalls,
  };
}

function snapshot(dir: string, skip: string[] = []): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (path: string): void => {
    if (skip.includes(path)) return;
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) files[path] = `-> ${readlinkSync(path)}`;
    else if (stat.isDirectory()) for (const entry of readdirSync(path)) walk(join(path, entry));
    else files[path] = `${stat.mtimeMs} ${readFileSync(path, "base64")}`;
  };
  walk(dir);
  return files;
}

function liveVersion(n: Node): string {
  return execFileSync(process.execPath, [join(n.home, ".local", "bin", "agro"), "--version"], { encoding: "utf8" }).trim();
}

function installSet(n: Node): Record<string, unknown> {
  return JSON.parse(readFileSync(join(n.home, ".agro", "install-set.json"), "utf8"));
}

const cliDir = (n: Node) => join(n.home, ".agro", "cli");
const current = (n: Node) => readlinkSync(join(cliDir(n), "current"));
const staging = (n: Node, version: string) => join(cliDir(n), `.${version}.staging-${process.pid}`);
const blockRecordWrite = (n: Node) => mkdirSync(join(n.home, ".agro", "install-set.json.tmp"), { recursive: true });

describe("self-upgrade — staged user-space install", () => {
  it("stages, verifies, and swaps in the latest version, as in the mock", async () => {
    const n = node();
    install(n, "0.49.0");
    const s = staged(n, {
      onInstall: (prefix) => {
        expect(prefix).toBe(staging(n, "0.50.0"));
        expect(current(n)).toBe("0.49.0");
        expect(liveVersion(n)).toBe("0.49.0");
      },
    });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(0);
    expect(s.out()).toBe("agro update: staged 0.50.0; verified; upgraded from 0.49.0 to 0.50.0\n");
    expect(s.err()).toBe("");
    expect(s.npmCalls).toEqual([
      { args: ["view", "@mifune/agro@latest", "version"], cwd: n.home },
      { args: ["view", "@mifune/agro@0.50.0", "agro.baselayerContract"], cwd: n.home },
      { args: ["i", "--prefix", staging(n, "0.50.0"), "--save-exact", "@mifune/agro@0.50.0", GUARD], cwd: n.home },
      { args: ["audit", "signatures"], cwd: staging(n, "0.50.0") },
      { args: ["view", "@mifune/agro@0.50.0", "dist.attestations.provenance.predicateType"], cwd: n.home },
    ]);
    expect(current(n)).toBe("0.50.0");
    expect(liveVersion(n)).toBe("0.50.0");
    expect(installSet(n)).toEqual({
      version: "0.50.0",
      integrity: integrityOf("0.50.0"),
      provenance: PROVENANCE,
      previous: "0.49.0",
      baselayerContract: 1,
    });
    expect(readdirSync(cliDir(n)).sort()).toEqual(["0.49.0", "0.50.0", "current"]);
    expect(readdirSync(join(n.home, ".agro")).sort()).toEqual(["cli", "install-set.json"]);
  });

  it("pins the target with --version and reads no latest tag", async () => {
    const n = node();
    install(n, "0.49.0");
    const s = staged(n, { latest: "0.60.0" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, version: "0.50.0" }, s.deps, s.io)).toBe(0);
    expect(s.npmCalls.map((c) => c.args[1])).not.toContain("@mifune/agro@latest");
    expect(s.npmCalls[0].args).toEqual(["view", "@mifune/agro@0.50.0", "agro.baselayerContract"]);
    expect(installSet(n).version).toBe("0.50.0");
  });

  it("reads the contract of the target before it installs, and accepts an equal node contract", async () => {
    const n = node();
    install(n, "0.49.0");
    const s = staged(n, { contracts: { "0.50.0": "2" }, nodeContract: "2\n" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(0);
    const order = s.npmCalls.map((c) => c.args.slice(0, 3).join(" "));
    expect(order.indexOf("view @mifune/agro@0.50.0 agro.baselayerContract")).toBeLessThan(order.findIndex((c) => c.startsWith("i ")));
    expect(installSet(n).baselayerContract).toBe(2);
  });

  it("treats an empty package contract as contract 1", async () => {
    const n = node();
    install(n, "0.49.0");
    const s = staged(n, { contracts: { "0.50.0": "" } });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(0);
    expect(installSet(n).baselayerContract).toBe(1);
  });

  it.each([
    ["SANDBOX_NAME set", { SANDBOX_NAME: "h2" }, "h2"],
    ["SANDBOX_NAME unset", {}, "<name>"],
  ])("refuses a target above the node contract with NEEDS-IMAGE and changes nothing (%s)", async (_, env, name) => {
    const n = node();
    install(n, "0.49.0");
    const before = snapshot(n.root);
    const s = staged(n, { latest: "0.51.0", contracts: { "0.51.0": "2" }, env });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(1);
    expect(s.err()).toContain(`agro node fetch ${name} --provider <provider> --project <owner>/<repo>`);
    expect(s.err()).toContain(`agro node destroy ${name} --provider docker --keep-volume`);
    expect(s.err()).toBe(
      `agro update: NEEDS-IMAGE: agro 0.51.0 needs baselayer contract 2; this node runs 1; nothing changed\n` +
        `next: agro node recreate keeps the image of the node; replace the node to get a new image\n` +
        `next (docker brain, on the host): agro update --version 0.51.0, then copy the flags of the brain (spec, cpus, memory, and desc) from agro node list --json; ` +
        `then agro node destroy ${name} --provider docker --keep-volume, then agro node create --provider docker --name ${name} --profile brain --volume <volume>\n` +
        `next (console brain): ${name} is a console brain and keeps its image; a new image means moving the work off the brain and replacing the brain, with operator approval\n` +
        `next (hand, from its brain): agro update --version 0.51.0, then agro node fetch ${name} --provider <provider> --project <owner>/<repo> for each project; ` +
        `destroy deletes a home volume and keeps a host folder, so push or fetch any other work first; ` +
        `copy the flags of the hand (spec, profile, desc, and app options) from agro node list --json; ` +
        `then agro node destroy ${name} --provider <provider>, then agro node create --provider <provider> --name ${name} --project <owner>/<repo>; a home in a host folder needs --volume <folder> in place of --project <owner>/<repo>\n`,
    );
    const consoleBrain = s.err().split("\n").find((line) => line.startsWith("next (console brain): "));
    expect(consoleBrain).toContain("keeps its image");
    expect(consoleBrain).toContain("operator approval");
    expect(consoleBrain).not.toMatch(/node (destroy|create|fetch)/);
    expect(s.err()).not.toContain(`node recreate ${name}`);
    expect(s.err()).not.toMatch(/agro node create\n/);
    expect(s.out()).toBe("");
    expect(s.npmCalls.some((c) => c.args[0] === "i")).toBe(false);
    expect(snapshot(n.root)).toEqual(before);
  });

  it("names the host folder of the node in the NEEDS-IMAGE routes", async () => {
    const n = node();
    install(n, "0.49.0");
    const env = { SANDBOX_NAME: "h2", SANDBOX_VOLUME: "/srv/h2" };
    const s = staged(n, { latest: "0.51.0", contracts: { "0.51.0": "2" }, env });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(1);
    expect(s.err()).toContain("agro node create --provider docker --name h2 --profile brain --volume /srv/h2\n");
    expect(s.err()).toContain(
      "next (hand, from its brain): agro update --version 0.51.0, then agro node fetch h2 --provider docker --project <owner>/<repo> for each project; " +
        "destroy keeps the hand home in the host folder /srv/h2; " +
        "copy the flags of the hand (spec, profile, desc, and app options) from agro node list --json; " +
        "then agro node destroy h2 --provider docker, then agro node create --provider docker --name h2 --volume /srv/h2, then agro node update h2 --provider docker\n",
    );
  });

  it("reads the node contract from the contract file", async () => {
    const n = node();
    install(n, "0.49.0");
    const s = staged(n, { latest: "0.51.0", contracts: { "0.51.0": "3" }, nodeContract: "2\n" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(1);
    expect(s.err()).toContain("needs baselayer contract 3; this node runs 2; nothing changed");
  });

  it.each([
    ["a malformed node contract", { nodeContract: "two\n" }, "/etc/mifunetu-contract"],
    ["a malformed package contract", { contracts: { "0.50.0": "1.5" } }, "agro.baselayerContract"],
  ])("fails closed on %s", async (_, o, needle) => {
    const n = node();
    install(n, "0.49.0");
    const s = staged(n, o);
    const before = snapshot(n.root, [join(n.root, "etc")]);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(1);
    expect(s.err()).toContain(needle === "/etc/mifunetu-contract" ? join(n.root, "etc", "mifunetu-contract") : needle);
    expect(s.npmCalls.some((c) => c.args[0] === "i")).toBe(false);
    expect(snapshot(n.root, [join(n.root, "etc")])).toEqual(before);
  });

  it.each([
    ["the install fails", { installStatus: 1 }, "agro update: stage of 0.50.0 failed"],
    ["npm audit signatures exits non-zero", { auditStatus: 1 }, "agro update: verify of 0.50.0 failed: npm audit signatures exited 1"],
    ["npm audit signatures reports no verified attestation", { auditOut: "1 package has a verified registry signature\n" }, "agro update: verify of 0.50.0 failed: npm audit signatures reported no verified attestation"],
    ["the staged agro prints another version", { prints: "0.49.9" }, 'agro update: verify of 0.50.0 failed: the staged agro --version printed "0.49.9"'],
  ])("exits 1, deletes the staged directory, and keeps the old version live when %s", async (_, o, message) => {
    const n = node();
    install(n, "0.49.0");
    const before = snapshot(n.root);
    const s = staged(n, o);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(1);
    expect(s.err().startsWith(message)).toBe(true);
    expect(s.out()).toBe("");
    expect(existsSync(join(cliDir(n), "0.50.0"))).toBe(false);
    expect(snapshot(n.root)).toEqual(before);
    expect(liveVersion(n)).toBe("0.49.0");
  });

  it("keeps only the new and the previous version directory", async () => {
    const n = node();
    install(n, "0.49.0", "0.48.0");
    writePackage(join(cliDir(n), "0.47.0"), { version: "0.47.0" });
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(0);
    expect(readdirSync(cliDir(n)).sort()).toEqual(["0.49.0", "0.50.0", "current"]);
    expect(installSet(n).previous).toBe("0.49.0");
  });

  it("prints already at and changes nothing when the target is live", async () => {
    const n = node();
    install(n, "0.50.0");
    const before = snapshot(n.root);
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(0);
    expect(s.out()).toBe("agro update: already at 0.50.0\n");
    expect(snapshot(n.root)).toEqual(before);
  });

  it("dry-run checks the contract, prints the plan, and changes nothing", async () => {
    const n = node();
    install(n, "0.49.0");
    const before = snapshot(n.root);
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun: true, argv1: n.imageAgro }, s.deps, s.io)).toBe(0);
    expect(s.out()).toBe(`agro update: [dry-run] would stage 0.50.0 in ${join(cliDir(n), "0.50.0")}, verify it, and upgrade from 0.49.0\n`);
    expect(s.npmCalls.some((c) => c.args[0] === "i")).toBe(false);
    expect(snapshot(n.root)).toEqual(before);
  });

  it("uses the staged path for any argv[1] when install-set.json exists", async () => {
    const n = node();
    install(n, "0.49.0");
    const checkout = join(n.root, "work", ".agro", "cli", "dist", "agro.js");
    writeExecutable(checkout, OLD);
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: checkout }, s.deps, s.io)).toBe(0);
    expect(current(n)).toBe("0.50.0");
  });

  it("uses the staged path for a CLI under the image root when the contract file exists", async () => {
    const n = node();
    const s = staged(n, { nodeContract: "1\n" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(0);
    expect(installSet(n)).toMatchObject({ version: "0.50.0", previous: "0.49.0" });
  });

  it("fails closed on an unreadable install-set.json", async () => {
    const n = node();
    install(n, "0.49.0");
    writeFileSync(join(n.home, ".agro", "install-set.json"), "{");
    const before = snapshot(n.root);
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(1);
    expect(s.err()).toBe("agro update: install-set.json is not JSON\n");
    expect(s.npmCalls).toEqual([]);
    expect(snapshot(n.root)).toEqual(before);
  });

  it("installs the user-space CLI on a brain that runs the image install, and stages the running version as previous", async () => {
    const n = node();
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(0);
    expect(s.out()).toBe("agro update: staged 0.50.0; verified; upgraded from 0.49.0 to 0.50.0\n");
    expect(s.npmCalls.filter((c) => c.args[0] === "i").map((c) => c.args[2])).toEqual([staging(n, "0.50.0"), staging(n, "0.49.0")]);
    expect(s.npmCalls.filter((c) => c.args[0] === "audit").map((c) => c.cwd)).toEqual([staging(n, "0.50.0"), staging(n, "0.49.0")]);
    expect(current(n)).toBe("0.50.0");
    expect(readlinkSync(join(n.home, ".local", "bin", "agro"))).toBe("../../.agro/cli/current/node_modules/.bin/agro");
    expect(liveVersion(n)).toBe("0.50.0");
    expect(readdirSync(cliDir(n)).sort()).toEqual(["0.49.0", "0.50.0", "current"]);
    expect(installSet(n)).toEqual({
      version: "0.50.0",
      integrity: integrityOf("0.50.0"),
      provenance: PROVENANCE,
      previous: "0.49.0",
      baselayerContract: 1,
    });
    const back = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, rollback: true }, back.deps, back.io)).toBe(0);
    expect(back.out()).toBe("agro update: rolled back from 0.50.0 to 0.49.0\n");
    expect(liveVersion(n)).toBe("0.49.0");
  });

  it("records no previous and says why when the running version cannot be staged on the first install", async () => {
    const n = node();
    const s = staged(n, { failInstall: ["0.49.0"] });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(0);
    expect(s.out()).toMatch(
      /^agro update: rollback is not available: stage of 0\.49\.0 failed: [^\n]*E404\nagro update: staged 0\.50\.0; verified; upgraded from 0\.49\.0 to 0\.50\.0\n$/,
    );
    expect(readdirSync(cliDir(n)).sort()).toEqual(["0.50.0", "current"]);
    expect(installSet(n)).toMatchObject({ version: "0.50.0", previous: null });
    expect(liveVersion(n)).toBe("0.50.0");
  });

  it("does not stage a running version that is not a release version", async () => {
    const n = node();
    const s = staged(n, { currentVersion: "0.0.0-dev" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(0);
    expect(s.out()).toBe(
      "agro update: rollback is not available: the running version 0.0.0-dev is not a published release\n" +
        "agro update: staged 0.50.0; verified; upgraded from 0.0.0-dev to 0.50.0\n",
    );
    expect(s.npmCalls.filter((c) => c.args[0] === "i")).toHaveLength(1);
    expect(installSet(n)).toMatchObject({ version: "0.50.0", previous: null });
  });

  it("leaves the previous directory byte-identical and usable for rollback when its re-stage fails", async () => {
    const n = node();
    install(n, "0.51.0", "0.50.0");
    const before = snapshot(n.root);
    const s = staged(n, { prints: "0.50.9" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, version: "0.50.0" }, s.deps, s.io)).toBe(1);
    expect(s.err().startsWith('agro update: verify of 0.50.0 failed: the staged agro --version printed "0.50.9"')).toBe(true);
    expect(snapshot(n.root)).toEqual(before);
    const back = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, rollback: true }, back.deps, back.io)).toBe(0);
    expect(liveVersion(n)).toBe("0.50.0");
  });

  it("replaces the previous directory only after its re-stage passes verification", async () => {
    const n = node();
    install(n, "0.51.0", "0.50.0");
    writeFileSync(join(cliDir(n), "0.50.0", "stale"), "");
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, version: "0.50.0" }, s.deps, s.io)).toBe(0);
    expect(s.out()).toBe("agro update: staged 0.50.0; verified; upgraded from 0.51.0 to 0.50.0\n");
    expect(existsSync(join(cliDir(n), "0.50.0", "stale"))).toBe(false);
    expect(readdirSync(cliDir(n)).sort()).toEqual(["0.50.0", "0.51.0", "current"]);
    expect(installSet(n)).toMatchObject({ version: "0.50.0", previous: "0.51.0" });
    expect(liveVersion(n)).toBe("0.50.0");
  });

  it("exits 1 and changes nothing when the record cannot be written", async () => {
    const n = node();
    install(n, "0.49.0");
    blockRecordWrite(n);
    const before = snapshot(n.root);
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(1);
    expect(s.err()).toContain("install-set.json.tmp");
    expect(s.out()).toBe("");
    expect(snapshot(n.root)).toEqual(before);
    expect(liveVersion(n)).toBe("0.49.0");
  });

  it("writes no path outside the user-space layout during update and rollback", async () => {
    const n = node();
    install(n, "0.49.0");
    const owned = [join(n.home, ".agro"), join(n.home, ".local", "bin")];
    const before = snapshot(n.root, owned);
    const up = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, up.deps, up.io)).toBe(0);
    const back = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, rollback: true }, back.deps, back.io)).toBe(0);
    expect(snapshot(n.root, owned)).toEqual(before);
    expect(readFileSync(n.imageAgro, "utf8")).toContain("0.49.0");
    expect(readFileSync(n.safetyNet, "utf8")).toBe("module.exports = {};\n");
  });
});

describe("self-upgrade — the guard rides with the staged CLI", () => {
  const guardLink = (n: Node) => join(n.home, ".local", "bin", "cc-safety-net");
  const guardVersion = (n: Node) => execFileSync(process.execPath, [guardLink(n), "--version"], { encoding: "utf8" }).trim();

  it("stages the pinned cc-safety-net in the prefix of the CLI and links ~/.local/bin/cc-safety-net to the live version", async () => {
    const n = node();
    install(n, "0.49.0");
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(0);
    const installs = s.npmCalls.filter((c) => c.args[0] === "i");
    expect(installs).toEqual([{ args: ["i", "--prefix", staging(n, "0.50.0"), "--save-exact", "@mifune/agro@0.50.0", GUARD], cwd: n.home }]);
    expect(readlinkSync(guardLink(n))).toBe(GUARD_TARGET);
    expect(realpathSync(guardLink(n)).startsWith(join(cliDir(n), "0.50.0"))).toBe(true);
    expect(guardVersion(n)).toBe(SAFETY_NET_VERSION);
    expect(readFileSync(n.safetyNet, "utf8")).toBe("module.exports = {};\n");
  });

  it.each<[string, string | null]>([
    ["no guard", null],
    ["a guard of another version", "2.0.0"],
  ])("exits 1, deletes the staged directory, and keeps the old version live when the stage holds %s", async (_case, guard) => {
    const n = node();
    install(n, "0.49.0");
    const before = snapshot(n.root);
    const s = staged(n, { guard });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(1);
    expect(s.err().startsWith("agro update: verify of 0.50.0 failed")).toBe(true);
    expect(s.out()).toBe("");
    expect(existsSync(join(cliDir(n), "0.50.0"))).toBe(false);
    expect(snapshot(n.root)).toEqual(before);
    expect(liveVersion(n)).toBe("0.49.0");
  });

  it("stages the guard with both versions on the first install of a brain, and rollback points the guard at the previous version", async () => {
    const n = node();
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(0);
    const installs = s.npmCalls.filter((c) => c.args[0] === "i").map((c) => c.args);
    expect(installs).toEqual([
      ["i", "--prefix", staging(n, "0.50.0"), "--save-exact", "@mifune/agro@0.50.0", GUARD],
      ["i", "--prefix", staging(n, "0.49.0"), "--save-exact", "@mifune/agro@0.49.0", GUARD],
    ]);
    expect(realpathSync(guardLink(n)).startsWith(join(cliDir(n), "0.50.0"))).toBe(true);
    const back = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, rollback: true }, back.deps, back.io)).toBe(0);
    expect(back.npmCalls).toEqual([]);
    expect(readlinkSync(guardLink(n))).toBe(GUARD_TARGET);
    expect(realpathSync(guardLink(n)).startsWith(join(cliDir(n), "0.49.0"))).toBe(true);
    expect(guardVersion(n)).toBe(SAFETY_NET_VERSION);
  });
});

describe("self-upgrade — rollback", () => {
  it("makes previous live and swaps version and previous, as in the mock", async () => {
    const n = node();
    install(n, "0.49.0");
    const up = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, up.deps, up.io)).toBe(0);
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, rollback: true }, s.deps, s.io)).toBe(0);
    expect(s.out()).toBe("agro update: rolled back from 0.50.0 to 0.49.0\n");
    expect(s.npmCalls).toEqual([]);
    expect(current(n)).toBe("0.49.0");
    expect(liveVersion(n)).toBe("0.49.0");
    expect(readdirSync(cliDir(n)).sort()).toEqual(["0.49.0", "0.50.0", "current"]);
    expect(installSet(n)).toEqual({
      version: "0.49.0",
      integrity: integrityOf("0.49.0"),
      provenance: PROVENANCE,
      previous: "0.50.0",
      baselayerContract: 1,
    });
  });

  it("reads the contract of the rolled-back version from its own package.json", async () => {
    const n = node();
    install(n, "0.50.0", "0.49.0", 2);
    rmSync(join(cliDir(n), "0.49.0"), { recursive: true });
    writePackage(join(cliDir(n), "0.49.0"), { version: "0.49.0" });
    const s = staged(n, { nodeContract: "2" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, rollback: true }, s.deps, s.io)).toBe(0);
    expect(installSet(n)).toMatchObject({ version: "0.49.0", previous: "0.50.0", baselayerContract: 1 });
  });

  it("exits 1 and changes nothing when the rollback record cannot be written", async () => {
    const n = node();
    install(n, "0.50.0", "0.49.0");
    blockRecordWrite(n);
    const before = snapshot(n.root);
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, rollback: true }, s.deps, s.io)).toBe(1);
    expect(s.err()).toContain("install-set.json.tmp");
    expect(s.out()).toBe("");
    expect(snapshot(n.root)).toEqual(before);
    expect(liveVersion(n)).toBe("0.50.0");
  });

  it("dry-run prints the rollback and changes nothing", async () => {
    const n = node();
    install(n, "0.50.0", "0.49.0");
    const before = snapshot(n.root);
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun: true, argv1: n.imageAgro, rollback: true }, s.deps, s.io)).toBe(0);
    expect(s.out()).toBe("agro update: [dry-run] would roll back from 0.50.0 to 0.49.0\n");
    expect(snapshot(n.root)).toEqual(before);
  });

  it.each([
    ["names no previous", (n: Node) => install(n, "0.49.0"), "agro update: install-set.json names no previous version; nothing to roll back\n"],
    ["is missing", () => undefined, "agro update: no install-set.json at {home}/.agro/install-set.json; nothing to roll back\n"],
    [
      "names a previous without a directory",
      (n: Node) => {
        install(n, "0.50.0", "0.49.0");
        rmSync(join(cliDir(n), "0.49.0"), { recursive: true });
      },
      "agro update: previous version 0.49.0 has no directory {home}/.agro/cli/0.49.0; nothing to roll back\n",
    ],
  ])("exits 1 and changes nothing when install-set.json %s", async (_, seed, message) => {
    const n = node();
    seed(n);
    const before = snapshot(n.root);
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, rollback: true }, s.deps, s.io)).toBe(1);
    expect(s.err()).toBe(message.replaceAll("{home}", n.home));
    expect(snapshot(n.root)).toEqual(before);
  });
});

describe("self-upgrade — rollback floor", () => {
  const BELOW = "agro update: refusing 0.49.0: the rollback floor is 0.50.0, the first release with --rollback; nothing changed\n";

  it("names 0.50.0 as the floor", () => {
    expect(ROLLBACK_FLOOR).toBe("0.50.0");
  });

  it.each([false, true])("refuses a staged target below the floor and changes nothing under the home (dry-run %s)", async (dryRun) => {
    const n = node();
    install(n, "0.50.0", "0.49.0");
    const before = snapshot(n.root);
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun, argv1: n.imageAgro, version: "0.49.0" }, s.deps, s.io)).toBe(1);
    expect(s.err()).toBe(BELOW);
    expect(s.out()).toBe("");
    expect(s.npmCalls).toEqual([]);
    expect(snapshot(n.root)).toEqual(before);
    expect(liveVersion(n)).toBe("0.50.0");
  });

  it("refuses a first staged install below the floor and creates no ~/.agro or ~/.local/bin", async () => {
    const n = node();
    const s = staged(n, { nodeContract: "1\n" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, version: "0.49.0" }, s.deps, s.io)).toBe(1);
    expect(s.err()).toBe(BELOW);
    expect(s.npmCalls).toEqual([]);
    expect(existsSync(join(n.home, ".agro"))).toBe(false);
    expect(existsSync(join(n.home, ".local", "bin"))).toBe(false);
  });

  it("refuses an npm-global target below the floor before npm runs", async () => {
    const { prefix, target } = npmTarget();
    const w = world({ globalPrefix: prefix });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target, version: "0.49.0" }, w.deps, w.io)).toBe(1);
    expect(w.err()).toBe(BELOW);
    expect(w.npmCalls).toEqual([]);
    expect(readFileSync(target, "utf8")).toBe(OLD);
    expect(readdirSync(w.deps.home)).toEqual([]);
  });

  it("refuses a standalone target below the floor before any download", async () => {
    const { dir, target } = standaloneTarget();
    const w = world();
    expect(await runSelfUpgrade({ dryRun: false, argv1: target, version: "0.49.0" }, w.deps, w.io)).toBe(1);
    expect(w.err()).toBe(BELOW);
    expect(w.fetched).toEqual([]);
    expect(readFileSync(target, "utf8")).toBe(OLD);
    expect(readdirSync(dir)).toEqual(["agro"]);
    expect(readdirSync(w.deps.home)).toEqual([]);
  });

  it.each(["0.50.0", "0.51.0", "1.0.0"])("keeps the npm-global install for the target %s", async (version) => {
    const { prefix, target } = npmTarget();
    const w = world({ globalPrefix: prefix });
    expect(await runSelfUpgrade({ dryRun: false, argv1: target, version }, w.deps, w.io)).toBe(0);
    expect(w.npmCalls).toEqual([["prefix", "-g"], ["i", "-g", `@mifune/agro@${version}`]]);
  });

  it("rolls back to a previous version below the floor", async () => {
    const n = node();
    install(n, "0.50.0", "0.49.0");
    const s = staged(n);
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, rollback: true }, s.deps, s.io)).toBe(0);
    expect(liveVersion(n)).toBe("0.49.0");
  });
});

describe("self-upgrade — harness and workspace versions in the install set", () => {
  const INSTALLS = {
    harnesses: { claude: "2.1.346 (Claude Code)" },
    workspaces: { "/home/sandbox/.agro/workspaces/harness": "ce6588adb1190bcae008228f099b61aca1830ab5" },
  };
  const addInstalls = (n: Node) => writeFileSync(join(n.home, ".agro", "install-set.json"), `${JSON.stringify({ ...installSet(n), ...INSTALLS }, null, 2)}\n`);

  it("names 0.51.0 as the first version that keeps the maps", () => {
    expect(INSTALL_MAPS_SINCE).toBe("0.51.0");
  });

  it("keeps the maps on an update to 0.51.0 or later", async () => {
    const n = node();
    install(n, "0.50.0");
    addInstalls(n);
    const s = staged(n, { latest: "0.51.0", currentVersion: "0.50.0" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro }, s.deps, s.io)).toBe(0);
    expect(installSet(n)).toMatchObject({ version: "0.51.0", previous: "0.50.0", ...INSTALLS });
  });

  it("writes the Phase 1 shape for an explicit --version 0.50.0 target", async () => {
    const n = node();
    install(n, "0.51.0");
    addInstalls(n);
    const s = staged(n, { currentVersion: "0.51.0" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, version: "0.50.0" }, s.deps, s.io)).toBe(0);
    expect(Object.keys(installSet(n))).toEqual(["version", "integrity", "provenance", "previous", "baselayerContract"]);
    expect(installSet(n)).toMatchObject({ version: "0.50.0", previous: "0.51.0" });
  });

  it("writes the Phase 1 shape on a rollback to 0.50.0", async () => {
    const n = node();
    install(n, "0.51.0", "0.50.0");
    addInstalls(n);
    const s = staged(n, { currentVersion: "0.51.0" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, rollback: true }, s.deps, s.io)).toBe(0);
    expect(Object.keys(installSet(n))).toEqual(["version", "integrity", "provenance", "previous", "baselayerContract"]);
    expect(installSet(n)).toMatchObject({ version: "0.50.0", previous: "0.51.0" });
  });

  it("keeps the maps on a rollback to 0.51.0", async () => {
    const n = node();
    install(n, "0.52.0", "0.51.0");
    addInstalls(n);
    const s = staged(n, { currentVersion: "0.52.0" });
    expect(await runSelfUpgrade({ dryRun: false, argv1: n.imageAgro, rollback: true }, s.deps, s.io)).toBe(0);
    expect(installSet(n)).toMatchObject({ version: "0.51.0", previous: "0.52.0", ...INSTALLS });
  });
});

describe("self-upgrade — arguments", () => {
  it("accepts --version X.Y.Z and --rollback", () => {
    expect(parseSelfUpgradeArgs(["--version", "0.50.0"], "agro")).toEqual({
      ok: true,
      args: { help: false, dryRun: false, rollback: false, version: "0.50.0" },
    });
    expect(parseSelfUpgradeArgs(["--rollback", "--dry-run"], "agro")).toEqual({
      ok: true,
      args: { help: false, dryRun: true, rollback: true },
    });
  });

  it.each([
    [["--version"], "agro self-upgrade: --version needs a version X.Y.Z"],
    [["--version", "latest"], 'agro self-upgrade: --version needs a version X.Y.Z, not "latest"'],
    [["--version", "0.50.0", "--rollback"], "agro self-upgrade: --version and --rollback cannot be combined"],
    [["--rollback", "--version", "0.50.0"], "agro self-upgrade: --version and --rollback cannot be combined"],
  ])("rejects %j", (argv, error) => {
    expect(parseSelfUpgradeArgs(argv, "agro")).toEqual({ ok: false, error, showHelp: true });
  });

  it("documents --version and --rollback in the help", () => {
    const spy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    printSelfUpgradeHelp("agro");
    const text = spy.mock.calls.map((c) => String(c[0])).join("");
    spy.mockRestore();
    expect(text).toMatch(/^  agro update \[--dry-run\] \[--version <X\.Y\.Z> \| --rollback\]$/m);
    expect(text).toContain("NEEDS-IMAGE");
  });
});
