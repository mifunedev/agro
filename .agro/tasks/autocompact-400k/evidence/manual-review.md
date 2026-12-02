# Manual review: autocompact-400k

This transcript records the 400k auto-compaction default and each override.
Each step shows the command, the observed output, and the exit status.

## Prerequisites and location

- The commands run in the sandbox, local.
- The branch is `feat/1702-autocompact-400k`.
- The Claude Code binary is `/home/sandbox/.local/bin/claude`, version 2.1.334.
- `$S` is a new temp directory, for example the session scratchpad.
- Each case uses a new, empty `CLAUDE_CONFIG_DIR` under `$S`.
- Steps 1 to 5 run from the worktree root. The shared project file
  `.claude/settings.json` sets `"autoCompactWindow": 400000`.
- The transcript does not read or print a credential file.
  The transcript does not touch `~/.claude` or `~/.claude.json`.

## Steps

**1. CLI version**

```bash
/home/sandbox/.local/bin/claude --version
```

```text
2.1.334 (Claude Code)
```

Exit status: 0.

**2. Default from the project settings**

```bash
CLAUDE_CONFIG_DIR=$S/mr-c2 /home/sandbox/.local/bin/claude -p /autocompact
```

```text
Auto-compact window for Opus 5.5: 400k tokens (from settings)
```

Exit status: 0.

**3. Environment override**

```bash
CLAUDE_CONFIG_DIR=$S/mr-c3 CLAUDE_CODE_AUTO_COMPACT_WINDOW=1M /home/sandbox/.local/bin/claude -p /autocompact
```

```text
Auto-compact window for Opus 5.5: 1m tokens (from CLAUDE_CODE_AUTO_COMPACT_WINDOW)
```

Exit status: 0.

**4. Flag override**

```bash
CLAUDE_CONFIG_DIR=$S/mr-c4 /home/sandbox/.local/bin/claude --autocompact 1m -p /autocompact
```

```text
Auto-compact window for Opus 5.5: 1m tokens (from settings)
```

Exit status: 0. The window is 1m. The CLI labels the flag source as `from settings`.

**4b. Environment and flag together**

```bash
CLAUDE_CONFIG_DIR=$S/mr-c4b CLAUDE_CODE_AUTO_COMPACT_WINDOW=1M /home/sandbox/.local/bin/claude --autocompact 300k -p /autocompact
```

```text
Auto-compact window for Opus 5.5: 1m tokens (from CLAUDE_CODE_AUTO_COMPACT_WINDOW)
Auto-compact summarizes the conversation as the context nears this size, or your model's maximum context window if that is smaller.
The auto setting picks a window tuned for your model and is strongly recommended for the best cost and performance.
```

Exit status: 0. The environment value overrides the `--autocompact` flag.

**5. The `/autocompact 1m` command**

```bash
CLAUDE_CONFIG_DIR=$S/mr-c5 /home/sandbox/.local/bin/claude -p "/autocompact 1m"
```

```text
Auto-compact window for Opus 5.5 set to 1m tokens, but a higher-priority override is active (400k tokens)
```

Exit status: 0.

The command saves the value to the user settings file in the new config directory.
This file is a new, non-credential file that the step created.

```bash
cat $S/mr-c5/settings.json
```

```text
{
  "modelSettings": {
    "claude-opus-5-5": {
      "autoCompactWindow": 1000000
    }
  }
}
```

Run `/autocompact` again with the same config directory:

```bash
CLAUDE_CONFIG_DIR=$S/mr-c5 /home/sandbox/.local/bin/claude -p /autocompact
```

```text
Auto-compact window for Opus 5.5: 400k tokens (from settings)
```

Exit status: 0. The project value of 400k stays active over the user value.

**6. Baseline without the key**

This step runs from a new project directory `$S/mr-p6`.
Its `.claude/settings.json` sets only the model.

```bash
cat $S/mr-p6/.claude/settings.json
cd $S/mr-p6 && CLAUDE_CONFIG_DIR=$S/mr-c6 /home/sandbox/.local/bin/claude -p /autocompact
```

```text
{"model":"claude-opus-5-5[1m]"}
Auto-compact window for Opus 5.5: 1m tokens (default for this model)
```

Exit status: 0. This result is the prior default.

**7. Startup offer (reasoned, not observed)**

The transcript does not show an interactive session.
A new config directory has no sign-in. The review did not run an interactive
session in it. Thus this transcript does not show the offer
"Autocompact now defaults to 400k tokens".

The CLI exposes this evidence:

- The offer shows only when no environment override and no settings file
  other than user settings sets a window.
- Steps 2 and 5 show the source `from settings` for the project value of 400k.
- The project file sets the window, so the eligibility gate skips the offer.

## Unverified

- The `.claude/settings.local.json` override. A guard stops agents from touching
  that path. The documented precedence is: local project settings override the
  shared project settings.

## Cleanup

Delete each temp directory that the steps created:

```bash
rm -rf "$S/mr-c2" "$S/mr-c3" "$S/mr-c4" "$S/mr-c4b" "$S/mr-c5" "$S/mr-c6" "$S/mr-p6"
```
