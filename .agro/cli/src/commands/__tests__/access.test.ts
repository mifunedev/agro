import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { NoAccessChannelError, type AccessChannel } from "../../lib/access-schema.js";
import { runAccess } from "../access.js";

const CANARY = "canary-7f3a";
const ISSUE = { number: 42, title: "Fix the login page", state: "open" };
const UNAVAILABLE = "agro access issue: the access service is unavailable\n";
const NUMBER_ERROR = "<number> must be an integer from 1 to 2147483647";
const FLAG_ERROR = "unknown flag; only --json is valid";

function fakeService(answer: () => unknown) {
  const requests: unknown[] = [];
  const channel: AccessChannel = async (request) => {
    requests.push(structuredClone(request));
    return answer();
  };
  return { requests, channel };
}

async function run(args: string[], answer: () => unknown = () => ({ ok: true, issue: ISSUE })) {
  const service = fakeService(answer);
  let stdout = "";
  let stderr = "";
  const io = {
    stdout: (text: string) => { stdout += text; },
    stderr: (text: string) => { stderr += text; },
  };
  const code = await runAccess(args, io, { channel: service.channel });
  return { code, stdout, stderr, requests: service.requests };
}

describe("agro access issue", () => {
  it("prints number, state, and title on one line", async () => {
    expect(await run(["issue", "42"])).toEqual({
      code: 0,
      stdout: "42 open Fix the login page\n",
      stderr: "",
      requests: [{ operation: "issue.read", number: 42 }],
    });
  });

  it.each([[["issue", "42", "--json"]], [["issue", "--json", "42"]]])("prints one JSON line for %j", async (args) => {
    expect(await run(args)).toEqual({
      code: 0,
      stdout: '{"number":42,"title":"Fix the login page","state":"open"}\n',
      stderr: "",
      requests: [{ operation: "issue.read", number: 42 }],
    });
  });

  it("reads a closed issue at the largest number with the longest title", async () => {
    const title = "\u{1f600}".repeat(1024);
    const result = await run(["issue", "2147483647"], () => ({ ok: true, issue: { number: 2147483647, title, state: "closed" } }));
    expect(result).toMatchObject({ code: 0, stdout: `2147483647 closed ${title}\n` });
  });

  it.each([
    ["no operand", [], "<number> is required"],
    ["a URL", ["https://github.com/owner/repo/issues/42"], NUMBER_ERROR],
    ["a hash", ["#42"], NUMBER_ERROR],
    ["a leading zero", ["042"], NUMBER_ERROR],
    ["a plus sign", ["+42"], NUMBER_ERROR],
    ["an exponent", ["4e1"], NUMBER_ERROR],
    ["a fraction", ["4.2"], NUMBER_ERROR],
    ["hexadecimal", ["0x2a"], NUMBER_ERROR],
    ["zero", ["0"], NUMBER_ERROR],
    ["a negative number", ["-42"], FLAG_ERROR],
    ["one above the maximum", ["2147483648"], NUMBER_ERROR],
    ["a huge number", ["9".repeat(400)], NUMBER_ERROR],
    ["an empty operand", [""], NUMBER_ERROR],
    ["a space", [" 42"], NUMBER_ERROR],
    ["a newline", ["42\n"], NUMBER_ERROR],
    ["full-width digits", ["\uff14\uff12"], NUMBER_ERROR],
    ["a repository target", ["owner/repo#42"], NUMBER_ERROR],
    ["--header", ["42", "--header", `X-Test: ${CANARY}`], FLAG_ERROR],
    ["--method", ["42", "--method", "DELETE"], FLAG_ERROR],
    ["--repo", ["42", "--repo", "owner/repo"], FLAG_ERROR],
    ["--url", ["42", `--url=https://${CANARY}.example`], FLAG_ERROR],
    ["--token", ["42", `--token=${CANARY}`], FLAG_ERROR],
    ["--node", ["42", "--node", "otter"], FLAG_ERROR],
    ["--operator", ["42", "--operator"], FLAG_ERROR],
    ["an option terminator", ["--", "42"], FLAG_ERROR],
    ["a second --json", ["42", "--json", "--json"], "--json given twice"],
    ["a --json value", ["42", "--json=true"], FLAG_ERROR],
    ["a second operand", ["42", CANARY], "unexpected argument; give one issue number"],
  ])("rejects %s before a request", async (_name, operands, error) => {
    const result = await run(["issue", ...operands]);
    expect(result).toMatchObject({ code: 2, stdout: "", requests: [] });
    expect(result.stderr).toBe(`agro access issue: ${error}\n`);
    expect(result.stderr).not.toContain(CANARY);
  });

  it.each([
    [[], "a subcommand is required"],
    [[CANARY], "unknown subcommand"],
    [["42"], "unknown subcommand"],
    [["--json"], "unknown subcommand"],
  ])("rejects the verb in %j before a request", async (args, problem) => {
    const result = await run(args);
    expect(result).toMatchObject({ code: 2, stdout: "", requests: [] });
    expect(result.stderr).toBe(`agro access: ${problem}; expected issue, listen\n`);
    expect(result.stderr).not.toContain(CANARY);
  });

  it.each([[["--help"]], [["-h"]], [["issue", "--help"]], [["issue", "42", "-h"]]])("prints help for %j", async (args) => {
    const result = await run(args);
    expect(result).toMatchObject({ code: 0, stderr: "", requests: [] });
    expect(result.stdout).toContain("agro access issue <number> [--json]");
    expect(result.stdout).toContain("agro access listen\n");
  });
});

