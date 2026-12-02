# Manual review evidence: Antigravity CLI status line

**Shape:** Server, CLI, or API shape
**Location:** `sandbox, local` (`/home/sandbox/harness` on branch `feat/1708-antigravity-statusline`)
**Prerequisites:** Checkout of `feat/1708-antigravity-statusline` in the AGRO sandbox with `bash`, `jq`, `git`, `stat`, `pnpm`, and `node` installed.

## A. Status line renderer (`.agro/install/antigravity-statusline.sh`)

Prerequisites: checkout of `feat/1708-antigravity-statusline` with `bash`, `jq`, and `git` available. Runs in the sandbox, local.

### 1. Full quota payload

Command:

```bash
TZ=UTC bash .agro/install/antigravity-statusline.sh <<'JSON'
{
  "model": {
    "id": "claude-opus-4-6",
    "display_name": "Claude Opus 4.6 (high)",
    "effort": "high"
  },
  "context_window": {
    "used_percentage": 42.6
  },
  "quota": {
    "claude_5h": {"remaining_fraction": 0.65, "reset_in_seconds": 7200},
    "claude_weekly": {"remaining_fraction": 0.25, "reset_time": "2026-12-07T15:30:00.000Z"},
    "gemini_5h": {"remaining_fraction": 0.9},
    "claude_disabled": {"remaining_fraction": 0.1, "disabled": true}
  }
}
JSON
```

Observed output:

```text
[Claude Opus 4.6 · high] 43% context | 5h 35% | 7d 75% ↻ Mon Dec 7 15:30 | feat/1708-antigravity-statusline
```

Exit status: `0`.

### 2. Startup `null` fields payload

Command:

```bash
TZ=UTC bash .agro/install/antigravity-statusline.sh <<'JSON'
{
  "model": null,
  "context_window": null,
  "quota": null,
  "workspace": null
}
JSON
```

Observed output:

```text
[Antigravity] 0% context | feat/1708-antigravity-statusline
```

Exit status: `0`.

### 3. Outside-git directory payload

Command:

```bash
TZ=UTC bash .agro/install/antigravity-statusline.sh <<'JSON'
{
  "model": {
    "id": "gemini-2.5-pro",
    "display_name": "Gemini 2.5 Pro",
    "effort": "medium"
  },
  "context_window": {
    "used_percentage": 12.4
  },
  "workspace": {
    "current_dir": "/tmp"
  }
}
JSON
```

Observed output:

```text
[Gemini 2.5 Pro · medium] 12% context
```

Exit status: `0`.

### 4. Failure path: malformed JSON payload

Antigravity CLI disables a status line after consecutive non-zero exits, so malformed `stdin` must degrade to the fallback line and exit `0`.

Command:

```bash
printf '%s\n' '{not valid json' | TZ=UTC bash .agro/install/antigravity-statusline.sh
```

Observed output:

```text
[Antigravity] 0% context | feat/1708-antigravity-statusline
```

Exit status: `0`.

## B. Entrypoint seeding helper (`seed_antigravity_config`)

Prerequisites: checkout of `feat/1708-antigravity-statusline` with `.devcontainer/entrypoint.sh`, `.agro/install/antigravity-statusline.sh`, `jq`, and `stat`. Runs in the sandbox, local.

### 1. Fresh temp home, mode and JSON verification, non-clobber re-run, failure path, and cleanup

Command:

