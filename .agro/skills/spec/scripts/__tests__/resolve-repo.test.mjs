import { afterAll, describe, expect, test } from "vitest";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../resolve-repo.sh", import.meta.url));
const STUB_DIR = mkdtempSync(join(tmpdir(), "resolve-repo-"));
const CALLS = join(STUB_DIR, "calls.log");

const STUB_GH = `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$STUB_CALLS"
not_found() { echo "gh: Not Found (HTTP 404)" >&2; exit 1; }
server_error() { echo "gh: Server Error (HTTP 500)" >&2; exit 1; }
empty_repo() { echo "gh: Git Repository is empty. (HTTP 409)" >&2; exit 1; }
state_of() {
  case "$1" in
    pages) echo "\${STUB_PAGES:-missing}" ;;
    specs) echo "\${STUB_SPECS:-missing}" ;;
    *) echo missing ;;
  esac
}
login() {
  [ "$1" != error ] || { echo '{"message":"Forbidden"}'; echo "gh: Forbidden (HTTP 403)" >&2; exit 1; }
  echo "$1"
  exit 0
}
case "$1 $2" in
  "api user") login "\${STUB_USER-error}" ;;
  "repo view") login "\${STUB_REPO_OWNER-error}" ;;
esac
path="$2"
case "$path" in
  repos/*/*/contents/.agro/tasks)
    rest="\${path#repos/*/}"
    case "$(state_of "\${rest%%/*}")" in
      spec) echo array ;;
      taken) not_found ;;
      file) echo file ;;
      contents-error) server_error ;;
      *) not_found ;;
    esac
    ;;
  "repos/"*/*"/commits?per_page=1")
    rest="\${path#repos/*/}"
    case "$(state_of "\${rest%%/*}")" in
      empty) empty_repo ;;
      commits-error) server_error ;;
      *) echo '[{"sha":"abc"}]' ;;
    esac
    ;;
  repos/*/*)
    case "$(state_of "\${path##*/}")" in
      missing) not_found ;;
      error) server_error ;;
      *) echo '{"id":1}' ;;
    esac
    ;;
  *) echo "unexpected gh call: $*" >&2; exit 99 ;;
esac
`;

writeFileSync(join(STUB_DIR, "gh"), STUB_GH);
chmodSync(join(STUB_DIR, "gh"), 0o755);

afterAll(() => rmSync(STUB_DIR, { recursive: true, force: true }));

function resolve(args, env) {
  writeFileSync(CALLS, "");
  const result = spawnSync("bash", [SCRIPT, ...args], {
    encoding: "utf8",
    env: { PATH: `${STUB_DIR}:${process.env.PATH}`, STUB_CALLS: CALLS, ...env },
  });
  const calls = readFileSync(CALLS, "utf8").split("\n").filter(Boolean);
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, calls };
}

describe("resolve-repo.sh decision table", () => {
  test.each([
    ["spec", "taken", "use acme/pages"],
    ["spec", "missing", "use acme/pages"],
    ["missing", "spec", "create acme/pages"],
    ["taken", "spec", "use acme/specs"],
    ["taken", "missing", "create acme/specs"],
    ["empty", "taken", "use acme/pages"],
    ["taken", "empty", "use acme/specs"],
  ])("pages %s, specs %s gives %s", (pages, specs, line) => {
    const result = resolve(["--owner", "acme"], { STUB_PAGES: pages, STUB_SPECS: specs });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${line}\n`);
  });

  test("an empty pages repository is used, not treated as taken", () => {
    const result = resolve(["--owner", "acme"], { STUB_PAGES: "empty", STUB_SPECS: "missing" });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("use acme/pages\n");
    expect(result.calls).toEqual([
      "api repos/acme/pages",
      "api repos/acme/pages/contents/.agro/tasks --jq type",
      "api repos/acme/pages/commits?per_page=1",
    ]);
  });

  test("both taken exits 3 with both repos on stderr and no stdout", () => {
    const result = resolve(["--owner", "acme"], { STUB_PAGES: "taken", STUB_SPECS: "taken" });
    expect(result.status).toBe(3);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("acme/pages");
    expect(result.stderr).toContain("acme/specs");
  });

  test("ryaneggz pages holds .agro/tasks and gives use ryaneggz/pages", () => {
    const result = resolve(["--owner", "ryaneggz"], { STUB_PAGES: "spec" });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("use ryaneggz/pages\n");
    expect(result.calls).toEqual(["api repos/ryaneggz/pages", "api repos/ryaneggz/pages/contents/.agro/tasks --jq type"]);
  });

  test("default owner comes from gh api user", () => {
    const result = resolve([], { STUB_USER: "octo", STUB_PAGES: "missing" });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("create octo/pages\n");
    expect(result.stderr).toBe("");
    expect(result.calls.slice(0, 2)).toEqual(["api user --jq .login", "api repos/octo/pages"]);
  });

  test.each([
    ["fails", {}],
    ["returns an empty login", { STUB_USER: "" }],
  ])("default owner comes from gh repo view when gh api user %s", (_name, env) => {
    const result = resolve([], { STUB_REPO_OWNER: "acme", ...env });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("create acme/pages\n");
    expect(result.stderr).toBe("resolve-repo.sh: the owner acme comes from the current repository; --owner <login> overrides it\n");
    expect(result.calls.slice(0, 2)).toEqual(["api user --jq .login", "repo view --json owner --jq .owner.login"]);
  });
});

describe("resolve-repo.sh errors", () => {
  test.each([
    ["repository lookup fails with HTTP 500", { STUB_PAGES: "error" }],
    ["contents lookup fails with HTTP 500", { STUB_PAGES: "contents-error" }],
    ["contents is not a directory", { STUB_PAGES: "file" }],
    ["specs lookup fails after pages is taken", { STUB_PAGES: "taken", STUB_SPECS: "error" }],
    ["commits lookup fails with HTTP 500", { STUB_PAGES: "commits-error" }],
  ])("%s exits 1", (_name, env) => {
    const result = resolve(["--owner", "acme"], env);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).not.toBe("");
  });

  test.each([
    ["fail", {}],
    ["return an empty login", { STUB_USER: "", STUB_REPO_OWNER: "" }],
  ])("no owner exits 1 and names --owner when both lookups %s", (_name, env) => {
    const result = resolve([], env);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("--owner");
    expect(result.calls).toHaveLength(2);
  });

  test.each([[["--bogus"]], [["--owner"]], [["--owner", ""]]])("bad arguments %j exit 2 with usage", (args) => {
    const result = resolve(args, { STUB_PAGES: "spec" });
    expect(result.status).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toMatch(/^usage: resolve-repo\.sh/);
    expect(result.calls).toEqual([]);
  });

  test("never calls gh to create a repository", () => {
    const result = resolve(["--owner", "acme"], { STUB_PAGES: "taken", STUB_SPECS: "missing" });
    expect(result.calls.every((call) => call.startsWith("api repos/acme/") && !/create|POST/.test(call))).toBe(true);
  });
});

describe("resolve-repo.sh source", () => {
  test("has no comment lines other than the shebang", () => {
    const lines = readFileSync(SCRIPT, "utf8").split("\n");
    expect(lines[0]).toBe("#!/usr/bin/env bash");
    expect(lines.slice(1).filter((line) => /^\s*#/.test(line))).toEqual([]);
  });
});
