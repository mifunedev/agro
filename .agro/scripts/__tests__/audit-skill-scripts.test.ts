import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../..");
const applySkill = readFileSync(join(root, ".agro/skills/audit-apply/SKILL.md"), "utf8");
const driftReference = readFileSync(join(root, ".agro/skills/audit/references/drift.md"), "utf8");
const delegateSkill = readFileSync(join(root, ".agro/skills/delegate/SKILL.md"), "utf8");
const validator = join(root, ".agro/skills/audit-apply/scripts/validate-args.sh");

const gitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Test",
  GIT_AUTHOR_EMAIL: "test@example.invalid",
  GIT_COMMITTER_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.invalid",
  GIT_TERMINAL_PROMPT: "0",
  TZ: "UTC",
};
const validate = (args: string[]) => spawnSync(validator, args, { encoding: "utf8" });

describe("audit-apply argument validator", () => {
  it.each([
    ["pr 7 --proof"],
    ["pr 7 --repo o/n --base main --proof --dry-run"],
    ["prs --apply proof"],
    ["prs --apply proof --apply labels --label bug --mine --stale-days 0"],
    ["prs --repo o/n --author a --base main --apply close --close-stale-days 30 --dry-run"],
    ["harness --external https://example.invalid/x --apply issue"],
    ["harness --external notes.md --apply issue --confirm"],
    ["harness --external notes.md --apply issue --dry-run"],
  ])("accepts %s", (line) => {
    const result = validate(line.split(" "));
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("accepts a value that contains spaces", () => {
    expect(validate(["prs", "--label", "needs review", "--apply", "labels"]).status).toBe(0);
  });

  it.each([
    [""],
    ["context"],
    ["pr"],
    ["pr --proof"],
    ["pr 0 --proof"],
    ["pr 7"],
    ["pr 7 8 --proof"],
    ["pr 7 --proof --deep"],
    ["pr 7 --proof --confirm"],
    ["pr 7 --proof --apply issue"],
    ["pr 7 --proof --repo owner"],
    ["pr 7 --proof --repo"],
    ["pr 7 --base --proof"],
    ["prs"],
    ["prs --dry-run"],
    ["prs --apply"],
    ["prs --apply issue"],
    ["prs --apply merge"],
    ["prs --apply close"],
    ["prs --apply proof --close-stale-days 30"],
    ["prs --apply close --close-stale-days -1"],
    ["prs --apply close --close-stale-days soon"],
    ["prs --apply proof --stale-days soon"],
    ["prs --apply proof --author a --mine"],
    ["prs --apply proof --label --mine"],
    ["prs --apply proof --confirm"],
    ["prs --apply proof --external notes.md"],
    ["harness"],
    ["harness --external notes.md"],
    ["harness --apply issue"],
    ["harness --external --apply issue"],
    ["harness --external notes.md --confirm"],
    ["harness --external notes.md --apply proof"],
    ["harness --external notes.md --apply issue --confirm --dry-run"],
    ["harness --external notes.md --apply issue --focus area"],
  ])("rejects '%s' with the usage", (line) => {
    const result = validate(line.split(" ").filter(Boolean));
    expect(result.status).toBe(64);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("/audit-apply prs");
  });

  it("rejects an empty value", () => {
    expect(validate(["pr", "7", "--proof", "--base", ""]).status).toBe(64);
  });

  it("prints the usage block of the skill", () => {
    const usage = /## Usage\n\n```text\n([\s\S]*?)```/.exec(applySkill)?.[1];
    expect(validate([]).stderr).toBe(usage);
  });
});

describe("drift last fetch time", () => {
  const snippet = /### Last fetch time[\s\S]*?```bash\n([\s\S]*?)```/.exec(driftReference)?.[1] ?? "";
  const unknown = (ref: string) => `${ref} last fetch unknown`;
  const fetched = (ref: string) => `${ref} last fetch 2020-01-02 03:04 +0000`;
  let scratch: string;
  let clone: string;

  const attempt = (cwd: string, ...args: string[]) => spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnv });
  const git = (cwd: string, ...args: string[]) => {
    const result = attempt(cwd, ...args);
    if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
    return result.stdout.trim();
  };
  const commit = (repo: string) => git(join(scratch, repo), "commit", "--allow-empty", "-qm", repo);
  const fetchHead = () => join(clone, ".git/FETCH_HEAD");
  const ageFetchHead = () => utimesSync(fetchHead(), new Date("2020-01-02T03:04:05Z"), new Date("2020-01-02T03:04:05Z"));
  const report = () => {
    const result = spawnSync("bash", ["-c", snippet], { cwd: clone, encoding: "utf8", env: gitEnv });
    expect(result.stderr).toBe("");
    return result.stdout.trim().split("\n");
  };

  beforeEach(() => {
    scratch = mkdtempSync(join(tmpdir(), "audit-drift-"));
    clone = join(scratch, "clone");
    for (const repo of ["origin.git", "upstream.git", "clone"]) {
      git(scratch, "init", "-q", "-b", "development", repo);
      commit(repo);
    }
    for (const remote of ["origin", "upstream"]) git(clone, "remote", "add", remote, join(scratch, `${remote}.git`));
  });
  afterEach(() => rmSync(scratch, { recursive: true, force: true }));

  it("gives each ref a time after one fetch of both remotes", () => {
    git(clone, "fetch", "-q", "--multiple", "upstream", "origin");
    ageFetchHead();
    expect(report()).toEqual([fetched("origin/development"), fetched("upstream/development"), fetched("origin/development")]);
  });

  it("gives a stale upstream no time after a later fetch of origin", () => {
    git(clone, "fetch", "-q", "upstream");
    git(clone, "fetch", "-q", "origin");
    ageFetchHead();
    expect(report().slice(0, 2)).toEqual([fetched("origin/development"), unknown("upstream/development")]);
  });

  it("gives no time after a failed fetch", () => {
    git(clone, "fetch", "-q", "--multiple", "upstream", "origin");
    renameSync(join(scratch, "origin.git"), join(scratch, "offline"));
    expect(attempt(clone, "fetch", "-q", "origin").status).not.toBe(0);
    expect(statSync(fetchHead()).size).toBe(0);
    expect(report().slice(0, 2)).toEqual([unknown("origin/development"), unknown("upstream/development")]);
  });

  it("gives a time only to the remote that answered", () => {
    git(clone, "fetch", "-q", "--multiple", "upstream", "origin");
    renameSync(join(scratch, "upstream.git"), join(scratch, "offline"));
    expect(attempt(clone, "fetch", "-q", "--multiple", "upstream", "origin").status).not.toBe(0);
    ageFetchHead();
    expect(report().slice(0, 2)).toEqual([fetched("origin/development"), unknown("upstream/development")]);
  });

  it("gives no time without FETCH_HEAD", () => {
    git(clone, "fetch", "-q", "--multiple", "upstream", "origin");
    rmSync(fetchHead());
    expect(report().slice(0, 2)).toEqual([unknown("origin/development"), unknown("upstream/development")]);
  });

  it("gives no time when the cached ref has a different SHA", () => {
    git(clone, "fetch", "-q", "--multiple", "upstream", "origin");
    git(clone, "update-ref", "refs/remotes/origin/development", "HEAD");
    ageFetchHead();
    expect(report().slice(0, 2)).toEqual([unknown("origin/development"), fetched("upstream/development")]);
  });

  it("matches the current branch as a fixed string", () => {
    git(join(scratch, "origin.git"), "branch", "task/1xb");
    git(clone, "checkout", "-q", "-b", "task/1.b");
    git(clone, "fetch", "-q", "origin");
    git(clone, "update-ref", "refs/remotes/origin/task/1.b", "refs/remotes/origin/task/1xb");
    expect(report()[2]).toBe(unknown("origin/task/1.b"));
    git(join(scratch, "origin.git"), "branch", "task/1.b");
    git(clone, "fetch", "-q", "origin");
    ageFetchHead();
    expect(report()[2]).toBe(fetched("origin/task/1.b"));
  });

  it("keeps the origin/development time on an unpushed branch and on a detached HEAD", () => {
    git(clone, "checkout", "-q", "-b", "task/1-unpushed");
    git(clone, "fetch", "-q", "--multiple", "upstream", "origin");
    ageFetchHead();
    const both = [fetched("origin/development"), fetched("upstream/development")];
    expect(report()).toEqual([...both, unknown("origin/task/1-unpushed")]);
    git(clone, "checkout", "-q", "--detach");
    expect(report()).toEqual([...both, unknown("origin/")]);
  });

  it("gives an upstream that does not exist no time", () => {
    git(clone, "remote", "remove", "upstream");
    git(clone, "fetch", "-q", "origin");
    ageFetchHead();
    expect(report().slice(0, 2)).toEqual([fetched("origin/development"), unknown("upstream/development")]);
  });

  it("accepts a trailing slash in the remote URL", () => {
    git(clone, "remote", "set-url", "origin", `${join(scratch, "origin.git")}/`);
    git(clone, "fetch", "-q", "origin");
    ageFetchHead();
    expect(report()[0]).toBe(fetched("origin/development"));
  });

  it.each([
    ["ssh://user:synthetic@example.invalid", ""],
    ["ssh://git@example.invalid", "/"],
    ["git@example.invalid:", ""],
  ])("matches a %s URL without its user part and prints no URL", (prefix, suffix) => {
    git(clone, "config", "core.sshCommand", `sh -c 'eval "$2"' _`);
    git(clone, "config", "ssh.variant", "simple");
    git(clone, "remote", "set-url", "origin", `${prefix}${join(scratch, "origin.git")}${suffix}`);
    git(clone, "fetch", "-q", "origin");
    expect(readFileSync(fetchHead(), "utf8")).not.toMatch(/synthetic|git@/);
    ageFetchHead();
    const lines = report();
    expect(lines[0]).toBe(fetched("origin/development"));
    expect(lines.join("\n")).not.toContain("example.invalid");
  });
});

