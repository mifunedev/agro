import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DOCKERENV_FILE,
  HostOnlyError,
  LocalExecutionTarget,
  resolveExecutionTarget,
  runningInsideSandbox,
  SANDBOX_MARKER_FILE,
  sandboxFallbackWarning,
  type LifecycleRunner,
  type RunResult,
} from "../lib/execution/index.js";
import { sandboxPrefix } from "../lib/execution/status.js";


interface RecordedCall {
  cmd: string;
  args: string[];
  stdio: string;
  cwd?: string;
}

function makeRunner(
  reply: (cmd: string, args: string[]) => RunResult | undefined = () => undefined,
): { calls: RecordedCall[]; run: LifecycleRunner } {
  const calls: RecordedCall[] = [];
  const run: LifecycleRunner = (cmd, args, opts) => {
    calls.push({ cmd, args: [...args], stdio: opts.stdio, ...(opts.cwd !== undefined ? { cwd: opts.cwd } : {}) });
    return reply(cmd, args) ?? { status: 0, stdout: "", stderr: "" };
  };
  return { calls, run };
}

function target(uid: number, run: LifecycleRunner): LocalExecutionTarget {
  return new LocalExecutionTarget({
    projectRoot: "/workspace",
    run,
    env: {},
    identity: () => (uid === 0 ? { name: "root", uid: 0 } : { name: "sandbox", uid }),
  });
}

describe("runningInsideSandbox", () => {
  const files = (...paths: string[]) => (p: string): boolean => paths.includes(p);
  const absent = files();

  it("names /etc/agro/sandbox as the sandbox marker", () => {
    expect(SANDBOX_MARKER_FILE).toBe("/etc/agro/sandbox");
  });

  it("is true when the marker exists without /.dockerenv or SANDBOX_NAME", () => {
    expect(runningInsideSandbox({}, files(SANDBOX_MARKER_FILE))).toBe(true);
  });

  it("is true when the marker, /.dockerenv, and SANDBOX_NAME are all present", () => {
    expect(
      runningInsideSandbox({ SANDBOX_NAME: "agro" }, files(SANDBOX_MARKER_FILE, DOCKERENV_FILE)),
    ).toBe(true);
  });

  it("falls back to /.dockerenv with SANDBOX_NAME when the marker is absent", () => {
    expect(runningInsideSandbox({ SANDBOX_NAME: "agro" }, files(DOCKERENV_FILE))).toBe(true);
  });

  it("is false when the marker is absent and SANDBOX_NAME is unset inside a container", () => {
    expect(runningInsideSandbox({}, files(DOCKERENV_FILE))).toBe(false);
  });

  it("is false when the marker is absent and SANDBOX_NAME is empty inside a container", () => {
    expect(runningInsideSandbox({ SANDBOX_NAME: "" }, files(DOCKERENV_FILE))).toBe(false);
  });

  it("is false on a host without the marker or /.dockerenv", () => {
    expect(runningInsideSandbox({ SANDBOX_NAME: "agro" }, absent)).toBe(false);
  });

  it("honours AGRO_EXECUTION_TARGET=local on a host", () => {
    expect(runningInsideSandbox({ AGRO_EXECUTION_TARGET: "local" }, absent)).toBe(true);
  });

  it("honours AGRO_EXECUTION_TARGET=docker-compose when the marker exists", () => {
    expect(
      runningInsideSandbox(
        { AGRO_EXECUTION_TARGET: "docker-compose", SANDBOX_NAME: "agro" },
        files(SANDBOX_MARKER_FILE, DOCKERENV_FILE),
      ),
    ).toBe(false);
  });

  it("honours AGRO_EXECUTION_TARGET=docker-compose on the fallback path", () => {
    expect(
      runningInsideSandbox(
        { AGRO_EXECUTION_TARGET: "docker-compose", SANDBOX_NAME: "agro" },
        files(DOCKERENV_FILE),
      ),
    ).toBe(false);
  });
});

