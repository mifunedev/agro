import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertSandboxName,
  ensureNodeIdentity,
  entryRoot,
  listEntries,
  materialize,
  nextDefaultName,
  readSandboxEntry,
  registryRoot,
  resolveSandboxRoot,
  withNodeIdentity,
} from "../registry.js";
import type { LifecycleRunner, RunResult } from "../execution/runner.js";
import { withInvokedBin } from "../../__tests__/invoked-bin.js";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "..");

const cleanups: string[] = [];

afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

function registry(): string {
  const home = mkdtempSync(join(tmpdir(), "oh-registry-"));
  cleanups.push(home);
  vi.stubEnv("AGRO_HOME", home);
  return join(home, "sandboxes");
}

function addEntry(name: string, config: Record<string, unknown> = {}): string {
  const root = entryRoot(name);
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "agro.json"), `${JSON.stringify({ version: 1, name, ...config })}\n`);
  return root;
}

function noDocker(): LifecycleRunner {
  return () => ({ status: 1, error: { code: "ENOENT" } }) as RunResult;
}

function dockerNames(names: string[]): LifecycleRunner {
  return () => ({ status: 0, stdout: `${names.join("\n")}\n` });
}

function walk(base: string, dir: string = base): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(base, abs));
    else out.push(relative(base, abs));
  }
  return out.sort();
}

describe("registryRoot", () => {
  it("is ${AGRO_HOME}/sandboxes", () => {
    const root = registry();
    expect(registryRoot()).toBe(root);
  });
});

describe("sandbox names", () => {
  it("accepts lowercase names with digits and dashes", () => {
    for (const name of ["agro-sbx-1", "box", "a1-b2", "a", "a".repeat(63)]) {
      expect(() => assertSandboxName(name, "host")).not.toThrow();
    }
  });

  it("rejects anything else, naming the rule", () => {
    for (const name of ["Box", "-box", "box-", "my_box", "a".repeat(64), "a b", "box/../etc", ""]) {
      expect(() => assertSandboxName(name, "host"), name).toThrow(
        /invalid sandbox name .* use 1-63 lowercase letters, digits and dashes, starting and ending with a letter or digit/,
      );
    }
  });
});

describe("ensureNodeIdentity", () => {
  it("writes a 12-hex nodeId and the legacy home volume into an entry without them and leaves a complete entry untouched", () => {
    registry();
    const root = addEntry("box");
    const filled = ensureNodeIdentity(root, readSandboxEntry(root, "agro"), "box");
    expect(filled.nodeId).toMatch(/^[0-9a-f]{12}$/);
    expect(filled.storage?.homeVolume).toBe("box_workspace");
    const stored = JSON.parse(readFileSync(join(root, "agro.json"), "utf8"));
    expect(stored.nodeId).toBe(filled.nodeId);
    expect(stored.storage.homeVolume).toBe("box_workspace");

    const before = readFileSync(join(root, "agro.json"), "utf8");
    const config = readSandboxEntry(root, "agro");
    expect(ensureNodeIdentity(root, config, "box")).toBe(config);
    expect(readFileSync(join(root, "agro.json"), "utf8")).toBe(before);
  });

  it("keeps a recorded home volume and fills only a missing nodeId", () => {
    registry();
    const root = addEntry("box", { storage: { homeVolume: "agro-home-0a1b2c3d4e5f", homePath: "/srv/home" } });
    const filled = ensureNodeIdentity(root, readSandboxEntry(root, "agro"), "box");
    expect(filled.storage).toEqual({ homeVolume: "agro-home-0a1b2c3d4e5f", homePath: "/srv/home" });
    expect(filled.nodeId).toMatch(/^[0-9a-f]{12}$/);
  });

  it("names a new node's home volume agro-home-<nodeId>", () => {
    const fresh = withNodeIdentity({ version: 1, name: "box", storage: { homePath: "/srv/home" } });
    expect(fresh.nodeId).toMatch(/^[0-9a-f]{12}$/);
    expect(fresh.storage).toEqual({ homePath: "/srv/home", homeVolume: `agro-home-${fresh.nodeId}` });
  });
});

describe("nextDefaultName", () => {
  it("hands out agro-sbx-1 then agro-sbx-2 as entries appear", () => {
    registry();
    expect(nextDefaultName(noDocker())).toBe("agro-sbx-1");
    addEntry("agro-sbx-1");
    expect(nextDefaultName(noDocker())).toBe("agro-sbx-2");
  });

  it("skips a name a running container already owns", () => {
    registry();
    expect(nextDefaultName(dockerNames(["agro-sbx-1", "unrelated"]))).toBe("agro-sbx-2");
  });

  it("tolerates docker being absent", () => {
    registry();
    expect(
      nextDefaultName(() => {
        throw new Error("spawn docker ENOENT");
      }),
    ).toBe("agro-sbx-1");
  });
});

