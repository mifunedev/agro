# Manual review: cli-help-docs-truth

- Date: 2026-12-27 (UTC)
- Branch: `bug/1858-cli-help-docs-truth`
- HEAD: `442f4d2f`
- Directory: `.worktrees/bug/1858-cli-help-docs-truth`

## Build the CLI

`pnpm --dir .agro/cli run build`

```text
> @mifune/agro@0.56.0 build /home/sandbox/harness/.worktrees/bug/1858-cli-help-docs-truth/.agro/cli
> node build.mjs


  dist/agro.js  556.2kb

⚡ Done in 23ms
exit=0
```

## Top-level help

`node .agro/cli/dist/agro.js --help`

```text
agro — AGRO CLI (v0.56.0)

Usage:
  agro config <args...>       Read and write agro.json (show|set), or run a wizard
  agro secret <args...>       Read and write the gitignored root .env (set|get|list)
  agro langfuse <args...>     Render, check, or disable Langfuse tracing files (apply|status|disable)
  agro self-upgrade           Upgrade the installed agro CLI
  agro vendor                 Vendor or upgrade the .agro/ control plane
  agro restart [name]         Restart the sandbox service
  agro compose config         Print the resolved docker compose configuration
  agro egress <args...>       Read the egress proxy log or reload its allowlist (log|reload)
  agro workspace <args...>    Create and list host AGRO workspaces (create|list)
  agro node <args...>         Manage nodes (list|create|fork|recreate|update|pause|resume|destroy|describe|exec|fetch|check|lifecycle|shell)
  agro auth <args...>         Sign in to agro-console (login|status|logout|token)
  agro harness <args...>      Install and inspect agent CLI harnesses
  agro tool <args...>         Install and inspect sandbox tooling
  agro gateway <args...>      Manage a messaging client session (pi [--headless]|hermes|openclaw|status)
  agro escalate <args...>     Send an operator escalation or clear a dedupe key
  agro clipboard <args...>    Upload file batches in the sandbox (start|stop)
  agro --version              Print version
  agro --help                 Show this help

Integrations:
  langfuse  Configure Langfuse tracing: enable, base URL, keys, segmentation, verify
exit=0
```

The `node` line lists 14 verbs:

```text
  agro node <args...>         Manage nodes (list|create|fork|recreate|update|pause|resume|destroy|describe|exec|fetch|check|lifecycle|shell)
```

## README flag check

`git grep -n -- '--docker-socket' README.md`

```text
exit=1
```

The command printed no lines.
