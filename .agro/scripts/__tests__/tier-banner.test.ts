import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const bannerFile = path.join(repoRoot, ".devcontainer/mifunetu/tier-banner.sh");

interface Node {
  commands?: string[];
  sshd?: boolean;
  network?: string;
  workspace?: boolean;
  harness?: boolean;
  socket?: boolean | "regular file";
  name?: string;
  hostname?: string;
  volume?: string;
  agroImage?: boolean;
  home?: string;
}

const roots: string[] = [];
const socketDir = mkdtempSync(path.join(tmpdir(), "tier-socket-"));
const socketFile = path.join(socketDir, "docker.sock");
const socketServer = createServer();

beforeAll(() => new Promise<void>((done) => socketServer.listen(socketFile, done)));

afterAll(async () => {
  await new Promise((done) => socketServer.close(done));
  rmSync(socketDir, { recursive: true, force: true });
});

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop()!, { recursive: true, force: true });
});

function touch(file: string, mode = 0o644): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, "");
  chmodSync(file, mode);
}

function fakeNode(node: Node): { env: NodeJS.ProcessEnv } {
  const dir = mkdtempSync(path.join(tmpdir(), "tier-banner-"));
  roots.push(dir);
  const root = path.join(dir, "root");
  const home = path.join(dir, "home");
  const bin = path.join(dir, "bin");
  mkdirSync(bin, { recursive: true });
  mkdirSync(home, { recursive: true });
  for (const command of node.commands ?? ["node"]) touch(path.join(bin, command), 0o755);
  if (node.sshd) touch(path.join(root, "etc/ssh/sshd_config.d/agro.conf"));
  if (node.socket === "regular file") touch(path.join(root, "var/run/docker.sock"));
  else if (node.socket) {
    mkdirSync(path.join(root, "var/run"), { recursive: true });
    symlinkSync(socketFile, path.join(root, "var/run/docker.sock"));
  }
  if (node.agroImage) touch(path.join(root, "etc/agro/sandbox"));
  if (node.workspace) mkdirSync(path.join(home, ".agro/workspaces/harness/.git"), { recursive: true });
  if (node.harness) touch(path.join(home, ".local/share/agro/harnesses/claude.installed"));
  if (node.hostname !== undefined) {
    mkdirSync(path.join(root, "etc"), { recursive: true });
    writeFileSync(path.join(root, "etc/hostname"), `${node.hostname}\n`);
  }
  const env: NodeJS.ProcessEnv = { HOME: node.home ?? home, PATH: bin, MIFUNETU_ROOT: root };
  if (node.name !== undefined) env.SANDBOX_NAME = node.name;
  if (node.volume !== undefined) env.SANDBOX_VOLUME = node.volume;
  if (node.network !== undefined) env.SANDBOX_NETWORK = node.network;
  return { env };
}

function banner(node: Node, interactive = true): string {
  const { env } = fakeNode(node);
  const result = spawnSync("/bin/sh", [interactive ? "-ic" : "-c", '. "$1"', "sh", bannerFile], {
    env,
    encoding: "utf8",
  });
  expect(result.status).toBe(0);
  return node.home === undefined ? result.stdout.replaceAll(env.HOME!, "<home>") : result.stdout;
}

function lines(name: string, profile: string, volume: string, next: string): string {
  return [`name: ${name}`, `profile: ${profile}`, volume, `next: ${next}`, ""].join("\n");
}

const kept = (volume: string) => `volume: ${volume} → <home> (persists across recreate)`;
const AGRO = ["node", "agro"];
const HAND = { commands: AGRO, sshd: true, network: "agro-hands", name: "alpha", volume: "agro-hand-alpha" };
const BRAIN = { commands: AGRO, workspace: true, harness: true, socket: true, name: "main", volume: "main" };

