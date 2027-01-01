import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { AGRO_COMMANDS, NODE_VERBS } from "../../cli/src/command-table.js";
import { localLinks, referenceSections, sectionHeadings, skillDescription } from "./helpers/skill-doc.js";

const root = resolve(import.meta.dirname, "../../..");
const skill = join(root, ".agro/skills/agro");
const entrypoint = readFileSync(join(skill, "SKILL.md"), "utf8");
const node = readFileSync(join(skill, "references/node.md"), "utf8");
const routedVerbs = ["gateway", "harness", "tool", "workspace"] as const;
const verbReferences = Object.fromEntries(
  routedVerbs.map((verb) => [`references/${verb}.md`, readFileSync(join(skill, `references/${verb}.md`), "utf8")]),
);
const { frontmatter, name, description, flat: flatDescription } = skillDescription(entrypoint);
const remedyRows = [
  "| `no console token` | Ask the operator to run `agro auth login`, then run the command again. |",
  "| A node without status `running` | Without an operator request to resume the node, do not resume the node. Report the status to the operator, and offer the host. |",
  "| The brain HEAD and the node HEAD differ | Stop. Report both HEAD values to the operator. |",
  "| The `docker` provider refuses a write | Stop. Do not add the label `agro.hand=1` or change the brain container. Report the refusal to the operator. |",
];

