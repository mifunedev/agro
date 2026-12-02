import { afterEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AGRO_INSTALL_MARKER, installAgroScript, isAgroVersion } from "../install-agro.js";

const VERSION = "1.2.3";
const MARKER = [".local", "share", "agro", "installed-version"];

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
});

interface Node {
  home: string;
  stubs: string;
}

function node(): Node {
  const root = mkdtempSync(join(tmpdir(), "agro-install-"));
  cleanups.push(root);
  const home = join(root, "home");
  const stubs = join(root, "stubs");
  mkdirSync(home);
  mkdirSync(stubs);
  writeFileSync(
    join(stubs, "npm"),
    [
      "#!/bin/sh",
      'printf "%s %s\\n" "$NPM_CONFIG_PREFIX" "$*" >> "$HOME/npm.log"',
      '[ -n "${STUB_NPM_FAIL:-}" ] && { echo "npm ERR! 404" >&2; exit 1; }',
      'mkdir -p "$NPM_CONFIG_PREFIX/bin"',
      'printf "#!/bin/sh\\necho agro %s\\n" "$STUB_REPORTS" > "$NPM_CONFIG_PREFIX/bin/agro"',
      'chmod +x "$NPM_CONFIG_PREFIX/bin/agro"',
    ].join("\n") + "\n",
    { mode: 0o755 },
  );
  return { home, stubs };
}

function installed(n: Node, reports: string): void {
  mkdirSync(join(n.home, ".local", "bin"), { recursive: true });
  writeFileSync(join(n.home, ".local", "bin", "agro"), `#!/bin/sh\necho agro ${reports}\n`, { mode: 0o755 });
}

function marked(n: Node, version: string): void {
  mkdirSync(join(n.home, ...MARKER.slice(0, -1)), { recursive: true });
  writeFileSync(join(n.home, ...MARKER), `${version}\n`);
}

function install(n: Node, env: Record<string, string> = {}) {
  const r = spawnSync("bash", ["-c", installAgroScript(VERSION)], {
    encoding: "utf8",
    env: { HOME: n.home, PATH: `${n.stubs}:/usr/bin:/bin`, STUB_REPORTS: VERSION, ...env },
  });
  const log = join(n.home, "npm.log");
  const marker = join(n.home, ...MARKER);
  return {
    status: r.status,
    stdout: r.stdout,
    stderr: r.stderr,
    npm: existsSync(log) ? readFileSync(log, "utf8").trimEnd().split("\n") : [],
    marker: existsSync(marker) ? readFileSync(marker, "utf8") : undefined,
  };
}

describe("installAgroScript", () => {
  it("installs the exact version without lifecycle scripts into ~/.local and checks the version before the marker", () => {
    const script = installAgroScript(VERSION);
    expect(script).toContain("v='1.2.3'");
    expect(script).toContain('NPM_CONFIG_PREFIX="$HOME/.local" npm install -g --ignore-scripts "@mifune/agro@$v"');
    expect(script).toContain(`m="${AGRO_INSTALL_MARKER}"`);
    expect(AGRO_INSTALL_MARKER).toBe("$HOME/.local/share/agro/installed-version");
    const check = script.indexOf("reports || {");
    expect(check).toBeGreaterThan(script.indexOf("npm install"));
    expect(script.indexOf('> "$m.tmp"')).toBeGreaterThan(check);
  });

  it.each(["1.2.3", "0.41.1", "1.0.0-rc.1", "2.0.0-beta.2+build.7"])("accepts the SemVer version %s", (version) => {
    expect(isAgroVersion(version)).toBe(true);
    expect(installAgroScript(version)).toContain(`v='${version}'`);
  });

  it.each(["", "latest", "v1.2.3", "1.2", "01.2.3", "1.2.3'; rm -rf ~; '", "1.2.3 && id", "1.2.3$(id)", "1.2.3\n"])(
    "refuses the version %j",
    (version) => {
      expect(isAgroVersion(version)).toBe(false);
      expect(() => installAgroScript(version)).toThrow(/needs a SemVer version/);
    },
  );
});

describe("installAgroScript in a shell", () => {
  it("installs, checks the version, and writes the marker on a fresh node", () => {
    const n = node();
    const r = install(n);
    expect(r).toMatchObject({ status: 0, stdout: `agro ${VERSION} installed\n`, marker: `${VERSION}\n` });
    expect(r.npm).toEqual([`${n.home}/.local install -g --ignore-scripts @mifune/agro@${VERSION}`]);
  });

  it("skips the install and exits 0 when the marker holds the version and agro reports it", () => {
    const n = node();
    installed(n, VERSION);
    marked(n, VERSION);
    const r = install(n);
    expect(r).toMatchObject({ status: 0, stdout: `agro ${VERSION} is already installed\n`, npm: [], marker: `${VERSION}\n` });
  });

  it("installs again when agro reports another version despite the marker", () => {
    const n = node();
    installed(n, "1.2.2");
    marked(n, VERSION);
    const r = install(n);
    expect(r).toMatchObject({ status: 0, marker: `${VERSION}\n` });
    expect(r.npm).toHaveLength(1);
  });

  it("installs again when the marker holds another version", () => {
    const n = node();
    installed(n, VERSION);
    marked(n, "1.2.2");
    const r = install(n);
    expect(r).toMatchObject({ status: 0, marker: `${VERSION}\n` });
    expect(r.npm).toHaveLength(1);
  });

  it.each(["1.2.30", "v1.2.3", "1.2.3-rc.1"])("fails without a marker when agro reports %s", (reports) => {
    const n = node();
    marked(n, VERSION);
    const r = install(n, { STUB_REPORTS: reports });
    expect(r).toMatchObject({ status: 1, stderr: `agro --version did not report ${VERSION}\n`, marker: undefined });
    expect(r.npm).toHaveLength(1);
  });

  it("fails without a marker when npm fails", () => {
    const n = node();
    const r = install(n, { STUB_NPM_FAIL: "1" });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("npm ERR! 404");
    expect(r.marker).toBeUndefined();
  });
});
