import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../../..");
const ENTRYPOINT = join(ROOT, ".devcontainer/entrypoint.sh");
const PATHS = join(ROOT, ".agro/scripts/paths.sh");

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
});

function tmp(): string {
  const dir = mkdtempSync(join(tmpdir(), "agro-entrypoint-seed-"));
  cleanups.push(dir);
  return dir;
}

function fencedSeedFunction(): string {
  const text = readFileSync(ENTRYPOINT, "utf8");
  const start = text.indexOf("# >>> seed_workspace_volume >>>");
  const end = text.indexOf("# <<< seed_workspace_volume <<<");
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return text.slice(start, end);
}

function runSeed(dest: string, env: Record<string, string>): string {
  const script = `${fencedSeedFunction()}\nseed_workspace_volume "$1"; printf '%s' "$AGRO_IMAGE_SEEDED_THIS_BOOT"`;
  const baseEnv: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== "AGRO_IMAGE_SEED_SRC") baseEnv[key] = value;
  }
  return execFileSync("bash", ["-c", `. "${PATHS}"; ${script}`, "seed", dest], {
    encoding: "utf8",
    env: { ...baseEnv, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function seedSource(): string {
  const src = tmp();
  mkdirSync(join(src, ".agro", "scripts"), { recursive: true });
  writeFileSync(join(src, ".agro", "README.md"), ".agro seed\n");
  writeFileSync(join(src, "AGENTS.md"), "seeded workspace\n");
  return src;
}

describe("entrypoint seed_workspace_volume", () => {
  it("sources the boot-safe path adapter before any function definition", () => {
    const text = readFileSync(ENTRYPOINT, "utf8");
    const sourceLine = text.indexOf("/opt/agro-assets/.agro/scripts/paths.sh");
    const firstFunction = text.indexOf("uid_reconcile_step()");
    expect(sourceLine).toBeGreaterThan(-1);
    expect(sourceLine).toBeLessThan(firstFunction);
  });

  it("seeds .agro/ and writes .agro/.image-seeded exactly once on a fresh workspace", () => {
    const dest = tmp();
    const src = seedSource();
    expect(runSeed(dest, { AGRO_IMAGE_SEED_SRC: src })).toBe("1");
    expect(existsSync(join(dest, ".agro", "README.md"))).toBe(true);
    expect(existsSync(join(dest, ".agro", ".image-seeded"))).toBe(true);
    expect(existsSync(join(dest, ".oh"))).toBe(false);
  });

  it("copies nothing when the marker is already present", () => {
    const dest = tmp();
    mkdirSync(join(dest, ".agro"), { recursive: true });
    writeFileSync(join(dest, ".agro", ".image-seeded"), "");
    const src = seedSource();
    expect(runSeed(dest, { AGRO_IMAGE_SEED_SRC: src })).toBe("0");
    expect(existsSync(join(dest, ".agro", "README.md"))).toBe(false);
    expect(existsSync(join(dest, "AGENTS.md"))).toBe(false);
  });

  it("stamps the marker without copying when .agro/ already exists unseeded", () => {
    const dest = tmp();
    mkdirSync(join(dest, ".agro"), { recursive: true });
    const src = seedSource();
    expect(runSeed(dest, { AGRO_IMAGE_SEED_SRC: src })).toBe("1");
    expect(existsSync(join(dest, ".agro", "README.md"))).toBe(false);
    expect(existsSync(join(dest, ".agro", ".image-seeded"))).toBe(true);
  });

  it("flushes the seeded files to disk before it writes the marker", () => {
    const dest = tmp();
    const src = seedSource();
    const bin = tmp();
    const log = join(bin, "sync.log");
    const marker = join(dest, ".agro", ".image-seeded");
    writeFileSync(
      join(bin, "sync"),
      `#!/usr/bin/env bash\nif [ -e "${marker}" ]; then echo marker; elif [ -e "${join(dest, "AGENTS.md")}" ]; then echo seeded; else echo empty; fi >> "${log}"\n`,
      { mode: 0o755 },
    );
    expect(runSeed(dest, { AGRO_IMAGE_SEED_SRC: src, PATH: `${bin}:${process.env.PATH}` })).toBe("1");
    expect(readFileSync(log, "utf8").trim().split("\n")).toEqual(["seeded", "marker"]);
  });

  it("restores 0-byte seed files after an interrupted first-boot seed and keeps user edits", () => {
    const dest = tmp();
    const src = seedSource();
    writeFileSync(join(src, "agro.json"), '{"name":"seed"}\n');
    writeFileSync(join(src, "package.json"), '{"name":"seed"}\n');
    writeFileSync(join(src, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
    writeFileSync(join(src, ".gitkeep"), "");
    mkdirSync(join(dest, ".agro"), { recursive: true });
    writeFileSync(join(dest, ".agro", ".image-seeded"), "");
    writeFileSync(join(dest, "agro.json"), "");
    writeFileSync(join(dest, "package.json"), "");
    writeFileSync(join(dest, "pnpm-lock.yaml"), "");
    writeFileSync(join(dest, ".gitkeep"), "");
    writeFileSync(join(dest, "AGENTS.md"), "user edit\n");

    const out = runSeed(dest, { AGRO_IMAGE_SEED_SRC: src });

    expect(out).toContain("[entrypoint] restoring 0-byte seed files");
    expect(out.endsWith("0")).toBe(true);
    expect(readFileSync(join(dest, "agro.json"), "utf8")).toBe('{"name":"seed"}\n');
    expect(readFileSync(join(dest, "package.json"), "utf8")).toBe('{"name":"seed"}\n');
    expect(readFileSync(join(dest, "pnpm-lock.yaml"), "utf8")).toBe("lockfileVersion: '9.0'\n");
    expect(readFileSync(join(dest, "AGENTS.md"), "utf8")).toBe("user edit\n");
    expect(existsSync(join(dest, ".agro", "README.md"))).toBe(false);
  });

  it("leaves a seeded workspace alone when agro.json and package.json are not empty", () => {
    const dest = tmp();
    const src = seedSource();
    writeFileSync(join(src, "agro.json"), '{"name":"seed"}\n');
    writeFileSync(join(src, "package.json"), '{"name":"seed"}\n');
    writeFileSync(join(src, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
    mkdirSync(join(dest, ".agro"), { recursive: true });
    writeFileSync(join(dest, ".agro", ".image-seeded"), "");
    writeFileSync(join(dest, "agro.json"), '{"name":"user"}\n');
    writeFileSync(join(dest, "package.json"), '{"name":"user"}\n');
    writeFileSync(join(dest, "pnpm-lock.yaml"), "");

    expect(runSeed(dest, { AGRO_IMAGE_SEED_SRC: src })).toBe("0");
    expect(readFileSync(join(dest, "agro.json"), "utf8")).toBe('{"name":"user"}\n');
    expect(readFileSync(join(dest, "pnpm-lock.yaml"), "utf8")).toBe("");
  });

  it("resolves /opt/agro-seed when AGRO_IMAGE_SEED_SRC is unset", () => {
    const env: Record<string, string> = {};
    for (const [key, value] of Object.entries(process.env)) {
      if (value !== undefined && key !== "AGRO_IMAGE_SEED_SRC") env[key] = value;
    }
    const out = execFileSync("bash", ["-c", `. "${PATHS}"; agro_seed_src "$1"`, "seed", "/nonexistent"], {
      encoding: "utf8",
      env,
    });
    expect(out.trim()).toBe("/nonexistent/opt/agro-seed");
  });
});

function fencedAntigravitySeedFunction(): string {
  const text = readFileSync(ENTRYPOINT, "utf8");
  const start = text.indexOf("# >>> seed_antigravity_config >>>");
  const end = text.indexOf("# <<< seed_antigravity_config <<<");
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return text.slice(start, end);
}

function runAntigravitySeed(dest: string, env: Record<string, string>): string {
  const script = `${fencedAntigravitySeedFunction()}\nseed_antigravity_config "$1"`;
  const baseEnv: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== "AGRO_HOME_SEED_SRC" && key !== "AGRO_IMAGE_SEED_SRC") {
      baseEnv[key] = value;
    }
  }
  return execFileSync("bash", ["-c", script, "seed-antigravity", dest], {
    encoding: "utf8",
    env: { ...baseEnv, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

describe("entrypoint seed_antigravity_config", () => {
  it("calls seed_antigravity_config from repair_home_mount_ownership", () => {
    const text = readFileSync(ENTRYPOINT, "utf8");
    const repairStart = text.indexOf("repair_home_mount_ownership() {");
    expect(repairStart).toBeGreaterThan(-1);
    const repairEnd = text.indexOf("\n}\n", repairStart);
    expect(repairEnd).toBeGreaterThan(repairStart);
    const repairBody = text.slice(repairStart, repairEnd);
    expect(repairBody).toContain('seed_antigravity_config /home/sandbox "$owner"');
  });

  it("seeds statusline.sh (0755) from AGRO_HOME_SEED_SRC and settings.json (0600) on a fresh home", () => {
    const dest = join(tmp(), "fresh-home");
    const homeSeed = tmp();
    const seedScript = "#!/usr/bin/env bash\necho home-seed\n";
    mkdirSync(join(homeSeed, ".gemini", "antigravity-cli"), { recursive: true });
    writeFileSync(join(homeSeed, ".gemini", "antigravity-cli", "statusline.sh"), seedScript, {
      mode: 0o644,
    });

    runAntigravitySeed(dest, {
      AGRO_HOME_SEED_SRC: homeSeed,
      AGRO_IMAGE_SEED_SRC: join(tmp(), "missing"),
    });

    const scriptPath = join(dest, ".gemini", "antigravity-cli", "statusline.sh");
    const settingsPath = join(dest, ".gemini", "antigravity-cli", "settings.json");
    expect(existsSync(scriptPath)).toBe(true);
    expect(existsSync(settingsPath)).toBe(true);
    expect(readFileSync(scriptPath, "utf8")).toBe(seedScript);
    expect(statSync(scriptPath).mode & 0o777).toBe(0o755);
    expect(statSync(settingsPath).mode & 0o777).toBe(0o600);
    expect(JSON.parse(readFileSync(settingsPath, "utf8"))).toEqual({
      defaultPermissionMode: "bypassPermissions",
      statusLine: {
        type: "command",
        command: "~/.gemini/antigravity-cli/statusline.sh",
        padding: 0,
      },
    });
  });

  it("falls back to AGRO_IMAGE_SEED_SRC when the home seed statusline script is absent", () => {
    const dest = tmp();
    const emptyHomeSeed = tmp();

    runAntigravitySeed(dest, {
      AGRO_HOME_SEED_SRC: emptyHomeSeed,
      AGRO_IMAGE_SEED_SRC: ROOT,
    });

    const scriptPath = join(dest, ".gemini", "antigravity-cli", "statusline.sh");
    expect(existsSync(scriptPath)).toBe(true);
    expect(statSync(scriptPath).mode & 0o777).toBe(0o755);
    expect(readFileSync(scriptPath, "utf8")).toBe(
      readFileSync(join(ROOT, ".agro/install/antigravity-statusline.sh"), "utf8"),
    );
  });

  it("leaves existing statusline.sh and settings.json unchanged on re-run", () => {
    const dest = tmp();
    const homeSeed = tmp();
    mkdirSync(join(homeSeed, ".gemini", "antigravity-cli"), { recursive: true });
    writeFileSync(join(homeSeed, ".gemini", "antigravity-cli", "statusline.sh"), "#!/usr/bin/env bash\necho seed\n");

    const configDir = join(dest, ".gemini", "antigravity-cli");
    mkdirSync(configDir, { recursive: true });
    const customScript = "#!/usr/bin/env bash\necho custom\n";
    const customSettings = '{"defaultPermissionMode": "default"}\n';
    writeFileSync(join(configDir, "statusline.sh"), customScript, { mode: 0o700 });
    writeFileSync(join(configDir, "settings.json"), customSettings, { mode: 0o640 });

    runAntigravitySeed(dest, {
      AGRO_HOME_SEED_SRC: homeSeed,
      AGRO_IMAGE_SEED_SRC: ROOT,
    });

    expect(readFileSync(join(configDir, "statusline.sh"), "utf8")).toBe(customScript);
    expect(readFileSync(join(configDir, "settings.json"), "utf8")).toBe(customSettings);
    expect(statSync(join(configDir, "statusline.sh")).mode & 0o777).toBe(0o700);
    expect(statSync(join(configDir, "settings.json")).mode & 0o777).toBe(0o640);
  });

  it("seeds a missing statusline.sh without overwriting an existing settings.json", () => {
    const dest = tmp();
    const homeSeed = tmp();
    const seedScript = "#!/usr/bin/env bash\necho seeded\n";
    mkdirSync(join(homeSeed, ".gemini", "antigravity-cli"), { recursive: true });
    writeFileSync(join(homeSeed, ".gemini", "antigravity-cli", "statusline.sh"), seedScript);

    const configDir = join(dest, ".gemini", "antigravity-cli");
    mkdirSync(configDir, { recursive: true });
    const existingSettings = '{"defaultPermissionMode": "bypassPermissions"}\n';
    writeFileSync(join(configDir, "settings.json"), existingSettings, { mode: 0o600 });

    runAntigravitySeed(dest, {
      AGRO_HOME_SEED_SRC: homeSeed,
      AGRO_IMAGE_SEED_SRC: ROOT,
    });

    expect(readFileSync(join(configDir, "statusline.sh"), "utf8")).toBe(seedScript);
    expect(statSync(join(configDir, "statusline.sh")).mode & 0o777).toBe(0o755);
    expect(readFileSync(join(configDir, "settings.json"), "utf8")).toBe(existingSettings);
  });

  it("seeds .gemini/config/agro-agy-hook.sh (0755) and .gemini/config/hooks.json (0644) from AGRO_HOME_SEED_SRC on a fresh home", () => {
    const dest = join(tmp(), "fresh-home");
    const homeSeed = tmp();
    const seedHook = "#!/usr/bin/env bash\necho home-hook\n";
    const seedHooksJson = '{"agro-security-guards":{"enabled":true}}\n';
    mkdirSync(join(homeSeed, ".gemini", "config"), { recursive: true });
    writeFileSync(join(homeSeed, ".gemini", "config", "agro-agy-hook.sh"), seedHook, {
      mode: 0o644,
    });
    writeFileSync(join(homeSeed, ".gemini", "config", "hooks.json"), seedHooksJson, {
      mode: 0o600,
    });

    runAntigravitySeed(dest, {
      AGRO_HOME_SEED_SRC: homeSeed,
      AGRO_IMAGE_SEED_SRC: join(tmp(), "missing"),
    });

    const hookPath = join(dest, ".gemini", "config", "agro-agy-hook.sh");
    const hooksJsonPath = join(dest, ".gemini", "config", "hooks.json");
    expect(existsSync(hookPath)).toBe(true);
    expect(existsSync(hooksJsonPath)).toBe(true);
    expect(readFileSync(hookPath, "utf8")).toBe(seedHook);
    expect(readFileSync(hooksJsonPath, "utf8")).toBe(seedHooksJson);
    expect(statSync(hookPath).mode & 0o777).toBe(0o755);
    expect(statSync(hooksJsonPath).mode & 0o777).toBe(0o644);
  });

  it("falls back to AGRO_IMAGE_SEED_SRC for agro-agy-hook.sh and hooks.json when home seed files are absent", () => {
    const dest = tmp();
    const emptyHomeSeed = tmp();

    runAntigravitySeed(dest, {
      AGRO_HOME_SEED_SRC: emptyHomeSeed,
      AGRO_IMAGE_SEED_SRC: ROOT,
    });

    const hookPath = join(dest, ".gemini", "config", "agro-agy-hook.sh");
    const hooksJsonPath = join(dest, ".gemini", "config", "hooks.json");
    expect(existsSync(hookPath)).toBe(true);
    expect(existsSync(hooksJsonPath)).toBe(true);
    expect(statSync(hookPath).mode & 0o777).toBe(0o755);
    expect(statSync(hooksJsonPath).mode & 0o777).toBe(0o644);
    expect(readFileSync(hookPath, "utf8")).toBe(
      readFileSync(join(ROOT, ".agro/hooks/agro-agy-hook.sh"), "utf8"),
    );
    expect(readFileSync(hooksJsonPath, "utf8")).toBe(
      readFileSync(join(ROOT, ".agro/hooks/agy-hooks.json"), "utf8"),
    );
  });

  it("leaves existing agro-agy-hook.sh and hooks.json unchanged on re-run", () => {
    const dest = tmp();
    const homeSeed = tmp();
    mkdirSync(join(homeSeed, ".gemini", "config"), { recursive: true });
    writeFileSync(join(homeSeed, ".gemini", "config", "agro-agy-hook.sh"), "#!/usr/bin/env bash\necho seed\n");
    writeFileSync(join(homeSeed, ".gemini", "config", "hooks.json"), '{"seed":true}\n');

    const hooksDir = join(dest, ".gemini", "config");
    mkdirSync(hooksDir, { recursive: true });
    const customHook = "#!/usr/bin/env bash\necho custom-hook\n";
    const customHooksJson = '{"custom":true}\n';
    writeFileSync(join(hooksDir, "agro-agy-hook.sh"), customHook, { mode: 0o700 });
    writeFileSync(join(hooksDir, "hooks.json"), customHooksJson, { mode: 0o600 });

    runAntigravitySeed(dest, {
      AGRO_HOME_SEED_SRC: homeSeed,
      AGRO_IMAGE_SEED_SRC: ROOT,
    });

    expect(readFileSync(join(hooksDir, "agro-agy-hook.sh"), "utf8")).toBe(customHook);
    expect(readFileSync(join(hooksDir, "hooks.json"), "utf8")).toBe(customHooksJson);
    expect(statSync(join(hooksDir, "agro-agy-hook.sh")).mode & 0o777).toBe(0o700);
    expect(statSync(join(hooksDir, "hooks.json")).mode & 0o777).toBe(0o600);
  });

  it("seeds a missing hooks.json without overwriting an existing agro-agy-hook.sh and vice versa", () => {
    const homeSeed = tmp();
    const seedHook = "#!/usr/bin/env bash\necho seeded-hook\n";
    const seedHooksJson = '{"seeded":true}\n';
    mkdirSync(join(homeSeed, ".gemini", "config"), { recursive: true });
    writeFileSync(join(homeSeed, ".gemini", "config", "agro-agy-hook.sh"), seedHook);
    writeFileSync(join(homeSeed, ".gemini", "config", "hooks.json"), seedHooksJson);

    const destMissingJson = tmp();
    const hooksDirA = join(destMissingJson, ".gemini", "config");
    mkdirSync(hooksDirA, { recursive: true });
    const existingHook = "#!/usr/bin/env bash\necho existing-hook\n";
    writeFileSync(join(hooksDirA, "agro-agy-hook.sh"), existingHook, { mode: 0o700 });

    runAntigravitySeed(destMissingJson, {
      AGRO_HOME_SEED_SRC: homeSeed,
      AGRO_IMAGE_SEED_SRC: ROOT,
    });

    expect(readFileSync(join(hooksDirA, "agro-agy-hook.sh"), "utf8")).toBe(existingHook);
    expect(statSync(join(hooksDirA, "agro-agy-hook.sh")).mode & 0o777).toBe(0o700);
    expect(readFileSync(join(hooksDirA, "hooks.json"), "utf8")).toBe(seedHooksJson);
    expect(statSync(join(hooksDirA, "hooks.json")).mode & 0o777).toBe(0o644);

    const destMissingHook = tmp();
    const hooksDirB = join(destMissingHook, ".gemini", "config");
    mkdirSync(hooksDirB, { recursive: true });
    const existingHooksJson = '{"existing":true}\n';
    writeFileSync(join(hooksDirB, "hooks.json"), existingHooksJson, { mode: 0o600 });

    runAntigravitySeed(destMissingHook, {
      AGRO_HOME_SEED_SRC: homeSeed,
      AGRO_IMAGE_SEED_SRC: ROOT,
    });

    expect(readFileSync(join(hooksDirB, "hooks.json"), "utf8")).toBe(existingHooksJson);
    expect(statSync(join(hooksDirB, "hooks.json")).mode & 0o777).toBe(0o600);
    expect(readFileSync(join(hooksDirB, "agro-agy-hook.sh"), "utf8")).toBe(seedHook);
    expect(statSync(join(hooksDirB, "agro-agy-hook.sh")).mode & 0o777).toBe(0o755);
  });
});
