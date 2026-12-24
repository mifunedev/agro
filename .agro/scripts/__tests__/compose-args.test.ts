import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");
const SCRIPT = path.join(REPO_ROOT, ".agro", "scripts", "docker-compose.sh");

let tmp: string;
const PINNED_NODE_HOME = "/home/compose-args-node";
const savedNodeHome = process.env.AGRO_NODE_HOME;

function withoutNodeHome(stderr: string): string {
  return stderr.replace(`AGRO_NODE_HOME=${PINNED_NODE_HOME}\n`, "");
}

beforeEach(() => {
  process.env.AGRO_NODE_HOME = PINNED_NODE_HOME;
  tmp = mkdtempSync(path.join(tmpdir(), "compose-args-"));
  mkdirSync(path.join(tmp, ".devcontainer"), { recursive: true });
  writeFileSync(path.join(tmp, ".devcontainer", "docker-compose.yml"), "services: {}\n");
  writeFileSync(path.join(tmp, ".devcontainer", "docker-compose.ssh.yml"), "services: {}\n");
});

afterEach(() => {
  if (savedNodeHome === undefined) delete process.env.AGRO_NODE_HOME;
  else process.env.AGRO_NODE_HOME = savedNodeHome;
  rmSync(tmp, { recursive: true, force: true });
});

function printArgv(args: string[] = ["config"]): string[] {
  const result = spawnSync("bash", [SCRIPT, "--repo-dir", tmp, "--print-argv", ...args], {
    encoding: "utf8",
  });

  expect(withoutNodeHome(result.stderr)).toBe("");
  expect(result.status).toBe(0);
  return result.stdout.trimEnd().split("\n");
}

function printArgvStderrTolerant(args: string[] = ["config"]): string[] {
  const result = spawnSync("bash", [SCRIPT, "--repo-dir", tmp, "--print-argv", ...args], {
    encoding: "utf8",
  });

  expect(result.status).toBe(0);
  return result.stdout.trimEnd().split("\n");
}

