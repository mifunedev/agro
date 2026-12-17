import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  COMPOSE_SECRET_KEYS,
  SECRET_KEYS,
  isSecretKey,
  listSecretKeys,
  readSecret,
  secretsFilePath,
  setSecret,
} from "../secrets.js";
import { withInvokedBin } from "../../__tests__/invoked-bin.js";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "..");

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
});

function makeRoot(): string {
  const d = mkdtempSync(join(tmpdir(), "oh-secrets-"));
  cleanups.push(d);
  return d;
}

const read = (root: string): string => readFileSync(secretsFilePath(root), "utf8");

describe("allow-list", () => {
  it("holds every key the sandbox treats as a credential", () => {
    expect([...SECRET_KEYS]).toEqual([
      "GH_TOKEN",
      "XAI_API_KEY",
      "META_API_KEY",
      "SANDBOX_PASSWORD",
      "PI_SLACK_APP_TOKEN",
      "PI_SLACK_BOT_TOKEN",
      "AGRO_ESCALATE_SLACK_WEBHOOK_URL",
      "AGRO_ESCALATE_TEAMS_WEBHOOK_URL",
      "LANGFUSE_PUBLIC_KEY",
      "LANGFUSE_SECRET_KEY",
      "TYPESAFE_API_KEY",
    ]);
  });

  it("excludes non-secret settings that live in agro.json", () => {
    for (const key of ["SANDBOX_NAME", "TZ", "GIT_USER_EMAIL", "SANDBOX_SSH_AUTHORIZED_KEYS"]) {
      expect(isSecretKey(key)).toBe(false);
    }
  });

  it("names exactly the secret keys that docker-compose.yml passes into the container", () => {
    const compose = readFileSync(join(REPO_ROOT, ".devcontainer", "docker-compose.yml"), "utf8");
    const passed = [...compose.matchAll(/\$\{([A-Z0-9_]+):-\}/g)]
      .map((match) => match[1]!)
      .filter(isSecretKey);
    expect([...new Set(passed)].sort()).toEqual([...COMPOSE_SECRET_KEYS].sort());
    expect([...COMPOSE_SECRET_KEYS]).toEqual([
      "GH_TOKEN",
      "SANDBOX_PASSWORD",
      "TYPESAFE_API_KEY",
      "XAI_API_KEY",
    ]);
  });
});

describe("setSecret", () => {
  it("writes an allow-listed key to the root dotenv at mode 0600", () => {
    const root = makeRoot();
    setSecret(root, "GH_TOKEN", "ghp_example");
    expect(read(root)).toContain("GH_TOKEN=ghp_example");
    expect(statSync(secretsFilePath(root)).mode & 0o777).toBe(0o600);
  });

  it.each(["agro", "agro"])("points a non-allow-listed key at `%s config set`", (bin) => {
    const root = makeRoot();
    withInvokedBin(bin, () => {
      expect(() => setSecret(root, "SANDBOX_NAME", "demo")).toThrow(`\`${bin} config set\``);
      expect(() => setSecret(root, "SANDBOX_NAME", "demo")).toThrow(/is not a secret/);
    });
  });

  it("rewrites an existing key in place instead of duplicating it", () => {
    const root = makeRoot();
    setSecret(root, "GH_TOKEN", "one");
    setSecret(root, "GH_TOKEN", "two");
    const lines = read(root).split("\n").filter((l) => l.startsWith("GH_TOKEN="));
    expect(lines).toEqual(["GH_TOKEN=two"]);
  });

  it("uncomments a commented key rather than appending a second one", () => {
    const root = makeRoot();
    writeFileSync(secretsFilePath(root), "# GH_TOKEN=\n# PI_SLACK_BOT_TOKEN=xoxb-...\n");
    setSecret(root, "PI_SLACK_BOT_TOKEN", "xoxb-real");
    expect(read(root)).toBe("# GH_TOKEN=\nPI_SLACK_BOT_TOKEN=xoxb-real\n");
  });

  it("refuses a value containing a newline", () => {
    const root = makeRoot();
    expect(() => setSecret(root, "GH_TOKEN", "a\nb")).toThrow(/must not contain a newline/);
  });
});

describe("readSecret", () => {
  it("round-trips a value", () => {
    const root = makeRoot();
    setSecret(root, "LANGFUSE_SECRET_KEY", "pk-123");
    expect(readSecret(root, "LANGFUSE_SECRET_KEY")).toBe("pk-123");
  });

  it("round-trips AGRO_ESCALATE_TEAMS_WEBHOOK_URL", () => {
    const root = makeRoot();
    const webhookUrl = "https://example.webhook.office.com/webhookb2/test";
    setSecret(root, "AGRO_ESCALATE_TEAMS_WEBHOOK_URL", webhookUrl);
    expect(readSecret(root, "AGRO_ESCALATE_TEAMS_WEBHOOK_URL")).toBe(webhookUrl);
  });

  it("returns undefined when the file or the key is absent", () => {
    const root = makeRoot();
    expect(readSecret(root, "GH_TOKEN")).toBeUndefined();
    setSecret(root, "GH_TOKEN", "x");
    expect(readSecret(root, "XAI_API_KEY")).toBeUndefined();
  });

  it.each(["agro", "agro"])("refuses to read a key that is not a secret under %s", (bin) => {
    const root = makeRoot();
    withInvokedBin(bin, () => {
      expect(() => readSecret(root, "TZ")).toThrow(`\`${bin} config set\``);
    });
  });
});

describe("listSecretKeys", () => {
  it("returns names only — never a value", () => {
    const root = makeRoot();
    setSecret(root, "GH_TOKEN", "ghp_supersecret");
    setSecret(root, "PI_SLACK_APP_TOKEN", "xapp-supersecret");

    const keys = listSecretKeys(root);
    expect(keys).toEqual(["GH_TOKEN", "PI_SLACK_APP_TOKEN"]);
    expect(JSON.stringify(keys)).not.toContain("supersecret");
  });

  it("omits keys present but empty", () => {
    const root = makeRoot();
    writeFileSync(secretsFilePath(root), "GH_TOKEN=\nXAI_API_KEY=k\n");
    expect(listSecretKeys(root)).toEqual(["XAI_API_KEY"]);
  });

  it("is empty when no dotenv exists", () => {
    expect(listSecretKeys(makeRoot())).toEqual([]);
  });
});
