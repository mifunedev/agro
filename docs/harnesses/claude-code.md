---
title: "Claude Code"
---

# Claude Code

Claude Code is Anthropic's terminal-based AI coding agent. Claude Code reads the codebase, plans multi-step changes, writes and edits files, and runs commands from an interactive terminal session. Claude Code is the general-purpose agent most AGRO operators install first.

## Install

```bash
agro harness install claude
```

The verb installs the `@anthropic-ai/claude-code` package into the persistent home volume as the `sandbox` user:

```bash
npm --prefix /home/sandbox/.local install -g @anthropic-ai/claude-code
```

Verify the install:

```bash
claude --version
```

## Update

```bash
claude update                        # the harness updates itself
agro harness install claude     # or re-run the door
```

Both write to `/home/sandbox/.local`, because the sandbox exports `NPM_CONFIG_PREFIX` as that prefix. Do not use `sudo`: `claude` is not on sudo's `secure_path`, and a root-owned install would leave the home volume.

## Authentication

```bash
claude auth login      # sign in to your Anthropic account (OAuth)
claude auth status     # confirm you're authenticated
claude auth logout
```

Launching a bare `claude` when unauthenticated starts the same OAuth flow, but `claude auth login` is the explicit, scriptable path.

Claude Code stores credentials in `~/.claude/.credentials.json` inside the sandbox. The `/home/sandbox` mount persists that file across a container recreate. The sandbox banner at login shows whether credentials are present.

## Uninstall

```bash
agro harness uninstall claude
```

## Common usage

The sandbox alias pre-passes `--dangerously-skip-permissions` so Claude Code can read and write files without prompting on each operation:

```bash
# Start an interactive session (alias: skips permission prompts)
claude

# Ask a one-shot question without entering the interactive loop
claude -p "Explain the structure of the packages/ directory"
```

Run interactive sessions in Herdr so the session survives a disconnect: `agro tool install herdr`, then `herdr`, then start `claude` in a pane.

## Auto-compaction window

The top-level [`autoCompactWindow`](https://code.claude.com/docs/en/settings-reference#autocompactwindow) key in the harness `.claude/settings.json` has the value `400000`. Sessions that start in the harness checkout with the 1M model `claude-opus-5-5[1m]` compact at 400k tokens. A project clone under `projects/` with its own `.claude/settings.json` keeps its own window. A model with a smaller context window compacts at its own limit.

Claude Code can show the startup offer "Autocompact now defaults to 400k tokens". The offer shows only when no environment override and no settings file other than user settings sets a window. The project key sets the window, so sessions skip the offer and unattended launches do not stop.

To change the window, use one of these overrides. A `<size>` is a token count of at least `100000`, or a value with a `k` or `M` suffix, for example `400k` or `1M`.

| Override | Scope |
|---|---|
| `CLAUDE_CODE_AUTO_COMPACT_WINDOW=<size>` | The environment of the process. This value overrides the `--autocompact` flag and every settings file. |
| `claude --autocompact <size>` | One launch. |
| `autoCompactWindow` in `.claude/settings.local.json` | One checkout. The documented settings precedence puts this file above `.claude/settings.json`. |

The `/autocompact` command saves the window to user settings. The project value in `.claude/settings.json` has precedence over the user settings value.

## Task lifecycle Stop hook

The `Stop` entry in `.claude/settings.json` runs `.claude/hooks/task-next-stop.sh` when the session tries to stop. For the owner session, the hook runs `bash .agro/skills/delegate/scripts/next.sh` in the session directory and reads the state on the first line:

- At `story <id>`, `close`, `push`, `ci`, `ci-red`, `review`, or `ready`, the hook blocks the stop. The block reason holds the `next.sh` output.
- At `done`, the hook allows the stop and deletes the owner file and the counter.
- At `none` or `blocked <reason>`, the hook allows the stop. The owner file stays.
- If `next.sh` fails or the directory is not a git repository, the hook allows the stop.

A `PostToolUse` entry with matcher `Bash` runs the same hook after each Bash call. The hook records a claim only when the full command is `[bash ]<path>.agro/skills/delegate/scripts/next.sh --claim`. The `bash ` word and an unquoted path prefix are optional. A `--task` argument, a quoted or variable path, or a chained command records no owner. Run the claim as its own command from the task checkout. The claim applies to the checkout of the session's current directory, not to the path of the script. For a claim, the hook writes the session ID and the current branch to the owner file `$(git rev-parse --git-path agro-next-owner)`. Each worktree has its own owner file. A session is the owner only on the branch where it claimed. After a branch switch, the hook does not block the old owner until it claims again on the new branch. A claim by the current owner on the same branch changes nothing. A claim that changes the owner resets the counter. When no owner file exists or the session is not the owner, the hook allows the stop. The hook then writes no counter and runs no escalation.

The hook keeps a counter at `$(git rev-parse --git-path agro-next-stop)`. Each worktree has its own counter. After 3 blocks with the same state and the same `HEAD`, the hook allows the stop and runs `/escalate` one time. A subagent sends `SubagentStop`, not `Stop`, so the hook does not block a subagent.

## Tips

- Start work in the main checkout. `/worktrees` § DECIDE owns the worktree decision.
- Place a `SOUL.md` in the workspace to set the agent's persona and project context.
- Use `/loop` to run a prompt or slash command on a recurring interval.

## Optional Langfuse observability

See [Langfuse → Claude Code](../integrations/langfuse.md#1-claude-code) for the plugin and `agro config langfuse` wizard.

## Upstream documentation

- [Claude Code overview](https://docs.claude.com/en/docs/claude-code/overview)
- [Anthropic docs](https://docs.anthropic.com/en/docs/claude-code)
