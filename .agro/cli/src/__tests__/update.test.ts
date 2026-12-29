import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { runUpdate, assertDestInTarget } from "../commands/update.js";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { withInvokedBin } from "./invoked-bin.js";


let tmpdirs: string[] = [];

function mkTmp(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "agro-update-"));
  tmpdirs.push(d);
  return d;
}

interface IoCapture {
  out: string[];
  err: string[];
  io: { stdout: (s: string) => void; stderr: (s: string) => void };
}

function mkIo(): IoCapture {
  const out: string[] = [];
  const err: string[] = [];
  const io = {
    stdout: (s: string) => out.push(s),
    stderr: (s: string) => err.push(s),
  };
  return { out, err, io };
}

function writeFile(root: string, rel: string, content: string): void {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

function readFile(root: string, rel: string): string {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function buildEquippedRepo(
  root: string,
  opts: {
    version: string;
    controlPlane?: Record<string, string>;
    project?: Record<string, string>;
  },
): void {
  writeFile(
    root,
    ".agro/cli/package.json",
    JSON.stringify({ name: "agro", version: opts.version }, null, 2),
  );

  const control = opts.controlPlane ?? {
    ".agro/scripts/foo.sh": "#!/bin/sh\necho foo\n",
    ".agro/cli/src/cli.ts": "export const x = 1;\n",
  };
  for (const [rel, content] of Object.entries(control)) {
    writeFile(root, rel, content);
  }

  const project = opts.project ?? {
    ".devcontainer/.env": "SANDBOX_NAME=my-harness\n",
    "src/app.ts": "console.log('app');\n",
  };
  for (const [rel, content] of Object.entries(project)) {
    writeFile(root, rel, content);
  }
}

beforeEach(() => {
  tmpdirs = [];
});

afterEach(() => {
  for (const d of tmpdirs) {
    fs.rmSync(d, { recursive: true, force: true });
  }
  tmpdirs = [];
});


describe("runUpdate", () => {
  it("1. UPGRADE: newer source version overlays changed + new files (rc 0)", async () => {
    const from = mkTmp();
    const target = mkTmp();

    buildEquippedRepo(from, {
      version: "0.2.0",
      controlPlane: {
        ".agro/scripts/foo.sh": "#!/bin/sh\necho foo-NEW\n",
        ".agro/cli/src/cli.ts": "export const x = 1;\n",
        ".agro/scripts/brand-new.sh": "#!/bin/sh\necho brand-new\n",
      },
    });
    buildEquippedRepo(target, {
      version: "0.1.0",
      controlPlane: {
        ".agro/scripts/foo.sh": "#!/bin/sh\necho foo-OLD\n",
        ".agro/cli/src/cli.ts": "export const x = 1;\n",
      },
    });

    const { io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);

    expect(rc).toBe(0);
    expect(readFile(target, ".agro/scripts/foo.sh")).toBe(
      "#!/bin/sh\necho foo-NEW\n",
    );
    expect(fs.existsSync(path.join(target, ".agro/scripts/brand-new.sh"))).toBe(
      true,
    );
    expect(readFile(target, ".agro/scripts/brand-new.sh")).toBe(
      "#!/bin/sh\necho brand-new\n",
    );
  });

  it("2. PROJECT UNTOUCHED: nothing outside <target>/.agro/ is mutated or created", async () => {
    const base = mkTmp();
    const from = path.join(base, "from");
    const target = path.join(base, "target");
    fs.mkdirSync(from);
    fs.mkdirSync(target);

    buildEquippedRepo(from, {
      version: "0.2.0",
      controlPlane: {
        ".agro/scripts/foo.sh": "#!/bin/sh\necho foo-NEW\n",
        ".agro/scripts/brand-new.sh": "#!/bin/sh\necho brand-new\n",
      },
    });
    buildEquippedRepo(target, {
      version: "0.1.0",
      controlPlane: {
        ".agro/scripts/foo.sh": "#!/bin/sh\necho foo-OLD\n",
      },
    });

    const envBefore = readFile(target, ".devcontainer/.env");
    const appBefore = readFile(target, "src/app.ts");
    const topBefore = fs.readdirSync(target).sort();
    const baseBefore = fs.readdirSync(base).sort();

    const { io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);
    expect(rc).toBe(0);

    expect(readFile(target, ".devcontainer/.env")).toBe(envBefore);
    expect(readFile(target, "src/app.ts")).toBe(appBefore);

    expect(fs.readdirSync(target).sort()).toEqual(topBefore);
    expect(fs.readdirSync(base).sort()).toEqual(baseBefore);
  });

  it("3. EQUAL NO-OP: equal versions, no force → rc 0, 'already up to date', no writes", async () => {
    const from = mkTmp();
    const target = mkTmp();

    buildEquippedRepo(from, {
      version: "0.1.0",
      controlPlane: { ".agro/scripts/foo.sh": "#!/bin/sh\necho from\n" },
    });
    buildEquippedRepo(target, {
      version: "0.1.0",
      controlPlane: { ".agro/scripts/foo.sh": "#!/bin/sh\necho target\n" },
    });

    const ctlBefore = readFile(target, ".agro/scripts/foo.sh");
    const mtimeBefore = fs.statSync(
      path.join(target, ".agro/scripts/foo.sh"),
    ).mtimeMs;

    const { out, io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);

    expect(rc).toBe(0);
    expect(out.join("")).toContain("already up to date");
    expect(readFile(target, ".agro/scripts/foo.sh")).toBe(ctlBefore);
    expect(fs.statSync(path.join(target, ".agro/scripts/foo.sh")).mtimeMs).toBe(
      mtimeBefore,
    );
  });

  it("4. FORCE: --force re-overlays even on equal versions", async () => {
    const from = mkTmp();
    const target = mkTmp();

    buildEquippedRepo(from, {
      version: "0.1.0",
      controlPlane: { ".agro/scripts/foo.sh": "#!/bin/sh\necho SOURCE\n" },
    });
    buildEquippedRepo(target, {
      version: "0.1.0",
      controlPlane: { ".agro/scripts/foo.sh": "#!/bin/sh\necho LOCAL-EDIT\n" },
    });

    const opts = { targetDir: target, fromDir: from };
    const { io } = mkIo();
    const rc = await runUpdate({ bin: "agro", ...opts, force: true }, io);

    expect(rc).toBe(0);
    expect(readFile(target, ".agro/scripts/foo.sh")).toBe("#!/bin/sh\necho SOURCE\n");
  });

  it("5. DOWNGRADE REFUSE: older source refused (rc 1, 'downgrade'); --force overrides; pre-release suffix treated equal", async () => {
    {
      const from = mkTmp();
      const target = mkTmp();
      buildEquippedRepo(from, { version: "0.1.0" });
      buildEquippedRepo(target, { version: "0.2.0" });

      const { err, io } = mkIo();
      const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);
      expect(rc).toBe(1);
      expect(err.join("")).toContain("downgrade");
    }

    {
      const from = mkTmp();
      const target = mkTmp();
      buildEquippedRepo(from, { version: "0.1.0" });
      buildEquippedRepo(target, { version: "0.2.0" });

      const { io } = mkIo();
      const rc = await runUpdate(
        { bin: "agro", targetDir: target, fromDir: from, force: true },
        io,
      );
      expect(rc).toBe(0);
    }

    {
      const from = mkTmp();
      const target = mkTmp();
      buildEquippedRepo(from, { version: "0.1.0" });
      buildEquippedRepo(target, { version: "0.1.0-dev" });

      const { out, io } = mkIo();
      const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);
      expect(rc).toBe(0);
      expect(out.join("")).toContain("already up to date");
    }
  });

  it("6. DRY-RUN: every line prefixed [dry-run], no writes (even with force on a downgrade)", async () => {
    {
      const from = mkTmp();
      const target = mkTmp();
      buildEquippedRepo(from, {
        version: "0.2.0",
        controlPlane: {
          ".agro/scripts/foo.sh": "#!/bin/sh\necho from\n",
          ".agro/scripts/brand-new.sh": "#!/bin/sh\necho brand-new\n",
        },
      });
      buildEquippedRepo(target, {
        version: "0.1.0",
        controlPlane: { ".agro/scripts/foo.sh": "#!/bin/sh\necho target\n" },
      });

      const overwriteBefore = readFile(target, ".agro/scripts/foo.sh");

      const { out, io } = mkIo();
      const rc = await runUpdate(
        { bin: "agro", targetDir: target, fromDir: from, dryRun: true },
        io,
      );

      expect(rc).toBe(0);
      expect(out.length).toBeGreaterThan(0);
      expect(out.every((l) => l.startsWith("[dry-run] "))).toBe(true);

      expect(readFile(target, ".agro/scripts/foo.sh")).toBe(overwriteBefore);
      expect(fs.existsSync(path.join(target, ".agro/scripts/brand-new.sh"))).toBe(
        false,
      );
    }

    {
      const from = mkTmp();
      const target = mkTmp();
      buildEquippedRepo(from, {
        version: "0.1.0",
        controlPlane: { ".agro/scripts/foo.sh": "#!/bin/sh\necho from\n" },
      });
      buildEquippedRepo(target, {
        version: "0.2.0",
        controlPlane: { ".agro/scripts/foo.sh": "#!/bin/sh\necho target\n" },
      });

      const before = readFile(target, ".agro/scripts/foo.sh");

      const { io } = mkIo();
      const rc = await runUpdate(
        { bin: "agro", targetDir: target, fromDir: from, force: true, dryRun: true },
        io,
      );

      expect(rc).toBe(0);
      expect(readFile(target, ".agro/scripts/foo.sh")).toBe(before);
    }
  });

  it("9. VOLATILE SKIP: nested node_modules/ and dist/ segments are not copied", async () => {
    const from = mkTmp();
    const target = mkTmp();

    buildEquippedRepo(from, {
      version: "0.2.0",
      controlPlane: {
        ".agro/scripts/foo.sh": "#!/bin/sh\necho from\n",
        ".agro/cli/node_modules/pkg/index.js": "module.exports = {};\n",
        ".agro/cli/dist/agro.js": "console.log('built');\n",
      },
    });
    buildEquippedRepo(target, { version: "0.1.0" });

    const { io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);
    expect(rc).toBe(0);

    expect(
      fs.existsSync(path.join(target, ".agro/cli/node_modules/pkg/index.js")),
    ).toBe(false);
    expect(fs.existsSync(path.join(target, ".agro/cli/dist/agro.js"))).toBe(false);
    expect(fs.existsSync(path.join(target, ".agro/scripts/foo.sh"))).toBe(true);
  });
});