describe("agro skill", () => {
  it("exposes one small canonical entrypoint with Pi-compatible metadata", () => {
    expect(name).toBe("agro");
    expect(description).toBeTruthy();
    expect(description.length).toBeLessThanOrEqual(1024);
    expect(description).toContain("TRIGGER when:");
    expect(description).toContain("offload work to a node");
    for (const verb of NODE_VERBS) expect(flatDescription, verb).toMatch(new RegExp(`(?<![\\w-])${verb}(?![\\w-])`));
    for (const route of ["/validate-agro", "/herdr", "/worktrees"]) expect(flatDescription).toContain(route);
    expect(flatDescription).toMatch(/AGRO validation[^.]*\/validate-agro/);
    expect(flatDescription).toMatch(/interactive process[^.]*\/herdr/);
    expect(flatDescription).toMatch(/checkout isolation[^.]*\/worktrees/);
    for (const verb of routedVerbs) expect(flatDescription, verb).toContain(`agro ${verb}`);
    const doNot = flatDescription.slice(flatDescription.indexOf("Do NOT"));
    expect(doNot).toMatch(/Do NOT trigger for agro auth or agro config/);
    expect(doNot).not.toMatch(/agro tool|agro harness/);
    for (const moved of ["hosting matrix", "cgroup probe", "restart test", "Hermes home", "Docker egress", "validation adapter"]) {
      expect(flatDescription).not.toContain(moved);
    }
    expect(entrypoint).toMatch(/^# AGRO nodes$/m);
    expect(entrypoint).not.toMatch(/^# Sandbox$/m);
    expect(description).not.toMatch(/agro run|local\/docker|local\/msb/);
    expect(entrypoint.trimEnd().split("\n").length).toBeLessThanOrEqual(140);
    expect(frontmatter).not.toMatch(/argument-hint:|context: fork/);
    for (const retired of ["sandbox", "remote-sandbox"]) {
      expect(existsSync(join(root, ".agro/skills", retired))).toBe(false);
    }
  });

  it("links every route and bundled reference directly without broken local links", () => {
    expect(entrypoint).toContain("`hands`");
    expect(localLinks(entrypoint)).toContain("references/node.md");
    expect(sectionHeadings(node)).toEqual(referenceSections);
    const table = entrypoint.slice(entrypoint.indexOf("| Route |"), entrypoint.indexOf("Choose the route from"));
    expect([...table.matchAll(/^\| `([^`]+)` \|/gm)].map((match) => match[1])).toEqual(["host", "hands"]);
    const host = table.split("\n").find((line) => line.startsWith("| `host` |"));
    expect(host).toContain("`projects/<owner>/<repo>`");
    expect(host).toContain("worktree");
    expect(localLinks(host!)).toContain("../worktrees/SKILL.md");
    const references = readdirSync(join(skill, "references")).filter((name) => name.endsWith(".md"));
    expect(references.sort()).toEqual(["gateway.md", "harness.md", "node.md", "tool.md", "workspace.md"]);
    expect(localLinks(entrypoint)).toContain("../validate-agro/SKILL.md");
    for (const name of references) expect(localLinks(entrypoint)).toContain(`references/${name}`);
    for (const [file, text] of Object.entries({ "SKILL.md": entrypoint, "references/node.md": node, ...verbReferences })) {
      for (const target of localLinks(text)) {
        expect(existsSync(resolve(dirname(join(skill, file)), target)), `${file}: ${target}`).toBe(true);
      }
      if (file !== "SKILL.md" && text.trimEnd().split("\n").length > 100) {
        expect(text, file).toContain("## Contents");
      }
      expect(text).not.toContain(".agro/tasks/");
    }
  });

  it("retains capability, isolation, authority, and credential guards", () => {
    expect(entrypoint).toContain("The host is the machine that runs `agro`");
    expect(entrypoint).toContain("The host is the default place for work in `projects/<owner>/<repo>`");
    expect(entrypoint).toContain("A running hand holds the project, or work needs isolation or its own resources. Use the hand for the dev server, the build, and the test.");
    expect(entrypoint).toContain("Never build nested isolation inside the brain");
    expect(entrypoint).toContain("explicit operator authority before billable create or fork");
    expect(entrypoint).toContain("Never silently switch to weaker isolation");
    expect(entrypoint).toContain("Installed help remains the authority");
    expect(entrypoint).toContain("/herdr");
    expect(entrypoint).toContain("/worktrees");
    expect(node).toContain("Never read, print, or copy the brain token");
    expect(node).toContain("HTTP 403, stop. Do not retry");
    expect(node).toContain("BRAIN_TOKEN_FORBIDDEN");
    expect(node).toContain("BRAIN_TOKEN_TARGET_FORBIDDEN");
    expect(node).toContain("including credentials");
    expect(node).toContain("SSH transport, not a container or runtime boundary");
    expect(node).toContain("agro node exec <node> --project <owner>/<repo> -- <command>");
    expect(node).toContain("The node itself is the isolation boundary");
    expect(node).toContain("lacks a tool that the command needs, stop");
    for (const guard of ["ssh exe.dev tag <vm> agro-hand", "`hands.provider`", "without the tag `agro-hand`", "to the brain itself",
      "If a guard refuses, stop", "creating n4", "`--spec` applies only to console nodes", "login shell"]) {
      expect(node).toContain(guard);
    }
    for (const text of [entrypoint, node]) {
      expect(text).not.toMatch(/agro run\b|local\/docker|local\/msb|microsandbox|--isolation microvm/);
    }
  });

  it("states one ordered default that uses a node only for isolation or resources", () => {
    const select = entrypoint.slice(entrypoint.indexOf("## Select where work runs"), entrypoint.indexOf("## Reach a node"));
    const steps = [...select.matchAll(/^(\d+)\. /gm)].map((match) => Number(match[1]));
    expect(steps).toEqual([1, 2, 3, 4]);
    for (const term of ["explicit location", "isolation or its own resources", "`running`", "`agro node list`", "ask the operator",
      "`hand-<node>`", "agro node exec <node> --project <owner>/<repo> -- <command>", "Otherwise, use the host", "`/worktrees`"]) {
      expect(select).toContain(term);
    }
    expect(select).toContain("The default never resumes or creates a node");
    const choose = node.slice(node.indexOf("## Choose when"), node.indexOf("## Prerequisites"));
    expect(localLinks(choose)).toContain("../SKILL.md");
    expect(choose).toContain("../SKILL.md#select-where-work-runs");
  });

  it("selects a node from the cross-provider list by desc and passes its PROVIDER", () => {
    const select = entrypoint.slice(entrypoint.indexOf("## Select where work runs"), entrypoint.indexOf("## Reach a node"));
    expect(entrypoint).toContain("agro node list");
    expect(entrypoint).toContain("PROVIDER");
    expect(select).toContain("`agro node list`");
    expect.soft(select).toContain("the columns `NAME`, `PROVIDER`, `PROFILE`, `SIZE`, and `STATUS`");
    expect.soft(select).toContain("The key `desc` in `agro node list --json` holds the purpose of each node.");
    expect.soft(select).toContain("Choose the node whose `desc` matches the work.");
    expect.soft(select).toContain("If two or more running nodes hold the project and `desc` does not select one of them, ask the operator");
    expect.soft(entrypoint + node).not.toContain("DESC");
    expect(select).toMatch(/`--provider <provider>`[^.]*`PROVIDER` column/);
    expect(select).toContain('agro node describe <node> "<text>"');
    expect(select).toContain('--desc "<text>"');
  });

  it("states the console token order, the lifecycle authority, and one remedy table", () => {
    const prerequisites = node.slice(node.indexOf("## Prerequisites"), node.indexOf("## Execute"));
    expect(prerequisites).toContain("A console brain reads the brain token, then the `agro auth login` credentials.");
    expect(prerequisites).toContain("`no console token`");
    expect(prerequisites).toContain("ask the operator to run `agro auth login`");
    expect(prerequisites).not.toMatch(/^\s*Then run `agro auth login`/m);
    expect(node).toContain("agro node lifecycle <node>");
    expect(node).toContain("The `lifecycle` verb needs operator authority.");
    expect(node).toContain("agro node lifecycle <node> --idle-timeout <minutes|off|default> --operator");
    expect(node).toContain("agro node cold-pause <node> --operator");
    expect(node).toContain("The `cold-pause` verb needs operator authority.");
    expect(node).toContain("`--idle-timeout must be a whole number of minutes, off, or default`");
    const remedies = node.slice(node.indexOf("## Failure remedies"));
    const rows = remedies.split("\n").filter((line) => line.startsWith("|"));
    expect(rows[0]).toBe("| Failure | Remedy |");
    expect(rows[1]).toMatch(/^\|-+\|-+\|$/);
    expect(rows.slice(2, 6)).toEqual(remedyRows);
    const later = rows.slice(6).join("\n");
    for (const guard of ["HTTP 403, stop. Do not retry", "BRAIN_TOKEN_FORBIDDEN", "BRAIN_TOKEN_TARGET_FORBIDDEN", "without the tag `agro-hand`",
      "to the brain itself", "If a guard refuses, stop", "lacks a tool that the command needs, stop"]) {
      expect(later, guard).toContain(guard);
    }
    expect(remedies.split("\n").filter((line) => line.trim() && !line.startsWith("|") && !line.startsWith("#"))).toEqual([]);
  });

  it("documents clone retrieval prerequisites before fetch", () => {
    const clone = node.slice(node.indexOf("For a GitHub source"));
    expect(clone.indexOf("matching brain checkout")).toBeLessThan(clone.indexOf("Then fetch"));
    expect(clone).toContain("remote get-url hand-<index>");
    expect(clone).toContain("<user>@<alias>:projects/<owner>/<repo>");
    expect(clone).toContain("approved `/worktrees` project-clone workflow");
  });

  it("uses the source-backed brain harness root for setup and the node checkout for SSH retrieval", () => {
    const source = readFileSync(join(root, ".agro/cli/src/commands/hands.ts"), "utf8");
    const provider = readFileSync(join(root, ".agro/cli/src/lib/hands/provider.ts"), "utf8");
    const rootBody = /function selectedHarnessRoot\([^]*?\n\}/.exec(provider)?.[0];
    expect(rootBody).toContain("readHostConfig(env, home).harnessRoot ?? defaultHarnessRoot(env, home)");
    const brainBody = /function brainProjectPath\([^]*?\n\}/.exec(source)?.[0];
    expect(brainBody).toContain("join(root, ");
    expect(source).toMatch(/const root = brainHarnessRoot\([^]*?brainProjectPath\(root, slug\)/);
    const segments = [...brainBody!.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
    expect(segments).toEqual(["projects"]);
    expect(brainBody).toContain('"projects", slug.owner, slug.repo');
    const brainPath = `<harness-root>/${segments.join("/")}/<owner>/<repo>`;
    const handPath = /function handProjectPath\([^]*?return `([^`]+)`;/.exec(source)?.[1]
      .replace("${slug.owner}", "<owner>").replace("${slug.repo}", "<repo>");
    expect(handPath).toBeDefined();
    expect(source).toContain(`${brainPath} on the brain`);
    expect(source).toMatch(/harnessRoot\\?` in ~\/\.agro\/config\.json/);
    const setupPaths = [...node.matchAll(/^\s*(?:GIT_SSH_COMMAND="[^"]*" )?git -C (\S+)/gm)].map((match) => match[1]);
    expect(setupPaths).toEqual(Array(5).fill(brainPath));
    const existing = node.slice(node.indexOf("### Put a project on an existing node"), node.indexOf("### Clone on the node"));
    expect(existing).toContain("agro node exec <node> -- git init -q projects/<owner>/<repo>");
    expect(existing).toContain("receive.denyCurrentBranch updateInstead");
    expect(existing).toContain(`hand-<vm> <vm>.exe.xyz:${handPath}`);
    expect(existing).toContain('GIT_SSH_COMMAND="ssh -o StrictHostKeyChecking=accept-new -o HostKeyAlias=<vm>"');
    expect(existing).toContain(`push hand-<vm> HEAD`);
    expect(existing.indexOf("If an existing remote differs, stop")).toBeLessThan(existing.indexOf("remote add"));
    expect(node).toContain("`agro node exec` is SSH transport");
    expect(node).toContain("Application commands run directly in `projects/<owner>/<repo>` on the node");
    expect(node).toContain(`brain checkout is \`${brainPath}\``);
    expect(node).toContain(`node checkout is \`~/${handPath}\``);
    expect(node).toContain(`<user>@<alias>:${handPath}`);
    expect(node).toContain(`<vm>.exe.xyz:${handPath}`);
    expect(node).toContain("agro node --help");
    expect(brainPath).not.toBe(handPath);
    expect(brainPath).not.toBe(`~/${handPath}`);
    expect(entrypoint).toContain(brainPath);
    const worktrees = readFileSync(join(root, ".agro/skills/worktrees/SKILL.md"), "utf8");
    for (const text of [entrypoint, node, worktrees]) expect(text).not.toContain("workspaces/harness");
  });

  it("names the node and brain destroy commands", () => {
    expect(entrypoint).toContain("agro node destroy <name> --provider <provider> --yes");
    expect(entrypoint).toContain("Destroy a hand with `agro node destroy <name> --provider <provider> --yes`.");
    expect.soft(entrypoint).toContain("An agent never passes `--yes` for a brain: `--yes` skips the typed brain name, and the destroy deletes the brain home volume.");
    expect.soft(entrypoint).toContain("Only the host creates, recreates, or destroys a brain. To destroy a brain, the operator runs `agro node destroy <brain> --provider docker` on the host and types the brain name.");
    expect.soft(entrypoint).not.toContain("Until E7 merges");
  });

  it("describes the docker and console profiles as current and a base as operator-requested", () => {
    const profiles = entrypoint.slice(entrypoint.indexOf("## Profiles and roles"), entrypoint.indexOf("## Select where work runs"));
    expect.soft(profiles).toContain("`base`, `hand`, and `brain` are the docker and console profiles, and `hand` is the default.");
    expect.soft(profiles).toContain("A docker `base` has no sshd and no `agro` CLI. A console `base` is a hand without the `agro` CLI; it keeps sshd and Docker.");
    expect.soft(profiles).not.toContain("On both providers, a `base` has no sshd");
    expect.soft(profiles).not.toContain("The console decides what");
    expect.soft(profiles).not.toMatch(/profile `agro`|`sandbox`/);
    expect.soft(profiles).toContain("Use a profile, a column, or a size only when installed help shows it.");
    expect.soft(profiles).toContain("Create a base only on operator request.");
    expect.soft(entrypoint).not.toContain("Proposed");
    expect.soft(entrypoint).not.toMatch(/agro app|agro domain/);
    expect.soft(node).not.toContain("Proposed");
    expect.soft(entrypoint).toContain("`fetch`, `update`, `create --project`, and `create --clone` refuse a docker base. A console base takes SSH like a hand, and `update` refuses it.");
    expect.soft(node).toContain("On a docker base, the CLI uses `docker exec` from the host or a brain");
    expect.soft(node).toContain("A console base is a hand without the `agro` CLI; it keeps sshd.");
    expect.soft(node).not.toContain("A base is a docker node");
  });

  it("keeps a base out of the default order and gives it its own build procedure", () => {
    const select = entrypoint.slice(entrypoint.indexOf("## Select where work runs"), entrypoint.indexOf("## Reach a node"));
    expect.soft(select).toContain("Any other status does not count. A node with `PROFILE` `base` does not count.");
    expect.soft(select).toContain("If that location is a docker base, follow [Run a build on a base](references/node.md#run-a-build-on-a-base) instead of steps 2 to 4.");
    const execute = node.slice(node.indexOf("\n## Execute"), node.indexOf("\n## Verify"));
    expect.soft(execute).toContain("For a docker base, follow only [Run a build on a base](#run-a-build-on-a-base).");
    const start = execute.indexOf("\n### Run a build on a base\n");
    expect(start).toBeGreaterThan(0);
    const procedure = execute.slice(start);
    const commands = [
      "agro node create --provider docker --profile base --name <base>",
      "agro node exec <base> --provider docker -- git clone --branch <branch> https://github.com/<owner>/<repo>.git projects/<owner>/<repo>",
      "agro node exec <base> --provider docker --project <owner>/<repo> -- git rev-parse HEAD",
      "agro node exec <base> --provider docker --project <owner>/<repo> -- <command>",
    ];
    const positions = commands.map((command) => procedure.indexOf(command));
    expect.soft(positions).not.toContain(-1);
    expect.soft(positions).toEqual([...positions].sort((a, b) => a - b));
    expect.soft(procedure).toContain("Use this procedure only when the operator requests a docker base.");
    expect.soft(procedure).toContain("The push to GitHub needs operator authority.");
    expect.soft(procedure).toContain("A base has no GitHub credential, so the HTTPS clone works only for a public repository.");
    expect.soft(procedure).toContain("For a private repository, stop and ask the operator. Do not copy a credential to the base.");
    expect.soft(procedure).toContain("(#cleanup)");
    expect.soft(procedure).not.toMatch(/agro node fetch <base>/);
  });

  describe("an existing base", () => {
    const procedure = node.slice(node.indexOf("\n### Run a build on a base"), node.indexOf("\n## Verify"));
    const steps = procedure.split(/^(?=\d+\. )/m).slice(1);
    const step = (text: string) => steps.findIndex((body) => body.includes(text));
    const FOLDER_CHECK = "agro node exec <base> --provider docker -- sh -c 'test -d projects/<owner>/<repo> || exit 44'";

    it("starts with the node list and uses a running base without a create", () => {
      expect.soft(steps[0]).toMatch(/^1\. Run `agro node list`/);
      expect.soft(steps[0]).toContain("If `<base>` shows `PROVIDER` `docker`, `PROFILE` `base`, and `STATUS` `running`, use the base. Skip step 3.");
      expect.soft(steps[2]).toContain("agro node create --provider docker --profile base --name <base>");
      expect.soft(steps[2]).toMatch(/^3\. If step 1 found no node with the name `<base>`, create the base/);
    });

    it("stops for a name that another profile or a stopped base holds", () => {
      expect.soft(steps[0]).toContain("If the list shows the name `<base>` with any other value in one of these columns, stop and ask the operator.");
      expect.soft(steps[0]).toContain("Do not create, resume, recreate, or destroy that node.");
    });

    it("stops when the exec refuses a base that a brain in the other mode created", () => {
      expect.soft(steps[0]).toContain("`agro node exec` refuses a base that a brain in the other mode created. The list does not show the mode.");
      expect.soft(steps[0]).toContain("If step 4 prints `hand <base> was created by a brain in <mode> mode`, stop and ask the operator.");
      expect.soft(steps[0]).toContain("Do not create a second base. Do not destroy the first base.");
      const provider = readFileSync(join(root, ".agro/cli/src/lib/hands/docker-provider.ts"), "utf8");
      expect(provider).toContain("hand ${handName} was created by a brain in ${mode} mode");
    });

    it("keeps an existing project folder and tells a failed check from a missing folder", () => {
      expect.soft(step(FOLDER_CHECK)).toBe(3);
      expect.soft(steps[3]).toContain("Exit status 0: the folder exists. Do not clone, reset, or delete the folder. Skip step 5.");
      expect.soft(steps[3]).toContain("Exit status 44: the folder does not exist. This status is an answer, not a failed `agro node exec`. Continue with step 5.");
      expect.soft(steps[3]).toContain("Any other exit status: the check failed. Stop and report the error.");
      expect.soft(step("-- git clone --branch <branch>")).toBe(4);
    });

    it("stops on another commit or an uncommitted change before the build", () => {
      const [head, status, build] = ["-- git rev-parse HEAD", "-- git status --porcelain", "--project <owner>/<repo> -- <command>"].map(step);
      expect.soft([head, status, build]).toEqual([5, 6, 7]);
      expect.soft(steps[5]).toContain("If the command fails or the values differ, stop and report.");
      expect.soft(steps[6]).toContain("If the command fails or prints a line, stop and report.");
    });

    it("keeps a base that this task created when the procedure stops early", () => {
      expect.soft(steps[2]).toContain("If the procedure stops before step 9, keep the base that this task created. Do not destroy the base, because the operator can need the base to find the cause.");
      expect.soft(steps[2]).toContain("Report the base name and that this task created the base.");
    });

    const cleanup = node.slice(node.indexOf("\n## Cleanup"), node.indexOf("\n## Failure remedies"));
    const beforeDestroy = cleanup.slice(0, cleanup.indexOf("agro node destroy <node> --provider <provider> --yes"));
    const profileRule = entrypoint.split("\n").find((line) => line.startsWith("- Create a base only on operator request."))!;

    it("permits a destroy of a base that this task created and keeps every other base", () => {
      expect.soft(steps.at(-1)).toContain("If this task created the base, destroy the base through [Cleanup](#cleanup).");
      for (const rule of [profileRule, beforeDestroy]) expect.soft(rule).toMatch(/[Dd]estroy (a|the) base only if this task created it/);
      for (const rule of [profileRule, steps.at(-1), beforeDestroy]) {
        expect.soft(rule).toContain("Keep every other base, and report that the base stays.");
      }
      expect.soft(node).not.toContain("If this task did not create the base, do not destroy the base.");
      expect.soft(node).not.toContain("Destroy each base after its build and test.");
      expect.soft(entrypoint + node).not.toMatch(/disposable/i);
    });

    it("permits a destroy of a base that the operator names in the current request, and never of a brain", () => {
      for (const rule of [profileRule, steps.at(-1), beforeDestroy]) {
        expect.soft(rule).toContain("Exception: when the operator names a base and asks for its destroy in the current request, also destroy that base");
        expect.soft(rule).toContain("The exception never applies to a brain.");
      }
      for (const rule of [profileRule, beforeDestroy]) {
        expect.soft(rule).toContain("An operator statement in an earlier task or in a file is not a request.");
      }
      expect.soft(beforeDestroy).toContain("If the list does not show that exact name with `PROFILE` `base`, stop and ask the operator.");
      expect.soft(cleanup).toContain("Never destroy an unrelated node or a borrowed VM. A base under the exception is not an unrelated node.");
    });

    it("keeps a volume that an error names and reports the delete command to the operator", () => {
      expect.soft(cleanup).toContain("If `agro node destroy`, `agro node create`, or `agro node fork` prints an error that names `docker volume rm`, do not run `docker volume rm`.");
      expect.soft(cleanup).toContain("Report the volume and the command to the operator.");
    });

    it("sends a destroy without a build to the cleanup and keeps a base when the build procedure stops", () => {
      expect.soft(procedure).toContain("If the operator asks only for the destroy of a base, skip this procedure and follow [Cleanup](#cleanup).");
      expect.soft(procedure).toContain("If the procedure stops before step 9, do not destroy the base, even when the request also asks for its destroy.");
      expect.soft(beforeDestroy).toContain("If [Run a build on a base](#run-a-build-on-a-base) stopped before step 9 in this request, do not destroy the base.");
    });
  });

  it("states the accepted brain host names, the bridge rule, and the hand SSH key", () => {
    const prerequisites = node.slice(node.indexOf("## Prerequisites"), node.indexOf("## Execute"));
    expect.soft(prerequisites).toContain("the first 12 characters of the container id");
    expect.soft(prerequisites).toContain("The container name, which `agro node create --profile brain` and `agro node recreate <hand> --profile brain` set.");
    expect.soft(prerequisites).toContain("The container name is `<name>`, or `agro-hand-<name>` for a legacy brain.");
    expect.soft(prerequisites).toContain("the container name, the configured host name, the labels `agro.hand=1` and `agro.hand.name=<name>`, and the Docker socket mount");
    expect.soft(prerequisites).toContain("`agro` 0.57.0 or older rejects the host name `<name>`. Run the `agro update` command");
    expect.soft(node).toContain("`<user>@<name>.agro-hands`, `<user>@agro-hand-<name>` for a legacy container, or `<user>@127.0.0.1`");
    expect.soft(prerequisites).toContain("Only a brain container whose host name is its container name can use the default `bridge` network, or `agro-hands` as its only network.");
    expect.soft(prerequisites).toContain("Each other brain container needs a user-defined Docker network other than `agro-hands`, without `internal: true`.");
    expect.soft(prerequisites).toContain("The provider refuses `host`, `none`, and a brain with only internal networks (egress mode) for each host name.");
    expect.soft(prerequisites).toContain("the CLI exits 1 and prints the `ssh-keygen` command");
  });

  it("warns about a brain before the cleanup command that passes --yes", () => {
    const cleanup = node.slice(node.indexOf("\n## Cleanup"), node.indexOf("\n## Failure remedies"));
    const command = cleanup.indexOf("agro node destroy <node> --provider <provider> --yes");
    expect(command).toBeGreaterThan(0);
    const before = cleanup.slice(0, command);
    expect.soft(before).toContain("`--yes` skips the typed name of a brain. The destroy then deletes the brain home volume with the logins and the projects in it.");
    expect.soft(before).toContain("Run `agro node list` and read `PROFILE`");
    expect.soft(before).toContain("use `--yes` only when `PROFILE` shows `base` or `hand`");
    expect.soft(before).toContain("If `PROFILE` shows `brain`, do not destroy the node. Ask the operator to run `agro node destroy <brain> --provider docker` on the host without `--yes`.");
    expect.soft(before).toMatch(/If `PROFILE` of a docker node shows `-`[^.]*, stop and ask the operator\./);
  });

  it("names one owner for each top-level verb outside node", () => {
    const other = entrypoint.slice(entrypoint.indexOf("## Other verbs"), entrypoint.indexOf("## Boundaries"));
    const rows = other.split("\n").filter((line) => line.startsWith("| `"));
    const verbs = rows.flatMap((row) => [...row.split(" | ")[0].matchAll(/`([^`]+)`/g)].map((match) => match[1]));
    expect(verbs.sort()).toEqual(Object.keys(AGRO_COMMANDS).filter((verb) => verb !== "node").sort());
    for (const row of rows) expect(localLinks(row), row).toHaveLength(1);
    expect(other).toContain("| A retired verb |");
    expect(other).toContain("(../../../docs/lifecycle-commands.md#removed-verbs)");
    for (const verb of routedVerbs) {
      const row = rows.find((line) => line.startsWith(`| \`${verb}\` |`));
      expect(localLinks(row!), verb).toEqual([`references/${verb}.md`]);
    }
  });

  it("names the live subcommands, the location, and one docs owner in each verb reference", () => {
    for (const verb of routedVerbs) {
      const text = verbReferences[`references/${verb}.md`];
      expect(text.trimEnd().split("\n").length, verb).toBeLessThanOrEqual(60);
      expect(sectionHeadings(text), verb).toEqual(["Choose when", "Where it runs", "Subcommands", "Safety", "Owner"]);
      const subcommands = AGRO_COMMANDS[verb];
      for (const sub of subcommands ?? []) expect(text, `${verb} ${sub}`).toContain(`agro ${verb} ${sub}`);
      expect(text, verb).toContain(`agro ${verb} --help`);
      expect(localLinks(text).some((target) => target.startsWith("../../../../docs/")), verb).toBe(true);
      expect(text, verb).not.toMatch(/^\s*--[a-z]/m);
    }
  });

  it("states the gateway attach, tool --host, and unreachable-sandbox rules that the source enforces", () => {
    const gateway = verbReferences["references/gateway.md"];
    const tool = verbReferences["references/tool.md"];
    const harness = verbReferences["references/harness.md"];
    expect(gateway).not.toContain("[--attach]` | Start the client session.");
    expect(gateway).not.toContain("refuses to run on the host");
    expect(gateway).toContain("| `agro gateway <hermes\\|openclaw>` | Print the setup steps. Start no session. |");
    expect(tool).not.toContain("`--host` selects the host while a sandbox runs");
    expect(tool).toContain("With a reachable sandbox, `--host` selects the host only for a host-only tool.");
    expect(harness).not.toContain("`--host` selects the host.");
    expect(harness).toContain("A reachable sandbox takes the install, even with `--host`, `--workspace`, or `--path`.");
    expect(tool).not.toContain("`uninstall` removes them from the host.");
    expect(tool).toContain("`uninstall` removes `gh` from the host and refuses `docker-engine` and `desktop`, which install as root.");
    expect(tool).toContain("`setup t3-mobile enable` joins the tailnet and publishes T3 Code.");
    expect(gateway).not.toMatch(/`agro gateway <pi\\\|hermes\\\|openclaw> --/);
    expect(gateway).toContain("`agro gateway pi` refuses `--attach`, `--restart`, and `--stop` without `--headless`.");
    expect(gateway).toContain("| `agro gateway pi --headless <--attach\\|--restart\\|--stop>` |");
    expect(gateway).toContain("| `agro gateway <hermes\\|openclaw> <--attach\\|--restart\\|--stop>` |");
    expect(harness).toContain("An on-demand harness, for example `t3code`, needs no install and no workspace.");
    expect(verbReferences["references/workspace.md"]).toContain("`list` omits a workspace that `--path` created.");
    for (const text of [tool, harness]) {
      expect(text).not.toMatch(/they act on the host/);
      expect(text).toContain("When no sandbox is reachable, `uninstall` acts on the host. Without `--host`");
      expect(text).toContain("`install` asks before a host install, and a non-interactive `install` refuses.");
    }
  });

  it("is the target of the /worktrees and /delegate pointers", () => {
    const worktrees = readFileSync(join(root, ".agro/skills/worktrees/SKILL.md"), "utf8");
    const delegate = readFileSync(join(root, ".agro/skills/delegate/SKILL.md"), "utf8");
    expect(worktrees).toContain("[`/agro` § Reach a node](../agro/SKILL.md#reach-a-node)");
    expect(delegate).toContain("[`/agro` § Shared safety](../agro/SKILL.md#shared-safety)");
    for (const text of [worktrees, delegate]) expect(text).not.toMatch(/\.\.\/hands\/|`\/hands`/);
    expect(entrypoint).toMatch(/^## Reach a node$/m);
    expect(entrypoint).toMatch(/^## Shared safety$/m);
  });

  it("keeps coding workers on the brain and limits a hand to commands", () => {
    const flat = (text: string) => text.replace(/\s+/g, " ");
    const section = (text: string, heading: string) => flat(text.split(`\n## ${heading}\n`)[1]?.split("\n## ")[0] ?? "");
    const delegate = readFileSync(join(root, ".agro/skills/delegate/SKILL.md"), "utf8");
    const roles = section(entrypoint, "Profiles and roles");
    const choose = section(node, "Choose when");
    for (const text of [roles, choose]) {
      expect(text).toMatch(/coding workers edit and commit in a checkout or worktree on the brain/);
      expect(text).toContain("`hand-<node>`");
      expect(text).toContain("A hand runs only dev servers, builds, tests, and browser checks.");
      expect(text).toContain("Never start a coding agent on a hand");
      expect(text).toContain("A hand needs no coding-harness login.");
      expect(text).toContain("delegate/SKILL.md#brain-and-hand");
    }
    const execute = section(node, "Execute");
    expect(execute).toContain("Commit on the node only files that a command generated there");
    expect(execute).toContain("Fetch transfers commits, not uncommitted workspace changes");
    expect(execute).not.toContain("Commit the result on the node");
    expect.soft(execute).toContain("If the node has generated files to keep, commit the generated files with `agro node exec` before fetching. Otherwise, skip this step.");
    expect.soft(execute.match(/commit the generated files/gi)).toHaveLength(1);
    expect.soft(execute).toMatch(/agro node fetch <node> --project <owner>\/<repo> ``` Merge the fetched commit into the branch on the brain before the next push, because the node otherwise rejects the push\./);
    const pattern = section(delegate, "Brain and hand");
    expect(pattern).toMatch(/native subagent edits and commits/);
    expect.soft(pattern).toMatch(/The advisor, not the worker, pushes the task branch to `hand-<node>`/);
    expect(pattern).toContain("../agro/references/node.md#put-a-project-on-an-existing-node");
    expect.soft(pattern).toContain("The task checkout is the checkout or worktree that holds the task branch.");
    expect.soft(pattern).toContain("can push the wrong HEAD");
    expect.soft(pattern).toContain("not to `origin`");
    expect.soft(pattern).toContain("If the push fails, stop and report. Never force the push. Never reset the node.");
    expect.soft(pattern).toMatch(/If the node does not have the task branch checked out, the advisor runs `agro node exec <node> --project <owner>\/<repo> -- git switch <branch>` with the task branch\. If the switch fails, stop and report\./);
    const order = [
      "If the story used a worktree, the advisor brings the commit onto the task branch (§ Waves).",
      "Run the push with `git -C <task checkout>`",
      "git switch <branch>",
      "the node HEAD equals HEAD of the task checkout",
      "`agro node exec <node> --project <owner>/<repo> -- <install command>`",
      "`agro node exec <node> --project <owner>/<repo> -- <command>`",
    ].map((text) => pattern.indexOf(text));
    expect.soft(order).not.toContain(-1);
    expect.soft(order).toEqual([...order].sort((left, right) => left - right));
    expect(pattern).toContain("Never start a coding-agent worker on a hand");
    expect.soft(section(delegate, "Dispatch record")).toContain("Exception: when the task uses a hand, follow § Brain and hand.");
  });
});