describe("delegate task checkout lookup", () => {
  const snippet = /## Find the task checkout[\s\S]*?```bash\n([\s\S]*?)```/.exec(delegateSkill)?.[1] ?? "";
  let scratch: string;
  let repo: string;

  const git = (cwd: string, ...args: string[]) => {
    const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnv });
    if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  };
  const plan = (checkout: string, slug: string, branchName: string) => {
    const directory = join(checkout, ".agro/tasks", slug);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, "prd.json"), JSON.stringify({ branchName }));
    git(checkout, "add", ".");
    git(checkout, "commit", "-qm", "plan");
  };
  const worktree = (branch: string, name: string) => {
    const path = join(scratch, name);
    git(repo, "worktree", "add", "-q", "-b", branch, path);
    return path;
  };
  const lookup = (slug: string) => {
    const result = spawnSync("bash", ["-c", snippet.replace("<slug>", slug)], { cwd: repo, encoding: "utf8", env: gitEnv });
    expect(result.stderr).toBe("");
    return result.stdout.split("\n").filter(Boolean);
  };

  beforeEach(() => {
    scratch = realpathSync(mkdtempSync(join(tmpdir(), "delegate-lookup-")));
    repo = join(scratch, "repo");
    git(scratch, "init", "-q", "-b", "development", repo);
    git(repo, "commit", "--allow-empty", "-qm", "base");
  });
  afterEach(() => rmSync(scratch, { recursive: true, force: true }));

  it("finds a task by content when the branch does not name the slug", () => {
    const path = worktree("skill/no-number", "with space");
    plan(path, "foo", "skill/no-number");
    expect(lookup("foo")).toEqual([`task: skill/no-number ${path}`]);
  });

  it("finds a branch by the slug suffix and lists each match", () => {
    const first = worktree("feat/5-foo", "first");
    const second = worktree("fix/6-foo", "second");
    worktree("fix/7-other-foo", "third");
    expect(lookup("foo")).toEqual([`branch: feat/5-foo ${first}`, `branch: fix/6-foo ${second}`]);
  });

  it("ignores an old committed copy of a task", () => {
    const path = worktree("task/8-other", "other");
    plan(path, "foo", "feat/1-foo");
    expect(lookup("foo")).toEqual([]);
  });

  it("accepts only the branch that the current checkout names", () => {
    plan(repo, "foo", "task/20-foo");
    const leftover = worktree("feat/10-foo", "leftover");
    plan(leftover, "foo", "feat/10-foo");
    expect(lookup("foo")).toEqual([]);
    const path = worktree("task/20-foo", "current");
    expect(lookup("foo")).toEqual([`task: task/20-foo ${path}`]);
  });

  it("marks a worktree whose directory is gone", () => {
    const planned = worktree("feat/3-short", "planned");
    plan(planned, "foo", "feat/3-short");
    const named = worktree("task/4-bar", "named");
    renameSync(planned, join(scratch, "moved-planned"));
    renameSync(named, join(scratch, "moved-named"));
    expect(lookup("foo")).toEqual([`task missing-path: feat/3-short ${planned}`]);
    expect(lookup("bar")).toEqual([`branch missing-path: task/4-bar ${named}`]);
  });
});