function retireManifest(retire?: string[]): string {
  const manifest: Record<string, unknown> = { include: ["**"], exclude: [] };
  if (retire !== undefined) manifest.retire = retire;
  return JSON.stringify(manifest);
}

describe("runUpdate — retire", () => {
  it("removes files matched by a retire glob and prints each one", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildEquippedRepo(from, {
      version: "0.2.0",
      controlPlane: {
        ".agro/manifest.json": retireManifest(["skills/sandbox/**"]),
        ".agro/scripts/foo.sh": "#!/bin/sh\necho foo\n",
      },
    });
    buildEquippedRepo(target, {
      version: "0.1.0",
      controlPlane: {
        ".agro/scripts/foo.sh": "#!/bin/sh\necho foo\n",
        ".agro/skills/sandbox/SKILL.md": "old sandbox\n",
        ".agro/skills/sandbox/refs/notes.md": "local edit\n",
        ".agro/skills/my-skill/SKILL.md": "mine\n",
      },
    });

    const { out, io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);
    const stdout = out.join("");

    expect(rc).toBe(0);
    expect(fs.existsSync(path.join(target, ".agro/skills/sandbox"))).toBe(false);
    expect(stdout).toContain("remove skills/sandbox/SKILL.md\n");
    expect(stdout).toContain("remove skills/sandbox/refs/notes.md\n");
    expect(stdout).toMatch(/2 overwritten, 2 removed, \d+ skipped/);
    expect(readFile(target, ".agro/skills/my-skill/SKILL.md")).toBe("mine\n");
  });

  it("keeps excluded secret files inside a retired folder", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildEquippedRepo(from, {
      version: "0.2.0",
      controlPlane: {
        ".agro/manifest.json": JSON.stringify({
          include: ["**"],
          exclude: ["**/.env", "**/auth.json"],
          retire: ["skills/sandbox/**", "skills/remote-sandbox"],
        }),
      },
    });
    buildEquippedRepo(target, {
      version: "0.1.0",
      controlPlane: {
        ".agro/skills/sandbox/SKILL.md": "old\n",
        ".agro/skills/sandbox/.env": "SECRET=1\n",
        ".agro/skills/sandbox/auth.json": "{}\n",
        ".agro/skills/remote-sandbox/SKILL.md": "old\n",
      },
    });

    const { out, io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);
    const stdout = out.join("");

    expect(rc).toBe(0);
    expect(stdout).toContain("remove skills/sandbox/SKILL.md\n");
    expect(stdout).toContain("remove skills/remote-sandbox/SKILL.md\n");
    expect(stdout).not.toContain("remove skills/sandbox/.env");
    expect(stdout).not.toContain("remove skills/sandbox/auth.json");
    expect(readFile(target, ".agro/skills/sandbox/.env")).toBe("SECRET=1\n");
    expect(readFile(target, ".agro/skills/sandbox/auth.json")).toBe("{}\n");
    expect(fs.existsSync(path.join(target, ".agro/skills/remote-sandbox"))).toBe(false);
  });

  it.skipIf(process.getuid?.() === 0)("an unreadable folder outside every retire prefix does not stop the run", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildEquippedRepo(from, {
      version: "0.2.0",
      controlPlane: { ".agro/manifest.json": retireManifest(["skills/sandbox/**"]) },
    });
    buildEquippedRepo(target, {
      version: "0.1.0",
      controlPlane: {
        ".agro/skills/sandbox/SKILL.md": "old\n",
        ".agro/logs/private/x.log": "x\n",
      },
    });
    const locked = path.join(target, ".agro/logs/private");
    fs.chmodSync(locked, 0o000);

    let rc: number;
    const { out, io } = mkIo();
    try {
      rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);
    } finally {
      fs.chmodSync(locked, 0o755);
    }

    expect(rc).toBe(0);
    expect(out.join("")).toContain("remove skills/sandbox/SKILL.md\n");
    expect(fs.existsSync(path.join(target, ".agro/skills/sandbox"))).toBe(false);
  });

  it("ignores non-string retire entries and strips a trailing slash", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildEquippedRepo(from, {
      version: "0.2.0",
      controlPlane: {
        ".agro/manifest.json": JSON.stringify({
          include: ["**"],
          exclude: [],
          retire: ["skills/sandbox/**", null, 3, "skills/remote-sandbox/"],
        }),
      },
    });
    buildEquippedRepo(target, {
      version: "0.1.0",
      controlPlane: {
        ".agro/skills/sandbox/SKILL.md": "old\n",
        ".agro/skills/remote-sandbox/SKILL.md": "old\n",
      },
    });

    const { out, io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);

    expect(rc).toBe(0);
    expect(out.join("")).toContain("remove skills/sandbox/SKILL.md\n");
    expect(out.join("")).toContain("remove skills/remote-sandbox/SKILL.md\n");
    expect(fs.existsSync(path.join(target, ".agro/skills/remote-sandbox"))).toBe(false);
  });

  it("leaves files behind a symlinked intermediate folder in place", async () => {
    const outside = mkTmp();
    writeFile(outside, "agent-skills/sandbox/SKILL.md", "outside\n");
    const from = mkTmp();
    const target = mkTmp();
    buildEquippedRepo(from, {
      version: "0.2.0",
      controlPlane: { ".agro/manifest.json": retireManifest(["skills/sandbox/**"]) },
    });
    buildEquippedRepo(target, { version: "0.1.0" });
    fs.symlinkSync(path.join(outside, "agent-skills"), path.join(target, ".agro/skills"));

    const { out, io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);

    expect(rc).toBe(0);
    expect(out.join("")).not.toContain("remove ");
    expect(readFile(outside, "agent-skills/sandbox/SKILL.md")).toBe("outside\n");
  });

  it("keeps a retired path that the source still ships and overwrites it", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildEquippedRepo(from, {
      version: "0.2.0",
      controlPlane: {
        ".agro/manifest.json": retireManifest(["skills/sandbox/**"]),
        ".agro/skills/sandbox/SKILL.md": "new\n",
      },
    });
    buildEquippedRepo(target, {
      version: "0.1.0",
      controlPlane: { ".agro/skills/sandbox/SKILL.md": "old\n" },
    });

    const { out, io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);

    expect(rc).toBe(0);
    expect(out.join("")).not.toContain("remove ");
    expect(out.join("")).toContain("overwrite skills/sandbox/SKILL.md\n");
    expect(readFile(target, ".agro/skills/sandbox/SKILL.md")).toBe("new\n");
  });

  it("dry-run prints each remove line and deletes nothing", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildEquippedRepo(from, {
      version: "0.2.0",
      controlPlane: { ".agro/manifest.json": retireManifest(["skills/sandbox/**"]) },
    });
    buildEquippedRepo(target, {
      version: "0.1.0",
      controlPlane: { ".agro/skills/sandbox/SKILL.md": "old\n" },
    });

    const { out, io } = mkIo();
    const rc = await runUpdate(
      { bin: "agro", targetDir: target, fromDir: from, dryRun: true },
      io,
    );

    expect(rc).toBe(0);
    expect(out).toContain("[dry-run] remove skills/sandbox/SKILL.md\n");
    expect(out.every((l) => l.startsWith("[dry-run] "))).toBe(true);
    expect(readFile(target, ".agro/skills/sandbox/SKILL.md")).toBe("old\n");
  });

  it("equal versions without --force still remove retired files and copy nothing", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildEquippedRepo(from, {
      version: "0.1.0",
      controlPlane: {
        ".agro/manifest.json": retireManifest(["skills/sandbox/**"]),
        ".agro/scripts/foo.sh": "#!/bin/sh\necho from\n",
      },
    });
    buildEquippedRepo(target, {
      version: "0.1.0",
      controlPlane: {
        ".agro/skills/sandbox/SKILL.md": "old\n",
        ".agro/scripts/foo.sh": "#!/bin/sh\necho target\n",
      },
    });

    const { out, io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);
    const stdout = out.join("");

    expect(rc).toBe(0);
    expect(stdout).toContain("remove skills/sandbox/SKILL.md\n");
    expect(stdout).toContain("remove skills/sandbox/SKILL.md\nagro update: 1 removed\nagro update: already up to date (v0.1.0)\n");
    expect(stdout).not.toContain("overwrite ");
    expect(stdout).not.toContain("create ");
    expect(fs.existsSync(path.join(target, ".agro/skills/sandbox"))).toBe(false);
    expect(readFile(target, ".agro/scripts/foo.sh")).toBe("#!/bin/sh\necho target\n");
    expect(fs.existsSync(path.join(target, ".agro/manifest.json"))).toBe(false);
  });

  it("equal versions under --dry-run print each remove line and delete nothing", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildEquippedRepo(from, {
      version: "0.1.0",
      controlPlane: { ".agro/manifest.json": retireManifest(["skills/sandbox/**"]) },
    });
    buildEquippedRepo(target, {
      version: "0.1.0",
      controlPlane: { ".agro/skills/sandbox/SKILL.md": "old\n" },
    });

    const { out, io } = mkIo();
    const rc = await runUpdate(
      { bin: "agro", targetDir: target, fromDir: from, dryRun: true },
      io,
    );

    expect(rc).toBe(0);
    expect(out).toContain("[dry-run] remove skills/sandbox/SKILL.md\n");
    expect(out).toContain("[dry-run] agro update: 1 removed\n");
    expect(out.join("")).toContain("already up to date");
    expect(out.every((l) => l.startsWith("[dry-run] "))).toBe(true);
    expect(readFile(target, ".agro/skills/sandbox/SKILL.md")).toBe("old\n");
  });

  it("equal versions keep a retired path that the source ships and print only up to date", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildEquippedRepo(from, {
      version: "0.1.0",
      controlPlane: {
        ".agro/manifest.json": retireManifest(["skills/sandbox/**"]),
        ".agro/skills/sandbox/SKILL.md": "new\n",
      },
    });
    buildEquippedRepo(target, {
      version: "0.1.0",
      controlPlane: { ".agro/skills/sandbox/SKILL.md": "local\n" },
    });

    const { out, io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);

    expect(rc).toBe(0);
    expect(out.join("")).toBe("agro update: already up to date (v0.1.0)\n");
    expect(readFile(target, ".agro/skills/sandbox/SKILL.md")).toBe("local\n");
  });

  for (const bad of ["**", "*/x", "./skills", "skills/../x"]) {
    it(`refuses retire entry ${bad} on every path, deleting and copying nothing`, async () => {
      for (const [fromVersion, dryRun] of [
        ["0.2.0", false],
        ["0.1.0", false],
        ["0.1.0", true],
      ] as const) {
        const from = mkTmp();
        const target = mkTmp();
        buildEquippedRepo(from, {
          version: fromVersion,
          controlPlane: {
            ".agro/manifest.json": retireManifest(["skills/sandbox/**", bad]),
            ".agro/scripts/brand-new.sh": "new\n",
          },
        });
        buildEquippedRepo(target, {
          version: "0.1.0",
          controlPlane: { ".agro/skills/sandbox/SKILL.md": "old\n", ".agro/scripts/x/stale.sh": "s\n" },
        });

        const { out, err, io } = mkIo();
        const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from, dryRun }, io);

        expect(rc).toBe(1);
        expect(err.join("")).toContain(
          `agro update: refusing retire entry "${bad}": the entry must start with a named folder or file`,
        );
        expect(out.join("")).not.toContain("remove ");
        expect(readFile(target, ".agro/skills/sandbox/SKILL.md")).toBe("old\n");
        expect(readFile(target, ".agro/scripts/x/stale.sh")).toBe("s\n");
        expect(fs.existsSync(path.join(target, ".agro/scripts/brand-new.sh"))).toBe(false);
      }
    });
  }

  it("downgrade refusal deletes nothing", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildEquippedRepo(from, {
      version: "0.1.0",
      controlPlane: { ".agro/manifest.json": retireManifest(["skills/sandbox/**"]) },
    });
    buildEquippedRepo(target, {
      version: "0.2.0",
      controlPlane: { ".agro/skills/sandbox/SKILL.md": "old\n" },
    });

    const { out, io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);

    expect(rc).toBe(1);
    expect(out.join("")).not.toContain("remove ");
    expect(readFile(target, ".agro/skills/sandbox/SKILL.md")).toBe("old\n");
  });

  for (const [label, retire] of [
    ["an empty retire list", []],
    ["no retire key", undefined],
  ] as const) {
    it(`${label} leaves every target file in place`, async () => {
      const from = mkTmp();
      const target = mkTmp();
      buildEquippedRepo(from, {
        version: "0.2.0",
        controlPlane: { ".agro/manifest.json": retireManifest(retire ? [...retire] : undefined) },
      });
      buildEquippedRepo(target, {
        version: "0.1.0",
        controlPlane: { ".agro/skills/sandbox/SKILL.md": "old\n" },
      });

      const { out, io } = mkIo();
      const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);

      expect(rc).toBe(0);
      expect(out.join("")).not.toContain("remove ");
      expect(out.join("")).toContain(" 0 removed, ");
      expect(readFile(target, ".agro/skills/sandbox/SKILL.md")).toBe("old\n");
    });
  }

  it("a null manifest (whole-tree mode) deletes nothing", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildEquippedRepo(from, { version: "0.2.0" });
    buildEquippedRepo(target, {
      version: "0.1.0",
      controlPlane: { ".agro/skills/sandbox/SKILL.md": "old\n" },
    });

    const { out, io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);

    expect(rc).toBe(0);
    expect(out.join("")).toContain("whole-tree mode");
    expect(readFile(target, ".agro/skills/sandbox/SKILL.md")).toBe("old\n");
  });
});

