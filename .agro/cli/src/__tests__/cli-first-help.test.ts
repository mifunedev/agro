import { describe, expect, it, vi } from "vitest";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { AGRO_PRODUCT, resolveProduct } from "../lib/product.js";
import { ACCESS_VERBS, APP_VERBS, DOMAIN_VERBS, NODE_VERBS } from "../command-table.js";

vi.mock("../cli.js", async (importOriginal) => {
  const original = process.exit;
  process.exit = (() => {}) as never;
  const mod = await importOriginal<typeof import("../cli.js")>();
  await new Promise((r) => setTimeout(r, 0));
  process.exit = original;
  return mod;
});

const {
  parseSelfUpgradeArgs,
  parseVendorArgs,
  printAgroHelp,
  printGatewayHelp,
  printSelfUpgradeHelp,
  printToolHelp,
  printVendorHelp,
} = await import("../cli.js");

function captureStdout(fn: () => void): string {
  const spy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  fn();
  const text = spy.mock.calls.map((c) => String(c[0])).join("");
  spy.mockRestore();
  return text;
}

describe("cli-first help — the single agro identity", () => {
  it("top-level help lists self-upgrade and vendor as separate verbs", () => {
    const text = captureStdout(() => printAgroHelp(AGRO_PRODUCT));
    expect(text).toMatch(/^ {2}agro self-upgrade +Upgrade the installed agro CLI$/m);
    expect(text).toMatch(/^ {2}agro vendor +Vendor or upgrade the \.agro\/ control plane$/m);
    expect(text).not.toMatch(/^ {2}agro (sandbox|stop|logs|ps)\b/m);
    expect(text).toMatch(/^agro — AGRO CLI/);
  });

  it("top-level help lists the node noun", () => {
    const text = captureStdout(() => printAgroHelp(AGRO_PRODUCT));
    expect(text).toMatch(/^ {2}agro node <args\.\.\.> +\S/m);
  });

  it("top-level help lists every node verb on the node line", () => {
    const text = captureStdout(() => printAgroHelp(AGRO_PRODUCT));
    const nodeLine = text.split("\n").find((line) => /^ {2}agro node <args\.\.\.> /.test(line)) ?? "";
    const listed = nodeLine.match(/\(([^)]*)\)\s*$/)?.[1].split("|") ?? [];
    expect([...listed].sort()).toEqual([...NODE_VERBS].sort());
  });

  it.each([
    ["app", APP_VERBS],
    ["domain", DOMAIN_VERBS],
    ["access", ACCESS_VERBS],
  ] as const)("top-level help lists the %s noun with each verb on one line", (noun, verbs) => {
    const text = captureStdout(() => printAgroHelp(AGRO_PRODUCT));
    const lines = text.split("\n").filter((line) => line.startsWith(`  agro ${noun} `));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(`(${verbs.join("|")})`);
  });

  it("top-level help lists clipboard without advertising the private server", () => {
    const text = captureStdout(() => printAgroHelp(AGRO_PRODUCT));
    expect(text).toContain("clipboard <args...>");
    expect(text).toContain("Upload file batches");
    expect(text).not.toContain("Upload image batches");
    expect(text).toContain("(start|stop)");
    expect(text).not.toContain("__serve");
  });

  it("clipboard help describes file batches and preserves lifecycle guidance", async () => {
    const { printClipboardHelp } = await import("../commands/clipboard.js");
    const text = captureStdout(() => printClipboardHelp("agro"));
    expect(text).toContain("Upload file batches");
    expect(text).not.toContain("Upload image batches");
    expect(text).toContain("Default port: 3500");
    expect(text).toContain("Stop preserves all uploaded batches");
  });

  it("top-level help lists agro auth", () => {
    const text = captureStdout(() => printAgroHelp(AGRO_PRODUCT));
    expect(text).toMatch(/^ {2}agro auth <args\.\.\.> +Sign in to agro-console \(login\|status\|logout\|token\)$/m);
  });

  it("tool help lists setup t3-mobile with its actions", () => {
    const text = captureStdout(() => printToolHelp("agro"));
    expect(text).toMatch(/^ {2}agro tool setup t3-mobile <enable\|pair\|disable\|status> +\S/m);
  });

  it("tool help names the image tools and the gh host install", () => {
    const text = captureStdout(() => printToolHelp("agro"));
    expect(text).not.toContain("Most tools are baked into the image");
    const shipped = text.split("The sandbox image ships these tools")[1]?.split("\n\n")[0] ?? "";
    expect(shipped).toMatch(/^ {2}gh$/m);
    expect(shipped).toMatch(/^ {2}docker-cli$/m);
    expect(text).toContain("`agro tool install gh --host`");
  });

  it("tool help says --host installs host-only tools on the host while the sandbox runs", () => {
    const text = captureStdout(() => printToolHelp("agro"));
    expect(text).toMatch(
      /^ {2}--host +Install on the host; host-only tools install there even while a sandbox runs \(install\)$/m,
    );
    expect(text).toContain("These tools install only on the host, also while a sandbox runs: gh, docker-engine, desktop.");
    expect(text).toContain("From the host,\n`agro tool uninstall gh` removes gh.");
    expect(text).not.toContain("always acts on the host");
  });

  it("self-upgrade help covers only the installed CLI", () => {
    const text = captureStdout(() => printSelfUpgradeHelp("agro"));
    expect(text).toContain("Upgrade the installed agro CLI");
    expect(text).not.toContain("--from-remote [--ref <ref>]");
  });

  it("vendor help covers the control-plane payload", () => {
    const text = captureStdout(() => printVendorHelp("agro"));
    expect(text).toContain("Vendor or upgrade the .agro/ control plane");
    expect(text).toContain("--from-remote [--ref <ref>]");
  });

  it("top-level help lists gateway pi and --headless", () => {
    const text = captureStdout(() => printAgroHelp(AGRO_PRODUCT));
    expect(text).toMatch(/^ {2}agro gateway <args\.\.\.> +.*pi.*--headless/m);
  });

  it("top-level help lists agro escalate", () => {
    const text = captureStdout(() => printAgroHelp(AGRO_PRODUCT));
    expect(text).toMatch(/^ {2}agro escalate <args\.\.\.> +Send an operator escalation or clear a dedupe key$/m);
  });

  it("gateway help lists pi, --headless, and session flags", () => {
    const text = captureStdout(() => printGatewayHelp("agro"));
    expect(text).toContain("agro gateway pi [--headless]");
    expect(text).toContain("--headless");
    expect(text).toContain("--session");
    expect(text).toContain("--resume");
    expect(text).toContain("--continue");
  });
});

