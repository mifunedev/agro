import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

interface PiSettings {
  defaultProvider?: string;
  defaultModel?: string;
  defaultThinkingLevel?: string;
  packages?: string[];
  skills?: string[];
}

const RETIRED_PACKAGE_NAME = "pi-dynamic-workflows";
const RETIRED_PACKAGE_NAMES = [RETIRED_PACKAGE_NAME, "pi-recap"];

function readPiSettings(): PiSettings {
  return JSON.parse(readFileSync(".pi/settings.json", "utf8")) as PiSettings;
}

function packageIdentity(spec: string): string {
  const withoutSource = spec.replace(/^(npm|git|https?|ssh):/, "");
  const withoutRef = withoutSource.replace(/@[^@/]*$/, "");
  const name = withoutRef.split("/").filter(Boolean).pop() ?? withoutRef;
  return name.replace(/\.git$/, "").toLowerCase();
}

describe("project Pi settings", () => {
  it("defaults to Gemini 4 Neon on the Google AI Ultra plan with medium thinking", () => {
    const settings = readPiSettings();

    expect(settings.defaultProvider).toBe("google-ai-ultra");
    expect(settings.defaultModel).toBe("gemini-4-neon");
    expect(settings.defaultThinkingLevel).toBe("medium");
  });

  it("pins the default Pi packages used by the harness", () => {
    const settings = readPiSettings();

    expect(settings.packages).toEqual([
      "npm:@tintinweb/pi-subagents@0.20.0",
      "npm:@tintinweb/pi-tasks@0.9.1",
      "npm:@narumitw/pi-goal@0.54.8",
      "npm:@narumitw/pi-codex-usage@0.6.2",
      "npm:@trevonistrevon/pi-loop@0.7.15",
      "npm:@guwidoe/pi-prompt-suggester@0.3.10",
      "npm:@ff-labs/pi-fff@0.9.5",
      "npm:cc-safety-net@2.6.8",
      "npm:@juicesharp/rpiv-ask-user-question@2.15.0",
    ]);
    expect(settings.skills).toBeUndefined();
  });

  it("resolves a package identity from any supported source spec", () => {
    expect(packageIdentity(`npm:${RETIRED_PACKAGE_NAME}@1.0.1`)).toBe(RETIRED_PACKAGE_NAME);
    expect(packageIdentity(`git:github.com/SomeoneElse/${RETIRED_PACKAGE_NAME}@0000000`)).toBe(
      RETIRED_PACKAGE_NAME,
    );
    expect(packageIdentity(`git:github.com/Michaelliv/${RETIRED_PACKAGE_NAME}@dbc6800`)).toBe(
      RETIRED_PACKAGE_NAME,
    );
    expect(packageIdentity(`git:github.com/Michaelliv/${RETIRED_PACKAGE_NAME}.git@dbc6800`)).toBe(
      RETIRED_PACKAGE_NAME,
    );
    expect(packageIdentity("npm:Pi-Dynamic-Workflows@1.0.1")).toBe(RETIRED_PACKAGE_NAME);
    expect(packageIdentity("npm:@tintinweb/pi-tasks@0.9.1")).toBe("pi-tasks");
    expect(packageIdentity("git:github.com/tifandotme/pi-recap@v1")).toBe("pi-recap");
    expect(packageIdentity("npm:@tintinweb/pi-subagents@0.20.0")).toBe("pi-subagents");
    expect(packageIdentity("npm:cc-safety-net@2.6.8")).toBe("cc-safety-net");
  });

  it("excludes retired packages regardless of source or version", () => {
    const settings = readPiSettings();
    const identities = (settings.packages ?? []).map(packageIdentity);

    for (const retired of RETIRED_PACKAGE_NAMES) {
      expect(identities).not.toContain(retired);
    }
  });
});