describe("runUpdate — preconditions", () => {
  it("8a. missing source .agro/ → rc 1, 'update source not found'", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildEquippedRepo(target, { version: "0.1.0" });

    const { err, io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);
    expect(rc).toBe(1);
    expect(err.join("")).toContain("update source not found");
  });

  it("8b. BOOTSTRAP: an empty target is equipped from 0.0.0, and writes only the payload", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildEquippedRepo(from, { version: "0.6.0" });
    fs.writeFileSync(path.join(from, "AGENTS.md"), "# not payload\n");

    const { out, err, io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io);

    expect(rc).toBe(0);
    expect(err.join("")).toBe("");
    expect(out.join("")).toContain("updating .agro: 0.0.0 -> 0.6.0");
    expect(readFile(target, ".agro/scripts/foo.sh")).toBe("#!/bin/sh\necho foo\n");
    expect(fs.readdirSync(target).sort()).toEqual([".agro"]);
  });

  it("8b2. BOOTSTRAP is idempotent: the second run reports up to date and writes nothing", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildEquippedRepo(from, { version: "0.6.0" });

    expect(await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, mkIo().io)).toBe(0);
    const before = fs.readFileSync(path.join(target, ".agro/scripts/foo.sh"), "utf8");

    const second = mkIo();
    expect(await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, second.io)).toBe(0);
    expect(second.out.join("")).toContain("already up to date (v0.6.0)");
    expect(second.out.join("")).not.toContain("create ");
    expect(fs.readFileSync(path.join(target, ".agro/scripts/foo.sh"), "utf8")).toBe(before);
  });

  it("8c. source and target are the same .agro → rc 1, 'same .agro'", async () => {
    const root = mkTmp();
    buildEquippedRepo(root, { version: "0.1.0" });

    const { err, io } = mkIo();
    const rc = await runUpdate({ bin: "agro", targetDir: root, fromDir: root }, io);
    expect(rc).toBe(1);
    expect(err.join("")).toContain("same .agro");
  });
});