describe("listEntries", () => {
  it("lists only directories that carry an agro.json, sorted", () => {
    const root = registry();
    addEntry("beta");
    addEntry("alpha");
    mkdirSync(join(root, "not-an-entry"), { recursive: true });
    expect(listEntries()).toEqual(["alpha", "beta"]);
  });

  it("lists and resolves an existing entry whose name only the old rule allows", () => {
    const registryPath = registry();
    const root = addEntry("my-box-");
    expect(root).toBe(join(registryPath, "my-box-"));
    expect(listEntries()).toEqual(["my-box-"]);
    expect(resolveSandboxRoot({ name: "my-box-" })).toBe(root);
  });

  it.each(["../etc", "Box", "-box", "a b", ""])("refuses the unsafe entry path %j", (name) => {
    registry();
    expect(() => entryRoot(name)).toThrow(/invalid sandbox name/);
  });

  it("is empty when the registry does not exist yet", () => {
    registry();
    expect(listEntries()).toEqual([]);
  });
});

function addFreshEntry(name: string): string {
  const root = entryRoot(name);
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "agro.json"), `${JSON.stringify({ version: 1, name })}\n`);
  return root;
}

describe("materialize", () => {
  it("writes the scripts under .agro/ for every entry", () => {
    registry();
    const fresh = addFreshEntry("fresh");
    materialize(fresh);
    expect(walk(fresh)).toEqual([
      ".agro/scripts/check-host-port.sh",
      ".agro/scripts/docker-compose.sh",
      ".agro/scripts/paths.sh",
      ".devcontainer/docker-compose.docker-sock.yml",
      ".devcontainer/docker-compose.egress.yml",
      ".devcontainer/docker-compose.ssh.yml",
      ".devcontainer/docker-compose.yml",
      "agro.json",
    ]);

    const another = addEntry("another");
    materialize(another);
    expect(walk(another).filter((rel) => rel.endsWith(".sh"))).toEqual([
      ".agro/scripts/check-host-port.sh",
      ".agro/scripts/docker-compose.sh",
      ".agro/scripts/paths.sh",
    ]);
    expect(existsSync(join(another, ".oh"))).toBe(false);
  });

  it("writes exactly the bundled files, executable where they are scripts", () => {
    registry();
    const root = addEntry("box");
    materialize(root);

    expect(walk(root)).toEqual([
      ".agro/scripts/check-host-port.sh",
      ".agro/scripts/docker-compose.sh",
      ".agro/scripts/paths.sh",
      ".devcontainer/docker-compose.docker-sock.yml",
      ".devcontainer/docker-compose.egress.yml",
      ".devcontainer/docker-compose.ssh.yml",
      ".devcontainer/docker-compose.yml",
      "agro.json",
    ]);
    for (const script of ["docker-compose.sh", "check-host-port.sh"]) {
      expect(statSync(join(root, ".agro", "scripts", script)).mode & 0o111, script).not.toBe(0);
    }
  });

  it("materialises the tracked file texts byte for byte", () => {
    registry();
    const root = addEntry("box");
    materialize(root);
    const tracked = (rel: string): string => readFileSync(join(REPO_ROOT, rel), "utf8");

    expect(readFileSync(join(root, ".devcontainer", "docker-compose.ssh.yml"), "utf8")).toBe(
      tracked(".devcontainer/docker-compose.ssh.yml"),
    );
    expect(readFileSync(join(root, ".agro", "scripts", "docker-compose.sh"), "utf8")).toBe(
      tracked(".agro/scripts/docker-compose.sh"),
    );
  });

  it("picks the image-only base without a repo and the build base with one", () => {
    registry();
    const root = addEntry("box");

    materialize(root);
    const imageOnly = readFileSync(join(root, ".devcontainer", "docker-compose.yml"), "utf8");
    expect(imageOnly).not.toContain("build:");

    materialize(root, { repo: "/srv/checkout" });
    const withRepo = readFileSync(join(root, ".devcontainer", "docker-compose.yml"), "utf8");
    expect(withRepo).toContain("context: ${AGRO_REPO_DIR:-..}");
    expect(withRepo).toContain("${AGRO_REPO_DIR:-..}:/home/sandbox/harness");
  });

  it("overwrites a drifted file so the entry always matches the CLI", () => {
    registry();
    const root = addEntry("box");
    materialize(root);
    writeFileSync(join(root, ".agro", "scripts", "docker-compose.sh"), "drifted\n");

    materialize(root);
    expect(readFileSync(join(root, ".agro", "scripts", "docker-compose.sh"), "utf8")).toBe(
      readFileSync(join(REPO_ROOT, ".agro/scripts/docker-compose.sh"), "utf8"),
    );
  });

  it("writes egress-allow.txt only for an allowlist entry", () => {
    registry();
    const open = addEntry("open-entry");
    materialize(open);
    expect(existsSync(join(open, "egress-allow.txt"))).toBe(false);

    const allowed = addEntry("allow-entry", { access: { egress: "allowlist", egressAllow: [] } });
    materialize(allowed);
    expect(walk(allowed)).toContain("egress-allow.txt");
  });

  it.each([
    ["an invalid runtime", JSON.stringify({ version: 1, runtime: "openshell" }), "agro.json: runtime must be one of docker"],
    ["malformed JSON", "{ not json", "agro.json is not valid JSON"],
  ])("refuses an entry with %s and writes no file", (_label, body, detail) => {
    registry();
    const root = addEntry("invalid");
    writeFileSync(join(root, "agro.json"), body);
    expect(() => materialize(root, { repo: "/srv/checkout" })).toThrow(detail);
    expect(walk(root)).toEqual(["agro.json"]);
  });

  it("writes nothing outside the entry it was given", () => {
    const registryPath = registry();
    const root = addEntry("box");
    materialize(root, { repo: "/srv/checkout" });

    for (const rel of walk(root)) expect(rel.startsWith("..")).toBe(false);
    expect(readdirSync(registryPath)).toEqual(["box"]);
    expect(existsSync(join(registryPath, "..", ".devcontainer"))).toBe(false);
    expect(existsSync(join("/srv", "checkout"))).toBe(false);
  });
});

