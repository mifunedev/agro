import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../../..");
const read = (file: string): string => readFileSync(join(ROOT, file), "utf8");

const IN_NODE_SCRIPTS = [
  ".devcontainer/entrypoint.sh",
  ".devcontainer/client-slack-supervise.sh",
  ".agro/scripts/sandbox-healthcheck.sh",
  ".agro/scripts/gateway.sh",
  ".agro/scripts/provision-python.sh",
  ".agro/scripts/hermes-install-smoke.sh",
];

const LITERAL_USER =
  /\/home\/(sandbox|mifune)\b|gosu (sandbox|mifune)\b|-u (sandbox|mifune)\b|id (-[ug] )?(sandbox|mifune)\b|-[og] (sandbox|mifune)\b|:-(sandbox|mifune)\}|"(sandbox|mifune):/;

const LABEL_FORMAT = `'{{ index .Config.Labels "agro.node.user" }}'`;

describe("node login user resolution", () => {
  it.each(IN_NODE_SCRIPTS)("%s resolves the user and the home from uid 1000", (file) => {
    const text = read(file);
    expect(text).toContain("getent passwd 1000");
    expect(text).not.toMatch(LITERAL_USER);
  });

  it("the compatibility workflow runs each docker exec as the user from the image label", () => {
    const workflow = read(".github/workflows/sandbox-compatibility.yml");
    expect(workflow).toContain(`node_user=$(docker image inspect --format ${LABEL_FORMAT} "$AGRO_SANDBOX_IMAGE")`);
    expect(workflow).toContain("node_user=${node_user:-sandbox}");
    expect(workflow).toContain('export AGRO_NODE_HOME="/home/$node_user"');
    const execs = workflow.split("\n").filter((line) => /docker exec /.test(line));
    expect(execs.length).toBeGreaterThan(5);
    for (const line of execs) {
      if (line.includes(" -u ")) expect(line).toContain('-u "$node_user"');
    }
    expect(workflow).not.toMatch(/-u sandbox\b|\/home\/sandbox/);
    expect(workflow.indexOf('export AGRO_NODE_HOME="/home/$node_user"')).toBeLessThan(
      workflow.indexOf('"${compose[@]}" up -d --wait'),
    );
  });

  it("the validate-agro checks resolve the node user instead of naming sandbox", () => {
    const rows = read(".agro/skills/validate-agro/checks/agro-rows.sh");
    const restart = read(".agro/skills/validate-agro/scripts/restart-test.sh");
    expect(rows).toContain("getent passwd 1000");
    expect(rows).toContain(`docker inspect --format ${LABEL_FORMAT} "$CTR"`);
    expect(restart).toContain("getent passwd 1000");
    for (const text of [rows, restart]) expect(text).not.toMatch(LITERAL_USER);
  });
});