describe("assertDestInTarget", () => {
  it("7. throws on escape outside target .agro, allows paths inside", () => {
    const someTarget = mkTmp();
    const targetOh = path.resolve(someTarget, ".agro");

    for (const bin of ["agro", "agro"]) {
      withInvokedBin(bin, () => {
        expect(() =>
          assertDestInTarget(path.resolve(targetOh, "../outside.ts"), targetOh, path.sep),
        ).toThrow(`${bin}: refusing to write outside target .agro`);
      });
    }

    expect(() =>
      assertDestInTarget(path.join(targetOh, "cli/x.ts"), targetOh, path.sep),
    ).not.toThrow();

    expect(() =>
      assertDestInTarget(targetOh, targetOh, path.sep),
    ).not.toThrow();
  });
});


describe("runUpdate — control dir", () => {
  function buildAgroRepo(root: string, version: string, files: Record<string, string>): void {
    writeFile(root, ".agro/cli/package.json", JSON.stringify({ name: "agro", version }, null, 2));
    for (const [rel, content] of Object.entries(files)) writeFile(root, rel, content);
  }

  it("bootstraps an empty target as .agro/ from an .agro/ source", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildAgroRepo(from, "0.9.0", { ".agro/scripts/foo.sh": "#!/bin/sh\necho agro\n" });

    const { out, err, io } = mkIo();
    expect(await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io)).toBe(0);
    expect(err.join("")).toBe("");
    expect(out.join("")).toContain("updating .agro: 0.0.0 -> 0.9.0");
    expect(readFile(target, ".agro/scripts/foo.sh")).toBe("#!/bin/sh\necho agro\n");
    expect(fs.readdirSync(target).sort()).toEqual([".agro"]);
  });

  it("upgrades an equipped .agro/ target in place", async () => {
    const from = mkTmp();
    const target = mkTmp();
    buildAgroRepo(from, "0.9.0", { ".agro/scripts/foo.sh": "#!/bin/sh\necho agro\n" });
    buildEquippedRepo(target, { version: "0.1.0" });

    const { out, io } = mkIo();
    expect(await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io)).toBe(0);
    expect(out.join("")).toContain("updating .agro: 0.1.0 -> 0.9.0");
    expect(readFile(target, ".agro/scripts/foo.sh")).toBe("#!/bin/sh\necho agro\n");
    expect(fs.existsSync(path.join(target, ".oh"))).toBe(false);
  });

  it("names the control dir when the source has none", async () => {
    const from = mkTmp();
    const target = mkTmp();
    const { err, io } = mkIo();
    expect(await runUpdate({ bin: "agro", targetDir: target, fromDir: from }, io)).toBe(1);
    expect(err.join("")).toContain("update source not found at");
    expect(err.join("")).toContain(path.join(from, ".agro"));
  });

  it("refuses when source and target are the same .agro", async () => {
    const root = mkTmp();
    buildAgroRepo(root, "0.9.0", { ".agro/scripts/foo.sh": "#!/bin/sh\n" });
    const { err, io } = mkIo();
    expect(await runUpdate({ bin: "agro", targetDir: root, fromDir: root }, io)).toBe(1);
    expect(err.join("")).toContain("same .agro");
  });
});

