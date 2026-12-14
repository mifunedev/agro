import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../../..");
const SCRIPT = join(ROOT, ".agro", "scripts", "cli-first-install-smoke.sh");
const WORKFLOW = join(ROOT, ".github", "workflows", "sandbox-boot-guard.yml");
const RETIRED_VERB = /agro (sandbox|stop|logs|ps)\b|agro_cmd|\bsandbox install\b/;

const STUBBED = ["agro", "npm", "docker", "fnm"];

const cleanups: string[] = [];
let stubs: { dir: string; log: string };

beforeEach(() => {
  const dir = mkdtempSync(join(tmpdir(), "cli-first-stubs-"));
  cleanups.push(dir);
  const log = join(dir, "calls.log");
  for (const name of STUBBED) {
    const stub = join(dir, name);
    writeFileSync(stub, `#!/bin/sh\nprintf '%s %s\\n' ${name} "$*" >> ${JSON.stringify(log)}\nexit 97\n`);
    chmodSync(stub, 0o755);
  }
  stubs = { dir, log };
});

afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
});

function stubCalls(): string {
  return existsSync(stubs.log) ? readFileSync(stubs.log, "utf8") : "";
}

function run(args: string[], env: Record<string, string> = {}, opts: { prepend?: string; hostEnv?: boolean } = {}) {
  const path = [opts.prepend, stubs.dir, process.env.PATH ?? ""].filter((part) => part !== undefined).join(":");
  return spawnSync("bash", [SCRIPT, ...args], {
    encoding: "utf8",
    env: {
      ...(opts.hostEnv === false ? {} : process.env),
      ...env,
      PATH: path,
    },
  });
}

