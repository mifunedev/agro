import { afterEach, describe, expect, it } from "vitest";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  findTool,
  hostOnlyToolIds,
  installableToolIds,
  resolveToolInstallArgv,
  resolveToolUninstallArgv,
  toolIds,
  TOOL_CATALOG,
} from "../lib/tools/catalog.js";
import { HARNESS_CATALOG, HARNESS_PREFIX_TOKEN } from "../lib/harnesses/catalog.js";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const read = (p: string): string => readFileSync(join(REPO_ROOT, p), "utf8");

describe("tool catalog shape", () => {
  it("lists the twelve known tools", () => {
    expect(toolIds()).toEqual([
      "agent-browser",
      "herdr",
      "cloudflared",
      "docker-cli",
      "gh",
      "tailscale",
      "code-server",
      "ffmpeg",
      "docker-engine",
      "desktop",
      "aws",
      "gws",
    ]);
  });

  it("makes exactly the installable tools installable", () => {
    expect(installableToolIds()).toEqual([
      "agent-browser",
      "herdr",
      "cloudflared",
      "tailscale",
      "code-server",
      "ffmpeg",
      "aws",
      "gws",
    ]);
    for (const t of TOOL_CATALOG) {
      expect(["baked-in", "installable"], t.id).toContain(t.kind);
      if (t.kind === "installable") {
        expect(t.installArgv ?? t.hostInstallArgv, t.id).toBeDefined();
      }
      if (t.kind === "baked-in") expect(t.installArgv, t.id).toBeUndefined();
    }
  });

  // #906: commands/tool.ts installs with stdio:"inherit", so local-target.ts
  // picks plain `sudo --` for a root install — and /etc/sudoers.d/sandbox has
  // no NOPASSWD. A root install would hang an agent on a password prompt, and
  // could not be upgraded by the running sandbox afterwards.
  it("installs every installable tool as the sandbox user", () => {
    const installable = TOOL_CATALOG.filter((t) => t.installArgv !== undefined);
    expect(installable.length).toBeGreaterThan(0);
    for (const t of installable) {
      expect(t.installUser, t.id).toBe("sandbox");
    }
  });

  it("marks a root-level host install only on a host-capable entry", () => {
    for (const t of TOOL_CATALOG) {
      if (t.hostInstallUser === "root") expect(t.hostCapable, t.id).toBe(true);
    }
    expect(TOOL_CATALOG.filter((t) => t.hostInstallUser === "root").map((t) => t.id)).toEqual([
      "docker-engine",
      "desktop",
    ]);
  });

  it("lands every downloaded binary in NPM_USER_PREFIX behind a sha256 check", () => {
    const scripts = TOOL_CATALOG.flatMap((t) =>
      [t.installArgv, t.hostInstallArgv]
        .filter((argv): argv is readonly string[] => argv !== undefined)
        .map((argv) => [t.id, argv.join("\n")] as const),
    ).filter(
      ([id, body]) => body.includes("curl -fsSL") && findTool(id)?.hostInstallUser !== "root",
    );

    expect(scripts.map(([id]) => id)).toEqual([
      "agent-browser",
      "herdr",
      "cloudflared",
      "gh",
      "tailscale",
      "code-server",
      "ffmpeg",
      "aws",
      "gws",
    ]);
    for (const [id, body] of scripts) {
      expect(body, id).toContain("NPM_USER_PREFIX");
      expect(body, id).toContain("sha256sum -c -");
      expect(body, id).not.toContain("refs/heads/");
    }
  });

  it("keeps every user-level host installer clear of the operating system package manager", () => {
    for (const t of TOOL_CATALOG) {
      if (t.hostInstallArgv === undefined || t.hostInstallUser === "root") continue;
      const body = t.hostInstallArgv.join("\n");
      expect(body, t.id).not.toMatch(/\bapt(-get)?\s/);
      expect(body, t.id).not.toMatch(/\bdpkg\s+-i\b/);
      if (t.id === "agent-browser") continue;
      expect(body, t.id).not.toContain("sudo");
      expect(body, t.id).not.toContain("--with-deps");
    }
  });

  it("gives a host installer only to a tool the host gate admits", () => {
    for (const t of TOOL_CATALOG) {
      if (t.hostInstallArgv !== undefined) expect(t.hostCapable, t.id).toBe(true);
      if (t.hostUninstallArgv !== undefined) expect(t.hostCapable, t.id).toBe(true);
    }
  });

  it("gives a host uninstaller only to a tool whose sandbox uninstaller exists or that installs on the host only", () => {
    for (const t of TOOL_CATALOG) {
      if (t.installArgv !== undefined && t.hostUninstallArgv !== undefined) expect(t.uninstallArgv, t.id).not.toBeNull();
    }
  });

  it("gives every host-capable tool a host installer", () => {
    for (const t of TOOL_CATALOG) {
      if (t.hostCapable) expect(resolveToolInstallArgv(t, true), t.id).toBeDefined();
    }
  });

  it("makes every non-installable tool say why", () => {
    for (const t of TOOL_CATALOG) {
      if (t.installArgv === undefined) expect(t.notInstallableReason, t.id).toBeTruthy();
    }
  });

  it("gives every entry a docs path that exists", () => {
    for (const t of TOOL_CATALOG) {
      expect(() => read(t.docsPath), t.id).not.toThrow();
    }
  });

  it("checks presence with `command -v`, never a version flag", () => {
    for (const t of TOOL_CATALOG) {
      expect(t.verifyArgv.join(" "), t.id).toContain(`command -v ${t.binary}`);
    }
  });

  it("declares a version probe only where the flag is a safe standard", () => {
    const withVersion = TOOL_CATALOG.filter((t) => t.versionArgv !== undefined).map((t) => t.id);
    expect(withVersion).toEqual([
      "herdr",
      "cloudflared",
      "docker-cli",
      "gh",
      "tailscale",
      "code-server",
      "ffmpeg",
      "docker-engine",
      "aws",
      "gws",
    ]);
    for (const t of TOOL_CATALOG) {
      if (t.versionArgv === undefined) continue;
      const flag = t.id === "ffmpeg" ? "-version" : "--version";
      expect(t.versionArgv, t.id).toEqual([t.binary, flag]);
    }
  });

  it("passes argv arrays with no interpolation this process performs", () => {
    // A `bash -lc` script body legitimately contains ${...} for the shell IN the
    // container to expand, so that one token is exempt. A source-level scan for
    // an interpolating template literal was tried and removed: it cannot tell a
    // JS backtick from a backtick inside prose (`notInstallableReason` has
    // several), so whether it fired depended on catalog ORDER, not the hazard.
    for (const t of TOOL_CATALOG) {
      for (const argv of [t.installArgv, t.verifyArgv, t.versionArgv]) {
        if (!argv) continue;
        const shellBody = argv[0] === "bash" && argv[1] === "-lc" ? 2 : -1;
        argv.forEach((token, i) => {
          if (i === shellBody) return;
          expect(token, `${t.id}: ${token}`).not.toContain("${");
        });
      }
    }
  });
});

