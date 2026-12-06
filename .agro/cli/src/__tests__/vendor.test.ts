import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { withInvokedBin } from "./invoked-bin.js";

import {
  copyControlPayload,
  copyRootPayload,
  retireControlPayload,
  invalidRetireEntry,
  assertDestInTarget,
  assertDestInRoot,
  type CopyAction,
} from "../lib/vendor.js";
import { loadManifest, type Manifest } from "../lib/manifest.js";

let tmpdirs: string[] = [];

function mkTmp(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "oh-vendor-"));
  tmpdirs.push(d);
  return d;
}

function write(root: string, rel: string, content: string): void {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

beforeEach(() => {
  tmpdirs = [];
});

afterEach(() => {
  for (const d of tmpdirs) fs.rmSync(d, { recursive: true, force: true });
  tmpdirs = [];
});

describe("copyControlPayload — manifest filtering", () => {
  it("ships include-matched files, excludes not-in-payload + prunes node_modules/dist", () => {
    const from = mkTmp();
    write(
      from,
      "manifest.json",
      JSON.stringify({
        include: ["cli/**", "docs/**", "manifest.json"],
        exclude: ["**/node_modules/**", "**/dist/**"],
      }),
    );
    write(from, "cli/src/cli.ts", "x");
    write(from, "cli/node_modules/pkg/index.js", "y");
    write(from, "cli/dist/agro.js", "z");
    write(from, "docs/readme.md", "d");
    write(from, "docs/rfcs/rfc-brain-hands-boundary.md", "rfc");
    write(from, "patches/p.diff", "patch");

    const target = mkTmp();
    const targetOh = path.join(target, ".agro");
    const res = copyControlPayload(from, targetOh, loadManifest(from), {
      skipExisting: true,
    });

    expect(fs.existsSync(path.join(targetOh, "cli/src/cli.ts"))).toBe(true);
    expect(fs.existsSync(path.join(targetOh, "manifest.json"))).toBe(true);
    expect(fs.existsSync(path.join(targetOh, "cli/node_modules/pkg/index.js"))).toBe(false);
    expect(fs.existsSync(path.join(targetOh, "cli/dist/agro.js"))).toBe(false);
    expect(fs.existsSync(path.join(targetOh, "docs/readme.md"))).toBe(true);
    expect(
      fs.existsSync(
        path.join(targetOh, "docs/rfcs/rfc-brain-hands-boundary.md"),
      ),
    ).toBe(true);
    expect(fs.existsSync(path.join(targetOh, "patches/p.diff"))).toBe(false);
    expect(res.written).toBe(4);
  });

  it("null manifest = legacy mode: ships all real files except pruned volatile dirs", () => {
    const from = mkTmp();
    write(from, "scripts/foo.sh", "x");
    write(from, "cli/node_modules/p/i.js", "y");
    write(from, "cli/dist/agro.js", "z");

    const target = mkTmp();
    const targetOh = path.join(target, ".agro");
    copyControlPayload(from, targetOh, null, {});

    expect(fs.existsSync(path.join(targetOh, "scripts/foo.sh"))).toBe(true);
    expect(fs.existsSync(path.join(targetOh, "cli/node_modules/p/i.js"))).toBe(false);
    expect(fs.existsSync(path.join(targetOh, "cli/dist/agro.js"))).toBe(false);
  });
});

describe("copyControlPayload — safety", () => {
  it("assertDestInTarget refuses paths outside target .agro, allows inside", () => {
    const targetOh = path.resolve(mkTmp(), ".agro");

    for (const bin of ["agro", "agro"]) {
      withInvokedBin(bin, () => {
        expect(() =>
          assertDestInTarget(path.resolve(targetOh, "../evil.ts"), targetOh, path.sep),
        ).toThrow(`${bin}: refusing to write outside target .agro`);
      });
    }
    expect(() =>
      assertDestInTarget(path.join(targetOh, "cli/x.ts"), targetOh, path.sep),
    ).not.toThrow();
    expect(() => assertDestInTarget(targetOh, targetOh, path.sep)).not.toThrow();
  });

  it("symlinks in the source are skipped, never followed", () => {
    const from = mkTmp();
    write(from, "real.txt", "real");
    const outside = mkTmp();
    fs.writeFileSync(path.join(outside, "secret.txt"), "secret");
    fs.symlinkSync(path.join(outside, "secret.txt"), path.join(from, "link.txt"));

    const target = mkTmp();
    const targetOh = path.join(target, ".agro");
    copyControlPayload(from, targetOh, null, {});

    expect(fs.existsSync(path.join(targetOh, "real.txt"))).toBe(true);
    expect(fs.existsSync(path.join(targetOh, "link.txt"))).toBe(false);
  });
});

describe("copyControlPayload — skipExisting vs force vs dryRun", () => {
  it("skipExisting leaves an existing dest untouched; force overwrites it", () => {
    const from = mkTmp();
    write(from, "manifest.json", JSON.stringify({ include: ["**"], exclude: [] }));
    write(from, "scripts/foo.sh", "SOURCE");

    const target = mkTmp();
    const targetOh = path.join(target, ".agro");
    write(targetOh, "scripts/foo.sh", "LOCAL");

    const manifest = loadManifest(from);

    copyControlPayload(from, targetOh, manifest, { skipExisting: true });
    expect(fs.readFileSync(path.join(targetOh, "scripts/foo.sh"), "utf8")).toBe("LOCAL");

    const b = copyControlPayload(from, targetOh, manifest, { skipExisting: true, force: true });
    expect(fs.readFileSync(path.join(targetOh, "scripts/foo.sh"), "utf8")).toBe("SOURCE");
    expect(b.written).toBeGreaterThan(0);
  });

  it("dryRun reports the plan but writes nothing", () => {
    const from = mkTmp();
    write(from, "manifest.json", JSON.stringify({ include: ["**"], exclude: [] }));
    write(from, "scripts/foo.sh", "x");

    const target = mkTmp();
    const targetOh = path.join(target, ".agro");

    const actions: string[] = [];
    const reporter = (a: CopyAction, rel: string): void => {
      actions.push(`${a} ${rel}`);
    };
    const res = copyControlPayload(
      from,
      targetOh,
      loadManifest(from),
      { dryRun: true, skipExisting: true },
      reporter,
    );

    expect(fs.existsSync(targetOh)).toBe(false);
    expect(res.written).toBeGreaterThan(0);
    expect(actions).toContain("create scripts/foo.sh");
  });
});

describe("copyRootPayload", () => {
  it("ships only rootInclude dirs to the target root, and refuses to escape it", () => {
    const from = mkTmp();
    const target = mkTmp();
    write(from, "assets/logo.txt", "logo\n");
    write(from, "docs/intro.md", "docs\n");
    write(
      from,
      ".agro/manifest.json",
      JSON.stringify({ include: ["cli/**"], rootInclude: ["assets/**"], exclude: [] }),
    );

    const manifest = loadManifest(path.join(from, ".agro"));
    const res = copyRootPayload(from, target, manifest, {});

    expect(fs.existsSync(path.join(target, "assets/logo.txt"))).toBe(true);
    expect(fs.existsSync(path.join(target, "docs/intro.md"))).toBe(false);
    expect(res.written).toBe(1);

    for (const bin of ["agro", "agro"]) {
      withInvokedBin(bin, () => {
        expect(() =>
          assertDestInRoot(path.resolve(target, "../evil.md"), target, path.sep),
        ).toThrow(`${bin}: refusing to write outside target root`);
      });
    }
    expect(() =>
      assertDestInRoot(path.join(target, "assets/x.txt"), target, path.sep),
    ).not.toThrow();
  });

  it("is a no-op when the manifest declares no rootInclude", () => {
    const from = mkTmp();
    const target = mkTmp();
    write(from, "assets/logo.txt", "logo\n");

    expect(copyRootPayload(from, target, { include: ["cli/**"], exclude: [] }, {})).toEqual({
      written: 0,
      skipped: 0,
    });
    expect(copyRootPayload(from, target, null, {})).toEqual({ written: 0, skipped: 0 });
  });
});

describe("retireControlPayload", () => {
  const retire = (globs: string[]): Manifest => ({ include: ["**"], exclude: [], retire: globs });

  it("deletes matched files and their emptied directories, keeps unmatched skills", () => {
    const targetOh = path.join(mkTmp(), ".agro");
    write(targetOh, "skills/sandbox/SKILL.md", "a");
    write(targetOh, "skills/sandbox/refs/notes.md", "b");
    write(targetOh, "skills/my-skill/SKILL.md", "mine");

    const actions: string[] = [];
    const n = retireControlPayload(targetOh, retire(["skills/sandbox/**"]), {}, (a, rel) => {
      actions.push(`${a} ${rel}`);
    });

    expect(n).toBe(2);
    expect(actions).toEqual(["remove skills/sandbox/SKILL.md", "remove skills/sandbox/refs/notes.md"]);
    expect(fs.existsSync(path.join(targetOh, "skills/sandbox"))).toBe(false);
    expect(fs.readFileSync(path.join(targetOh, "skills/my-skill/SKILL.md"), "utf8")).toBe("mine");
  });

  it("never follows or deletes a symlink, even one a glob matches", () => {
    const outside = mkTmp();
    write(outside, "secret.md", "secret");
    write(outside, "dir/inner.md", "inner");
    const targetOh = path.join(mkTmp(), ".agro");
    write(targetOh, "skills/sandbox/SKILL.md", "a");
    fs.symlinkSync(path.join(outside, "secret.md"), path.join(targetOh, "skills/sandbox/link.md"));
    fs.symlinkSync(path.join(outside, "dir"), path.join(targetOh, "skills/sandbox/linkdir"));

    const n = retireControlPayload(targetOh, retire(["skills/sandbox/**"]), {});

    expect(n).toBe(1);
    expect(fs.lstatSync(path.join(targetOh, "skills/sandbox/link.md")).isSymbolicLink()).toBe(true);
    expect(fs.lstatSync(path.join(targetOh, "skills/sandbox/linkdir")).isSymbolicLink()).toBe(true);
    expect(fs.readFileSync(path.join(outside, "secret.md"), "utf8")).toBe("secret");
    expect(fs.readFileSync(path.join(outside, "dir/inner.md"), "utf8")).toBe("inner");
  });

  it("dryRun reports each match and deletes nothing", () => {
    const targetOh = path.join(mkTmp(), ".agro");
    write(targetOh, "skills/sandbox/SKILL.md", "a");

    const actions: string[] = [];
    const n = retireControlPayload(targetOh, retire(["skills/sandbox/**"]), { dryRun: true }, (a, rel) => {
      actions.push(`${a} ${rel}`);
    });

    expect(n).toBe(1);
    expect(actions).toEqual(["remove skills/sandbox/SKILL.md"]);
    expect(fs.existsSync(path.join(targetOh, "skills/sandbox/SKILL.md"))).toBe(true);
  });

  it("skips paths that a manifest exclude glob matches and keeps their folder", () => {
    const targetOh = path.join(mkTmp(), ".agro");
    write(targetOh, "skills/sandbox/SKILL.md", "a");
    write(targetOh, "skills/sandbox/.env", "SECRET=1");
    write(targetOh, "skills/sandbox/nested/auth.json", "{}");
    const manifest: Manifest = {
      include: ["**"],
      exclude: ["**/.env", "**/auth.json"],
      retire: ["skills/sandbox/**"],
    };

    const actions: string[] = [];
    const n = retireControlPayload(targetOh, manifest, {}, (a, rel) => {
      actions.push(`${a} ${rel}`);
    });

    expect(n).toBe(1);
    expect(actions).toEqual(["remove skills/sandbox/SKILL.md"]);
    expect(fs.readFileSync(path.join(targetOh, "skills/sandbox/.env"), "utf8")).toBe("SECRET=1");
    expect(fs.readFileSync(path.join(targetOh, "skills/sandbox/nested/auth.json"), "utf8")).toBe("{}");
  });

  it.skipIf(process.getuid?.() === 0)("reports and counts a file only after its deletion succeeds", () => {
    const targetOh = path.join(mkTmp(), ".agro");
    write(targetOh, "skills/sandbox/SKILL.md", "a");
    const dir = path.join(targetOh, "skills/sandbox");
    fs.chmodSync(dir, 0o555);

    const actions: string[] = [];
    try {
      expect(() =>
        retireControlPayload(targetOh, retire(["skills/sandbox/**"]), {}, (a, rel) => {
          actions.push(`${a} ${rel}`);
        }),
      ).toThrow();
    } finally {
      fs.chmodSync(dir, 0o755);
    }

    expect(actions).toEqual([]);
    expect(fs.existsSync(path.join(dir, "SKILL.md"))).toBe(true);
  });

  it("an entry without a star matches the path itself and every path under it", () => {
    const targetOh = path.join(mkTmp(), ".agro");
    write(targetOh, "skills/remote-sandbox/SKILL.md", "a");
    write(targetOh, "skills/remote-sandbox/refs/x.md", "b");
    write(targetOh, "skills/remote-sandbox-extra/SKILL.md", "keep");
    write(targetOh, "notes.md", "c");

    const n = retireControlPayload(targetOh, retire(["skills/remote-sandbox", "notes.md"]), {});

    expect(n).toBe(3);
    expect(fs.existsSync(path.join(targetOh, "skills/remote-sandbox"))).toBe(false);
    expect(fs.existsSync(path.join(targetOh, "notes.md"))).toBe(false);
    expect(fs.readFileSync(path.join(targetOh, "skills/remote-sandbox-extra/SKILL.md"), "utf8")).toBe("keep");
  });

  it.skipIf(process.getuid?.() === 0)("reads only the directories under each retire prefix", () => {
    const targetOh = path.join(mkTmp(), ".agro");
    write(targetOh, "skills/sandbox/SKILL.md", "a");
    write(targetOh, "logs/private/x.log", "x");
    const locked = path.join(targetOh, "logs/private");
    fs.chmodSync(locked, 0o000);

    try {
      expect(retireControlPayload(targetOh, retire(["skills/sandbox/**"]), {})).toBe(1);
    } finally {
      fs.chmodSync(locked, 0o755);
    }
    expect(fs.existsSync(path.join(targetOh, "skills/sandbox"))).toBe(false);
  });

  it("matches across prefixes: a mid-path star, a whole-tree glob, a file prefix, a symlink prefix", () => {
    const outside = mkTmp();
    write(outside, "old.md", "outside");
    const targetOh = path.join(mkTmp(), ".agro");
    write(targetOh, "skills/a/old.md", "a");
    write(targetOh, "skills/b/old.md", "b");
    write(targetOh, "skills/b/keep.md", "keep");
    write(targetOh, "deep/x/y/stale.txt", "s");
    write(targetOh, "single.md", "f");
    fs.symlinkSync(outside, path.join(targetOh, "linked"));

    const n = retireControlPayload(
      targetOh,
      retire(["skills/*/old.md", "skills/*/old.md", "deep/**/stale.txt", "single.md", "linked/**"]),
      {},
    );

    expect(n).toBe(4);
    expect(fs.readFileSync(path.join(targetOh, "skills/b/keep.md"), "utf8")).toBe("keep");
    expect(fs.existsSync(path.join(targetOh, "single.md"))).toBe(false);
    expect(fs.readFileSync(path.join(outside, "old.md"), "utf8")).toBe("outside");
  });

  it("ignores non-string retire entries and strips a trailing slash", () => {
    const targetOh = path.join(mkTmp(), ".agro");
    write(targetOh, "skills/sandbox/SKILL.md", "a");
    write(targetOh, "skills/remote-sandbox/SKILL.md", "b");
    const manifest = retire(["skills/sandbox/**", null, 3, "skills/remote-sandbox/"] as unknown as string[]);

    expect(retireControlPayload(targetOh, manifest, {})).toBe(2);
    expect(fs.existsSync(path.join(targetOh, "skills/sandbox"))).toBe(false);
    expect(fs.existsSync(path.join(targetOh, "skills/remote-sandbox"))).toBe(false);
  });

  it("never deletes through a symlinked intermediate or nested folder", () => {
    for (const [linkAt, glob] of [
      ["skills", "skills/sandbox/**"],
      ["skills", "skills/sandbox"],
      ["skills", "skills/sandbox/SKILL.md"],
      ["skills", "skills/*/SKILL.md"],
      ["skills/sandbox", "skills/sandbox/**"],
      ["skills/sandbox", "skills/sandbox/SKILL.md"],
    ]) {
      const outside = mkTmp();
      const linkedDir = linkAt === "skills" ? path.join(outside, "agent-skills") : path.join(outside, "sandbox");
      const outsideFile = linkAt === "skills" ? "agent-skills/sandbox/SKILL.md" : "sandbox/SKILL.md";
      write(outside, outsideFile, "outside");
      const targetOh = path.join(mkTmp(), ".agro");
      fs.mkdirSync(path.dirname(path.join(targetOh, linkAt)), { recursive: true });
      fs.symlinkSync(linkedDir, path.join(targetOh, linkAt));

      const actions: string[] = [];
      const n = retireControlPayload(
        targetOh,
        retire([glob]),
        {},
        (a, rel) => {
          actions.push(`${a} ${rel}`);
        },
      );

      expect(n).toBe(0);
      expect(actions).toEqual([]);
      expect(fs.readFileSync(path.join(outside, outsideFile), "utf8")).toBe("outside");
    }
  });

  it("keeps each path that the ships predicate names", () => {
    const targetOh = path.join(mkTmp(), ".agro");
    write(targetOh, "skills/sandbox/SKILL.md", "shipped");
    write(targetOh, "skills/sandbox/old.md", "stale");

    const actions: string[] = [];
    const n = retireControlPayload(
      targetOh,
      retire(["skills/sandbox/**"]),
      { ships: (rel) => rel === "skills/sandbox/SKILL.md" },
      (a, rel) => {
        actions.push(`${a} ${rel}`);
      },
    );

    expect(n).toBe(1);
    expect(actions).toEqual(["remove skills/sandbox/old.md"]);
    expect(fs.readFileSync(path.join(targetOh, "skills/sandbox/SKILL.md"), "utf8")).toBe("shipped");
  });

  it("refuses an entry that starts with a wildcard or holds a dot segment, and deletes nothing", () => {
    for (const bad of ["**", "*/x", "**/stale.txt", "./skills", "skills/../x", "skills/./x", "/skills"]) {
      const targetOh = path.join(mkTmp(), ".agro");
      write(targetOh, "skills/x/stale.txt", "s");
      expect(invalidRetireEntry(retire(["skills/sandbox/**", bad]))).toBe(bad);
      expect(() => retireControlPayload(targetOh, retire(["skills/sandbox/**", bad]), {})).toThrow(bad);
      expect(fs.existsSync(path.join(targetOh, "skills/x/stale.txt"))).toBe(true);
    }
    expect(invalidRetireEntry(retire(["skills/sandbox/**", "skills/remote-sandbox/", "skills/*/old.md"]))).toBeUndefined();
    expect(invalidRetireEntry(null)).toBeUndefined();
  });

  it("an empty retire list, a missing retire key, and a null manifest delete nothing", () => {
    const targetOh = path.join(mkTmp(), ".agro");
    write(targetOh, "skills/sandbox/SKILL.md", "a");

    expect(retireControlPayload(targetOh, retire([]), {})).toBe(0);
    expect(retireControlPayload(targetOh, { include: ["**"], exclude: [] }, {})).toBe(0);
    expect(retireControlPayload(targetOh, null, {})).toBe(0);
    expect(fs.existsSync(path.join(targetOh, "skills/sandbox/SKILL.md"))).toBe(true);
  });
});
