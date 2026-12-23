---
title: "Codex"
---

# Codex

Codex is OpenAI's CLI coding agent. Codex takes a natural-language task description and writes code, edits files, runs tests, and commits changes, with no interactive back-and-forth required. The sandbox default uses `--dangerously-bypass-approvals-and-sandbox`, because Docker is the isolation boundary.

## Install

```bash
agro harness install codex
```

The verb installs the `@openai/codex` package into the persistent home volume as the `sandbox` user:

```bash
npm --prefix /home/sandbox/.local install -g @openai/codex
```

Verify the install:

```bash
codex --version
```

## Update

```bash
codex update                   # the harness updates itself
agro harness install codex     # or re-run the door
```

Both write to `/home/sandbox/.local`, because the sandbox exports `NPM_CONFIG_PREFIX` as that prefix. Do not use `sudo`: `codex` is not on sudo's `secure_path`, and a root-owned install would leave the home volume.

## Default model

The project `.codex/config.toml` sets `model = "gpt-6.3-astra"` with `model_reasoning_effort = "medium"`.
`gpt-6.3-astra` requires Codex `0.178.0` or later. Check the version with `codex --version`.
To upgrade, run `agro harness install codex` or `codex update` in the sandbox.

An older Codex does not know the model. Codex `0.164.0` printed this message and continued with fallback metadata:

```text
Model metadata for `gpt-6.3-astra` not found. Defaulting to fallback metadata; this can degrade performance and cause issues.
```

To check the default, sign in to Codex, then run the command below at the checkout root. Omit the `-m` flag so that Codex uses the project config:

```bash
codex exec --json 'Reply with the single word: ok'
```

The `turn.completed` event follows the answer, and no `Model metadata … not found` error appears.

## Uninstall

```bash
agro harness uninstall codex
```

## Authentication

Run `codex login` once and follow the prompts:

```bash
codex login
```

`codex login` signs you in with your ChatGPT account (or an OpenAI API key) and writes credentials to `~/.codex/`. The single `/home/sandbox` volume persists those credentials across a container recreate.

On a headless or remote sandbox where the browser callback cannot reach the container, use device-code auth instead. Device-code auth prints a code for another device and needs no port forwarding:

```bash
codex login --device-auth
```

For a raw API key (CI, headless agents), export it instead:

```bash
export OPENAI_API_KEY=<your-key>
```

Add the export to `~/.zshrc`, `~/.bashrc`, or `.devcontainer/.env` to persist it.

## Common usage

The sandbox alias runs Codex with prompts disabled and Codex's own sandbox disabled:

```bash
# Run a task autonomously (alias: --dangerously-bypass-approvals-and-sandbox)
codex "Add input validation to the user registration endpoint"

# Explicit no-prompt/no-Codex-sandbox invocation
codex --dangerously-bypass-approvals-and-sandbox "Write unit tests for .agro/scripts/sandbox-healthcheck.sh"

# Prompt before higher-risk actions and keep Codex workspace sandboxing enabled
codex --ask-for-approval on-request --sandbox workspace-write "Refactor .agro/scripts/install.sh to use a single prompt helper"
```

Run interactive sessions in Herdr so the session survives a disconnect: `agro tool install herdr`, then `herdr`, then start `codex` in a pane.

## Task lifecycle Stop hook

The `Stop` entry in `.codex/hooks.json` runs `.codex/hooks/task-next-stop.sh`. The wrapper calls the canonical hook `.agro/hooks/task-next-stop.sh`. For the owner session, the hook runs `bash .agro/skills/delegate/scripts/next.sh` and reads the state on the first line:

- At `story <id>`, `close`, `push`, `ci`, `ci-red`, `review`, or `ready`, the hook blocks the stop. The block reason holds the `next.sh` output.
- At `done`, the hook allows the stop and deletes the owner file and the counter.
- At `none` or `blocked <reason>`, the hook allows the stop. The owner file stays.
- If `next.sh` fails or the directory is not a git repository, the hook allows the stop.

A `PostToolUse` entry with matcher `Bash` runs the same wrapper after each Bash call. The hook records a claim only when the full command is `[bash ]<path>.agro/skills/delegate/scripts/next.sh --claim`. The `bash ` word and an unquoted path prefix are optional. A `--task` argument, a quoted or variable path, or a chained command records no owner. Run the claim as its own command from the task checkout. The claim applies to the checkout of the session's current directory, not to the path of the script. For a claim, the hook writes the session ID and the current branch to the owner file `$(git rev-parse --git-path agro-next-owner)`. Each worktree has its own owner file. A session is the owner only on the branch where it claimed. After a branch switch, the hook does not block the old owner until it claims again on the new branch. A claim by the current owner on the same branch changes nothing. A claim that changes the owner resets the counter. When no owner file exists or the session is not the owner, the hook allows the stop. The hook then writes no counter and runs no escalation.

Nobody has verified the Codex claim step. No test checked a real Codex `PostToolUse` payload. Two findings stay open:

- Codex can run the command in `tool_input.workdir`, so the claim can land in another checkout.
- The hook records the claim and does not check the exit status of the command.

The hook keeps a counter at `$(git rev-parse --git-path agro-next-stop)`. Each worktree has its own counter. After 3 blocks with the same state and the same `HEAD`, the hook allows the stop and runs `/escalate` one time.

Codex runs a project hook only after the operator trusts the project and the hook. At startup, the Codex TUI shows `Hooks need review` for a new or changed hook. Select `Trust all and continue` to trust the `Stop` hook. The `PostToolUse` hook needs the same trust step.

## Optional Langfuse observability

See [Langfuse → Codex](../integrations/langfuse.md#3-codex) for the plugin and the `agro config langfuse` wizard.

## Tips

- Pass a clearly scoped task description as the first argument.
- Start work in the main checkout. `/worktrees` § DECIDE owns the worktree decision.
- For long-running autonomous tasks, pair Codex with a heartbeat that re-invokes it on a schedule.

## Upstream documentation

- [Introducing Codex](https://openai.com/index/introducing-codex/)
- [openai/codex on GitHub](https://github.com/openai/codex)