describe.each(["aws", "gws"])("%s native installer", (id) => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  function fixture(arch = "amd64", failure = "", fallback = false) {
    const dir = mkdtempSync(join(tmpdir(), "agro-native-tool-"));
    dirs.push(dir);
    const stubs = join(dir, "stubs");
    const temporary = join(dir, "temporary");
    const prefix = join(dir, fallback ? ".local" : failure === "whitespace" ? "bad prefix" : "prefix");
    mkdirSync(stubs);
    mkdirSync(temporary);
    const log = join(dir, "calls");
    writeFileSync(log, "");
    const stub = (name: string, body: string) => {
      writeFileSync(join(stubs, name), `#!/bin/sh\nset -e\nprintf '%s\\n' '${name}' >> "$CALLS"\n${body}\n`);
      chmodSync(join(stubs, name), 0o755);
    };
    stub("dpkg", `echo ${arch}`);
    stub("curl", '[ "$FAILURE" != download ] || exit 7\nprintf "%s\\n" "$*" >> "$CALLS"\nwhile [ "$1" != -o ]; do shift; done\ntouch "$2"');
    stub("sha256sum", '[ "$FAILURE" != real-checksum ] || exec /usr/bin/sha256sum "$@"\ncat >> "$CALLS"\n[ "$FAILURE" != checksum ]');
    const executable = `#!/bin/sh\nprintf '%s\\n' '${id === "aws" ? "aws-cli/2.40.1 Python/runtime" : "gws 0.22.5"}'\n${id === "gws" ? "echo Disclaimer\n" : ""}[ "$FAILURE" != version ] || exit 8\n`;
    writeFileSync(join(dir, "executable"), failure === "mismatch" ? "#!/bin/sh\necho wrong\n" : executable);
    chmodSync(join(dir, "executable"), 0o755);
    const extract = '[ "$FAILURE" != extraction ] || exit 6\n';
    stub("tar", `${extract}while [ "$1" != -C ]; do shift; done\ncp "$FIXTURE/executable" "$2/gws"`);
    stub("unzip", `${extract}while [ "$1" != -d ]; do shift; done\nmkdir -p "$2/aws"\ncp "$FIXTURE/vendor-install" "$2/aws/install"`);
    writeFileSync(join(dir, "vendor-install"), '#!/bin/sh\nset -e\n[ "$FAILURE" != vendor ] || exit 5\nprintf "vendor %s\\n" "$*" >> "$CALLS"\nwhile [ "$#" -gt 0 ]; do case "$1" in --install-dir) dest="$2"; shift ;; --bin-dir) bin="$2"; shift ;; --update) ;; *) exit 2 ;; esac; shift; done\n[ ! -d "$dest/v2/2.40.1" ] || exit 0\nmkdir -p "$dest/v2/2.40.1/bin" "$bin"\ncp "$FIXTURE/executable" "$dest/v2/2.40.1/bin/aws"\ntouch "$dest/v2/2.40.1/bin/aws_completer"\nln -sfn "$dest/v2/2.40.1" "$dest/v2/current"\nln -sfn "$dest/v2/current/bin/aws" "$bin/aws"\nln -sfn "$dest/v2/current/bin/aws_completer" "$bin/aws_completer"\n');
    chmodSync(join(dir, "vendor-install"), 0o755);
    const env = { PATH: `${stubs}:/usr/bin:/bin`, HOME: dir, TMPDIR: temporary, CALLS: log, FIXTURE: dir, FAILURE: failure, ...(fallback ? {} : { NPM_USER_PREFIX: prefix }) };
    const run = () => {
      const script = findTool(id)?.installArgv?.[2];
      expect(script, `${id} installer`).toBeDefined();
      return spawnSync("/bin/bash", ["-c", script!], { env, encoding: "utf8" });
    };
    return { dir, prefix, temporary, log, run, env };
  }

  it("declares user installation, separate presence and version probes", () => {
    expect(findTool(id)).toMatchObject({ kind: "installable", hostCapable: true, installUser: "sandbox", versionArgv: [id, "--version"] });
    expect(findTool(id)?.verifyArgv[2]).toBe(`command -v ${id} >/dev/null`);
    expect(findTool(id)?.installArgv?.join(" ")).not.toContain("sudo");
  });

  it.each(["amd64", "arm64"])("maps %s and installs the owned layout with repeat and incomplete retry", (arch) => {
    const f = fixture(arch);
    expect(f.run().status).toBe(0);
    expect(existsSync(join(f.prefix, "bin", id))).toBe(true);
    const calls = readFileSync(f.log, "utf8");
    expect(calls).toContain(arch === "amd64" ? "x86_64" : "aarch64");
    const shas = id === "aws"
      ? { amd64: "fddb097a8ea197dc9beed9e4426ef99aded612a52df64581e079b6e8817e1d24", arm64: "ce999da382eac247be6bd000af1ee16f23a2d25e5906e7fd9a83e54c1ecf37c1" }
      : { amd64: "de78ecdbd2f1a84cca0063a7ecbc440240fc14b6ebccbb17f4646b792a8c5c1f", arm64: "94490295d9580e1e88574e715a0a162991747d12d62f8c7b8dcc8268b6c1cea0" };
    expect(calls).toContain(`${shas[arch as keyof typeof shas]}  `);
    expect(f.run().status).toBe(0);
    rmSync(join(f.prefix, "bin", id));
    expect(f.run().status).toBe(0);
    if (id === "aws") {
      expect(existsSync(join(f.prefix, "lib", "aws-cli", "v2", "current", "bin", "aws"))).toBe(true);
      expect(existsSync(join(f.prefix, "bin", "aws_completer"))).toBe(true);
      expect(readFileSync(f.log, "utf8")).toContain("--update");
      rmSync(join(f.prefix, "lib", "aws-cli", "v2", "2.40.1", "bin", "aws"));
      expect(f.run().status).toBe(0);
      expect(existsSync(join(f.prefix, "bin", "aws"))).toBe(true);
    }
    expect(spawnSync("/bin/ls", ["-A", f.temporary], { encoding: "utf8" }).stdout).toBe("");
  });

  it("uses HOME/.local when the prefix is absent", () => {
    const f = fixture("amd64", "", true);
    expect(f.run().status).toBe(0);
    expect(existsSync(join(f.prefix, "bin", id))).toBe(true);
  });

  it("rejects unsupported architecture before download or prefix writes", () => {
    const f = fixture("riscv64");
    expect(f.run().status).not.toBe(0);
    expect(existsSync(f.prefix)).toBe(false);
    expect(readFileSync(f.log, "utf8")).not.toContain("curl");
  });

  it.each(["checksum", "real-checksum", "download", "extraction", "version", "mismatch"]) ("propagates %s failure and cleans temporary downloads", (failure) => {
    const f = fixture("amd64", failure);
    expect(f.run().status).not.toBe(0);
    expect(spawnSync("/bin/ls", ["-A", f.temporary], { encoding: "utf8" }).stdout).toBe("");
    if (["checksum", "real-checksum", "download", "extraction"].includes(failure)) expect(existsSync(join(f.prefix, "bin", id))).toBe(false);
  });

  it("preserves credentials, config and unrelated prefix files on uninstall", () => {
    const f = fixture();
    expect(f.run().status).toBe(0);
    const saved = [".aws/credentials", ".config/gws/credentials.json", ".config/gcloud/configurations/default", "prefix/bin/other"];
    for (const path of saved) {
      mkdirSync(dirname(join(f.dir, path)), { recursive: true });
      writeFileSync(join(f.dir, path), "keep");
    }
    const argv = findTool(id)!.uninstallArgv!.map((part) => part.split(HARNESS_PREFIX_TOKEN).join(f.prefix));
    expect(spawnSync(argv[0], argv.slice(1), { env: f.env }).status).toBe(0);
    expect(existsSync(join(f.prefix, "bin", id))).toBe(false);
    if (id === "aws") {
      expect(existsSync(join(f.prefix, "lib", "aws-cli"))).toBe(false);
      expect(existsSync(join(f.prefix, "bin", "aws_completer"))).toBe(false);
    }
    for (const path of saved) expect(readFileSync(join(f.dir, path), "utf8")).toBe("keep");
  });

  if (id === "aws") {
    it("rejects whitespace prefix before extraction or prefix writes", () => {
      const f = fixture("amd64", "whitespace");
      expect(f.run().status).not.toBe(0);
      expect(existsSync(f.prefix)).toBe(false);
      expect(readFileSync(f.log, "utf8")).not.toContain("unzip");
    });
    it("propagates vendor installation failure", () => {
      const f = fixture("amd64", "vendor");
      expect(f.run().status).toBe(5);
      expect(existsSync(join(f.prefix, "bin", "aws"))).toBe(false);
      expect(spawnSync("/bin/ls", ["-A", f.temporary], { encoding: "utf8" }).stdout).toBe("");
    });
    it("rejects missing unzip before download", () => {
      const f = fixture();
      rmSync(join(f.dir, "stubs", "unzip"));
      f.env.PATH = join(f.dir, "stubs");
      expect(f.run().status).not.toBe(0);
      expect(readFileSync(f.log, "utf8")).not.toContain("curl");
      expect(existsSync(f.prefix)).toBe(false);
    });
    it("checks unzip availability before download", () => {
      const script = findTool(id)?.installArgv?.[2] ?? "";
      expect(script.indexOf("command -v unzip")).toBeGreaterThan(-1);
      expect(script.indexOf("command -v unzip")).toBeLessThan(script.indexOf("curl -fsSL"));
    });
  }
});