describe("resolveSandboxRoot", () => {
  it("resolves an explicit name to its entry", () => {
    registry();
    const root = addEntry("box");
    addEntry("other");
    expect(resolveSandboxRoot({ name: "box" })).toBe(root);
  });

  it("errors naming the registry path when the named entry is absent", () => {
    const registryPath = registry();
    expect(() => resolveSandboxRoot({ name: "absent" })).toThrow(registryPath);
    expect(() => resolveSandboxRoot({ name: "absent" })).toThrow("no sandbox named `absent`");
  });

  it("resolves the single registered entry when no name is given", () => {
    registry();
    const root = addEntry("only");
    expect(resolveSandboxRoot({ cwd: tmpdir() })).toBe(root);
  });

  it("falls back to the entry whose repo contains the cwd", () => {
    registry();
    const checkout = mkdtempSync(join(tmpdir(), "oh-registry-repo-"));
    cleanups.push(checkout);
    addEntry("elsewhere", { repo: "/nowhere" });
    const root = addEntry("mine", { repo: checkout });
    expect(resolveSandboxRoot({ cwd: join(checkout, "packages", "app") })).toBe(root);
  });

  it.each([
    ["an invalid runtime", JSON.stringify({ version: 1, runtime: "openshell", repo: "/" })],
    ["malformed JSON", "{ not json"],
  ])("skips an entry with %s during the checkout scan", (_label, body) => {
    registry();
    const checkout = mkdtempSync(join(tmpdir(), "oh-registry-repo-"));
    cleanups.push(checkout);
    writeFileSync(join(addEntry("aaa-invalid"), "agro.json"), body);
    const root = addEntry("mine", { repo: checkout });
    expect(resolveSandboxRoot({ cwd: join(checkout, "app") })).toBe(root);
  });

  it("refuses an invalid entry nested under a healthy parent checkout", () => {
    registry();
    const parent = mkdtempSync(join(tmpdir(), "oh-registry-repo-"));
    cleanups.push(parent);
    const nested = join(parent, "nested");
    addEntry("aa-parent", { repo: parent });
    const invalid = addEntry("zz-invalid", { runtime: "podman", checkout: nested });
    expect(() => resolveSandboxRoot({ cwd: join(nested, "app"), command: "agro ps" })).toThrow(
      `agro ps: agro.json: runtime must be one of docker\nagro ps: fix ${join(invalid, "agro.json")}, or remove the entry ${invalid}`,
    );
    expect(resolveSandboxRoot({ cwd: join(parent, "other") })).toBe(join(registryRoot(), "aa-parent"));
  });

  it("errors listing the registered names when nothing matches", () => {
    registry();
    addEntry("alpha");
    addEntry("beta");
    expect(() => resolveSandboxRoot({ cwd: tmpdir() })).toThrow(/alpha, beta/);
  });

  it("errors pointing at the install verb when the registry is empty", () => {
    registry();
    for (const bin of ["agro", "agro"]) {
      withInvokedBin(bin, () => {
        expect(() => resolveSandboxRoot({ cwd: tmpdir() })).toThrow(
          new RegExp(`no sandbox is registered .* \`${bin} sandbox install docker\``),
        );
      });
    }
  });
});

describe("agroHome — registry home", () => {
  it("honors AGRO_HOME", () => {
    const home = mkdtempSync(join(tmpdir(), "agro-registry-home-"));
    cleanups.push(home);
    vi.stubEnv("AGRO_HOME", home);
    expect(registryRoot()).toBe(join(home, "sandboxes"));
  });

  it("ignores the retired OH_HOME spelling", () => {
    const legacy = mkdtempSync(join(tmpdir(), "agro-registry-legacy-"));
    cleanups.push(legacy);
    vi.stubEnv("AGRO_HOME", "");
    vi.stubEnv("OH_HOME", legacy);
    expect(registryRoot()).not.toBe(join(legacy, "sandboxes"));
  });
});