describe("cli-first help — argv[1] product resolution", () => {
  it("resolves every invoked basename to the agro product", () => {
    for (const argv1 of ["agro", "/usr/local/bin/agro", "oh", "/usr/local/bin/oh", undefined]) {
      expect(resolveProduct(argv1)).toBe(AGRO_PRODUCT);
    }
  });
});

describe("cli-first help — verb dispatch", () => {
  const flags = ["--from", "--from-remote", "--ref", "--force"];

  for (const flag of flags) {
    it(`self-upgrade rejects ${flag} as belonging to agro vendor`, () => {
      const result = parseSelfUpgradeArgs([flag, "x"], "agro");
      expect(result).toEqual({
        ok: false,
        error: `agro self-upgrade: ${flag} belongs to the project-payload command; run \`agro vendor ${flag}\` — agro self-upgrade upgrades only the installed CLI`,
        showHelp: true,
      });
    });
  }

  it("vendor accepts payload flags", () => {
    expect(parseVendorArgs(["--from", "/x", "--force"], "agro")).toEqual({
      ok: true,
      args: { help: false, fromDir: "/x", fromRemote: false, force: true, dryRun: false },
    });
  });
});

const CLI_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const AGRO_JS = join(CLI_DIR, "dist", "agro.js");

function run(
  bundle: string,
  args: string[],
  extraEnv: NodeJS.ProcessEnv = {},
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [bundle, ...args], {
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, AGRO_EXECUTION_TARGET: "docker-compose", ...extraEnv },
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => { stdout += chunk; });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => { stderr += chunk; });
    child.on("error", fail).on("close", (status) => {
      const code = status ?? -1;
      done({ code, stdout, stderr: code === 0 ? "" : stderr });
    });
  });
}

