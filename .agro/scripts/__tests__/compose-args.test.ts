import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import {
  resolveExecutionTarget,
  type LifecycleRunner,
} from "../../cli/src/lib/execution/index.js";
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
const COMPAT = path.join(REPO_ROOT, ".agro", "scripts", "paths.sh");

let tmp: string;

beforeEach(() => {
  tmp = mkdtempSync(path.join(tmpdir(), "compose-args-"));
  mkdirSync(path.join(tmp, ".devcontainer"), { recursive: true });
  writeFileSync(path.join(tmp, ".devcontainer", "docker-compose.yml"), "services: {}\n");
  writeFileSync(path.join(tmp, ".devcontainer", "docker-compose.ssh.yml"), "services: {}\n");
});

afterEach(() => {
  rmSync(tmp, { recursive: true, force: true });
});

function printArgv(args: string[] = ["config"]): string[] {
  const result = spawnSync("bash", [SCRIPT, "--repo-dir", tmp, "--print-argv", ...args], {
    encoding: "utf8",
  });

  expect(result.stderr).toBe("");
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
  writeFileSync(
    docker,
    '#!/usr/bin/env bash\n[ "$1" = network ] && { echo "$FAKE_BRAIN"; exit 0; }\nprintf "%s\\n" "$@" > "$CAPTURE"\n',
  );
  chmodSync(docker, 0o755);

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: `${binDir}:${process.env.PATH}`,
    CAPTURE: capture,
    FAKE_BRAIN: "0a1b2c3d4e5f",
  };
  delete env.AGRO_NODE_ID;
  const result = spawnSync("bash", [SCRIPT, "--repo-dir", tmp, ...args], {
    encoding: "utf8",
    env,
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
    writeFileSync(
      path.join(tmp, ".devcontainer", ".env"),
      "SANDBOX_NAME=from-env\nAGRO_NODE_ID=0a1b2c3d4e5f\n",
    );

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
    expect(result.stderr).toBe("");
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
    expect(result.stderr).toBe("");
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
    expect(result.stderr.trimEnd().split("\n")).toHaveLength(1);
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
    expect(result.stderr).toBe("");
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

const TODAYS_SANDBOX_COMPOSE_ARGS = ["up", "-d", "--build"];

describe("execution target argv equivalence (issue #733)", () => {
  it("provision() expands to argv identical to today's, via --print-argv as the non-executing oracle", async () => {
    mkdirSync(path.join(tmp, ".agro", "scripts"), { recursive: true });
    const vendored = path.join(tmp, ".agro", "scripts", "docker-compose.sh");
    copyFileSync(SCRIPT, vendored);
    copyFileSync(COMPAT, path.join(tmp, ".agro", "scripts", "paths.sh"));
    writeFileSync(path.join(tmp, ".devcontainer", ".env"), "SANDBOX_NAME=from-env\n");

    const calls: { cmd: string; args: string[] }[] = [];
    const run: LifecycleRunner = (cmd, args) => {
      calls.push({ cmd, args: [...args] });
      return { status: 0 };
    };

    await resolveExecutionTarget({ projectRoot: tmp, run }).provision();

    expect(calls).toHaveLength(1);
    expect(calls[0].cmd).toBe("bash");
    const [script, ...rest] = calls[0].args;
    expect(script).toBe(vendored);
    expect(rest.slice(0, 2)).toEqual(["--repo-dir", tmp]);

    const adapterComposeArgs = rest.slice(2);
    expect(adapterComposeArgs).toEqual(TODAYS_SANDBOX_COMPOSE_ARGS);

    const expand = (args: string[]): string[] => {
      const result = spawnSync("bash", [script, "--repo-dir", tmp, "--print-argv", ...args], {
        encoding: "utf8",
      });
      expect(result.stderr).toBe("");
      expect(result.status).toBe(0);
      return result.stdout.trimEnd().split("\n");
    };
    const viaAdapter = expand(adapterComposeArgs);
    const viaToday = expand(TODAYS_SANDBOX_COMPOSE_ARGS);
    expect(viaAdapter).toEqual(viaToday);

    expect(viaAdapter).toEqual([
      "docker",
      "compose",
      "--env-file",
      path.join(tmp, ".devcontainer", ".env"),
      "-f",
      path.join(tmp, ".devcontainer", "docker-compose.yml"),
      "up",
      "-d",
      "--build",
    ]);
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

describe("docker-compose.sh egress Compose version gate", () => {
  function runWithComposeVersion(version: string | null, egress: string | undefined, args: string[] = ["config"]) {
    const binDir = path.join(tmp, "bin");
    const log = path.join(tmp, "docker-calls.txt");
    mkdirSync(binDir, { recursive: true });
    writeFileSync(
      path.join(binDir, "docker"),
      [
        "#!/usr/bin/env bash",
        'printf "%s\\n" "$*" >> "$CALLS"',
        'if [ "$1 $2 $3" = "compose version --short" ]; then',
        '  [ "$FAKE_VERSION" = none ] && exit 1',
        '  printf "%s\\n" "$FAKE_VERSION"',
        "fi",
        "exit 0",
        "",
      ].join("\n"),
    );
    chmodSync(path.join(binDir, "docker"), 0o755);
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      PATH: `${binDir}:${process.env.PATH}`,
      CALLS: log,
      FAKE_VERSION: version ?? "none",
    };
    delete env.AGRO_NODE_ID;
    delete env.AGRO_EGRESS;
    if (egress !== undefined) env.AGRO_EGRESS = egress;
    const result = spawnSync("bash", [SCRIPT, "--repo-dir", tmp, ...args], { encoding: "utf8", env });
    const calls = existsSync(log) ? readFileSync(log, "utf8").trimEnd().split("\n") : [];
    return { ...result, calls, compose: calls.filter((call) => call.startsWith("compose ") && !call.startsWith("compose version")) };
  }

  it.each(["2.24.4", "2.24.10", "2.30.0", "v2.29.7", "2.40.3-desktop.1", "3.0.0", "5.8.1"])(
    "runs compose with the egress overlay on Compose %s",
    (version) => {
      const result = runWithComposeVersion(version, "allowlist");
      expect(result.status, result.stderr).toBe(0);
      expect(result.compose).toHaveLength(1);
      expect(result.compose[0]).toContain("docker-compose.egress.yml");
    },
  );

  it.each([["2.24.3"], ["2.23.9"], ["1.29.2"], ["garbage"], [""], [null]])(
    "exits 1 before compose runs on Compose %j",
    (version) => {
      const result = runWithComposeVersion(version, "allowlist", ["up", "-d"]);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("AGRO_EGRESS=allowlist needs Docker Compose 2.24.4 or newer");
      expect(result.compose).toEqual([]);
    },
  );

  it("does not read the Compose version without the egress overlay", () => {
    const result = runWithComposeVersion("2.20.0", undefined);
    expect(result.status, result.stderr).toBe(0);
    expect(result.calls.some((call) => call.startsWith("compose version"))).toBe(false);
    expect(result.compose).toHaveLength(1);
  });

  it("skips the version check for --print-argv", () => {
    const result = runWithComposeVersion("2.20.0", "allowlist", ["--print-argv", "config"]);
    expect(result.status).toBe(0);
    expect(result.calls).toEqual([]);
    expect(result.stdout).toContain("docker-compose.egress.yml");
  });
});