```bash
bash -euo pipefail <<'EOF'
SEED_TMP="$(mktemp -d)"
FRESH_HOME="$SEED_TMP/fresh-home"
eval "$(sed -n '/^# >>> seed_antigravity_config >>>$/,/^# <<< seed_antigravity_config <<<$/p' .devcontainer/entrypoint.sh)"

test ! -e "$FRESH_HOME" && echo "fresh-home before seed: absent"

AGRO_HOME_SEED_SRC="$SEED_TMP/absent-home-seed" AGRO_IMAGE_SEED_SRC="$PWD" seed_antigravity_config "$FRESH_HOME"
echo "first-seed exit: $?"

stat -c '%a %n' \
  "$FRESH_HOME/.gemini/antigravity-cli/statusline.sh" \
  "$FRESH_HOME/.gemini/antigravity-cli/settings.json"
cmp -s .agro/install/antigravity-statusline.sh "$FRESH_HOME/.gemini/antigravity-cli/statusline.sh" && echo "statusline.sh matches canonical source"
jq . "$FRESH_HOME/.gemini/antigravity-cli/settings.json"

printf '#!/usr/bin/env bash\necho custom-statusline\n' > "$FRESH_HOME/.gemini/antigravity-cli/statusline.sh"
printf '%s\n' '{"defaultPermissionMode": "default", "customFlag": true}' > "$FRESH_HOME/.gemini/antigravity-cli/settings.json"
AGRO_HOME_SEED_SRC="$SEED_TMP/absent-home-seed" AGRO_IMAGE_SEED_SRC="$PWD" seed_antigravity_config "$FRESH_HOME"
echo "second-seed exit: $?"
cat "$FRESH_HOME/.gemini/antigravity-cli/statusline.sh"
jq . "$FRESH_HOME/.gemini/antigravity-cli/settings.json"

MISSING_HOME="$SEED_TMP/missing-seed-home"
AGRO_HOME_SEED_SRC="$SEED_TMP/missing-home" AGRO_IMAGE_SEED_SRC="$SEED_TMP/missing-image" seed_antigravity_config "$MISSING_HOME"
echo "missing-seed exit: $?"
test ! -e "$MISSING_HOME/.gemini/antigravity-cli/statusline.sh" && echo "missing-seed statusline.sh: absent"
stat -c '%a %n' "$MISSING_HOME/.gemini/antigravity-cli/settings.json"
jq . "$MISSING_HOME/.gemini/antigravity-cli/settings.json"

rm -rf "$SEED_TMP"
test ! -e "$SEED_TMP" && echo "cleanup verified: $SEED_TMP removed"
EOF
```

Observed output:

```text
fresh-home before seed: absent
first-seed exit: 0
755 /tmp/tmp.RSabK3ctv5/fresh-home/.gemini/antigravity-cli/statusline.sh
600 /tmp/tmp.RSabK3ctv5/fresh-home/.gemini/antigravity-cli/settings.json
statusline.sh matches canonical source
{
  "defaultPermissionMode": "bypassPermissions",
  "statusLine": {
    "type": "command",
    "command": "~/.gemini/antigravity-cli/statusline.sh",
    "padding": 0
  }
}
second-seed exit: 0
#!/usr/bin/env bash
echo custom-statusline
{
  "defaultPermissionMode": "default",
  "customFlag": true
}
missing-seed exit: 0
missing-seed statusline.sh: absent
600 /tmp/tmp.RSabK3ctv5/missing-seed-home/.gemini/antigravity-cli/settings.json
{
  "defaultPermissionMode": "bypassPermissions",
  "statusLine": {
    "type": "command",
    "command": "~/.gemini/antigravity-cli/statusline.sh",
    "padding": 0
  }
}
cleanup verified: /tmp/tmp.RSabK3ctv5 removed
```

Exit status: `0`.

- **Failure path:** When both `AGRO_HOME_SEED_SRC` and `AGRO_IMAGE_SEED_SRC` point to absent paths, `seed_antigravity_config` skips `statusline.sh`, still writes `settings.json` with mode `600`, and exits `0`.
- **Cleanup:** `rm -rf "$SEED_TMP"` removed `/tmp/tmp.RSabK3ctv5` and `test ! -e "$SEED_TMP"` confirmed no temporary directory remained.

## C. Automated test suite and typecheck

Prerequisites: Node dependencies installed in `/home/sandbox/harness`. Runs in the sandbox, local.

### 1. Script and control-plane test suite

Command:

```bash
pnpm test:scripts
```

Observed output (summary lines):

```text
> agro@0.42.0 test:scripts /home/sandbox/harness
> vitest run

 RUN  v4.1.12 /home/sandbox/harness
...
 Test Files  130 passed (130)
      Tests  4080 passed | 8 skipped (4088)
   Start at  12:06:12
   Duration  18.42s (transform 36.41s, setup 0ms, import 69.55s, tests 190.01s, environment 43ms)
```

Exit status: `0`.

### 2. Typecheck

Command:

```bash
pnpm typecheck
```

Observed output:

```text
> agro@0.42.0 typecheck /home/sandbox/harness
> (test -d .agro/cli/node_modules || npm --prefix .agro/cli ci --ignore-scripts) && npm --prefix .agro/cli run typecheck

> @mifune/agro@0.42.0 typecheck
> tsc --noEmit
```

Exit status: `0`.
