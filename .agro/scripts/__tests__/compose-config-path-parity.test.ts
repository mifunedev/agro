import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");
const SCRIPTS = path.join(REPO_ROOT, ".agro", "scripts");
const ENV_BASENAME = [".", "env"].join("");

const CANONICAL_VALUES = [
  "SANDBOX_NAME=parityprobe",
  "TZ=America/Denver",
  "SANDBOX_PASSWORD=parityprobepw",
  "GIT_USER_NAME=Parity Probe",
  "",
].join("\n");

const DRIFTED_VALUES = [
  "SANDBOX_NAME=driftedcopy",
  "TZ=UTC",
  "SANDBOX_PASSWORD=stale",
  "GIT_USER_NAME=Stale Copy",
  "",
].join("\n");

const RESOLVED_PAIRS = [
  "container_name: parityprobe",
  "TZ: America/Denver",
  "SANDBOX_PASSWORD: parityprobepw",
  "GIT_USER_NAME: Parity Probe",
];

const FAKE_COMPOSE = [
  "#!/usr/bin/env bash",
  "set -euo pipefail",
  'printf "%s\\t%s\\n" "$PWD" "$*" >> "$FAKE_COMPOSE_LOG"',
  '[ "${1:-}" = compose ] || exit 64',
  "shift",
  "env_file=",
  "first_compose_file=",
  "while [ $# -gt 0 ]; do",
  '  case "$1" in',
  '    --env-file) env_file="$2"; shift 2 ;;',
  '    -f) [ -n "$first_compose_file" ] || first_compose_file="$2"; shift 2 ;;',
  '    config) shift; [ $# -eq 0 ] || exit 64; break ;;',
  "    *) exit 64 ;;",
  "  esac",
  "done",
  '[ -n "$first_compose_file" ] || exit 64',
  '[ -n "$env_file" ] || env_file="$(dirname "$first_compose_file")/.env"',
  "value() {",
  '  [ -f "$env_file" ] || return 0',
  '  sed -n "s/^$1=//p" "$env_file" | tail -n 1',
  "}",
  'printf "    container_name: %s\\n" "$(value SANDBOX_NAME)"',
  'for key in TZ SANDBOX_PASSWORD GIT_USER_NAME; do printf "      %s: %s\\n" "$key" "$(value "$key")"; done',
  "",
].join("\n");

let tmp: string;

function scaffold(): string {
  const root = mkdtempSync(path.join(tmp, "parity-"));
  mkdirSync(path.join(root, ".agro", "scripts"), { recursive: true });
  cpSync(path.join(REPO_ROOT, ".devcontainer"), path.join(root, ".devcontainer"), {
    recursive: true,
    dereference: false,
  });
  rmSync(path.join(root, ".devcontainer", ENV_BASENAME), { force: true });
  for (const script of ["docker-compose.sh", "paths.sh", "check-host-port.sh"]) {
    const from = path.join(SCRIPTS, script);
    if (existsSync(from)) copyFileSync(from, path.join(root, ".agro", "scripts", script));
  }
  return root;
}

function rootEnv(root: string, contents = CANONICAL_VALUES): void {
  writeFileSync(path.join(root, ENV_BASENAME), contents);
}

function wrapperArgv(root: string): string[] {
  const result = spawnSync(
    "bash",
    [path.join(root, ".agro", "scripts", "docker-compose.sh"), "--repo-dir", root, "--print-argv", "config"],
    { encoding: "utf8" },
  );
  expect(result.status, result.stderr).toBe(0);
  return result.stdout.split("\n").filter(Boolean);
}

function envFilesNamed(argv: string[]): string[] {
  return argv.flatMap((arg, i) => (arg === "--env-file" ? [argv[i + 1]] : []));
}

function sameFile(a: string, b: string): boolean {
  const left = statSync(a);
  const right = statSync(b);
  return left.dev === right.dev && left.ino === right.ino;
}

function fakeCompose(): { bin: string; log: string } {
  const bin = mkdtempSync(path.join(tmp, "fake-docker-"));
  const docker = path.join(bin, "docker");
  writeFileSync(docker, FAKE_COMPOSE);
  chmodSync(docker, 0o755);
  return { bin, log: path.join(tmp, "fake-compose.log") };
}

