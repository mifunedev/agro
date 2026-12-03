import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");
const SCRIPT = path.join(REPO_ROOT, ".agro", "scripts", "docker-compose.sh");
const DEVCONTAINER = path.join(REPO_ROOT, ".devcontainer");
const NODE_ID = "0a1b2c3d4e5f";
const NETWORK = `agro-net-${NODE_ID}`;

const FAKE_DOCKER = `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$FAKE_STATE/calls.log"
if [ "$1" = network ] && [ "$2" = inspect ]; then
  name="\${!#}"
  [ -f "$FAKE_STATE/net-$name" ] || exit 1
  cat "$FAKE_STATE/net-$name"
  exit 0
fi
exit 0
`;

let tmp: string;
let state: string;
let binDir: string;

beforeEach(() => {
  tmp = mkdtempSync(path.join(tmpdir(), "compose-network-"));
  state = path.join(tmp, "state");
  binDir = path.join(tmp, "bin");
  mkdirSync(state);
  mkdirSync(binDir);
  mkdirSync(path.join(tmp, ".devcontainer"));
  writeFileSync(path.join(tmp, ".devcontainer", "docker-compose.yml"), "services: {}\n");
  writeFileSync(path.join(binDir, "docker"), FAKE_DOCKER);
  chmodSync(path.join(binDir, "docker"), 0o755);
});

afterEach(() => {
  rmSync(tmp, { recursive: true, force: true });
});

function run(args: string[], nodeId: string | undefined = NODE_ID) {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: `${binDir}:${process.env.PATH}`,
    FAKE_STATE: state,
  };
  delete env.AGRO_NODE_ID;
  if (nodeId !== undefined) env.AGRO_NODE_ID = nodeId;
  return spawnSync("bash", [SCRIPT, "--repo-dir", tmp, ...args], { encoding: "utf8", env });
}

function calls(): string[] {
  const log = path.join(state, "calls.log");
  return existsSync(log) ? readFileSync(log, "utf8").trimEnd().split("\n") : [];
}

const composeCalls = (): string[] => calls().filter((call) => call.startsWith("compose "));
const networkCalls = (): string[] => calls().filter((call) => call.startsWith("network "));

describe("docker-compose.sh brain network", () => {
  it("leaves a missing agro-net-<id> for compose to create", () => {
    const result = run(["up", "-d"]);

    expect(result.status).toBe(0);
    expect(calls()).toEqual([
      `network inspect --format {{index .Labels "agro.brain"}} ${NETWORK}`,
      `compose -f ${path.join(tmp, ".devcontainer", "docker-compose.yml")} up -d`,
    ]);
  });

  it("reuses agro-net-<id> labeled for this brain and exits 0", () => {
    writeFileSync(path.join(state, `net-${NETWORK}`), `${NODE_ID}\n`);

    expect(run(["up", "-d"]).status).toBe(0);
    expect(run(["up", "-d"]).status).toBe(0);
    expect(composeCalls()).toHaveLength(2);
  });

  it("reads AGRO_NODE_ID from the rendered --extra-env-file", () => {
    const extra = path.join(tmp, "agro.env");
    writeFileSync(extra, `AGRO_NODE_ID=${NODE_ID}\n`);

    const result = run(["--extra-env-file", extra, "up", "-d"], undefined);

    expect(result.status).toBe(0);
    expect(networkCalls()).toEqual([`network inspect --format {{index .Labels "agro.brain"}} ${NETWORK}`]);
  });

  it.each([
    ["without the agro.brain label", "<no value>"],
    ["labeled for another brain", "ffffffffffff"],
  ])("refuses up when %s and does not run compose", (_label, owner) => {
    writeFileSync(path.join(state, `net-${NETWORK}`), `${owner}\n`);

    const result = run(["up", "-d"]);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`network ${NETWORK} exists without the label agro.brain=${NODE_ID}`);
    expect(composeCalls()).toEqual([]);
  });

  it("skips the pre-check and runs compose when AGRO_NODE_ID is empty", () => {
    const result = run(["up", "-d"], "");

    expect(result.status).toBe(0);
    expect(networkCalls()).toEqual([]);
    expect(composeCalls()).toHaveLength(1);
  });

  it.each([["config"], ["down"], ["ps"]])("makes no network call for %s", (verb) => {
    expect(run([verb], "").status).toBe(0);
    expect(networkCalls()).toEqual([]);
    expect(composeCalls()).toHaveLength(1);
  });

  it("makes no docker call for up --print-argv", () => {
    const result = run(["--print-argv", "up", "-d"], "");

    expect(result.status).toBe(0);
    expect(calls()).toEqual([]);
  });
});

const dockerComposeAvailable =
  spawnSync("docker", ["compose", "version"], { encoding: "utf8" }).status === 0;

type RenderedService = { networks?: Record<string, unknown> };
type Rendered = {
  services: Record<string, RenderedService>;
  networks?: Record<
    string,
    { name?: string; external?: boolean; internal?: boolean; labels?: Record<string, string> }
  >;
};

function render(files: string[], identity: NodeJS.ProcessEnv = { AGRO_NODE_ID: NODE_ID }): Rendered {
  const env: NodeJS.ProcessEnv = { PATH: process.env.PATH, HOME: process.env.HOME, ...identity };
  const result = spawnSync(
    "docker",
    ["compose", ...files.flatMap((file) => ["-f", path.join(DEVCONTAINER, file)]), "config", "--format", "json"],
    { encoding: "utf8", env, cwd: DEVCONTAINER },
  );
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(result.stdout) as Rendered;
}

describe.skipIf(!dockerComposeAvailable)("compose render of the brain network", () => {
  it.each([["docker-compose.yml"], ["docker-compose.image-only.yml"]])(
    "%s attaches sandbox to default and the compose-managed, labeled agro-net-<id>",
    (base) => {
      const rendered = render([base]);

      expect(Object.keys(rendered.services.sandbox.networks ?? {}).sort()).toEqual(["brain", "default"]);
      expect(rendered.networks?.brain).toMatchObject({
        name: NETWORK,
        labels: { "agro.network": "1", "agro.brain": NODE_ID },
      });
      expect(rendered.networks?.brain?.external).toBeUndefined();
      expect(rendered.networks?.brain?.internal).toBeUndefined();
    },
  );

  it.each([["docker-compose.yml"], ["docker-compose.image-only.yml"]])(
    "%s gives a sandbox without AGRO_NODE_ID a network named for its SANDBOX_NAME",
    (base) => {
      const one = render([base], { SANDBOX_NAME: "one" }).networks?.brain;
      const two = render([base], { SANDBOX_NAME: "two" }).networks?.brain;
      const unnamed = render([base], {}).networks?.brain;

      expect(one).toMatchObject({ name: "agro-net-one", labels: { "agro.brain": "" } });
      expect(two).toMatchObject({ name: "agro-net-two", labels: { "agro.brain": "" } });
      expect(unnamed?.name).toBe("agro-net-agro");
    },
  );

  it("the egress overlay leaves sandbox only on egress-internal and drops the brain network", () => {
    const rendered = render(["docker-compose.yml", "docker-compose.egress.yml"]);

    expect(Object.keys(rendered.services.sandbox.networks ?? {})).toEqual(["egress-internal"]);
    expect(rendered.networks?.["egress-internal"]?.internal).toBe(true);
    expect(Object.keys(rendered.networks ?? {}).sort()).toEqual(["egress-internal", "egress-out"]);
  });
});