describe("runUpdate — the nodes tree", () => {
  it("still equips a target outside the tree that has no .agro folder", async () => {
    const [targetDir, fromDir] = [mkTmp(), mkTmp()];
    writeFile(fromDir, ".agro/tool.sh", "ok");
    const { io, err } = mkIo();
    expect(await runUpdate({ bin: "agro", targetDir, fromDir, force: true }, io)).toBe(0);
    expect(err).toEqual([]);
    expect(readFile(targetDir, ".agro/tool.sh")).toBe("ok");
  });

  it.each([
    ["target", "path"],
    ["source", "path"],
    ["target", "link"],
    ["source", "link"],
  ])("refuses a %s in the home of a docker node by %s and writes nothing", async (side, door) => {
    const stateHome = mkTmp();
    vi.stubEnv("AGRO_HOME", stateHome);
    try {
      const planted = path.join(stateHome, "nodes", "alpha");
      const other = mkTmp();
      fs.mkdirSync(path.join(planted, ".agro"), { recursive: true });
      fs.mkdirSync(path.join(other, ".agro"), { recursive: true });
      const link = path.join(stateHome, "link");
      fs.symlinkSync(planted, link);
      const refused = door === "link" ? link : planted;
      const [targetDir, fromDir] = side === "target" ? [refused, other] : [other, refused];
      fs.writeFileSync(path.join(fromDir, ".agro", "planted.sh"), "");
      const err: string[] = [];
      const io = { stdout: () => {}, stderr: (s: string) => void err.push(s) };
      expect(await runUpdate({ bin: "agro", targetDir, fromDir, force: true }, io)).toBe(1);
      expect(err.join("")).toBe(`agro update: ${refused} is in ${path.join(stateHome, "nodes")}, which holds the homes of docker nodes, and a node can write there — use a path outside it\n`);
      expect(fs.readdirSync(path.join(targetDir, ".agro"))).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
