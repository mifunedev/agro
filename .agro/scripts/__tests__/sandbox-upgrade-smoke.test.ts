import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../../..");
const SCRIPT = join(ROOT, ".agro", "scripts", "sandbox-upgrade-smoke.sh");
const WORKFLOW = join(ROOT, ".github", "workflows", "sandbox-boot-guard.yml");
const OVERVIEW = join(ROOT, "docs", "harnesses", "overview.md");
const script = readFileSync(SCRIPT, "utf8");

describe("sandbox upgrade smoke script", () => {
  it("is an executable strict bash script that parses", () => {
    expect(statSync(SCRIPT).mode & 0o111).not.toBe(0);
    expect(script.startsWith("#!/usr/bin/env bash\n")).toBe(true);
    expect(script).toContain("set -euo pipefail");
    const parsed = spawnSync("bash", ["-n", SCRIPT], { encoding: "utf8" });
    expect(parsed.status).toBe(0);
  });

  it("seeds from the published image by default and accepts the documented knobs", () => {
    expect(script).toContain("SEED_IMAGE=${SEED_IMAGE:-ghcr.io/mifunedev/agro:latest}");
    expect(script).toContain("NEW_IMAGE=${NEW_IMAGE:-}");
    expect(script).toContain("KEEP=${KEEP:-0}");
    expect(script).toContain("docker-compose.image-only.yml");
    expect(script).toContain('docker build --file "$REPO_ROOT/.devcontainer/Dockerfile"');
  });

  it("never boots the seed image and tears down with down -v under a trap", () => {
    const bootCalls = script.match(/compose up -d --no-build "\$SERVICE"/g) ?? [];
    expect(bootCalls).toHaveLength(1);
    const waitReadyCalls = script.match(/wait_ready "[^"]+"/g) ?? [];
    expect(waitReadyCalls).toEqual(['wait_ready "upgraded boot"']);
    expect(script).not.toContain("compose stop");
    const downCalls = script.match(/compose down[^\n]*/g) ?? [];
    expect(downCalls).toEqual(["compose down -v --remove-orphans >/dev/null 2>&1 || true"]);
    expect(script).toContain("trap teardown EXIT");
    expect(script).toContain('docker rmi -f "$BUILT_IMAGE"');
  });

  it("seeds the workspace volume from the seed image's real /opt/agro-seed via a helper container", () => {
    expect(script).toContain("seed_workspace_fixture");
    expect(script).toContain("cp -a /opt/agro-seed/. /home/sandbox/harness/");
    expect(script).toContain(': > /home/sandbox/harness/.agro/.image-seeded');
    expect(script).toContain('VOLUME="${PROJECT}_workspace"');
    expect(script).toContain('-v "$vol:/home/sandbox" "$SEED_IMAGE"');
    expect(script).toContain("mounted_volume=$(docker inspect --format");
  });

  it("states its scope: the seed image itself is never booted, and the .oh layout is retired", () => {
    expect(script).toContain("This script never boots that");
    expect(script).toContain("The legacy `.oh` layout is retired");
    expect(script).toContain("https://github.com/mifunedev/agro/issues/1061");
  });

  it("leaves the seeded package.json untouched and names no retired pnpm workaround", () => {
    expect(script).not.toContain("pnpm:devPreinstall");
    expect(script).not.toContain("skipPnpmInstall");
    expect(script).not.toContain("croner");
  });

  it("writes only synthetic credentials and never a bare docker inspect", () => {
    expect(script).toContain("oauth_token: gho_SYNTHETIC_CANARY");
    expect(script).not.toMatch(/gh[po]_(?!SYNTHETIC_CANARY)[A-Za-z0-9]{8,}/);
    for (const line of script.split("\n")) {
      if (line.includes("docker inspect")) expect(line).toContain("--format");
    }
  });

  it("waits for the bootstrap readiness file and reads the bootstrap log from docker logs", () => {
    expect(script).toContain("READY_FILE=/run/agro/bootstrap.ready");
    expect(script).toContain('docker exec "$cid" test -f "$READY_FILE"');
    expect(script).toContain('fail "$label: container $cid is $state, not running"');
    expect(script).toContain('fail "$label: timed out after ${TIMEOUT}s waiting for $READY_FILE"');
    expect(script).toContain('bootstrap_log=$(docker logs "$new_cid" 2>&1 || true)');
    expect(script).toContain('docker logs --tail 200 "$cid"');
    expect(script).not.toContain("agro-bootstrap.service");
    expect(script).not.toContain("systemctl");
    expect(script).not.toContain("journalctl");
  });

  it("asserts the control plane, the marker, bootstrap readiness, and a clean entrypoint log", () => {
    expect(script).toContain('docker exec "$new_cid" test -f "$READY_FILE"');
    expect(script).toContain(".agro/.image-seeded");
    expect(script).toContain('a retired $PROJECT_ROOT/.oh was created by the upgrade');
    expect(script).toContain('grep -q "not seeding"');
    expect(script).toContain('grep -q "seeded control plane into"');
  });

  it("installs each npm harness into the volume with the seed image, using the catalog argv", () => {
    expect(script).toContain('"claude:claude:@anthropic-ai/claude-code"');
    expect(script).toContain('"codex:codex:@openai/codex"');
    expect(script).toContain('"pi:pi:--ignore-scripts @earendil-works/pi-coding-agent"');
    expect(script).toContain('"opencode:opencode:opencode-ai"');
    expect(script).toContain("npm --prefix /home/sandbox/.local install -g");
    expect(script).toMatch(/docker run --rm[^\n]*-u "\$SEED_USER" -e HOME=\/home\/sandbox[^\n]*-v "\$vol:\/home\/sandbox" "\$SEED_IMAGE"/);
    const installCall = script.indexOf('install_npm_harnesses "$VOLUME"');
    const bootCall = script.indexOf('compose up -d --no-build "$SERVICE"');
    expect(installCall).toBeGreaterThan(-1);
    expect(installCall).toBeLessThan(bootCall);
  });

  it("seeds the legacy volume as the seed image's label user and boots the new image as its label user", () => {
    const label = `docker image inspect --format '{{ index .Config.Labels "agro.node.user" }}' "$1"`;
    expect(script).toContain(label);
    expect(script).toContain('""|"<no value>") user=sandbox ;;');
    expect(script).toContain('SEED_USER=$(image_node_user "$SEED_IMAGE")');
    expect(script).toContain('NODE_USER=$(image_node_user "$IMAGE")');
    expect(script).toContain('NODE_HOME="/home/$NODE_USER"');
    expect(script).toContain('AGRO_NODE_HOME="$NODE_HOME" \\\n    docker compose');
    expect(script).toContain('{{ if eq .Destination \\"$NODE_HOME\\" }}');
    expect(script).toContain('docker exec -i -u "$NODE_USER" "$1" bash -s');
    expect(script).not.toMatch(/-u sandbox\b/);
    const seedUser = script.indexOf('SEED_USER=$(image_node_user "$SEED_IMAGE")');
    expect(seedUser).toBeGreaterThan(-1);
    expect(seedUser).toBeLessThan(script.indexOf('install_npm_harnesses "$VOLUME"'));
    const nodeUser = script.indexOf('NODE_USER=$(image_node_user "$IMAGE")');
    expect(nodeUser).toBeGreaterThan(script.indexOf('IMAGE="$BUILT_IMAGE"'));
    expect(nodeUser).toBeLessThan(script.indexOf('compose up -d --no-build "$SERVICE"'));
  });

  it("checks that absolute /home/sandbox paths in the volume resolve through the symlink on the new image", () => {
    expect(script).toContain("ln -s /home/sandbox/harness/UPGRADE-CANARY.txt /home/sandbox/.upgrade-canary-legacy-link");
    expect(script).toContain("sha256sum /home/sandbox/harness/UPGRADE-CANARY.txt");
    expect(script).toContain('sha256sum "$home/.upgrade-canary-legacy-link"');
    expect(script).toContain("printf 'legacy_home=%s\\n' \"$(readlink -f /home/sandbox)\"");
    expect(script).toContain('[ "$(value_of "$after" legacy_home)" = "$(value_of "$after" home)" ]');
    expect(script).toContain('[ "$(value_of "$after" legacy_path_sha)" = "$(value_of "$before" canary_sha)" ]');
    expect(script).toContain('[ "$(value_of "$after" legacy_link_sha)" = "$(value_of "$before" canary_sha)" ]');
    expect(script).toContain('[ "$(value_of "$before" legacy_link_sha)" = "$(value_of "$before" canary_sha)" ]');
    const check = script.indexOf('[ "$(value_of "$after" legacy_path_sha)"');
    expect(check).toBeGreaterThan(script.indexOf("after=$(snapshot \"$new_cid\")"));
    expect(check).toBeLessThan(script.indexOf('RESULT="PASS"'));
  });

  it("checks the legacy-path snapshot lines in the volume before and after the upgrade", () => {
    const linkLine = /printf 'legacy_link_sha=%s\\n'/g;
    expect(script.match(linkLine)).toHaveLength(2);
    const pathLine = /printf 'legacy_path_sha=%s\\n'/g;
    expect(script.match(pathLine)).toHaveLength(2);
  });

  it("runs each harness --version as the node user after the upgrade and records failures by id and exit code", () => {
    const verifyCall = script.indexOf('docker exec -u "$NODE_USER" "$new_cid" "$binary" --version');
    const bootCall = script.indexOf('compose up -d --no-build "$SERVICE"');
    expect(verifyCall).toBeGreaterThan(bootCall);
    expect(verifyCall).toBeLessThan(script.indexOf('RESULT="PASS"'));
    expect(script).toContain('log "HARNESS $id exit=$code');
    expect(script).toMatch(/fail "npm harnesses failed after the upgrade:[^"]*\$\{failed_harnesses/);
  });

  it("documents the harness repair step after a Node major upgrade of the image", () => {
    const overview = readFileSync(OVERVIEW, "utf8");
    const updating = overview.slice(overview.indexOf("## Updating a harness"), overview.indexOf("## Removing a harness"));
    expect(updating).toContain("Node major");
    expect(updating).toContain("agro harness install <id>");
  });

  it("runs in the sandbox boot guard workflow with its log uploaded", () => {
    const workflow = readFileSync(WORKFLOW, "utf8");
    expect(workflow).toContain("sandbox-upgrade-guard:");
    expect(workflow).toContain("bash .agro/scripts/sandbox-upgrade-smoke.sh 2>&1 | tee sandbox-upgrade-smoke.log");
    expect(workflow).toContain("uses: actions/upload-artifact@v4");
    expect(workflow).toContain("path: sandbox-upgrade-smoke.log");
    expect(workflow).toContain('- ".agro/scripts/sandbox-upgrade-smoke.sh"');
    expect(workflow).not.toContain('- ".agro/scripts/**"');
  });
});