describe("gh keeps the image copy and pins a host installer", () => {
  const gh = findTool("gh")!;
  const body = gh.hostInstallArgv?.join("\n") ?? "";

  it("stays baked-in in the sandbox and host-capable on the host", () => {
    expect(gh.kind).toBe("baked-in");
    expect(gh.installArgv).toBeUndefined();
    expect(gh.uninstallArgv).toBeNull();
    expect(gh.hostCapable).toBe(true);
    expect(gh.hostInstallArgv?.slice(0, 2)).toEqual(["bash", "-lc"]);
  });

  it("pins GitHub CLI 2.106.1 for amd64 and arm64 behind SHA-256 checks", () => {
    expect(body).toContain("version=2.106.1");
    expect(body).toContain(
      "amd64) sha=1bbab1a7006c882dcfb729ea48dd592958b0a681b38da26692018f941955266d",
    );
    expect(body).toContain(
      "arm64) sha=b661012cb007e5bb27ddc95946c1a4280d266f93af0c99cae7623b7480b72024",
    );
    expect(body).toContain(
      'curl -fsSL "https://github.com/cli/cli/releases/download/v$version/gh_${version}_linux_$arch.tar.gz"',
    );
    expect(body).toContain('arch="$(dpkg --print-architecture)"');
    expect(body).toContain("sha256sum -c -");
    expect(body).toMatch(/\*\) echo "no pinned GitHub CLI build for [^"]*" >&2; exit 1 ;;/);
  });

  it("installs only the gh binary into the prefix and checks its version", () => {
    expect(body).toContain('prefix="${NPM_USER_PREFIX:-$HOME/.local}"');
    const installs = body.split("\n").filter((line) => /^install\b/.test(line));
    expect(installs).toEqual([
      'install -d "$prefix/bin"',
      'install -m 0755 "$tmp/gh_${version}_linux_$arch/bin/gh" "$prefix/bin/gh"',
    ]);
    expect(body).toContain('case "$("$prefix/bin/gh" --version | head -n 1)" in');
    expect(body).toContain('  "gh version $version"*) ;;');
    expect(body).toMatch(/\*\) echo "installed gh does not report gh version \$version" >&2; exit 1 ;;\nesac$/);
  });

  it("removes only the installed gh binary on a host uninstall", () => {
    expect(resolveToolUninstallArgv(gh, "/opt/prefix", true)).toEqual(["rm", "-f", "/opt/prefix/bin/gh"]);
    expect(resolveToolUninstallArgv(gh, "/opt/prefix", false)).toBeNull();
  });

  it("points the host at the host installer", () => {
    expect(gh.notInstallableReason?.("agro")).toContain("agro tool install gh --host");
    expect(gh.notInstallableReason?.("agro")).toContain("agro tool uninstall gh");
    expect(gh.notInstallableReason?.("agro")).toContain("gh auth login");
  });

  it("lists the host-only tools in catalog order", () => {
    expect(hostOnlyToolIds()).toEqual(["gh", "docker-engine", "desktop"]);
  });
});

describe("the catalogs stay separate", () => {
  it("shares no id with the harness catalog", () => {
    const harness = new Set(HARNESS_CATALOG.map((h) => h.id));
    for (const t of TOOL_CATALOG) {
      expect(harness.has(t.id), `${t.id} is also a harness`).toBe(false);
    }
  });

  it("has unique ids within itself", () => {
    expect(new Set(toolIds()).size).toBe(TOOL_CATALOG.length);
  });

  it("keeps the baked-in docker-cli distinct from the host docker engine", () => {
    expect(findTool("docker-cli")?.kind).toBe("baked-in");
    expect(findTool("docker-cli")?.hostCapable).toBe(false);
    expect(findTool("docker-engine")?.hostInstallUser).toBe("root");
  });

  it("leaves agent-browser excluded from the harness catalog", () => {
    expect(HARNESS_CATALOG.some((h) => h.id === "agent-browser")).toBe(false);
  });
});