describe("tier banner", () => {
  it("prints the base profile and the npm install step on a node with no agro", () => {
    expect(banner({ name: "box", volume: "box" })).toBe(
      lines("box", "base", kept("box"), "npm i -g @mifune/agro"),
    );
  });

  it("prints the install script step on a base with no node", () => {
    expect(banner({ commands: [], name: "box", volume: "box" })).toBe(
      lines("box", "base", kept("box"), "curl -fsSL https://mifune.dev/install.sh | sh"),
    );
  });

  it.each([
    ["without sshd", {}],
    ["with agro-hands but without sshd", { network: "agro-hands" }],
  ])("prints the base profile and the node create step on a node with agro %s", (_, extra) => {
    expect(banner({ commands: AGRO, name: "box", volume: "box", ...extra })).toBe(
      lines("box", "base", kept("box"), "agro node create --provider docker --name <name> (on the brain)"),
    );
  });

  it.each([
    ["without SANDBOX_NETWORK", undefined],
    ["on another network", "bridge"],
  ])("prints the hand profile and the next step of a hand %s", (_, network) => {
    const hand = { ...HAND, network };
    expect(banner(hand)).toBe(lines("alpha", "hand", kept("agro-hand-alpha"), "agro workspace create"));
    expect(banner({ ...hand, workspace: true, harness: true })).toBe(
      lines("alpha", "hand", kept("agro-hand-alpha"), "agro node recreate alpha --provider docker --profile brain (on the host)"),
    );
  });

  it("prints the hand profile on a fork of a brain with a regular file at the Docker socket path", () => {
    expect(banner({ ...HAND, socket: "regular file" })).toBe(
      lines("alpha", "hand", kept("agro-hand-alpha"), "agro workspace create"),
    );
  });

  it("prints the hand profile and the workspace step on a hand with no workspace", () => {
    expect(banner(HAND)).toBe(lines("alpha", "hand", kept("agro-hand-alpha"), "agro workspace create"));
  });

  it("prints the harness step on a hand with a workspace and no harness", () => {
    expect(banner({ ...HAND, workspace: true })).toBe(
      lines("alpha", "hand", kept("agro-hand-alpha"), "agro harness install <harness>"),
    );
  });

  it("prints the graduation step on a hand with a workspace and a harness", () => {
    expect(banner({ ...HAND, workspace: true, harness: true })).toBe(
      lines("alpha", "hand", kept("agro-hand-alpha"), "agro node recreate alpha --provider docker --profile brain (on the host)"),
    );
  });

  it("prints the brain banner on a node with agro, a workspace, a harness, and the Docker socket", () => {
    expect(banner(BRAIN)).toBe(
      [
        "name: main",
        "profile: brain",
        "volume: main → <home> (persists across recreate)",
        "next: agro node create --provider docker --name <hand>",
        "",
      ].join("\n"),
    );
  });

  it("prints the harness step on a brain with a missing harness", () => {
    expect(banner({ ...BRAIN, harness: false })).toBe(
      lines("main", "brain", kept("main"), "agro harness install <harness>"),
    );
  });

  it("prints the workspace step on a brain with a missing workspace", () => {
    expect(banner({ ...BRAIN, workspace: false, harness: false })).toBe(
      lines("main", "brain", kept("main"), "agro workspace create"),
    );
  });

  it("prints the unknown volume line when SANDBOX_VOLUME is unset", () => {
    expect(banner({ name: "box" })).toBe(
      lines("box", "base", "volume: unknown → <home>", "npm i -g @mifune/agro"),
    );
  });

  it.each(["/home/mifune", "/home/sandbox"])("names the home %s of the login user at run time", (home) => {
    expect(banner({ name: "box", volume: "box", home })).toBe(
      lines("box", "base", `volume: box → ${home} (persists across recreate)`, "npm i -g @mifune/agro"),
    );
    expect(banner({ name: "box", home })).toBe(lines("box", "base", `volume: unknown → ${home}`, "npm i -g @mifune/agro"));
  });

  it("names the node from the hostname when SANDBOX_NAME is unset", () => {
    expect(banner({ hostname: "agro-hand-beta", volume: "agro-hand-beta" })).toBe(
      lines("agro-hand-beta", "base", kept("agro-hand-beta"), "npm i -g @mifune/agro"),
    );
  });

  it("prints nothing in a non-interactive shell", () => {
    expect(banner(BRAIN, false)).toBe("");
    expect(banner({ name: "box" }, false)).toBe("");
  });

  it("prints nothing on an agro image node with /etc/agro/sandbox", () => {
    expect(banner({ ...BRAIN, agroImage: true })).toBe("");
    expect(banner({ name: "box", volume: "box", agroImage: true })).toBe("");
  });

  it("prints no tier line and no agro hands step on any node", () => {
    const outputs = [
      banner({ name: "box", volume: "box" }),
      banner({ commands: AGRO, name: "box", volume: "box" }),
      banner({ ...HAND, workspace: true, harness: true }),
      banner(BRAIN),
    ];
    for (const output of outputs) {
      expect(output.split("\n").filter((line) => line.startsWith("tier:"))).toEqual([]);
      expect(output).not.toContain("agro hands");
    }
    expect(readFileSync(bannerFile, "utf8")).not.toContain("agro hands");
  });

  it("names no install URL other than https://mifune.dev/install.sh", () => {
    const urls = readFileSync(bannerFile, "utf8").match(/https?:\/\/[^\s'"]+/g);
    expect(urls).toEqual(["https://mifune.dev/install.sh"]);
  });
});