describe("agro access issue failures", () => {
  it("exits 3 for a denial", async () => {
    expect(await run(["issue", "42"], () => ({ ok: false, error: "denied" }))).toMatchObject({
      code: 3,
      stdout: "",
      stderr: "agro access issue: the access service denied the read\n",
    });
  });

  it.each<[string, () => unknown]>([
    ["an unavailable answer", () => ({ ok: false, error: "unavailable" })],
    ["a throw", () => { throw new Error(CANARY); }],
    ["an unknown error", () => ({ ok: false, error: CANARY })],
    ["a denial with an extra field", () => ({ ok: false, error: "denied", detail: CANARY })],
    ["a denial with ok true", () => ({ ok: true, error: "denied" })],
    ["a result with ok false", () => ({ ok: false, issue: ISSUE })],
    ["an extra answer field", () => ({ ok: true, issue: ISSUE, body: CANARY })],
    ["an extra issue field", () => ({ ok: true, issue: { ...ISSUE, body: CANARY } })],
    ["a missing title", () => ({ ok: true, issue: { number: 42, state: "open" } })],
    ["another issue number", () => ({ ok: true, issue: { ...ISSUE, number: 43, title: CANARY } })],
    ["a string number", () => ({ ok: true, issue: { ...ISSUE, number: "42" } })],
    ["another state", () => ({ ok: true, issue: { ...ISSUE, state: CANARY } })],
    ["an empty title", () => ({ ok: true, issue: { ...ISSUE, title: "" } })],
    ["a long title", () => ({ ok: true, issue: { ...ISSUE, title: CANARY.padEnd(1025, "x") } })],
    ["a title that is not a string", () => ({ ok: true, issue: { ...ISSUE, title: [CANARY] } })],
    ["a missing issue", () => ({ ok: true })],
    ["a null issue", () => ({ ok: true, issue: null })],
    ["a string answer", () => CANARY],
    ["an array answer", () => [CANARY]],
    ["a null answer", () => null],
    ["no answer", () => undefined],
  ])("exits 4 with a fixed message for %s", async (_name, answer) => {
    for (const args of [["issue", "42"], ["issue", "42", "--json"]]) {
      expect(await run(args, answer)).toEqual({
        code: 4,
        stdout: "",
        stderr: UNAVAILABLE,
        requests: [{ operation: "issue.read", number: 42 }],
      });
    }
  });

  it("names a missing channel", async () => {
    const result = await run(["issue", "42"], () => { throw new NoAccessChannelError(CANARY); });
    expect(result).toMatchObject({ code: 4, stdout: "", stderr: "agro access issue: this node has no access channel\n" });
  });
});

describe("agro access issue output safety", () => {
  const controls = [
    ...Array.from({ length: 0x20 }, (_, code) => code),
    ...Array.from({ length: 0x21 }, (_, index) => 0x7f + index),
    0x061c, 0x200e, 0x200f, 0x2028, 0x2029,
    0x202a, 0x202b, 0x202c, 0x202d, 0x202e,
    0x2066, 0x2067, 0x2068, 0x2069,
  ].map((code) => String.fromCharCode(code));
  const title = `a${controls.join("")}b "quoted" \u00e9 \u{1f600}`;
  const answer = () => ({ ok: true, issue: { ...ISSUE, title } });

  it("escapes each control character in the plain text", async () => {
    const { code, stdout } = await run(["issue", "42"], answer);
    expect(code).toBe(0);
    for (const control of controls) expect(stdout.slice(0, -1)).not.toContain(control);
    expect(stdout).toContain("\\u001b");
    expect(stdout).toContain("\\u202e");
    expect(stdout.endsWith('b "quoted" \u00e9 \u{1f600}\n')).toBe(true);
  });

  it("escapes each control character in the JSON and keeps the title value", async () => {
    const { code, stdout } = await run(["issue", "42", "--json"], answer);
    expect(code).toBe(0);
    for (const control of controls) expect(stdout.slice(0, -1)).not.toContain(control);
    expect(JSON.parse(stdout)).toEqual({ ...ISSUE, title });
  });
});

describe("agro access in the built CLI", { timeout: 60_000 }, () => {
  const bundle = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "dist", "agro.js");
  const runBundle = (args: string[]) => {
    const env = { ...process.env, AGRO_EXECUTION_TARGET: "docker-compose", AGRO_HOME: join(tmpdir(), "agro-no-access-helper") };
    const { status, stdout, stderr } = spawnSync(process.execPath, [bundle, "access", ...args], { encoding: "utf8", env });
    return { status, stdout, stderr };
  };

  it("exits 0 for help", () => {
    const result = runBundle(["--help"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("agro access issue <number> [--json]");
    expect(result.stdout).toContain("agro access listen\n");
  });

  it("exits 2 for invalid input", () => {
    expect(runBundle(["issue", "#42"])).toMatchObject({ status: 2, stdout: "" });
  });

  it("exits 4 without an access channel", () => {
    const result = runBundle(["issue", "42"]);
    expect(result).toMatchObject({ status: 4, stdout: "" });
    expect(result.stderr).toContain("agro access issue: this node has no access channel\n");
  });
});