describe("sandboxFallbackWarning", () => {
  const files = (...paths: string[]) => (p: string): boolean => paths.includes(p);

  it("returns one stderr line that names the marker and asks for an image upgrade on the fallback path", () => {
    const warning = sandboxFallbackWarning({ SANDBOX_NAME: "agro" }, files(DOCKERENV_FILE));
    expect(warning).toBeDefined();
    expect(warning).toContain("/etc/agro/sandbox");
    expect(warning).toMatch(/upgrade/i);
    expect(warning).toMatch(/^[^\n]+\n$/);
  });

  it("returns nothing when the marker exists", () => {
    expect(
      sandboxFallbackWarning({ SANDBOX_NAME: "agro" }, files(SANDBOX_MARKER_FILE, DOCKERENV_FILE)),
    ).toBeUndefined();
  });

  it("returns nothing under either override", () => {
    for (const target of ["local", "docker-compose"]) {
      expect(
        sandboxFallbackWarning(
          { AGRO_EXECUTION_TARGET: target, SANDBOX_NAME: "agro" },
          files(DOCKERENV_FILE),
        ),
      ).toBeUndefined();
    }
  });

  it("returns nothing outside the sandbox", () => {
    expect(sandboxFallbackWarning({}, files(DOCKERENV_FILE))).toBeUndefined();
    expect(sandboxFallbackWarning({ SANDBOX_NAME: "agro" }, files())).toBeUndefined();
  });

  it("is written by exactly one call in the CLI entry point", () => {
    const source = readFileSync(fileURLToPath(new URL("../cli.ts", import.meta.url)), "utf8");
    expect(source.match(/sandboxFallbackWarning\(/g)).toHaveLength(1);
  });
});

describe("resolveExecutionTarget", () => {
  it("returns the local target inside the sandbox", () => {
    const t = resolveExecutionTarget({
      projectRoot: "/workspace",
      container: "agro",
      env: { AGRO_EXECUTION_TARGET: "local" },
    });
    expect(t.kind).toBe("local");
  });

  it("returns the docker compose target on the host", () => {
    const t = resolveExecutionTarget({
      projectRoot: "/workspace",
      container: "agro",
      env: { AGRO_EXECUTION_TARGET: "docker-compose" },
    });
    expect(t.kind).toBe("docker-compose");
  });
});

describe("LocalExecutionTarget", () => {
  it("names the current user as the node user and reads no label", () => {
    const { calls, run } = makeRunner();
    const mifune = new LocalExecutionTarget({
      projectRoot: "/workspace",
      run,
      env: {},
      identity: () => ({ name: "mifune", uid: 1000 }),
    });
    expect(mifune.nodeUser()).toBe("mifune");
    expect(calls).toEqual([]);
  });

  const PASSWD_HEAD = "root:x:0:0:root:/root:/bin/bash\nnobody:x:65534:65534:nobody:/nonexistent:/usr/sbin/nologin\n";
  const asRoot = (passwd: string, run: LifecycleRunner): LocalExecutionTarget =>
    new LocalExecutionTarget({
      projectRoot: "/workspace",
      run,
      env: {},
      identity: () => ({ name: "root", uid: 0 }),
      passwd: () => passwd,
    });

  it.each([
    ["mifune at uid 1000", `${PASSWD_HEAD}mifune:x:1000:1000::/home/mifune:/bin/zsh\n`, "mifune"],
    ["sandbox at uid 1000", `${PASSWD_HEAD}sandbox:x:1000:1000::/home/sandbox:/bin/zsh\n`, "sandbox"],
    ["no uid 1000 or /home/<name> account", `${PASSWD_HEAD}other:x:1001:1001::/opt/other:/bin/sh\n`, "sandbox"],
  ])("under root with %s runs as gosu %s in its home", async (_kind, passwd, user) => {
    const { calls, run } = makeRunner();
    const t = asRoot(passwd, run);
    expect(t.nodeUser()).toBe(user);
    expect(sandboxPrefix(t)).toBe(`/home/${user}/.local`);
    await t.exec({ argv: ["herdr", "--version"], user: t.nodeUser(), stdio: "capture" });
    expect(calls.map((c) => [c.cmd, ...c.args])).toEqual([["gosu", user, "herdr", "--version"]]);
  });

  const asRootIn = (passwd: string, env: NodeJS.ProcessEnv, run: LifecycleRunner): LocalExecutionTarget =>
    new LocalExecutionTarget({
      projectRoot: "/workspace",
      run,
      env,
      identity: () => ({ name: "root", uid: 0 }),
      passwd: () => passwd,
    });
  const BIND_MIFUNE = `${PASSWD_HEAD}mifune:x:501:20::/home/mifune:/bin/zsh\n`;

  it.each([
    ["the project root home names a remapped uid", BIND_MIFUNE, { AGRO_PROJECT_ROOT: "/home/mifune/harness" }, "mifune"],
    ["a project below the home names a remapped uid", BIND_MIFUNE, { AGRO_PROJECT_ROOT: "/home/mifune/projects/x" }, "mifune"],
    ["the project root is unset", `${PASSWD_HEAD}mifune:x:1000:1000::/home/mifune:/bin/zsh\n`, {}, "mifune"],
    ["only the /home/<name> rule matches", BIND_MIFUNE, {}, "mifune"],
    ["no rule matches", `${PASSWD_HEAD}other:x:1001:1001::/opt/other:/bin/sh\n`, {}, "sandbox"],
    [
      "the project root home has no account",
      `${PASSWD_HEAD}sandbox:x:1000:1000::/home/sandbox:/bin/zsh\n`,
      { AGRO_PROJECT_ROOT: "/home/mifune/harness" },
      "sandbox",
    ],
    ["the project root home has no account and no uid 1000 exists", BIND_MIFUNE, { AGRO_PROJECT_ROOT: "/home/ghost/harness" }, "mifune"],
  ])("under root when %s runs as the resolved node user", async (_kind, passwd, env, user) => {
    const { calls, run } = makeRunner();
    const t = asRootIn(passwd, env, run);
    expect(t.nodeUser()).toBe(user);
    await t.exec({ argv: ["herdr", "--version"], user: t.nodeUser(), stdio: "capture" });
    expect(calls.map((c) => [c.cmd, ...c.args])).toEqual([["gosu", user, "herdr", "--version"]]);
  });

  it("under root falls back to sandbox when /etc/passwd cannot be read", () => {
    const t = new LocalExecutionTarget({
      projectRoot: "/workspace",
      run: makeRunner().run,
      env: {},
      identity: () => ({ name: "root", uid: 0 }),
      passwd: () => {
        throw new Error("EACCES");
      },
    });
    expect(t.nodeUser()).toBe("sandbox");
  });

  it("is always ready and can exec", async () => {
    const { run } = makeRunner();
    const t = target(1001, run);
    expect(await t.status()).toBe("ready");
    expect([...(await t.capabilities())]).toContain("exec");
  });

  it("runs the argv directly for the current user", async () => {
    const { calls, run } = makeRunner();
    const r = await target(1001, run).exec({
      argv: ["claude", "--version"],
      user: "sandbox",
      stdio: "capture",
    });
    expect(r.exitCode).toBe(0);
    expect(calls).toEqual([{ cmd: "claude", args: ["--version"], stdio: "capture" }]);
  });

  it("runs the argv directly when no user is requested", async () => {
    const { calls, run } = makeRunner();
    await target(1001, run).exec({ argv: ["bash", "-lc", "true"], stdio: "capture" });
    expect(calls[0].cmd).toBe("bash");
  });

  it("wraps a root request in sudo when the caller is not root", async () => {
    const { calls, run } = makeRunner();
    await target(1001, run).exec({
      argv: ["npm", "install", "-g", "x"],
      user: "root",
      stdio: "inherit",
    });
    expect(calls[0]).toEqual({
      cmd: "sudo",
      args: ["--", "npm", "install", "-g", "x"],
      stdio: "inherit",
    });
  });

  it("uses non-interactive sudo for captured root execs", async () => {
    const { calls, run } = makeRunner();
    await target(1001, run).exec({ argv: ["id"], user: "root", stdio: "capture" });
    expect(calls[0]).toEqual({ cmd: "sudo", args: ["-n", "--", "id"], stdio: "capture" });
  });

  it("does not wrap a root request when the caller is already root", async () => {
    const { calls, run } = makeRunner();
    await target(0, run).exec({ argv: ["id"], user: "root", stdio: "capture" });
    expect(calls[0].cmd).toBe("id");
  });

  it("drops privileges with gosu when root asks for another user", async () => {
    const { calls, run } = makeRunner();
    await target(0, run).exec({ argv: ["id"], user: "sandbox", stdio: "capture" });
    expect(calls[0]).toEqual({ cmd: "gosu", args: ["sandbox", "id"], stdio: "capture" });
  });

  it("reports a missing binary as exit 127 instead of a spawn failure", async () => {
    const { run } = makeRunner(() => ({ status: null, error: { code: "ENOENT" } }));
    const r = await target(1001, run).exec({ argv: ["nope"], stdio: "capture" });
    expect(r.exitCode).toBe(127);
  });

  it("refuses to destroy the sandbox from inside it", async () => {
    const { run } = makeRunner();
    await expect(target(1001, run).destroy()).rejects.toBeInstanceOf(HostOnlyError);
    await expect(target(1001, run).destroy()).rejects.toThrow(
      "`agro node destroy <name>` manages the sandbox container from the host",
    );
  });

  it("attaches by running the argv with inherited stdio", () => {
    const { calls, run } = makeRunner();
    expect(target(1001, run).attach({ argv: ["zsh"], user: "sandbox" })).toBe(0);
    expect(calls[0]).toEqual({ cmd: "zsh", args: [], stdio: "inherit" });
  });

  it("runs exec and attach from the default cwd, which a request cwd overrides", async () => {
    const { calls, run } = makeRunner();
    const t = new LocalExecutionTarget({ projectRoot: "/workspace", run, env: {}, cwd: "/home/dev" });
    await t.exec({ argv: ["id"], stdio: "capture" });
    await t.exec({ argv: ["id"], stdio: "capture", cwd: "/srv" });
    t.attach({ argv: ["zsh"] });
    t.attach({ argv: ["zsh"], cwd: "/srv" });
    expect(calls.map((c) => c.cwd)).toEqual(["/home/dev", "/srv", "/home/dev", "/srv"]);
  });

  it("passes no cwd when neither the target nor the request has one", async () => {
    const { calls, run } = makeRunner();
    const t = target(1001, run);
    await t.exec({ argv: ["id"], stdio: "capture" });
    t.attach({ argv: ["zsh"] });
    expect(calls.some((c) => "cwd" in c)).toBe(false);
  });
});