describe.concurrent(
  "cli-first help — the built bundle",
  { timeout: 30_000 },
  () => {
    it("builds exactly one executable bundle", async () => {
      expect(existsSync(AGRO_JS)).toBe(true);
      expect(existsSync(join(CLI_DIR, "dist", "oh.js"))).toBe(false);
    });

    it("agro --help lists both self-upgrade and vendor", async () => {
      const top = await run(AGRO_JS, ["--help"]);
      expect(top.code).toBe(0);
      expect(top.stdout).toMatch(/^ {2}agro self-upgrade +Upgrade the installed agro CLI$/m);
      expect(top.stdout).toMatch(/^ {2}agro vendor +Vendor or upgrade the \.agro\/ control plane$/m);
      expect(top.stdout).not.toMatch(/^ {2}agro (sandbox|stop|logs|ps)\b/m);
    });

    it("agro --help and agro gateway --help list pi, --headless, and session flags", async () => {
      const top = await run(AGRO_JS, ["--help"]);
      expect(top.code).toBe(0);
      expect(top.stdout).toMatch(/^ {2}agro gateway <args\.\.\.> +.*pi.*--headless/m);

      const gw = await run(AGRO_JS, ["gateway", "--help"]);
      expect(gw.code).toBe(0);
      expect(gw.stdout).toContain("agro gateway pi [--headless]");
      expect(gw.stdout).toContain("--headless");
      expect(gw.stdout).toContain("--session");
      expect(gw.stdout).toContain("--resume");
      expect(gw.stdout).toContain("--continue");
    });

    it("agro --help lists agro escalate", async () => {
      const top = await run(AGRO_JS, ["--help"]);
      expect(top.code).toBe(0);
      expect(top.stdout).toMatch(/^ {2}agro escalate <args\.\.\.> +Send an operator escalation or clear a dedupe key$/m);
    });

    it("clipboard help documents lifecycle and default port without running a service", async () => {
      for (const args of [["--help"], ["start", "--help"], ["stop", "-h"]]) {
        const result = await run(AGRO_JS, ["clipboard", ...args]);
        expect(result.code).toBe(0);
        expect(result.stdout).toContain("clipboard start [--port <port>]");
        expect(result.stdout).toContain("clipboard stop");
        expect(result.stdout).toContain("3500");
        expect(result.stdout).not.toContain("__serve");
      }
    });

    it("agro update is an alias of self-upgrade and refuses payload flags", async () => {
      const cmd = await run(AGRO_JS, ["update", "--help"]);
      expect(cmd.code).toBe(0);
      expect(cmd.stdout).toContain("Upgrade the installed agro CLI");
      expect(cmd.stdout).not.toContain("--from-remote [--ref <ref>]");
      expect(cmd.stdout).not.toContain("sandbox upgrade");

      expect((await run(AGRO_JS, ["update", "--from"])).stderr).toMatch(
        /^agro self-upgrade: --from belongs to the project-payload command; run `agro vendor --from` — agro self-upgrade upgrades only the installed CLI\n/,
      );
    });

    it("agro --version and agro -v print the bare CLI version", async () => {
      const version = JSON.parse(readFileSync(join(CLI_DIR, "package.json"), "utf8")).version as string;
      for (const flag of ["--version", "-v"]) {
        const result = await run(AGRO_JS, [flag]);
        expect(result.code).toBe(0);
        expect(result.stdout).toBe(`${version}\n`);
      }
    });

    it("agro vendor requires a directory for --from", async () => {
      expect((await run(AGRO_JS, ["vendor", "--from"])).stderr).toBe("agro vendor: --from requires a directory\n");
    });
  },
);
