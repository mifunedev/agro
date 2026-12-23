---
title: "Pi"
---

# Pi

Pi is a customizable coding harness. Install Pi with `agro harness install pi`.
For a browser UI and multiplayer server over Pi, see [Pi Roam](./pi-roam.md).

This checkout sets the project default model to `google-ai-ultra/gemini-4-neon` (Gemini 4 Neon on the Google AI Ultra plan) with `medium` thinking. The `google-ai-ultra` provider requires Pi `1.9.0` or later.

## Install

```bash
agro harness install pi
```

The project Subagents `0.20.0` pin requires Pi `>=1.1.0`.
Run the install command inside the sandbox to install or upgrade Pi.
AGRO installs the current npm release, not an exact Pi version.

Verify the install in a fresh process:

```bash
pi --version
```

## Uninstall

```bash
agro harness uninstall pi
```

## Authentication

Pi's subscription login runs an OAuth flow with a local callback server on `http://localhost:1455`.
AGRO publishes no host port for that callback by default.
VS Code's Attach-to-Container forwards the port while you stay attached (see [Connecting to the Sandbox](../connecting.md)).
If you use plain SSH without VS Code, open a tunnel before you log in:

```bash
ssh -L 1455:localhost:1455 user@your-host
```

This login flow is Pi-specific. Codex has its own headless path (`codex login --device-auth`) and needs no port 1455. See [Codex § Authentication](./codex.md#authentication).

### Google AI Ultra

To use the default model, sign in to the Google AI Ultra plan once inside the sandbox:

1. Run `/login google-ai-ultra` in Pi.
2. Continue in the browser with the Google account for the plan.
3. Wait for "Google AI Ultra plan connected".

Google ends the sign-in after 7 days. When the sign-in ends, run `/login google-ai-ultra` again.
The default model needs a Google AI Ultra sign-in and a Pi version with the `google-ai-ultra` provider. If either is missing, Pi starts without a message on the default model of another signed-in provider.
The project default also replaces your own `defaultModel`: Pi does not fall back to it.
In a test with Pi `1.10.0` and only `openai-codex` signed in, `pi -p` used `openai-codex/gpt-6.2-sol` and exited 0. Without the project default, the same run used `openai-codex/gpt-6.1-sol`.
To choose another model for one run, use `pi --model <provider/id>`.

## Clipboard in Herdr

Pi supports `PI_CLIPBOARD_OSC52=1` from version `1.2.0`; the inspected version is `1.3.0`.
This setting adds OSC52 terminal forwarding after local clipboard attempts.
With `DISPLAY` set, missing `xclip` or `xsel` can cause clipboard errors without this setting.
OSC52 sends copied text to the client terminal, not just the sandbox clipboard.
The terminal and every intermediary must support OSC52 clipboard writes.
See the [upstream environment-variable reference](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/environment-variables.md#pi-process-configuration).

The canonical AGRO `.zshrc` exports this default only in interactive shells with a nonempty `HERDR_PANE_ID`.
AGRO preserves explicit values, including `0`, `1`, and an empty value.
`PI_CLIPBOARD_OSC52=0` disables this AGRO default, not Pi's automatic SSH or headless fallback.

AGRO does not overwrite `.zshrc` in persistent homes, so existing installations do not receive this default automatically.
In an existing shell or custom home, launch Pi inside the sandbox with OSC52 forwarding:

```bash
PI_CLIPBOARD_OSC52=1 pi
```

For future shells in a custom home, add this opt-in snippet to that home's `.zshrc`:

```zsh
if [[ -o interactive && -n "$HERDR_PANE_ID" && ${+PI_CLIPBOARD_OSC52} == 0 ]]; then
  export PI_CLIPBOARD_OSC52=1
fi
```

To verify end-to-end copying, copy text in Pi and paste into an application on your computer.
Do not use sandbox `xclip` as proof of client clipboard delivery.
The [regression tests](../../.agro/scripts/__tests__/herdr-default.test.ts) source the canonical `.zshrc` in isolated zsh processes.
These tests verify environment defaults, not actual clipboard delivery.

## Upstream

See [`@earendil-works/pi-coding-agent` on npm](https://www.npmjs.com/package/@earendil-works/pi-coding-agent).
The upstream [earendil-works/pi](https://github.com/earendil-works/pi) repository contains documentation and configuration guidance.

## Default packages

AGRO loads these project-local Pi packages from `.pi/settings.json`:

- [`@tintinweb/pi-subagents`](https://pi.dev/packages/@tintinweb/pi-subagents) — Claude Code-style sub-agent commands, including FleetView (`/agents` → Settings → Fleet view).
- [`@tintinweb/pi-tasks`](https://github.com/tintinweb/pi-tasks) — task tracking with `TaskCreate`, `TaskList`, `TaskGet`, `TaskUpdate`, `TaskOutput`, `TaskStop`, `TaskExecute`, and a `/tasks` menu.
- [`@narumitw/pi-goal`](https://pi.dev/packages/@narumitw/pi-goal?name=goal) — `/goal <task>` mode that keeps Pi working until it verifies completion. Use `/goal pause`, `/goal resume`, or `/goal clear`.
- [`@narumitw/pi-codex-usage`](https://github.com/narumiruna/pi-extensions/tree/main/extensions/pi-codex-usage) — `/codex-status` plus a statusline for ChatGPT Codex subscription usage.
- [`@trevonistrevon/pi-loop`](https://pi.dev/packages/@trevonistrevon/pi-loop?name=monitor) — `MonitorCreate`/`MonitorList`/`MonitorStop` for background commands, and `/loop`/`LoopCreate` for scheduled or event-triggered follow-up prompts.
- [`@guwidoe/pi-prompt-suggester`](https://github.com/guwidoe/pi-prompt-suggester) — ghost-text prompt suggestions after assistant completions; configure with `/suggesterSettings`.
- [`@ff-labs/pi-fff`](../integrations/pi-fff.md) — fast file search (`ffgrep`, `ffind`); see the integration page for detail.
- [`cc-safety-net`](https://github.com/kenryu42/cc-safety-net) `2.6.8` — destructive-command and secret-path protection; see [Security considerations](../security-considerations.md#3-destructive-command-guard--enforced).
- [`@juicesharp/rpiv-ask-user-question`](https://www.npmjs.com/package/@juicesharp/rpiv-ask-user-question) `2.15.0` — structured decisions through `ask_user_question`, with terminal choices and custom answers.

Review project package declarations before granting project trust.
After you trust the project, Pi installs and loads the pinned packages from `.pi/settings.json`.
AGRO also auto-loads project-local extensions from `.pi/extensions/`.

These project Pi settings belong to this checkout.
`agro vendor` does not ship these settings because `.agro/manifest.json` has an empty `rootInclude` list.

Outside this project, load a package manually with `pi -e npm:<package>`.

### Reconcile package updates

After updating `.pi/settings.json`, run `pi update --extensions` from the trusted project directory inside the sandbox:

```bash
pi update --extensions
```

Exact pins do not advance to the latest release. The update command skips pinned packages.
To install the declared Subagents version without updating other pins, run:

```bash
pi install --local npm:@tintinweb/pi-subagents@0.20.0
```

To install the declared safety guard version, run:

```bash
pi install --local npm:cc-safety-net@2.6.8
```

To install the declared question package without updating other pins, run the command below from the trusted project directory inside the sandbox:

```bash
pi install --local npm:@juicesharp/rpiv-ask-user-question@2.15.0
```

Start a new Pi session to load the installed versions.
Do not reload the running advisor session solely to activate or verify these packages.

The Goal `0.54.8`, Loop `0.7.15`, and Subagents `0.20.0` pins remove their TypeBox dependency warnings.
Subagents requires Pi `>=1.1.0`; [PR #384](https://github.com/tintinweb/pi-subagents/pull/384) supersedes the closed, unmerged PR #359.
Subagents still declares non-wildcard Pi host peers (`>=1.1.0`), contrary to Pi's wildcard-peer guidance.
Pi `1.1.0` checks runtime dependencies, not those peer ranges, when reporting this warning.
Tasks `0.7.0` still declares TypeBox as a runtime dependency and emits the warning.
Track its fix in [pi-tasks PR #67](https://github.com/tintinweb/pi-tasks/pull/67).
These warnings describe package manifests; they do not establish a runtime failure.

## Structured questions

In the terminal, `ask_user_question` presents choices and accepts a custom answer.
Press Esc to cancel the question dialog.
Cancellation returns `cancelled: true` instead of an answer.
In RPC mode, the package uses native select and input dialogs instead of the custom terminal UI.
Without a UI, including print and JSON modes, the package removes `ask_user_question` from the active tools.
The package needs no additional configuration.

## Monitor and loops

```text
MonitorCreate command="tail -n0 -f build.log" description="Watch build"
MonitorList
MonitorStop monitorId="1"
LoopCreate trigger="5m" prompt="Check if the build passed"
LoopList
```

Prefer Monitor over a raw shell `while`/`sleep` loop for CI polling, long downloads, training jobs, and log tails.

## Task lifecycle state

Pi has no `Stop` hook for the task lifecycle. Claude Code and Codex block an early stop through `.agro/hooks/task-next-stop.sh`. In Pi, the operator or the agent runs the state script by hand before the session stops:

```bash
bash .agro/skills/delegate/scripts/next.sh
```

The first line holds the state. The second line holds the next action. Do the action, then run the script again. Stop only at `none`, `done`, or `blocked <reason>`.

## Task tracking

The default task runtime state lives under the gitignored `.pi/tasks/` directory. Set `PI_TASKS=off` to disable task tracking, or `PI_TASKS=<named-list>` to select a named list.

## Slack integration

`agro gateway pi` loads the **pi-messenger-bridge** npm package in your current Herdr terminal (foreground), or in the opt-in `client-slack-pi` tmux session when `--headless` is passed.
Pass `--session <id|path>`, `--resume [id|path]` (`-r`), or `--continue` (`-c`) to reattach to an existing Pi session.
See [Slack integration](../integrations/slack.md) for setup, pre-launch checks, and `agro gateway pi` commands.

## Optional Langfuse observability

See [Langfuse → Pi](../integrations/langfuse.md#2-pi) for the plugin and the `agro config langfuse` wizard.
