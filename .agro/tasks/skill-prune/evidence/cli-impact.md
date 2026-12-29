# CLI, test, and doc impact of each removal

Read at `5d1a8977`. No verdict needs a new, renamed, or removed `agro` verb. `docs/lifecycle-commands.md` names no removed skill.

| Skill | `.agro/cli/` files | CLI tests | Other files | Does the CLI cover the behavior? | Verb change |
|---|---|---|---|---|---|
| langfuse | none | none | `.agro/skills.lock:80`, `docs/integrations/langfuse.md:367-370`, `behavioral-training-docs.test.ts:63,104-106` | Different scope. `agro config langfuse` and `agro langfuse apply` set up tracing and stay. The skill reads traces and vendor docs | none |
| behavioral-training | none | none | `docs/integrations/langfuse.md:335-508`, `rsi/SKILL.md:14`, 9 `behavioral-training-*` tests, their fixtures, `unrequested-action-replay.test.ts` | No. The analysis is lost. `agro config langfuse` stays | none |
| t3 | none for option A | none for option A | `docs/connecting.md`, `docs/harnesses/overview.md`, `docs/harnesses/t3code.md`, `t3-code.test.ts`, `hermes-links.test.ts:121,126`, `link-providers.sh:11,22`, `protected-paths.txt`, `audit/probes/context/probe-sandbox.md:3`, and 3 pinned `/agro` files | In part. See below | none for option A |
| typesafe-ai | `src/lib/secrets.ts:20,28` | `src/lib/__tests__/secrets.test.ts:45,64` | `.agro/scripts/typesafe.mjs` and its test, both Compose files, `.example.env:118-127`, `docs/configuration.md:43,214,221-222`, `sandbox-privilege-boundary.test.ts:32`, `ci-harness.yml:128` | No. `agro secret set TYPESAFE_API_KEY` serves only this skill, so the key goes too | none. `agro secret` accepts one key less |
| health-check, health-check-reclaim | none | none | `link-providers.sh:21`, `hermes-links.test.ts:125`, `protected-paths.txt:25-26`, `audit/references/full.md:17` and its `--health-target` option | No. `/supervisor` § Resource guard covers the basic memory and cache check | none |
| state-machines | none | none | `ci-harness.yml:128` | No | none |
| explainer-video | none | none | none | No. The skill moves to `ryaneggz/pages` | none |

Each removed skill also gets an entry in `.agro/manifest.json` `retire`, so `agro` removes it from an existing checkout.

If behavioral-training goes, `.agro/tasks/langfuse-behavioral-training/replay/build-fixture.mjs:7` and `.agro/tasks/unrequested-action-replay/replay/build-fixture.mjs:7` import a missing file. These are records of finished tasks, and only the removed tests run them.

## t3: the script against the CLI

| Behavior of `t3-code.sh` | `agro` today |
|---|---|
| `start`: `t3 serve` in tmux | No. `agro harness install` lists `t3code` as on-demand (`catalog.ts:259-268`) and does not start it |
| `stop`, `status`, `logs`, `url`, `attach` | No. Plain tmux commands do the same |
| `pair` on the local address | No. `npx t3@latest pair` does the same |
| `pair` for a phone | Yes: `agro tool setup t3-mobile pair` (`t3-mobile.ts:88-98`) |
| `doctor`: Node version, tools, and port | No. `docs/harnesses/t3code.md:15-19` gives the Node check |
| Removal of the `HERDR_*` variables before the start | No. The fallback command in `t3code.md:68` misses it |
| Log with mode 0600, because it holds a pairing token | No. The fallback command writes `/tmp/agent-t3code.log` with the default mode |

`agro node create --t3` turns on T3 on a console node. It is a different function.

- **Option A, recommended.** No CLI change. `docs/harnesses/t3code.md` gets one tmux start command that removes the `HERDR_*` variables and writes no log file, so the token stays out of `/tmp`. `docs/connecting.md` § tmux session names becomes the owner of the tmux convention, which `t3/references/sandbox-processes.md` holds now.
- **Option B.** Add start, stop, status, and pair actions to `agro`, with tests and a new row in `docs/lifecycle-commands.md`. This moves about 295 lines of shell into the CLI for a skill with no typed or Skill tool use in the records.
- Both options need the paid replay of about 13 USD, because `agro/SKILL.md:14`, `agro/references/harness.md:7`, and `agro/references/tool.md:34` name `/t3`.