describe("cli-first-install-smoke.sh", () => {
  const source = readFileSync(SCRIPT, "utf8");

  it("is an executable strict bash script that parses", () => {
    expect(statSync(SCRIPT).mode & 0o111).not.toBe(0);
    expect(source.startsWith("#!/usr/bin/env bash\n")).toBe(true);
    expect(source).toContain("set -euo pipefail");
    expect(source).toContain('if [ ! -f "$home/.profile" ]; then');
    expect(source).toContain('cd "$cli_dir"');
    expect(source).toContain("    agro-*.tgz)");
    expect(source).toContain("mifune-agro-*.tgz");
    expect(source).toContain('echo "node_after=$(command -v node) version=$(node --version)"');
    const parsed = spawnSync("bash", ["-n", SCRIPT], { encoding: "utf8" });
    expect(parsed.status, parsed.stderr).toBe(0);
  });

  it("calls no retired lifecycle verb and no docker command", () => {
    expect(source).not.toMatch(RETIRED_VERB);
    expect(source).not.toMatch(/^\s*docker\s/m);
    expect(source).not.toMatch(/\$\(docker\s|\bdocker (exec|inspect|ps|rm|volume)\b/);
  });

  it("prints the argument contract for the pack and bootstrap phases only", () => {
    const help = run(["--help"]);
    expect(help.status).toBe(0);
    for (const item of ["--phase", "--workdir", "--bundle", "--bootstrap-without-node", "--cleanup-only", "--keep", "pack", "bootstrap"]) {
      expect(help.stdout).toContain(item);
    }
    for (const item of ["--image", "--require-docker", "--name-prefix", "seed", "recreate"]) {
      expect(help.stdout).not.toContain(item);
    }
    expect(help.stdout).not.toMatch(RETIRED_VERB);
    expect(stubCalls()).toBe("");
  });

  it.each(["seed", "recreate", "all"])("refuses the retired phase %s", (phase) => {
    const result = run(["--phase", phase]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(`invalid --phase '${phase}'`);
    expect(stubCalls()).toBe("");
  });

  it("refuses an option of the retired phases", () => {
    const result = run(["--phase", "pack", "--image", "candidate:sha"]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("unknown argument: --image");
    expect(stubCalls()).toBe("");
  });

  it("refuses unscoped cleanup", () => {
    const missing = run(["--cleanup-only", "--workdir", join(tmpdir(), `cli-first-missing-${process.pid}-${Date.now()}`)]);
    expect(missing.status).not.toBe(0);
    expect(missing.stderr).toContain("refusing unscoped cleanup");

    const workdir = mkdtempSync(join(tmpdir(), "cli-first-unscoped-"));
    cleanups.push(workdir);
    writeFileSync(join(workdir, "manifest"), "");
    const flagged = run(["--cleanup-only", "--workdir", workdir], { CLI_FIRST_CLEANUP_SCOPE: "unscoped" });
    expect(flagged.status).not.toBe(0);
    expect(flagged.stderr).toContain("refusing unscoped cleanup");
    expect(stubCalls()).toBe("");
  });

  it("refuses a manifest kind that names a container resource", () => {
    const workdir = mkdtempSync(join(tmpdir(), "cli-first-kind-"));
    cleanups.push(workdir);
    writeFileSync(join(workdir, "manifest"), "container\tcid-1\n");
    const result = run(["--cleanup-only", "--workdir", workdir]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("refusing unknown manifest kind 'container'");
    expect(stubCalls()).toBe("");
  });

  it("refuses --bootstrap-without-node when node is present", () => {
    const dir = mkdtempSync(join(tmpdir(), "cli-first-no-node-"));
    cleanups.push(dir);
    const bundle = join(dir, "agro.js");
    writeFileSync(bundle, '#!/usr/bin/env node\nconsole.log("9.9.9")\n');
    const result = run(["--phase", "bootstrap", "--bundle", bundle, "--bootstrap-without-node"]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("bootstrap-without-node requires node to be absent");
    expect(stubCalls()).toBe("");
  });

  it.each([
    { pinned: true },
    { pinned: false },
  ])("verifies the bootstrap install against the bundle (pinned=$pinned)", ({ pinned }) => {
    const dir = mkdtempSync(join(tmpdir(), "cli-first-bootstrap-"));
    cleanups.push(dir);
    const bundle = join(dir, "agro.js");
    writeFileSync(bundle, '#!/usr/bin/env node\nconsole.log("9.9.9")\n');
    const fnmDir = join(dir, "fnm");
    const nodeBinDir = join(fnmDir, "node-versions", "v22.0.0", "installation", "bin");
    mkdirSync(nodeBinDir, { recursive: true });
    const nodeWrapper = join(nodeBinDir, "node");
    writeFileSync(nodeWrapper, `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} "$@"\n`);
    chmodSync(nodeWrapper, 0o755);
    const fnmBinary = join(fnmDir, "fnm");
    const fnmShellBin = join(dir, "fnm-shell", "bin");
    mkdirSync(fnmShellBin, { recursive: true });
    symlinkSync(nodeWrapper, join(fnmShellBin, "node"));
    writeFileSync(fnmBinary, `#!/bin/sh\necho 'export PATH="${fnmShellBin}:$PATH"'\n`);
    chmodSync(fnmBinary, 0o755);
    const workdir = join(dir, "work");
    mkdirSync(workdir);
    const result = run(
      ["--phase", "bootstrap", "--workdir", workdir, "--bundle", bundle, "--keep"],
      { FNM_DIR: pinned ? fnmDir : join(dir, "absent-fnm") },
      { prepend: nodeBinDir, hostEnv: false },
    );
    expect(result.status, result.stderr + result.stdout).toBe(0);
    expect(stubCalls()).toBe("");
    expect(result.stdout).toContain("bootstrap_version=9.9.9");
    const home = join(workdir, "bootstrap-home");
    const link = join(home, ".local", "share", "agro", "node");
    const installed = readFileSync(join(home, ".local", "bin", "agro"), "utf8");
    if (pinned) {
      expect(installed.split("\n")[0]).toBe(`#!${link}`);
      expect(readlinkSync(link)).toBe(realpathSync(nodeWrapper));
      expect(result.stdout).toContain(`pinned_node=${link}`);
      expect(result.stdout).toContain(`node_after=${join(fnmShellBin, "node")} version=${process.version}`);
    } else {
      expect(installed).toBe(readFileSync(bundle, "utf8"));
      expect(result.stdout).not.toContain("pinned_node=");
    }
  });

  it("checks the pinned shebang, the bundle body, and an env -i run", () => {
    expect(source).toContain('cmp -s "$BUNDLE" "$installed"');
    expect(source).toContain('cmp -s <(tail -n +2 "$BUNDLE") <(tail -n +2 "$installed")');
    expect(source).toContain('env -i HOME="$home" PATH=/usr/bin:/bin "$installed" --version');
  });

  it("is wired into sandbox-boot-guard.yml for the pack and bootstrap phases", () => {
    const workflow = readFileSync(WORKFLOW, "utf8");
    expect(workflow).toContain("cli-first-install-smoke.sh");
    expect(workflow).toContain("--bootstrap-without-node");
    expect(workflow).toContain("debian:bookworm-slim");
    expect(workflow).toContain("set -o pipefail");
    expect(workflow).toMatch(/cli-first-install-smoke\.sh \\\n\s+--phase pack\b/);
    expect(workflow).not.toMatch(/cli-first-install-smoke\.sh[^\n]*\\\n(\s+[^\n]*\\\n)*\s+--(image|require-docker)\b/);
    expect(workflow).not.toContain("--phase all");
    expect(workflow).not.toContain("ghcr.io/mifunedev/agro:latest");
    expect(workflow).not.toMatch(/cli-first-install-smoke[\s\S]*continue-on-error/);
  });

  it.each([
    { tarball: "agro-0.9.0.tgz", accepted: false },
    { tarball: "mifune-agro-0.9.0.tgz", accepted: true },
  ])("checks npm pack output $tarball (accepted=$accepted)", ({ tarball, accepted }) => {
    const dir = mkdtempSync(join(tmpdir(), "cli-first-pack-"));
    cleanups.push(dir);
    const bin = join(dir, "bin");
    mkdirSync(bin);
    const bundle = join(dir, "agro.js");
    writeFileSync(bundle, "#!/usr/bin/env node\nconsole.log(\"9.9.9\")\n");
    chmodSync(bundle, 0o755);
    writeFileSync(
      join(bin, "npm"),
      [
        "#!/usr/bin/env bash",
        "set -euo pipefail",
        'if [ "$1" = "pack" ]; then',
        "  dest=",
        "  prev=",
        '  for a in "$@"; do',
        '    if [ "$prev" = "--pack-destination" ]; then dest="$a"; fi',
        '    prev="$a"',
        "  done",
        '  [ -n "$dest" ] || dest="."',
        `  : > "$dest/${tarball}"`,
        `  echo ${tarball}`,
        "  exit 0",
        "fi",
        'if [ "$1" = "install" ]; then',
        '  mkdir -p "$4/bin"',
        `  cp ${JSON.stringify(bundle)} "$4/bin/agro"`,
        "fi",
        "exit 0",
        "",
      ].join("\n"),
      "utf8",
    );
    chmodSync(join(bin, "npm"), 0o755);
    const workdir = join(dir, "work");
    mkdirSync(workdir);
    const result = run(
      ["--phase", "pack", "--workdir", workdir, "--bundle", bundle, "--keep"],
      {},
      { prepend: bin },
    );
    expect(stubCalls()).toBe("");
    if (accepted) {
      expect(result.status, result.stderr + result.stdout).toBe(0);
      expect(result.stdout).toContain("packed_version=9.9.9");
    } else {
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("root agro package");
      expect(result.stderr).toContain(".agro/cli");
    }
  });
});