function runWithFakeDocker(args: string[]): string[] {
  const binDir = path.join(tmp, "bin");
  const capture = path.join(tmp, "docker-argv.txt");
  mkdirSync(binDir, { recursive: true });
  const docker = path.join(binDir, "docker");
  writeFileSync(docker, '#!/usr/bin/env bash\nprintf "%s\\n" "$@" > "$CAPTURE"\n');
  chmodSync(docker, 0o755);

  const result = spawnSync("bash", [SCRIPT, "--repo-dir", tmp, ...args], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${binDir}:${process.env.PATH}`, CAPTURE: capture },
  });

  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
  return readFileSync(capture, "utf8").trimEnd().split("\n");
}

describe("scripts/docker-compose.sh", () => {
  it("passes .devcontainer/.env as the ONE --env-file, and derives nothing", () => {
    const derived = path.join(tmp, ".devcontainer", ".harness.yaml.env");
    writeFileSync(path.join(tmp, ".devcontainer", ".env"), "SANDBOX_NAME=example\n");

    const argv = printArgv();
    expect(argv).toEqual([
      "docker",
      "compose",
      "--env-file",
      path.join(tmp, ".devcontainer", ".env"),
      "-f",
      path.join(tmp, ".devcontainer", "docker-compose.yml"),
      "config",
    ]);
    expect(existsSync(derived)).toBe(false);
  });

  it("omits --env-file entirely when there is no .devcontainer/.env", () => {
    const argv = printArgv();
    expect(argv).not.toContain("--env-file");
    expect(argv).toEqual([
      "docker",
      "compose",
      "-f",
      path.join(tmp, ".devcontainer", "docker-compose.yml"),
      "config",
    ]);
  });

  it("keeps config.json override paths as literal argv entries", () => {
    const sentinel = path.join(tmp, "SHOULD_NOT_EXIST");
    const hostile = `over rides/config ; touch ${sentinel}.yml`;
    const substitution = "local config/override $(printf hacked).yml";

    writeFileSync(path.join(tmp, ".devcontainer", ".env"), "SANDBOX_SSH=true\n");
    writeFileSync(
      path.join(tmp, "config.json"),
      JSON.stringify({ composeOverrides: [hostile, "overlays/config-two.yml", substitution] }),
    );

    const argv = printArgv(["up", "-d", "--build"]);
    expect(argv).toEqual([
      "docker",
      "compose",
      "--env-file",
      path.join(tmp, ".devcontainer", ".env"),
      "-f",
      path.join(tmp, ".devcontainer", "docker-compose.yml"),
      "-f",
      path.join(tmp, ".devcontainer", "docker-compose.ssh.yml"),
      "-f",
      path.join(tmp, hostile),
      "-f",
      path.join(tmp, "overlays/config-two.yml"),
      "-f",
      path.join(tmp, substitution),
      "up",
      "-d",
      "--build",
    ]);
    expect(existsSync(sentinel)).toBe(false);
  });

  it("reads .agro/config.json as the canonical location, taking precedence over legacy root config.json", () => {
    const canonicalOverride = "agro config/canonical.yml";
    const legacyOverride = "legacy config/should-not-be-read.yml";

    mkdirSync(path.join(tmp, ".agro"), { recursive: true });
    writeFileSync(
      path.join(tmp, ".agro", "config.json"),
      JSON.stringify({ composeOverrides: [canonicalOverride] }),
    );
    writeFileSync(
      path.join(tmp, "config.json"),
      JSON.stringify({ composeOverrides: [legacyOverride] }),
    );

    const argv = printArgv(["up"]);
    expect(argv).toContain(path.join(tmp, canonicalOverride));
    expect(argv).not.toContain(path.join(tmp, legacyOverride));
  });

  it("executes the same argv it prints — --print-argv is a faithful oracle", () => {
    writeFileSync(path.join(tmp, ".devcontainer", ".env"), "SANDBOX_NAME=from-env\n");

    const argv = runWithFakeDocker(["up", "-d"]);

    expect(argv).toEqual([
      "compose",
      "--env-file",
      path.join(tmp, ".devcontainer", ".env"),
      "-f",
      path.join(tmp, ".devcontainer", "docker-compose.yml"),
      "up",
      "-d",
    ]);
    expect(existsSync(path.join(tmp, ".devcontainer", ".harness.yaml.env"))).toBe(false);
  });

  it("preserves repo-root-relative resolution for absolute and relative overrides", () => {
    const absolute = path.join(tmp, "absolute overlay.yml");
    writeFileSync(
      path.join(tmp, "config.json"),
      JSON.stringify({ composeOverrides: ["relative/overlay.yml", absolute] }),
    );

    const argv = printArgv();
    expect(argv).toContain(path.join(tmp, "relative/overlay.yml"));
    expect(argv).toContain(absolute);
  });

  it("migrates a leftover harness.yaml into agro.json on first run, then never again", () => {
    writeFileSync(
      path.join(tmp, "harness.yaml"),
      "sandbox:\n  name: from-yaml\nssh:\n  port: 2345\n",
    );

    const first = spawnSync("bash", [SCRIPT, "--repo-dir", tmp, "--print-argv", "config"], {
      encoding: "utf8",
    });
    expect(first.status).toBe(0);
    expect(first.stderr).toContain("agro.json name = from-yaml");
    expect(existsSync(path.join(tmp, "harness.yaml"))).toBe(false);
    expect(existsSync(path.join(tmp, "harness.yaml.migrated"))).toBe(true);
    expect(JSON.parse(readFileSync(path.join(tmp, "agro.json"), "utf8"))).toEqual({
      version: 1,
      name: "from-yaml",
      access: { sshPort: 2345 },
    });
    expect(existsSync(path.join(tmp, ".devcontainer", ".env"))).toBe(false);
    expect(first.stdout.trimEnd().split("\n")).toEqual([
      "docker",
      "compose",
      "-f",
      path.join(tmp, ".devcontainer", "docker-compose.yml"),
      "config",
    ]);

    const second = spawnSync("bash", [SCRIPT, "--repo-dir", tmp, "--print-argv", "config"], {
      encoding: "utf8",
    });
    expect(second.status).toBe(0);
    expect(second.stdout).toBe(first.stdout);
  });

  it("puts an allow-listed secret from harness.yaml in the root dotenv, never agro.json", () => {
    mkdirSync(path.join(tmp, ".agro", "cli", "src", "lib"), { recursive: true });
    writeFileSync(
      path.join(tmp, ".agro", "cli", "src", "lib", "secrets.ts"),
      'export const SECRET_KEYS = [\n  "GH_TOKEN",\n  "SANDBOX_NAME",\n] as const;\n',
    );
    writeFileSync(path.join(tmp, "harness.yaml"), "sandbox:\n  name: secretish\n");

    const result = spawnSync("bash", [SCRIPT, "--repo-dir", tmp, "--print-argv", "config"], {
      encoding: "utf8",
    });
    expect(result.status).toBe(0);
    expect(readFileSync(path.join(tmp, ".env"), "utf8")).toContain("SANDBOX_NAME=secretish");
    expect(existsSync(path.join(tmp, "agro.json"))).toBe(false);
  });
});

describe("scripts/docker-compose.sh egress overlay (issue #1397)", () => {
  const base = (): string => path.join(tmp, ".devcontainer", "docker-compose.yml");
  const egress = (): string => path.join(tmp, ".devcontainer", "docker-compose.egress.yml");

  function argvWith(env: NodeJS.ProcessEnv, args: string[] = ["config"]): string[] {
    const result = spawnSync("bash", [SCRIPT, "--repo-dir", tmp, "--print-argv", ...args], {
      encoding: "utf8",
      env: { ...process.env, ...env },
    });
    expect(withoutNodeHome(result.stderr)).toBe("");
    expect(result.status).toBe(0);
    return result.stdout.trimEnd().split("\n");
  }

  it("adds the egress overlay right after docker-compose.yml when AGRO_EGRESS is allowlist", () => {
    writeFileSync(
      path.join(tmp, ".env"),
      "AGRO_EGRESS=allowlist\nDOCKER_SOCKET=true\nSANDBOX_SSH=true\n",
    );
    expect(argvWith({})).toEqual([
      "docker",
      "compose",
      "--env-file",
      path.join(tmp, ".env"),
      "-f",
      base(),
      "-f",
      egress(),
      "-f",
      path.join(tmp, ".devcontainer", "docker-compose.docker-sock.yml"),
      "-f",
      path.join(tmp, ".devcontainer", "docker-compose.ssh.yml"),
      "config",
    ]);
  });

  it("reads AGRO_EGRESS from the rendered env file", () => {
    const file = path.join(tmp, "rendered.list");
    writeFileSync(file, "AGRO_EGRESS=allowlist\n");
    const result = spawnSync(
      "bash",
      [SCRIPT, "--repo-dir", tmp, "--extra-env-file", file, "--print-argv", "config"],
      { encoding: "utf8" },
    );
    expect(result.status).toBe(0);
    expect(result.stdout.trimEnd().split("\n")).toEqual([
      "docker",
      "compose",
      "--env-file",
      file,
      "-f",
      base(),
      "-f",
      egress(),
      "config",
    ]);
  });

  it("lets the process environment override the env file", () => {
    writeFileSync(path.join(tmp, ".env"), "AGRO_EGRESS=allowlist\n");
    expect(argvWith({ AGRO_EGRESS: "open" })).not.toContain(egress());
    rmSync(path.join(tmp, ".env"));
    expect(argvWith({ AGRO_EGRESS: "allowlist" })).toContain(egress());
  });

  it.each(["", "open", "closed", "true", "1", "allow"])(
    "keeps the argv byte-identical when AGRO_EGRESS is %j",
    (value) => {
      const unset = argvWith({ AGRO_EGRESS: undefined }, ["up", "-d", "--build"]);
      writeFileSync(path.join(tmp, ".env"), `AGRO_EGRESS=${value}\n`);
      const withEnvFile = argvWith({ AGRO_EGRESS: undefined }, ["up", "-d", "--build"]);
      rmSync(path.join(tmp, ".env"));
      const viaProcess = argvWith({ AGRO_EGRESS: value }, ["up", "-d", "--build"]);

      expect(unset).toEqual(["docker", "compose", "-f", base(), "up", "-d", "--build"]);
      expect(viaProcess).toEqual(unset);
      expect(withEnvFile).toEqual([
        "docker",
        "compose",
        "--env-file",
        path.join(tmp, ".env"),
        "-f",
        base(),
        "up",
        "-d",
        "--build",
      ]);
    },
  );
});

describe("scripts/docker-compose.sh --extra-env-file (issue #880)", () => {
  const rendered = (): string => {
    const file = path.join(tmp, "rendered.list");
    writeFileSync(file, "SANDBOX_NAME=rendered\n");
    return file;
  };

  it("passes the rendered file FIRST and the root dotenv SECOND, so secrets win", () => {
    writeFileSync(path.join(tmp, ".env"), "GH_TOKEN=secret\n");
    const file = rendered();

    const result = spawnSync(
      "bash",
      [SCRIPT, "--repo-dir", tmp, "--extra-env-file", file, "--print-argv", "config"],
      { encoding: "utf8" },
    );
    expect(withoutNodeHome(result.stderr)).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout.trimEnd().split("\n")).toEqual([
      "docker",
      "compose",
      "--env-file",
      file,
      "--env-file",
      path.join(tmp, ".env"),
      "-f",
      path.join(tmp, ".devcontainer", "docker-compose.yml"),
      "config",
    ]);
  });

  it("selects an overlay from the rendered file even when the dotenv is silent", () => {
    writeFileSync(path.join(tmp, ".env"), "GH_TOKEN=secret\n");
    const file = path.join(tmp, "rendered.list");
    writeFileSync(file, "SANDBOX_SSH=true\n");

    const result = spawnSync(
      "bash",
      [SCRIPT, "--repo-dir", tmp, "--extra-env-file", file, "--print-argv", "config"],
      { encoding: "utf8" },
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(
      path.join(tmp, ".devcontainer", "docker-compose.ssh.yml"),
    );
  });

  it("prefers the root dotenv over a legacy .devcontainer/.env", () => {
    writeFileSync(path.join(tmp, ".env"), "GH_TOKEN=secret\n");
    writeFileSync(path.join(tmp, ".devcontainer", ".env"), "GH_TOKEN=legacy\n");

    const argv = printArgv();
    expect(argv).toContain(path.join(tmp, ".env"));
    expect(argv).not.toContain(path.join(tmp, ".devcontainer", ".env"));
  });

  it("falls back to a legacy .devcontainer/.env when no root dotenv exists", () => {
    writeFileSync(path.join(tmp, ".devcontainer", ".env"), "GH_TOKEN=legacy\n");

    const argv = printArgv();
    expect(argv).toContain(path.join(tmp, ".devcontainer", ".env"));
  });

  it("rejects a --extra-env-file that does not exist instead of silently dropping it", () => {
    const result = spawnSync(
      "bash",
      [SCRIPT, "--repo-dir", tmp, "--extra-env-file", path.join(tmp, "absent.list"), "config"],
      { encoding: "utf8" },
    );
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("does not exist");
  });

  it("run directly with an agro.json present, notes that non-secret config comes from agro via agro.json", () => {
    writeFileSync(path.join(tmp, "agro.json"), '{ "version": 1 }\n');

    const result = spawnSync("bash", [SCRIPT, "--repo-dir", tmp, "--print-argv", "config"], {
      encoding: "utf8",
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toContain("agro.json");
    expect(withoutNodeHome(result.stderr).trimEnd().split("\n")).toHaveLength(1);
    expect(result.stdout).not.toContain("--env-file");
  });

  it("says nothing when agro is driving it", () => {
    writeFileSync(path.join(tmp, "agro.json"), '{ "version": 1 }\n');
    const file = rendered();

    const result = spawnSync(
      "bash",
      [SCRIPT, "--repo-dir", tmp, "--extra-env-file", file, "--print-argv", "config"],
      { encoding: "utf8" },
    );
    expect(result.status).toBe(0);
    expect(withoutNodeHome(result.stderr)).toBe("");
  });
});

describe("composeOverrides[] resolution order (issue #880)", () => {
  const seedAll = (): void => {
    mkdirSync(path.join(tmp, ".agro"), { recursive: true });
    writeFileSync(
      path.join(tmp, "agro.json"),
      JSON.stringify({ version: 1, composeOverrides: ["from-oh-json.yml"] }),
    );
    writeFileSync(
      path.join(tmp, ".agro", "config.json"),
      JSON.stringify({ composeOverrides: ["from-oh-config.yml"] }),
    );
    writeFileSync(
      path.join(tmp, "config.json"),
      JSON.stringify({ composeOverrides: ["from-legacy.yml"] }),
    );
  };

  it("reads agro.json first, then .agro/config.json, then legacy config.json", () => {
    seedAll();
    expect(printArgvStderrTolerant()).toContain(path.join(tmp, "from-oh-json.yml"));

    rmSync(path.join(tmp, "agro.json"));
    expect(printArgv()).toContain(path.join(tmp, "from-oh-config.yml"));

    rmSync(path.join(tmp, ".agro", "config.json"));
    expect(printArgv()).toContain(path.join(tmp, "from-legacy.yml"));
  });

  it("silently applies no overrides when jq is absent — jq stays optional", () => {
    seedAll();
    const binDir = path.join(tmp, "nojq");
    mkdirSync(binDir, { recursive: true });
    for (const tool of ["awk", "tr", "cat", "grep", "sed", "dirname", "mktemp"]) {
      const found = spawnSync("bash", ["-c", `command -v ${tool}`], { encoding: "utf8" });
      if (found.status === 0) symlinkSync(found.stdout.trim(), path.join(binDir, tool));
    }

    const bash = spawnSync("bash", ["-c", "command -v bash"], { encoding: "utf8" }).stdout.trim();
    const result = spawnSync(bash, [SCRIPT, "--repo-dir", tmp, "--print-argv", "config"], {
      encoding: "utf8",
      env: { ...process.env, PATH: binDir },
    });
    expect(result.status).toBe(0);
    expect(result.stdout).not.toContain("from-oh-json.yml");
    expect(result.stdout).toContain(path.join(tmp, ".devcontainer", "docker-compose.yml"));
  });
});

describe("scripts/docker-compose.sh — config discovery", () => {
  const baseArgv = (): string[] => [
    "docker",
    "compose",
    "-f",
    path.join(tmp, ".devcontainer", "docker-compose.yml"),
  ];

  function printArgvRaw(args: string[]): { status: number | null; stdout: string; stderr: string } {
    const result = spawnSync("bash", [SCRIPT, "--repo-dir", tmp, "--print-argv", ...args], {
      encoding: "utf8",
    });
    return { status: result.status, stdout: result.stdout, stderr: result.stderr };
  }

  it("reads composeOverrides from agro.json when it is the only config", () => {
    writeFileSync(
      path.join(tmp, "agro.json"),
      JSON.stringify({ version: 1, composeOverrides: ["from-agro.yml"] }),
    );
    const result = printArgvRaw(["config"]);
    expect(result.status).toBe(0);
    expect(result.stderr).toContain("non-secret config comes from agro.json");
    expect(result.stdout.trimEnd().split("\n")).toEqual([
      ...baseArgv(),
      "-f",
      path.join(tmp, "from-agro.yml"),
      "config",
    ]);
  });

  it("refuses to run without its paths.sh sibling", () => {
    mkdirSync(path.join(tmp, "solo", ".agro", "scripts"), { recursive: true });
    mkdirSync(path.join(tmp, "solo", ".devcontainer"), { recursive: true });
    writeFileSync(path.join(tmp, "solo", ".devcontainer", "docker-compose.yml"), "services: {}\n");
    const solo = path.join(tmp, "solo", ".agro", "scripts", "docker-compose.sh");
    copyFileSync(SCRIPT, solo);
    const result = spawnSync(
      "bash",
      [solo, "--repo-dir", path.join(tmp, "solo"), "--print-argv", "config"],
      { encoding: "utf8" },
    );
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("paths.sh is missing");
  });
});

describe("scripts/docker-compose.sh AGRO_NODE_HOME from the image label", () => {
  type ImageState = "labeled" | "unlabeled" | "absent" | "pullable" | "unpullable" | "stale";
  const LABEL_FORMAT = '{{ index .Config.Labels "agro.node.user" }}';

  beforeEach(() => {
    delete process.env.AGRO_NODE_HOME;
  });

  function fakeDocker(state: ImageState): { bin: string; log: string } {
    const bin = path.join(tmp, `docker-${state}`);
    const log = path.join(tmp, `docker-${state}.log`);
    mkdirSync(bin, { recursive: true });
    const docker = path.join(bin, "docker");
    writeFileSync(
      docker,
      [
        "#!/usr/bin/env bash",
        `printf '%s|' "$@" >> ${JSON.stringify(log)}`,
        `printf 'AGRO_NODE_HOME=%s\\n' "\${AGRO_NODE_HOME:-}" >> ${JSON.stringify(log)}`,
        `pulled=${JSON.stringify(`${log}.pulled`)}`,
        'if [ "$1" = "pull" ]; then',
        `  case ${JSON.stringify(state)} in pullable|stale) ;; *) echo 'pull access denied' >&2; exit 1 ;; esac`,
        '  : > "$pulled"',
        "  exit 0",
        "fi",
        'if [ "$1 $2" = "image inspect" ]; then',
        `  case ${JSON.stringify(state)} in`,
        "    labeled) printf 'mifune\\n' ;;",
        "    unlabeled) printf '\\n' ;;",
        '    pullable) [ -f "$pulled" ] || exit 1; printf \'\\n\' ;;',
        '    stale) if [ -f "$pulled" ]; then printf \'mifune\\n\'; else printf \'\\n\'; fi ;;',
        '    absent|unpullable) printf \'Error response from daemon: No such image: %s\\n\' "${@: -1}" >&2; exit 1 ;;',
        "  esac",
        "fi",
        "exit 0",
        "",
      ].join("\n"),
    );
    chmodSync(docker, 0o755);
    return { bin, log };
  }

  function resolve(
    state: ImageState,
    env: NodeJS.ProcessEnv = {},
    args: string[] = ["--print-argv", "config"],
  ): { status: number | null; stdout: string; stderr: string; calls: string[] } {
    const fake = fakeDocker(state);
    const childEnv: NodeJS.ProcessEnv = { ...process.env, PATH: `${fake.bin}:${process.env.PATH}`, ...env };
    for (const key of ["AGRO_SANDBOX_IMAGE", "SANDBOX_NAME", "AGRO_PULL_POLICY"]) if (!(key in env)) delete childEnv[key];
    const result = spawnSync("bash", [SCRIPT, "--repo-dir", tmp, ...args], { encoding: "utf8", env: childEnv });
    const calls = existsSync(fake.log) ? readFileSync(fake.log, "utf8").trimEnd().split("\n") : [];
    return { status: result.status, stdout: result.stdout, stderr: result.stderr, calls };
  }

  it.each<[ImageState, string]>([
    ["labeled", "/home/mifune"],
    ["unlabeled", "/home/sandbox"],
    ["absent", "/home/mifune"],
  ])("resolves an %s image to %s with --print-argv", (state, home) => {
    const result = resolve(state, { AGRO_SANDBOX_IMAGE: "ghcr.io/example/agro:pinned" });

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toBe(`AGRO_NODE_HOME=${home}\n`);
    expect(result.calls).toEqual([`image|inspect|--format|${LABEL_FORMAT}|ghcr.io/example/agro:pinned|AGRO_NODE_HOME=`]);
    expect(result.stdout.trimEnd().split("\n")).toEqual([
      "docker",
      "compose",
      "-f",
      path.join(tmp, ".devcontainer", "docker-compose.yml"),
      "config",
    ]);
  });

  it("inspects the compose default image sandbox-<SANDBOX_NAME> from the env file", () => {
    writeFileSync(path.join(tmp, ".env"), "SANDBOX_NAME=box\n");

    const result = resolve("unlabeled");

    expect(result.stderr).toBe("AGRO_NODE_HOME=/home/sandbox\n");
    expect(result.calls[0]).toBe(`image|inspect|--format|${LABEL_FORMAT}|sandbox-box|AGRO_NODE_HOME=`);
  });

  it("inspects sandbox-agro when no sandbox name is set", () => {
    const result = resolve("labeled");

    expect(result.calls[0]).toBe(`image|inspect|--format|${LABEL_FORMAT}|sandbox-agro|AGRO_NODE_HOME=`);
  });

  it("reads AGRO_SANDBOX_IMAGE from the rendered env file", () => {
    const file = path.join(tmp, "rendered.list");
    writeFileSync(file, "AGRO_SANDBOX_IMAGE=ghcr.io/example/agro:rendered\n");

    const result = resolve("unlabeled", {}, ["--extra-env-file", file, "--print-argv", "config"]);

    expect(result.stderr).toBe("AGRO_NODE_HOME=/home/sandbox\n");
    expect(result.calls[0]).toBe(`image|inspect|--format|${LABEL_FORMAT}|ghcr.io/example/agro:rendered|AGRO_NODE_HOME=`);
  });

  it("keeps an AGRO_NODE_HOME from the environment or the env file and asks docker nothing", () => {
    expect(resolve("unlabeled", { AGRO_NODE_HOME: "/home/custom" }).stderr).toBe("AGRO_NODE_HOME=/home/custom\n");
    writeFileSync(path.join(tmp, ".env"), "AGRO_NODE_HOME=/home/from-file\n");
    const fromFile = resolve("unlabeled");

    expect(fromFile.stderr).toBe("AGRO_NODE_HOME=/home/from-file\n");
    expect(fromFile.calls).toEqual([]);
  });

  it("exports the resolved value to docker compose", () => {
    const result = resolve("unlabeled", { AGRO_SANDBOX_IMAGE: "old:image" }, ["up", "-d"]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.calls.at(-1)).toBe(`compose|-f|${path.join(tmp, ".devcontainer", "docker-compose.yml")}|up|-d|AGRO_NODE_HOME=/home/sandbox`);
  });

  it.each(["up", "pull", "create", "run"])(
    "pulls an absent registry ref before %s and reads its label, so an old unlabeled image gives /home/sandbox",
    (verb) => {
      const result = resolve("pullable", { AGRO_SANDBOX_IMAGE: "ghcr.io/example/agro:v0.54.0" }, [verb]);

      expect(result.status, result.stderr).toBe(0);
      expect(result.stderr).toBe("");
      expect(result.calls.slice(0, 3)).toEqual([
        `image|inspect|--format|${LABEL_FORMAT}|ghcr.io/example/agro:v0.54.0|AGRO_NODE_HOME=`,
        "pull|--quiet|ghcr.io/example/agro:v0.54.0|AGRO_NODE_HOME=",
        `image|inspect|--format|${LABEL_FORMAT}|ghcr.io/example/agro:v0.54.0|AGRO_NODE_HOME=`,
      ]);
      expect(result.calls.at(-1)).toBe(
        `compose|-f|${path.join(tmp, ".devcontainer", "docker-compose.yml")}|${verb}|AGRO_NODE_HOME=/home/sandbox`,
      );
    },
  );

  it("keeps /home/mifune with a one-line note when the pull fails", () => {
    const result = resolve("unpullable", { AGRO_SANDBOX_IMAGE: "ghcr.io/example/agro:gone" }, ["up", "-d"]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toBe(
      "note: could not pull ghcr.io/example/agro:gone to read its agro.node.user label; using AGRO_NODE_HOME=/home/mifune\n",
    );
    expect(result.calls.filter((call) => call.startsWith("pull|"))).toHaveLength(1);
    expect(result.calls.at(-1)).toContain("|up|-d|AGRO_NODE_HOME=/home/mifune");
  });

  it("never pulls the absent local build tag sandbox-<SANDBOX_NAME>, which the current Dockerfile builds", () => {
    writeFileSync(path.join(tmp, ".env"), "SANDBOX_NAME=box\n");

    const result = resolve("pullable", {}, ["up", "-d"]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.calls.filter((call) => call.startsWith("pull|"))).toEqual([]);
    expect(result.calls[0]).toBe(`image|inspect|--format|${LABEL_FORMAT}|sandbox-box|AGRO_NODE_HOME=`);
    expect(result.calls.at(-1)).toContain("|up|-d|AGRO_NODE_HOME=/home/mifune");
  });

  it("never pulls with --print-argv", () => {
    const result = resolve("pullable", { AGRO_SANDBOX_IMAGE: "ghcr.io/example/agro:v0.54.0" }, ["--print-argv", "up"]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toBe("AGRO_NODE_HOME=/home/mifune\n");
    expect(result.calls.filter((call) => call.startsWith("pull|"))).toEqual([]);
  });

  const pulls = (calls: string[]): string[] => calls.filter((call) => call.startsWith("pull|"));
  const REF = "ghcr.io/example/agro:latest";

  it("with AGRO_PULL_POLICY=always pulls a stale local image first, so the pulled label decides", () => {
    const result = resolve("stale", { AGRO_SANDBOX_IMAGE: REF, AGRO_PULL_POLICY: "always" }, ["up", "-d"]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.calls.slice(0, 2)).toEqual([
      `pull|--quiet|${REF}|AGRO_NODE_HOME=`,
      `image|inspect|--format|${LABEL_FORMAT}|${REF}|AGRO_NODE_HOME=`,
    ]);
    expect(result.calls.at(-1)).toContain("|up|-d|AGRO_NODE_HOME=/home/mifune");
  });

  it("takes the always default from the pull_policy of the compose file in use", () => {
    writeFileSync(
      path.join(tmp, ".devcontainer", "docker-compose.yml"),
      "services:\n  sandbox:\n    pull_policy: ${AGRO_PULL_POLICY:-always}\n",
    );

    const result = resolve("stale", { AGRO_SANDBOX_IMAGE: REF }, ["up", "-d"]);

    expect(result.calls[0]).toBe(`pull|--quiet|${REF}|AGRO_NODE_HOME=`);
    expect(result.calls.at(-1)).toContain("|up|-d|AGRO_NODE_HOME=/home/mifune");
  });

  it("reads AGRO_PULL_POLICY from the env file", () => {
    writeFileSync(path.join(tmp, ".env"), "AGRO_PULL_POLICY=always\n");

    const result = resolve("stale", { AGRO_SANDBOX_IMAGE: REF }, ["up"]);

    expect(result.calls[0]).toBe(`pull|--quiet|${REF}|AGRO_NODE_HOME=`);
  });

  it("with the missing default keeps a present stale image and does not pull", () => {
    const result = resolve("stale", { AGRO_SANDBOX_IMAGE: REF }, ["up", "-d"]);

    expect(pulls(result.calls)).toEqual([]);
    expect(result.calls.at(-1)).toContain("|up|-d|AGRO_NODE_HOME=/home/sandbox");
  });

  it("with AGRO_PULL_POLICY=never never pulls an absent image and gives /home/mifune with a note", () => {
    const result = resolve("pullable", { AGRO_SANDBOX_IMAGE: REF, AGRO_PULL_POLICY: "never" }, ["up", "-d"]);

    expect(result.status, result.stderr).toBe(0);
    expect(pulls(result.calls)).toEqual([]);
    expect(result.stderr).toBe(
      `note: ${REF} is not present locally and AGRO_PULL_POLICY=never; using AGRO_NODE_HOME=/home/mifune\n`,
    );
    expect(result.calls.at(-1)).toContain("|up|-d|AGRO_NODE_HOME=/home/mifune");
  });

  it.each([["up", "--build", "-d"], ["build"]])(
    "%s on the local build tag ignores the stale local label and gives /home/mifune without a pull",
    (...args) => {
      const result = resolve("stale", { AGRO_PULL_POLICY: "always" }, args);

      expect(result.status, result.stderr).toBe(0);
      expect(pulls(result.calls)).toEqual([]);
      expect(result.calls.filter((call) => call.startsWith("image|"))).toEqual([]);
      expect(result.calls.at(-1)).toContain(`|${args.join("|")}|AGRO_NODE_HOME=/home/mifune`);
    },
  );

  it("never pulls the local build tag even with AGRO_PULL_POLICY=always", () => {
    const result = resolve("stale", { AGRO_PULL_POLICY: "always" }, ["up", "-d"]);

    expect(pulls(result.calls)).toEqual([]);
    expect(result.calls.at(-1)).toContain("|up|-d|AGRO_NODE_HOME=/home/sandbox");
  });

  it.each([
    [["-p", "name", "up", "-d"]],
    [["--project-name=name", "up"]],
    [["--profile", "x", "--project-directory", "/tmp", "up"]],
    [["-f", "extra.yml", "--ansi", "never", "--progress", "plain", "--parallel", "2", "up"]],
    [["--env-file=f", "pull"]],
    [["--dry-run", "create"]],
  ])("finds the subcommand after the compose global flags in %j and applies the pull rule", (args) => {
    const result = resolve("pullable", { AGRO_SANDBOX_IMAGE: REF }, args);

    expect(result.status, result.stderr).toBe(0);
    expect(pulls(result.calls)).toEqual([`pull|--quiet|${REF}|AGRO_NODE_HOME=`]);
    expect(result.calls.at(-1)).toContain(`|${args.join("|")}|AGRO_NODE_HOME=/home/sandbox`);
  });

  it("applies the build rule after the compose global flags in --profile x up --build", () => {
    const result = resolve("stale", { AGRO_PULL_POLICY: "always" }, ["--profile", "x", "up", "--build"]);

    expect(pulls(result.calls)).toEqual([]);
    expect(result.calls.filter((call) => call.startsWith("image|"))).toEqual([]);
    expect(result.calls.at(-1)).toContain("|--profile|x|up|--build|AGRO_NODE_HOME=/home/mifune");
  });

  it("does not take a global flag value for the subcommand in -p up ps", () => {
    const result = resolve("pullable", { AGRO_SANDBOX_IMAGE: REF }, ["-p", "up", "ps"]);

    expect(pulls(result.calls)).toEqual([]);
    expect(result.calls.at(-1)).toContain("|-p|up|ps|AGRO_NODE_HOME=/home/mifune");
  });

  it("expands every array with the empty-safe idiom that bash 3.2 needs under set -u", () => {
    const script = readFileSync(SCRIPT, "utf8");
    const expansions = [...script.matchAll(/\$\{([A-Za-z_][A-Za-z0-9_]*)\[@\]\}/g)];
    expect(expansions.length).toBeGreaterThan(0);
    for (const match of expansions) {
      const name = match[1];
      const at = match.index ?? 0;
      const idiom = `\${${name}[@]+"\${${name}[@]}"}`;
      const start = script.lastIndexOf(`\${${name}[@]+`, at);
      expect(start >= 0 && script.slice(start, start + idiom.length) === idiom && at < start + idiom.length, `${name} at ${at}`).toBe(true);
    }
  });

  it.each(["ps", "down", "stop", "logs"])("runs %s with no further arguments", (verb) => {
    const result = resolve("unlabeled", { AGRO_SANDBOX_IMAGE: REF }, [verb]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.calls.at(-1)).toContain(`|${verb}|AGRO_NODE_HOME=/home/sandbox`);
  });

  it("reads the image default from an image-only compose body when AGRO_SANDBOX_IMAGE is unset", () => {
    writeFileSync(
      path.join(tmp, ".devcontainer", "docker-compose.yml"),
      "services:\n  sandbox:\n    image: ${AGRO_SANDBOX_IMAGE:-ghcr.io/mifunedev/agro:latest}\n    pull_policy: ${AGRO_PULL_POLICY:-always}\n",
    );

    const result = resolve("unlabeled", { AGRO_PULL_POLICY: "missing" }, ["up", "-d"]);

    expect(result.status, result.stderr).toBe(0);
    expect(pulls(result.calls)).toEqual([]);
    expect(result.calls[0]).toBe(`image|inspect|--format|${LABEL_FORMAT}|ghcr.io/mifunedev/agro:latest|AGRO_NODE_HOME=`);
    expect(result.calls.at(-1)).toContain("|up|-d|AGRO_NODE_HOME=/home/sandbox");
  });

  it("expands ${SANDBOX_NAME:-agro} in the build body default and keeps the build-tag rules", () => {
    writeFileSync(
      path.join(tmp, ".devcontainer", "docker-compose.yml"),
      "services:\n  sandbox:\n    image: ${AGRO_SANDBOX_IMAGE:-sandbox-${SANDBOX_NAME:-agro}}\n    pull_policy: ${AGRO_PULL_POLICY:-missing}\n",
    );
    writeFileSync(path.join(tmp, ".env"), "SANDBOX_NAME=box\n");

    const plain = resolve("absent", {}, ["up", "-d"]);
    expect(pulls(plain.calls)).toEqual([]);
    expect(plain.calls[0]).toBe(`image|inspect|--format|${LABEL_FORMAT}|sandbox-box|AGRO_NODE_HOME=`);
    expect(plain.calls.at(-1)).toContain("|up|-d|AGRO_NODE_HOME=/home/mifune");

    const built = resolve("stale", {}, ["up", "--build"]);
    expect(built.calls.filter((call) => call.startsWith("image|") || call.startsWith("pull|"))).toEqual([]);
    expect(built.calls.at(-1)).toContain("|up|--build|AGRO_NODE_HOME=/home/mifune");
  });

  const NEW_DOCKERFILE = "ARG AGRO_NODE_USER=mifune\n\nFROM node:24 AS mifunetu\nARG AGRO_NODE_USER\n";
  const OLD_DOCKERFILE = "FROM node:24 AS base\nRUN useradd -m -u 1000 -s /bin/zsh sandbox\n";

  function contextDockerfile(dir: string, body: string): void {
    mkdirSync(path.join(dir, ".devcontainer"), { recursive: true });
    writeFileSync(path.join(dir, ".devcontainer", "Dockerfile"), body);
  }

  it("reads the user from the build context Dockerfile for a build of the local tag", () => {
    contextDockerfile(tmp, NEW_DOCKERFILE);

    const result = resolve("stale", {}, ["up", "--build"]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.calls.filter((call) => call.startsWith("image|") || call.startsWith("pull|"))).toEqual([]);
    expect(result.calls.at(-1)).toContain("|up|--build|AGRO_NODE_HOME=/home/mifune");
  });

  it("gives /home/sandbox for a build from an old checkout whose Dockerfile has no AGRO_NODE_USER", () => {
    contextDockerfile(tmp, OLD_DOCKERFILE);

    const result = resolve("labeled", {}, ["build"]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.calls.filter((call) => call.startsWith("image|"))).toEqual([]);
    expect(result.calls.at(-1)).toContain("|build|AGRO_NODE_HOME=/home/sandbox");
  });

  it("reads the old-checkout Dockerfile when the local build tag is absent and does not pull", () => {
    contextDockerfile(tmp, OLD_DOCKERFILE);

    const result = resolve("pullable", {}, ["up", "-d"]);

    expect(result.status, result.stderr).toBe(0);
    expect(pulls(result.calls)).toEqual([]);
    expect(result.calls.at(-1)).toContain("|up|-d|AGRO_NODE_HOME=/home/sandbox");
  });

  it("honors AGRO_REPO_DIR as the build context", () => {
    contextDockerfile(tmp, NEW_DOCKERFILE);
    const checkout = path.join(tmp, "old-checkout");
    contextDockerfile(checkout, OLD_DOCKERFILE);

    expect(resolve("stale", { AGRO_REPO_DIR: checkout }, ["up", "--build"]).calls.at(-1)).toContain(
      "|up|--build|AGRO_NODE_HOME=/home/sandbox",
    );
    writeFileSync(path.join(tmp, ".env"), `AGRO_REPO_DIR=${checkout}\n`);
    expect(resolve("stale", {}, ["build"]).calls.at(-1)).toContain("|build|AGRO_NODE_HOME=/home/sandbox");
  });

  it("keeps /home/mifune with a note when the build context has no Dockerfile", () => {
    const result = resolve("stale", { AGRO_REPO_DIR: path.join(tmp, "nowhere") }, ["up", "--build"]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toBe(
      `note: ${path.join(tmp, "nowhere", ".devcontainer", "Dockerfile")} is missing; using AGRO_NODE_HOME=/home/mifune\n`,
    );
    expect(result.calls.at(-1)).toContain("|up|--build|AGRO_NODE_HOME=/home/mifune");
  });

  it("does not pull for -p name ps", () => {
    const result = resolve("pullable", { AGRO_SANDBOX_IMAGE: REF }, ["-p", "name", "ps"]);

    expect(pulls(result.calls)).toEqual([]);
  });

  it("does not pull for a verb that starts nothing", () => {
    const result = resolve("pullable", { AGRO_SANDBOX_IMAGE: "ghcr.io/example/agro:v0.54.0" }, ["ps"]);

    expect(result.calls.filter((call) => call.startsWith("pull|"))).toEqual([]);
    expect(result.calls.at(-1)).toContain("|ps|AGRO_NODE_HOME=/home/mifune");
  });

  it("gives /home/mifune when docker is not installed", () => {
    const binDir = path.join(tmp, "nodocker");
    mkdirSync(binDir, { recursive: true });
    for (const tool of ["awk", "tr", "cat", "grep", "sed", "dirname"]) {
      const found = spawnSync("bash", ["-c", `command -v ${tool}`], { encoding: "utf8" });
      if (found.status === 0) symlinkSync(found.stdout.trim(), path.join(binDir, tool));
    }
    const bash = spawnSync("bash", ["-c", "command -v bash"], { encoding: "utf8" }).stdout.trim();

    const result = spawnSync(bash, [SCRIPT, "--repo-dir", tmp, "--print-argv", "config"], {
      encoding: "utf8",
      env: { PATH: binDir },
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toBe("AGRO_NODE_HOME=/home/mifune\n");
  });
});