function cleanEnv(fake: { bin: string; log: string }): NodeJS.ProcessEnv {
  const env = {
    ...process.env,
    PATH: `${fake.bin}:${process.env.PATH ?? ""}`,
    FAKE_COMPOSE_LOG: fake.log,
    AGRO_NODE_HOME: "/home/parityprobe",
  };
  for (const key of ["SANDBOX_NAME", "TZ", "SANDBOX_PASSWORD", "GIT_USER_NAME"]) delete env[key];
  return env;
}

function resolveBothPaths(root: string, fake: { bin: string; log: string }) {
  const wrapper = spawnSync(
    "bash",
    [path.join(root, ".agro", "scripts", "docker-compose.sh"), "--repo-dir", root, "config"],
    { encoding: "utf8", cwd: root, env: cleanEnv(fake) },
  );
  const vscode = spawnSync(
    "docker",
    ["compose", "-f", path.join(root, ".devcontainer", "docker-compose.yml"), "config"],
    { encoding: "utf8", cwd: path.join(root, ".devcontainer"), env: cleanEnv(fake) },
  );
  return { wrapper, vscode };
}

beforeEach(() => {
  tmp = mkdtempSync(path.join(tmpdir(), "compose-parity-"));
});

afterEach(() => {
  rmSync(tmp, { recursive: true, force: true });
});

describe("compose config path parity", () => {
  it("names one env file, and it is the file .devcontainer auto-loads through a symlink", () => {
    const root = scaffold();
    rootEnv(root);
    symlinkSync(path.join("..", ENV_BASENAME), path.join(root, ".devcontainer", ENV_BASENAME));

    const named = envFilesNamed(wrapperArgv(root));
    expect(named).toHaveLength(1);
    expect(sameFile(named[0], path.join(root, ".devcontainer", ENV_BASENAME))).toBe(true);
  });

  it("names one env file, and it is the file .devcontainer auto-loads through a hardlink", () => {
    const root = scaffold();
    rootEnv(root);
    linkSync(path.join(root, ENV_BASENAME), path.join(root, ".devcontainer", ENV_BASENAME));

    const named = envFilesNamed(wrapperArgv(root));
    expect(named).toHaveLength(1);
    expect(sameFile(named[0], path.join(root, ".devcontainer", ENV_BASENAME))).toBe(true);
  });

  it("detects a drifted regular-file copy under .devcontainer as a different file", () => {
    const root = scaffold();
    rootEnv(root);
    writeFileSync(path.join(root, ".devcontainer", ENV_BASENAME), DRIFTED_VALUES);

    const named = envFilesNamed(wrapperArgv(root));
    expect(named).toHaveLength(1);
    expect(sameFile(named[0], path.join(root, ".devcontainer", ENV_BASENAME))).toBe(false);
  });

  it("names no env file when none exists", () => {
    const root = scaffold();
    expect(envFilesNamed(wrapperArgv(root))).toEqual([]);
  });

  it("does not shell out to the retired harness-config.sh", () => {
    const root = scaffold();
    rootEnv(root);
    expect(wrapperArgv(root).join("\n")).not.toContain("harness-config.sh");
  });

  it("resolves the same service through the wrapper and the VS Code path", () => {
    const root = scaffold();
    rootEnv(root);
    symlinkSync(path.join("..", ENV_BASENAME), path.join(root, ".devcontainer", ENV_BASENAME));
    const fake = fakeCompose();
    const { wrapper, vscode } = resolveBothPaths(root, fake);

    expect(wrapper.status, wrapper.stderr).toBe(0);
    expect(vscode.status, vscode.stderr).toBe(0);
    for (const pair of RESOLVED_PAIRS) {
      expect(wrapper.stdout).toContain(pair);
      expect(vscode.stdout).toContain(pair);
    }

    const calls = readFileSync(fake.log, "utf8").trimEnd().split("\n");
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain(`compose --env-file ${path.join(root, ENV_BASENAME)} -f `);
    expect(calls[0]).toMatch(/ config$/);
    expect(calls[1]).toBe(
      `${path.join(root, ".devcontainer")}\tcompose -f ${path.join(root, ".devcontainer", "docker-compose.yml")} config`,
    );
  });

  it("resolves the drifted copy on the VS Code path and the canonical file through the wrapper", () => {
    const root = scaffold();
    rootEnv(root);
    writeFileSync(path.join(root, ".devcontainer", ENV_BASENAME), DRIFTED_VALUES);
    const { wrapper, vscode } = resolveBothPaths(root, fakeCompose());

    expect(wrapper.stdout).toContain("container_name: parityprobe");
    expect(vscode.stdout).toContain("container_name: driftedcopy");
  });
});