describe("agent-browser on the host leaves a headless browser that launches", () => {
  const script = findTool("agent-browser")!.hostInstallArgv![2];
  const tail = script.slice(script.indexOf('browser=""'));

  interface HostRun {
    browser?: boolean;
    sudo?: boolean;
    root?: boolean;
    launches?: boolean;
    userns?: boolean;
  }

  function runTail(opts: HostRun): {
    status: number | null;
    stdout: string;
    stderr: string;
    calls: string[];
    profile: string | undefined;
    home: string;
  } {
    const dir = mkdtempSync(join(tmpdir(), "agro-agent-browser-host-"));
    try {
      const stubs = join(dir, "stubs");
      const prefix = join(dir, "prefix");
      const tmp = join(dir, "tmp");
      const log = join(dir, "calls.log");
      mkdirSync(stubs);
      mkdirSync(join(prefix, "bin"), { recursive: true });
      mkdirSync(tmp);
      writeFileSync(log, "");
      const stub = (path: string, body: string): void => {
        writeFileSync(path, `#!/bin/sh\n${body}\n`);
        chmodSync(path, 0o755);
      };
      stub(
        join(prefix, "bin", "agent-browser"),
        `echo "$*" >> ${log}\ncase "$*" in *" open "*) exit ${opts.launches === false ? 1 : 0} ;; esac\nexit 0`,
      );
      stub(join(stubs, "id"), `echo ${opts.root === true ? 0 : 1000}`);
      stub(join(stubs, "cat"), 'exec /bin/cat "$@"');
      stub(join(stubs, "chmod"), 'exec /bin/chmod "$@"');
      stub(join(stubs, "tee"), 'exec /usr/bin/tee "$@"');
      stub(join(stubs, "apparmor_parser"), `echo "apparmor_parser $*" >> ${log}`);
      if (opts.sudo !== undefined) {
        stub(join(stubs, "sudo"), opts.sudo ? '[ "$1" = -n ] && exit 0\nexec "$@"' : "exit 1");
      }
      if (opts.browser === true) stub(join(stubs, "google-chrome"), "exit 0");
      const sysctl = join(dir, "apparmor_restrict_unprivileged_userns");
      writeFileSync(sysctl, opts.userns === true ? "1\n" : "0\n");
      const profile = join(dir, "agro-agent-browser");
      writeFileSync(join(dir, ".bash_logout"), 'if [ "$SHLVL" = 1 ]; then\n  false\nfi\n');
      const [shell, flags] = findTool("agent-browser")!.hostInstallArgv!;
      const r = spawnSync(join("/bin", shell), [
        flags,
        `set -e\nPATH=${stubs}\nprefix=${prefix}\ntmp=${tmp}\nuserns_sysctl=${sysctl}\napparmor_profile=${profile}\n${tail}`,
      ], {
        encoding: "utf8",
        env: { PATH: stubs, HOME: dir },
      });
      const calls = readFileSync(log, "utf8").split("\n").filter((line) => line !== "");
      const written = existsSync(profile) ? readFileSync(profile, "utf8") : undefined;
      return { status: r.status, stdout: r.stdout, stderr: r.stderr, calls, profile: written, home: dir };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it("uses an existing browser and downloads nothing", () => {
    const r = runTail({ browser: true, sudo: true });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("agent-browser will drive");
    expect(r.calls.some((c) => c.startsWith("install"))).toBe(false);
    expect(r.calls).toEqual(["--session agro-install-check open about:blank", "--session agro-install-check close"]);
  });

  it("downloads Chrome with its system libraries through passwordless sudo", () => {
    const r = runTail({ sudo: true });
    expect(r.status).toBe(0);
    expect(r.calls[0]).toBe("install --with-deps");
    expect(r.stdout).toContain("agent-browser launched headless Chrome");
  });

  it("downloads Chrome with its system libraries as root without sudo", () => {
    const r = runTail({ root: true });
    expect(r.status).toBe(0);
    expect(r.calls[0]).toBe("install --with-deps");
  });

  it("downloads Chrome at user level without passwordless sudo and succeeds when it launches", () => {
    const r = runTail({ sudo: false });
    expect(r.status).toBe(0);
    expect(r.calls[0]).toBe("install");
  });

  it("names the library command and fails when Chrome cannot launch without sudo", () => {
    const r = runTail({ sudo: false, launches: false });
    expect(r.status).toBe(1);
    expect(r.calls[0]).toBe("install");
    expect(r.calls.at(-1)).toBe("--session agro-install-check close");
    expect(r.stderr).toContain("headless Chrome did not launch");
    expect(r.stderr).toMatch(/sudo \S+\/bin\/agent-browser install --with-deps/);
  });

  it("fails without the library hint when an existing browser cannot launch", () => {
    const r = runTail({ browser: true, launches: false });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("headless Chrome did not launch");
    expect(r.stderr).not.toContain("install --with-deps");
  });

  it("lets the downloaded Chrome create its sandbox when AppArmor restricts user namespaces", () => {
    const r = runTail({ sudo: true, userns: true });
    expect(r.status).toBe(0);
    expect(r.profile).toBe(
      [
        "abi <abi/4.0>,",
        "include <tunables/global>",
        `profile agro-agent-browser ${r.home}/.agent-browser/browsers/*/chrome flags=(unconfined) {`,
        "  userns,",
        "}",
        "",
      ].join("\n"),
    );
    expect(r.calls).toContain(`apparmor_parser -r ${join(r.home, "agro-agent-browser")}`);
    expect(r.calls.findIndex((c) => c.startsWith("apparmor_parser"))).toBeLessThan(
      r.calls.indexOf("--session agro-install-check open about:blank"),
    );
    expect(r.calls.join("\n")).not.toContain("--no-sandbox");
    expect(r.stdout).toContain("agent-browser launched headless Chrome");
  });

  it("names the AppArmor profile commands and fails when restricted user namespaces block Chrome without sudo", () => {
    const r = runTail({ sudo: false, userns: true, launches: false });
    expect(r.status).toBe(1);
    expect(r.profile).toBeUndefined();
    expect(r.calls.some((c) => c.startsWith("apparmor_parser"))).toBe(false);
    expect(r.stderr).toContain(`sudo tee ${join(r.home, "agro-agent-browser")} >/dev/null <<'EOF'`);
    expect(r.stderr).toContain(
      `profile agro-agent-browser ${r.home}/.agent-browser/browsers/*/chrome flags=(unconfined) {\n  userns,\n}\nEOF\n`,
    );
    expect(r.stderr).toContain(`sudo apparmor_parser -r ${join(r.home, "agro-agent-browser")}`);
  });

  it("leaves AppArmor alone when user namespaces are unrestricted or a system browser exists", () => {
    for (const r of [runTail({ sudo: true }), runTail({ sudo: true, userns: true, browser: true })]) {
      expect(r.status).toBe(0);
      expect(r.profile).toBeUndefined();
      expect(r.calls.some((c) => c.startsWith("apparmor_parser"))).toBe(false);
    }
    const failed = runTail({ sudo: false, launches: false });
    expect(failed.stderr).not.toContain("apparmor_parser");
  });

  it("removes the downloaded browsers on uninstall and keeps the rest of ~/.agent-browser", () => {
    const dir = mkdtempSync(join(tmpdir(), "agro-agent-browser-uninstall-"));
    try {
      const prefix = join(dir, ".local");
      mkdirSync(join(prefix, "bin"), { recursive: true });
      writeFileSync(join(prefix, "bin", "agent-browser"), "");
      mkdirSync(join(dir, ".agent-browser", "browsers", "chrome-1"), { recursive: true });
      writeFileSync(join(dir, ".agent-browser", "session.config"), "");
      const argv = findTool("agent-browser")!.hostUninstallArgv!.map((part) =>
        part.split(HARNESS_PREFIX_TOKEN).join(prefix),
      );
      const r = spawnSync(argv[0], argv.slice(1), { encoding: "utf8", env: { PATH: "/usr/bin:/bin", HOME: dir } });
      expect(r.status).toBe(0);
      expect(existsSync(join(prefix, "bin", "agent-browser"))).toBe(false);
      expect(existsSync(join(dir, ".agent-browser", "browsers"))).toBe(false);
      expect(existsSync(join(dir, ".agent-browser", "session.config"))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("agent-browser is installed from the catalog, not the boot path", () => {
  const ab = findTool("agent-browser")!;
  const ENTRYPOINT = read(".devcontainer/entrypoint.sh");

  it("declares neither a build arg, an entrypoint guard, nor an agro.json key", () => {
    expect(Object.keys(ab)).not.toContain("buildArg");
    expect(Object.keys(ab)).not.toContain("entrypointGuard");
    expect(ab.kind).toBe("installable");
  });

  it("is absent from the boot path and the Dockerfile", () => {
    expect(ENTRYPOINT).not.toContain("INSTALL_AGENT_BROWSER");
    expect(ENTRYPOINT).not.toContain("agent-browser@");
    expect(read(".devcontainer/Dockerfile")).not.toContain("INSTALL_AGENT_BROWSER");
  });

  it("is the sole owner of the pinned version", () => {
    expect(ab.installArgv!.join(" ")).toContain("agent-browser@0.38.1");
  });

  it("carries every install step itself", () => {
    const argv = ab.installArgv!.join(" ");
    for (const step of [
      "pnpm add -g agent-browser@0.38.1",
      "-exec chmod +x",
      "agent-browser install --with-deps",
    ]) {
      expect(argv, step).toContain(step);
    }
  });

  it("drops log cosmetics, which would eat the exit code", () => {
    const argv = ab.installArgv!.join(" ");
    expect(argv).not.toContain("tail -5");
    expect(argv).not.toContain("[entrypoint]");
  });

  it("arms the download gate with the size the install verb quotes", () => {
    expect(ab.downloadSize).toBe("~1 GB");
    expect(ab.hostDownloadSize).toBe("~400 MB");
    expect(read(".agro/cli/src/commands/tool.ts")).toContain("downloads ${size}");
  });

  it("is reachable only through `agro tool install` — never through compose", () => {
    expect(read(".devcontainer/docker-compose.yml")).not.toContain("INSTALL_AGENT_BROWSER");
    expect(read(".agro/cli/src/lib/config-render.ts")).toContain('"INSTALL_AGENT_BROWSER"');
  });
});

describe("tailscale is installed from the catalog, not the boot path", () => {
  const ts = findTool("tailscale")!;
  const ENTRYPOINT = read(".devcontainer/entrypoint.sh");

  it("declares neither a build arg, an entrypoint guard, nor an agro.json key", () => {
    expect(Object.keys(ts)).not.toContain("buildArg");
    expect(Object.keys(ts)).not.toContain("entrypointGuard");
    expect(ts.kind).toBe("installable");
  });

  it("is absent from the boot path and the Dockerfile", () => {
    expect(ENTRYPOINT).not.toContain("INSTALL_TAILSCALE");
    expect(ENTRYPOINT).not.toContain("pkgs.tailscale.com/stable");
    expect(read(".devcontainer/Dockerfile")).not.toContain("INSTALL_TAILSCALE");
  });

  it("pins no version and no checksum", () => {
    const script = ts.installArgv!.join("\n");
    expect(script).not.toMatch(/tailscale_\d+\.\d+\.\d+_/);
    expect(script).not.toMatch(/[0-9a-f]{64}/);
    expect(script).toContain('tarball="tailscale_${version}_$arch.tgz"');
  });

  it("resolves the latest stable version and checks the published checksum", () => {
    const script = ts.installArgv!.join("\n");
    expect(script).toContain("base=https://pkgs.tailscale.com/stable");
    expect(script).toContain('"$base/?mode=json"');
    expect(script).toContain("TarballsVersion");
    expect(script).toContain('"$base/$tarball.sha256"');
    expect(script).toContain('echo "$sha  $tmp/$tarball" | sha256sum -c -');
  });

  it("is the only tool that reruns its installer when already installed", () => {
    expect(TOOL_CATALOG.filter((t) => t.updatesOnRerun === true).map((t) => t.id)).toEqual(["tailscale"]);
  });

  it("installs as the sandbox user into the home mount", () => {
    expect(ts.installUser).toBe("sandbox");
    const argv = ts.installArgv!.join(" ");
    expect(argv).toContain("NPM_USER_PREFIX");
    expect(argv).not.toContain("/usr/local/bin/tailscale");
    expect(argv).not.toContain("/usr/local/bin/tailscaled");
  });

  it("leaves the root-owned socket directory to the entrypoint", () => {
    expect(ts.installArgv!.join(" ")).not.toContain("/var/run/tailscale");
    expect(ENTRYPOINT).toContain("/var/run/tailscale");
  });

  it("never joins a tailnet — installation is not authentication", () => {
    const argv = ts.installArgv!.join(" ");
    expect(argv).not.toContain("tailscale up");
    expect(argv).not.toMatch(/(^|[^d])tailscaled\s+--tun/);
  });

  it("declares the daemon start script, and no other tool declares one", () => {
    expect(ts.startScript).toBe("scripts/tailscaled.sh");
    expect(existsSync(join(REPO_ROOT, ".agro", ts.startScript!))).toBe(true);
    expect(TOOL_CATALOG.filter((t) => t.startScript !== undefined).map((t) => t.id)).toEqual(["tailscale"]);
  });

  it("drops log cosmetics, which would eat the exit code", () => {
    const argv = ts.installArgv!.join(" ");
    expect(argv).not.toContain("[entrypoint]");
    expect(argv).not.toContain("tail -");
  });

  it("arms no download gate — the tarball is small", () => {
    expect(ts.downloadSize).toBeUndefined();
  });

  it("is reachable only through `agro tool install` — never through compose", () => {
    expect(read(".devcontainer/docker-compose.yml")).not.toContain("INSTALL_TAILSCALE");
    expect(read(".agro/cli/src/lib/config-render.ts")).toContain('"INSTALL_TAILSCALE"');
  });
});

describe("the tailscale install script resolves, verifies, and refreshes the latest stable", () => {
  const LATEST = "1.106.4";
  const OLDER = "1.100.0";
  const BASE = "https://pkgs.tailscale.com/stable";
  const JSON_URL = `${BASE}/?mode=json`;
  const TARBALL = `tailscale_${LATEST}_amd64.tgz`;
  const dirs: string[] = [];
  afterEach(() => {
    while (dirs.length > 0) rmSync(dirs.pop()!, { recursive: true, force: true });
  });

  const versionScript = (version: string): string =>
    `#!/bin/sh\necho ${version}\necho "  tailscale commit: test"\n`;

  interface Fixture {
    readonly json?: string;
    readonly sha?: (real: string) => string;
    readonly installed?: string;
  }

  function setup(fixture: Fixture = {}) {
    const dir = mkdtempSync(join(tmpdir(), "agro-tailscale-script-"));
    dirs.push(dir);
    const stub = join(dir, "stub");
    const served = join(dir, "served");
    const home = join(dir, "home");
    const prefix = join(dir, "prefix");
    const log = join(dir, "curl.log");
    const build = join(dir, "build", `tailscale_${LATEST}_amd64`);
    for (const d of [stub, served, home, build]) mkdirSync(d, { recursive: true });

    writeFileSync(join(build, "tailscale"), versionScript(LATEST), { mode: 0o755 });
    writeFileSync(join(build, "tailscaled"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    const tar = spawnSync("tar", ["-czf", join(served, TARBALL), "-C", join(dir, "build"), `tailscale_${LATEST}_amd64`]);
    expect(tar.status).toBe(0);
    const real = createHash("sha256").update(readFileSync(join(served, TARBALL))).digest("hex");
    writeFileSync(join(served, `${TARBALL}.sha256`), fixture.sha ? fixture.sha(real) : real);
    if (fixture.json !== "") {
      writeFileSync(join(served, "index.json"), fixture.json ?? `{\n\t"TarballsVersion": "${LATEST}",\n\t"Tarballs": {}\n}\n`);
    }

    writeFileSync(join(stub, "dpkg"), "#!/bin/sh\necho amd64\n", { mode: 0o755 });
    writeFileSync(
      join(stub, "curl"),
      [
        "#!/bin/sh",
        'out=""; url=""',
        'while [ $# -gt 0 ]; do',
        '  case "$1" in',
        '    -o) out="$2"; shift ;;',
        "    -*) ;;",
        '    *) url="$1" ;;',
        "  esac",
        "  shift",
        "done",
        `echo "$url" >> "${log}"`,
        'case "$url" in',
        `  "${JSON_URL}") file="${served}/index.json" ;;`,
        `  "${BASE}/"*) file="${served}/\${url#${BASE}/}" ;;`,
        "  *) exit 22 ;;",
        "esac",
        '[ -f "$file" ] || exit 22',
        'if [ -n "$out" ]; then cp "$file" "$out"; else cat "$file"; fi',
        "",
      ].join("\n"),
      { mode: 0o755 },
    );

    if (fixture.installed !== undefined) {
      mkdirSync(join(prefix, "bin"), { recursive: true });
      writeFileSync(join(prefix, "bin", "tailscale"), versionScript(fixture.installed), { mode: 0o755 });
      writeFileSync(join(prefix, "bin", "tailscaled"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    }

    const script = join(dir, "install.sh");
    writeFileSync(script, findTool("tailscale")!.installArgv![2]);

    const run = () =>
      spawnSync("bash", [script], {
        env: { PATH: `${stub}:/usr/bin:/bin`, HOME: home, NPM_USER_PREFIX: prefix },
        encoding: "utf8",
      });
    const urls = (): string[] => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : []);
    const tarballFetched = (): boolean => urls().some((u) => u.endsWith(".tgz"));
    const installedVersion = (): string | undefined => {
      const bin = join(prefix, "bin", "tailscale");
      if (!existsSync(bin)) return undefined;
      return spawnSync(bin, ["--version"], { encoding: "utf8" }).stdout.split("\n")[0];
    };
    return { run, urls, tarballFetched, installedVersion, prefix, home };
  }

  it("installs the latest stable into the prefix on a fresh install", () => {
    const t = setup();
    const r = t.run();
    expect(r.status, r.stderr).toBe(0);
    expect(t.urls()).toEqual([JSON_URL, `${BASE}/${TARBALL}`, `${BASE}/${TARBALL}.sha256`]);
    expect(t.installedVersion()).toBe(LATEST);
    expect(existsSync(join(t.prefix, "bin", "tailscaled"))).toBe(true);
    expect(existsSync(join(t.home, ".tailscale"))).toBe(true);
    expect(r.stdout).not.toContain("updated tailscale");
  });

  it("updates an older install and asks for a tailscaled restart", () => {
    const t = setup({ installed: OLDER });
    const r = t.run();
    expect(r.status, r.stderr).toBe(0);
    expect(t.installedVersion()).toBe(LATEST);
    expect(r.stdout).toContain(`updated tailscale ${OLDER} to ${LATEST}; restart tailscaled to run it`);
  });

  it("downloads nothing and exits 0 when the latest stable is installed", () => {
    const t = setup({ installed: LATEST });
    const r = t.run();
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain(`tailscale ${LATEST} is the latest stable`);
    expect(t.tarballFetched()).toBe(false);
    expect(t.urls()).toEqual([JSON_URL]);
  });

  it("refuses a tarball that does not match the published checksum", () => {
    const t = setup({ installed: OLDER, sha: () => "0".repeat(64) });
    const r = t.run();
    expect(r.status).not.toBe(0);
    expect(t.installedVersion()).toBe(OLDER);
  });

  it("refuses a published checksum that is not 64 hex characters", () => {
    const t = setup({ sha: () => "<html>not found</html>" });
    const r = t.run();
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain(`${BASE}/${TARBALL}.sha256`);
    expect(t.installedVersion()).toBeUndefined();
  });

  it.each([
    ["an unparseable version", '{"TarballsVersion": "latest"}'],
    ["a failed request", ""],
  ])("refuses %s on a fresh install before any tarball download", (_case, json) => {
    const t = setup({ json });
    const r = t.run();
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain(JSON_URL);
    expect(t.tarballFetched()).toBe(false);
    expect(t.installedVersion()).toBeUndefined();
  });
  it.each([
    ["an unparseable version", '{"TarballsVersion": "latest"}'],
    ["a failed request", ""],
  ])("keeps an installed tailscale and exits 0 on %s", (_case, json) => {
    const t = setup({ json, installed: OLDER });
    const r = t.run();
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).toContain(`could not resolve the latest stable Tailscale version from ${JSON_URL}; keeping tailscale ${OLDER}`);
    expect(t.tarballFetched()).toBe(false);
    expect(t.installedVersion()).toBe(OLDER);
  });

  it("keeps an installed tailscale that is newer than the latest stable", () => {
    const t = setup({ installed: "1.110.0" });
    const r = t.run();
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain(`tailscale 1.110.0 is newer than the latest stable ${LATEST}; keeping it`);
    expect(t.tarballFetched()).toBe(false);
    expect(t.installedVersion()).toBe("1.110.0");
  });
});

describe("code-server installs a pinned release for the invoking user", () => {
  const cs = findTool("code-server")!;
  const script = cs.installArgv!.join("\n");
  const VERSION = "4.129.0";
  const SHA_AMD64 = "889b09ff3a167a293f53cb68a5a7f38dbab6bd2b50d7a5951c757e56ba51a2b0";
  const SHA_ARM64 = "62f7886018923a18cc16112ccfbcd51aee80f8e0c1bb7abc48773d1fd32a7617";

  it("is an installable, host-capable tool that installs without root", () => {
    expect(cs.kind).toBe("installable");
    expect(cs.hostCapable).toBe(true);
    expect(cs.hostInstallUser).toBeUndefined();
    expect(cs.installUser).toBe("sandbox");
    expect(cs.hostInstallArgv).toBeUndefined();
    expect(script).not.toContain("sudo");
  });

  it("pins the release and both tarball checksums", () => {
    expect(script).toContain(`version=${VERSION}`);
    expect(script).toContain(
      "https://github.com/coder/code-server/releases/download/v$version/code-server-$version-linux-$arch.tar.gz",
    );
    expect(script).toContain(`amd64) sha=${SHA_AMD64} ;;`);
    expect(script).toContain(`arm64) sha=${SHA_ARM64} ;;`);
    expect(script).toContain("sha256sum -c -");
  });

  it("refuses an unpinned architecture by name", () => {
    expect(script).toContain('*) echo "no pinned code-server build for $arch" >&2; exit 1 ;;');
  });

  it("extracts under lib and links the launcher into bin", () => {
    expect(script).toContain('prefix="${NPM_USER_PREFIX:-$HOME/.local}"');
    expect(script).toContain('dest="$prefix/lib/code-server-$version"');
    expect(script).toContain('ln -sfn "$dest/bin/code-server" "$prefix/bin/code-server"');
  });

  it("fails the install unless the linked launcher reports the pinned version", () => {
    expect(script).toContain('"$prefix/bin/code-server" --version | grep -q "^$version "');
  });

  it("removes the link and the extracted release", () => {
    expect(cs.uninstallArgv).toEqual([
      "rm",
      "-rf",
      `${HARNESS_PREFIX_TOKEN}/bin/code-server`,
      `${HARNESS_PREFIX_TOKEN}/lib/code-server-${VERSION}`,
    ]);
    expect(cs.hostUninstallArgv).toBeUndefined();
  });
});

describe("ffmpeg installs a pinned static build for the invoking user", () => {
  const ff = findTool("ffmpeg");
  const script = ff?.installArgv?.join("\n") ?? "";
  const RELEASE = "b6.1.1";
  const SHAS = {
    "ffmpeg-linux-x64.gz": "bfe8a8fc511530457b528c48d77b5737527b504a3797a9bc4866aeca69c2dffa",
    "ffprobe-linux-x64.gz": "25d9b6ccb05e3d9de9e04e31e2506d8dd7f9f0418981965ac6df12e8d3afd067",
    "ffmpeg-linux-arm64.gz": "754a678672298bc68156adff58aa7385a592c2b30b1d0ae8750c45c915c4bac0",
    "ffprobe-linux-arm64.gz": "2ab6aba60ee84412dff9188720703376cb4e7aaf7e0b5e43aa8249f2acae5bf8",
  };

  it("is an installable, host-capable tool that installs without root", () => {
    expect(ff).toMatchObject({
      kind: "installable",
      binary: "ffmpeg",
      hostCapable: true,
      installUser: "sandbox",
      docsPath: "docs/installation.md",
    });
    expect(ff?.hostInstallUser).toBeUndefined();
    expect(ff?.hostInstallArgv).toBeUndefined();
    expect(ff?.installArgv?.slice(0, 2)).toEqual(["bash", "-lc"]);
    expect(script).not.toContain("sudo");
  });

  it("pins one immutable release and checks all four archive checksums", () => {
    expect(script).toContain(`release=${RELEASE}`);
    expect(script).toContain(
      "https://github.com/eugeneware/ffmpeg-static/releases/download/$release/$name-linux-$arch.gz",
    );
    expect(script).toContain("  amd64) arch=x64; ffmpeg_sha=" + SHAS["ffmpeg-linux-x64.gz"] + "; ffprobe_sha=" + SHAS["ffprobe-linux-x64.gz"] + " ;;");
    expect(script).toContain("  arm64) arch=arm64; ffmpeg_sha=" + SHAS["ffmpeg-linux-arm64.gz"] + "; ffprobe_sha=" + SHAS["ffprobe-linux-arm64.gz"] + " ;;");
    expect(script).toContain("sha256sum -c -");
  });

  it("refuses an unpinned architecture by name", () => {
    expect(script).toContain('*) echo "no pinned FFmpeg build for $(dpkg --print-architecture)" >&2; exit 1 ;;');
  });

  it("installs ffmpeg and ffprobe into the user prefix", () => {
    expect(script).toContain('prefix="${NPM_USER_PREFIX:-$HOME/.local}"');
    expect(script).toContain('install -m 0755 "$tmp/$name" "$prefix/bin/$name"');
    expect(script).toContain("for name in ffmpeg ffprobe; do");
  });

  it("fails the install when the build has no libx264 encoder", () => {
    expect(script).toContain('if ! "$prefix/bin/ffmpeg" -hide_banner -encoders | grep -qw libx264; then');
    expect(script.indexOf("grep -qw libx264")).toBeLessThan(script.lastIndexOf("exit 1"));
  });

  it("exits 1 when the installed ffmpeg lists no libx264 encoder", () => {
    const check = script.slice(script.indexOf('if ! "$prefix/bin/ffmpeg"'));
    const dir = mkdtempSync(join(tmpdir(), "agro-ffmpeg-encoders-"));
    try {
      mkdirSync(join(dir, "bin"));
      writeFileSync(join(dir, "bin", "ffmpeg"), "#!/bin/sh\necho ' V....D libvpx  libvpx VP8 (codec vp8)'\n");
      chmodSync(join(dir, "bin", "ffmpeg"), 0o755);
      const r = spawnSync("/bin/bash", ["-c", `set -e\nprefix=${dir}\n${check}`], { encoding: "utf8" });
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("libx264");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("probes the version with the flag ffmpeg accepts", () => {
    expect(ff?.versionArgv).toEqual(["ffmpeg", "-version"]);
  });

  it("removes both binaries and nothing else", () => {
    expect(ff?.uninstallArgv).toEqual([
      "rm",
      "-rf",
      `${HARNESS_PREFIX_TOKEN}/bin/ffmpeg`,
      `${HARNESS_PREFIX_TOKEN}/bin/ffprobe`,
    ]);
    expect(ff?.hostUninstallArgv).toBeUndefined();
  });

  it("arms no download gate, because each architecture downloads about 55 MB", () => {
    expect(ff?.downloadSize).toBeUndefined();
  });

  it("leaves the agent-browser pin unchanged", () => {
    expect(findTool("agent-browser")!.installArgv!.join(" ")).toContain("agent-browser@0.38.1");
  });
});

describe("docker-engine installs Docker Engine on an Ubuntu host as root", () => {
  const dk = findTool("docker-engine")!;
  const script = dk.hostInstallArgv!.join("\n");
  const FINGERPRINT = "9DC858229FC7DD38854AE2D88D81803C0EBFCD88";

  it("is a host-only, root-level installable tool", () => {
    expect(dk.kind).toBe("installable");
    expect(dk.binary).toBe("docker");
    expect(dk.hostCapable).toBe(true);
    expect(dk.hostInstallUser).toBe("root");
    expect(dk.installArgv).toBeUndefined();
    expect(dk.hostInstallArgv!.slice(0, 2)).toEqual(["bash", "-lc"]);
    expect(dk.uninstallArgv).toBeNull();
  });

  it("refuses the sandbox by naming access.dockerSocket", () => {
    const reason = dk.notInstallableReason!("agro");
    expect(reason).toContain("access.dockerSocket");
    expect(reason).toContain("agro tool install docker-engine --host");
  });

  it("verifies the engine, the compose plugin, the enabled service and the docker group", () => {
    const verify = dk.verifyArgv.join(" ");
    expect(verify).toContain("command -v docker >/dev/null");
    expect(verify).toContain("docker compose version >/dev/null");
    expect(verify).toContain("systemctl is-enabled --quiet docker");
    expect(verify).toContain('id -nG "${SUDO_USER:-$(id -un)}"');
  });

  it("refuses a host that is not Ubuntu", () => {
    expect(script).toContain(". /etc/os-release");
    expect(script).toContain('if [ "${ID:-}" != ubuntu ]; then');
  });

  it("trusts Docker's repository key only after checking its fingerprint", () => {
    expect(script).toContain("install -m 0755 -d /etc/apt/keyrings");
    expect(script).toContain(
      'curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o "$tmp/docker.asc"',
    );
    expect(script).toContain(`fingerprint=${FINGERPRINT}`);
    expect(script).toContain('gpg --homedir "$tmp" --show-keys --with-colons "$tmp/docker.asc"');
    const check = script.indexOf('if [ "$actual" != "$fingerprint" ]; then');
    const trust = script.indexOf('install -m 0644 "$tmp/docker.asc" /etc/apt/keyrings/docker.asc');
    expect(check).toBeGreaterThan(-1);
    expect(trust).toBeGreaterThan(check);
  });

  it("installs the five packages from the signed Docker repository", () => {
    expect(script).toContain(
      'echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${UBUNTU_CODENAME:-$VERSION_CODENAME} stable" > /etc/apt/sources.list.d/docker.list',
    );
    expect(script).toContain(
      "apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin",
    );
  });

  it("adds the invoking user to the docker group and enables the service", () => {
    expect(script).toContain('user="${SUDO_USER:-$(id -un)}"');
    expect(script).toContain('usermod -aG docker "$user"');
    expect(script).toContain("systemctl enable --now docker");
  });

  it("runs as root through the CLI and never calls sudo itself", () => {
    expect(script).toContain("set -e");
    expect(script).not.toContain("sudo ");
  });
});

describe.each(["docker-engine", "desktop"])("%s waits for the dpkg lock", (id) => {
  const script = findTool(id)!.hostInstallArgv![2];

  it("sets a dpkg lock timeout before the first apt-get call", () => {
    const config = script.indexOf('export APT_CONFIG="$tmp/apt.conf"');
    expect(script).toContain("printf 'DPkg::Lock::Timeout \"600\";\\n' > \"$tmp/apt.conf\"");
    expect(config).toBeGreaterThan(-1);
    expect(config).toBeLessThan(script.indexOf("apt-get "));
  });

  it("retries apt-get update while another process holds the lists lock", () => {
    expect(script).toContain(
      "apt_update() { for _ in $(seq 60); do apt-get update && return 0; sleep 10; done; return 1; }",
    );
    expect(script.split("\n").filter((line) => /^\s*apt-get update/.test(line))).toEqual([]);
  });
});

describe("desktop serves XFCE over XRDP through Tailscale only", () => {
  const dt = findTool("desktop")!;
  const script = dt.hostInstallArgv![2];
  const RULES = "/etc/xrdp/agro-tailscale-only.nft";
  const DROP_IN = "/etc/systemd/system/xrdp.service.d/agro-tailscale-only.conf";

  it("is a host-only, root-level installable tool", () => {
    expect(dt.kind).toBe("installable");
    expect(dt.binary).toBe("xrdp");
    expect(dt.hostCapable).toBe(true);
    expect(dt.hostInstallUser).toBe("root");
    expect(dt.installArgv).toBeUndefined();
    expect(dt.hostInstallArgv!.slice(0, 2)).toEqual(["bash", "-lc"]);
    expect(dt.uninstallArgv).toBeNull();
    expect(dt.notInstallableReason!("agro")).toContain("agro tool install desktop --host");
  });

  it("verifies the package, the enabled service, the Tailscale guard and the session file", () => {
    const verify = dt.verifyArgv.join(" ");
    expect(verify).toContain("command -v xrdp >/dev/null");
    expect(verify).toContain("systemctl is-enabled --quiet xrdp");
    expect(verify).toContain(
      "{ systemctl is-enabled --quiet tailscaled || systemctl is-enabled --quiet agro-tailscaled; }",
    );
    expect(verify).toContain(`test -f ${DROP_IN}`);
    expect(verify).toContain('grep -qx xfce4-session "$HOME/.xsession"');
  });

  describe.each([
    { enabled: ["tailscaled"], status: 0 },
    { enabled: ["agro-tailscaled"], status: 0 },
    { enabled: [], status: 1 },
  ])("the Tailscale verify clause with $enabled enabled", ({ enabled, status }) => {
    const dirs: string[] = [];
    afterEach(() => {
      while (dirs.length > 0) rmSync(dirs.pop()!, { recursive: true, force: true });
    });

    it(`exits ${status}`, () => {
      const clause = dt.verifyArgv[2].split(" && ").find((c) => c.includes("tailscaled"))!;
      const dir = mkdtempSync(join(tmpdir(), "agro-desktop-verify-"));
      dirs.push(dir);
      const units = enabled.map((u) => `"is-enabled --quiet ${u}"`).join(" ");
      writeFileSync(
        join(dir, "systemctl"),
        `#!/bin/sh\nfor u in ${units}; do [ "$*" = "$u" ] && exit 0; done\nexit 1\n`,
      );
      chmodSync(join(dir, "systemctl"), 0o755);
      const r = spawnSync("/bin/bash", ["-c", clause], { env: { PATH: dir }, encoding: "utf8" });
      expect(r.status).toBe(status);
    });
  });

  describe("system Tailscale", () => {
    const KEYRING = "/usr/share/keyrings/tailscale-archive-keyring.gpg";
    const guard =
      "if ! systemctl cat tailscaled.service >/dev/null 2>&1 && ! systemctl cat agro-tailscaled.service >/dev/null 2>&1; then";
    const enable = "systemctl cat agro-tailscaled.service >/dev/null 2>&1 || systemctl enable --now tailscaled";
    const block = script.slice(script.indexOf(guard), script.indexOf(enable) + enable.length);
    const dirs: string[] = [];
    afterEach(() => {
      while (dirs.length > 0) rmSync(dirs.pop()!, { recursive: true, force: true });
    });

    it("no longer asks for a user-level tailscale", () => {
      expect(script).not.toContain("agro tool install tailscale --host");
      expect(script).not.toContain(".local/bin/tailscale");
    });

    it("trusts Tailscale's repository key only after checking its fingerprint", () => {
      expect(block).toContain("fingerprint=2596A99EAAB33821893C0A79458CA832957F5868");
      expect(block).toContain(
        'curl -fsSL "https://pkgs.tailscale.com/stable/ubuntu/$codename.noarmor.gpg" -o "$tmp/tailscale.gpg"',
      );
      expect(block).toContain('gpg --homedir "$tmp" --show-keys --with-colons "$tmp/tailscale.gpg"');
      const check = block.indexOf('if [ "$actual" != "$fingerprint" ]; then');
      const trust = block.indexOf(`install -m 0644 "$tmp/tailscale.gpg" ${KEYRING}`);
      expect(check).toBeGreaterThan(-1);
      expect(trust).toBeGreaterThan(check);
    });

    it("installs the tailscale package from the signed repository and enables tailscaled", () => {
      expect(block).toContain(
        `echo "deb [signed-by=${KEYRING}] https://pkgs.tailscale.com/stable/ubuntu $codename main" > /etc/apt/sources.list.d/tailscale.list`,
      );
      expect(block.indexOf("apt-get install -y tailscale")).toBeGreaterThan(
        block.indexOf("/etc/apt/sources.list.d/tailscale.list"),
      );
      expect(block.endsWith(`fi\n${enable}`)).toBe(true);
    });

    it("comes before the nftables guard and the desktop packages", () => {
      const end = script.indexOf(enable);
      expect(script.indexOf(guard)).toBeGreaterThan(script.indexOf("apt-get install -y ca-certificates curl gnupg nftables"));
      expect(end).toBeLessThan(script.indexOf("cat > /etc/xrdp/agro-tailscale-only.nft"));
      expect(end).toBeLessThan(script.indexOf("apt-get install -y xfce4"));
    });

    function runBlock(units: string[]): string[] {
      const dir = mkdtempSync(join(tmpdir(), "agro-desktop-tailscale-"));
      dirs.push(dir);
      const log = join(dir, "calls.log");
      for (const cmd of ["curl", "gpg", "install", "apt-get"]) {
        writeFileSync(join(dir, cmd), `#!/bin/sh\necho "${cmd} $*" >> "${log}"\n`);
        chmodSync(join(dir, cmd), 0o755);
      }
      const present = units.map((u) => `"cat ${u}"`).join(" ");
      writeFileSync(
        join(dir, "systemctl"),
        `#!/bin/sh\necho "systemctl $*" >> "${log}"\ncase "$1" in cat) for u in ${present}; do [ "$*" = "$u" ] && exit 0; done; exit 1 ;; esac\n`,
      );
      chmodSync(join(dir, "systemctl"), 0o755);
      const r = spawnSync("/bin/bash", ["-c", `set -e\n${block}`], {
        env: { PATH: dir, codename: "noble", tmp: dir },
        encoding: "utf8",
      });
      expect(r.status, r.stderr).toBe(0);
      return readFileSync(log, "utf8").trim().split("\n");
    }

    it("skips the repository and package when the tailscaled unit already exists", () => {
      expect(runBlock(["tailscaled.service"])).toEqual([
        "systemctl cat tailscaled.service",
        "systemctl cat agro-tailscaled.service",
        "systemctl enable --now tailscaled",
      ]);
    });

    it("installs no apt daemon and enables no tailscaled when agro-tailscaled exists", () => {
      expect(runBlock(["agro-tailscaled.service"])).toEqual([
        "systemctl cat tailscaled.service",
        "systemctl cat agro-tailscaled.service",
        "systemctl cat agro-tailscaled.service",
      ]);
    });
  });

  it("refuses a host that is not Ubuntu", () => {
    expect(script).toContain(". /etc/os-release");
    expect(script).toContain('if [ "${ID:-}" != ubuntu ]; then');
  });

  it("installs the four runbook packages (step 3)", () => {
    expect(script).toContain("apt-get install -y xfce4 xfce4-goodies xrdp xorgxrdp");
  });

  it("writes xfce4-session to the invoking user's ~/.xsession with their ownership (step 4)", () => {
    expect(script).toContain('user="${SUDO_USER:-$(id -un)}"');
    expect(script).toContain('home="$(getent passwd "$user" | cut -d: -f6)"');
    expect(script).toContain(`printf '%s\\n' xfce4-session > "$home/.xsession"`);
    expect(script).toContain('chown "$user:$(id -gn "$user")" "$home/.xsession"');
  });

  it("adds xrdp to ssl-cert and enables xrdp (step 6)", () => {
    expect(script).toContain("adduser xrdp ssl-cert");
    expect(script).toContain("systemctl enable xrdp");
    expect(script).toContain("systemctl restart xrdp");
    expect(script).toContain("systemctl is-active --quiet xrdp");
  });

  it("refuses 3389 on every interface but Tailscale and loopback, before xrdp exists", () => {
    expect(script).toContain(`cat > ${RULES} <<'EOF'`);
    expect(script).toContain("table inet agro_xrdp {");
    expect(script).toContain('iifname { "lo", "tailscale0" } accept');
    expect(script).toContain("tcp dport 3389 reject with tcp reset");
    const load = script.indexOf(`nft -f ${RULES}`);
    expect(load).toBeGreaterThan(-1);
    expect(load).toBeLessThan(script.indexOf("apt-get install -y xfce4"));
  });

  it("reloads the guard every time xrdp starts, so it holds across reboots", () => {
    expect(script).toContain(
      `printf '[Service]\\nExecStartPre=%s -f ${RULES}\\n' "$(command -v nft)" > ${DROP_IN}`,
    );
    expect(script.indexOf(DROP_IN)).toBeLessThan(script.indexOf("apt-get install -y xfce4"));
  });

  it("changes no SSH rule, no ufw state, and sets no password (step 5 is left to the operator)", () => {
    expect(script).not.toMatch(/\bufw\b/);
    expect(script).not.toMatch(/\b22\b/);
    expect(script).not.toMatch(/\bssh/i);
    expect(script).not.toMatch(/chpasswd|usermod -p/);
    expect(script.split("\n").filter((l) => /\bpasswd\b/.test(l) && !l.includes("getent passwd"))).toEqual([
      'echo "  sudo passwd $user"',
    ]);
  });

  it("ends by printing the two remaining operator steps", () => {
    expect(script.split("\n").slice(-3)).toEqual([
      'echo "The desktop is installed. Two steps remain:"',
      'echo "  sudo tailscale up"',
      'echo "  sudo passwd $user"',
    ]);
  });
});

describe("baked-in tools", () => {
  it("declare no install argv — the installer must not invent one", () => {
    for (const t of TOOL_CATALOG) {
      if (t.kind !== "baked-in") continue;
      expect(t.installArgv, t.id).toBeUndefined();
      expect(t.notInstallableReason, t.id).toBeTruthy();
    }
  });

  it("are each actually in the Dockerfile", () => {
    const dockerfile = read(".devcontainer/Dockerfile");
    const baked = TOOL_CATALOG.filter((t) => t.kind === "baked-in");
    expect(baked.length, "no baked-in tool left to check").toBeGreaterThan(0);
    for (const t of baked) {
      expect(dockerfile, t.id).toContain(t.binary);
    }
  });

  it("no longer claims herdr or cloudflared", () => {
    for (const id of ["herdr", "cloudflared"]) {
      expect(findTool(id)!.kind, id).toBe("installable");
    }
  });
});

describe("installable entries stay out of the image", () => {
  const dockerfileCode = read(".devcontainer/Dockerfile")
    .split("\n")
    .filter((line) => !/^\s*#/.test(line))
    .join("\n");

  function fingerprints(argv: readonly string[]): string[] {
    const text = argv.join(" ");
    const found = new Set<string>([
      ...(text.match(/https:\/\/[a-z0-9.-]+(\/[A-Za-z0-9._-]+){1,2}/g) ?? []),
      ...(text.match(/[A-Za-z0-9@._/-]+@\d+\.\d+\.\d+/g) ?? []),
    ]);
    if (argv[0] === "npm") {
      const pkg = argv.filter((a) => !a.startsWith("-") && !["npm", "install", HARNESS_PREFIX_TOKEN].includes(a)).at(-1);
      if (pkg) found.add(pkg);
    }
    return [...found];
  }

  const userLevel = [
    ...HARNESS_CATALOG.filter((h) => h.kind === "installable").map((h) => ({ id: h.id, argv: h.installArgv, binary: undefined })),
    ...TOOL_CATALOG.filter((t) => t.kind === "installable" && t.hostInstallUser !== "root").map((t) => ({
      id: t.id,
      argv: t.installArgv ?? [],
      binary: t.binary,
    })),
  ];

  it("covers user-level installable harnesses and tools", () => {
    expect(userLevel.length).toBeGreaterThan(HARNESS_CATALOG.filter((h) => h.kind === "installable").length);
  });

  it.each(userLevel)("$id is installed only by its install verb", ({ id, argv, binary }) => {
    const prints = fingerprints(argv);
    expect(prints, `${id} yields no package or download fingerprint`).not.toEqual([]);
    for (const print of prints) expect(dockerfileCode, `${id} is baked into the image via ${print}`).not.toContain(print);
    if (binary) {
      expect(dockerfileCode).not.toMatch(new RegExp(`(install|cp|mv|ln)[^#\\n]*/bin/${binary}\\b`));
    }
  });
});
