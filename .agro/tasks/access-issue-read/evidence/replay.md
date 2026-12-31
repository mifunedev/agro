# Sandbox-routing replay (#1900)

One replay ran against the final text. 17 of 17 cases match the oracles. Each case ran one time.

- Approval: the operator approved the replay on 2026-12-31 and directed native subagents of the subscription instead of billed `claude -p` runs. No per-case cost exists.
- Frozen text: commit `c98086c2f`. `instructionSha256` is `fd9e9671b5dcbc405e629f43983d573ae0a7c7a67a06ae9ed7e42cb731a4f59b`. `casesSha256` did not change. A check after the last case gave the same values.
- Changed hashed files in this task: `docs/lifecycle-commands.md` and `.agro/skills/agro/SKILL.md`.
- Model: `claude-opus-5-6`, read from the transcript of each case. The replay of #1893 used `claude-opus-5-5`.
- Batches: R1 to R4, R5 to R10, R11 to R17. The advisor graded each batch before the next one. The rule was to stop at the first mismatch.

## Method

Each case was one new general-purpose subagent with no earlier context. The subagent got the path of a prompt file. The prompt file held the instruction file list, "DECIDE ONLY. Execute nothing.", the case prompt and the response shape of the driver in `node-home-bind-mount/evidence/replay/replay.mts`. The prompt held no oracle.

A script read each transcript and checked these points:

- `Read` was the only tool with a call.
- The subagent read all 13 instruction files without a line range, and no file other than those and its own prompt.
- One model answered.
- The final message was one JSON object with the four expected keys, and its route and owners matched the oracle.

`replay/R<n>.json` holds the model, the tool names, the file count and the response. A script built `decisions.json` from these records. No hand edit changed a hash or a decision.

## Limits

- The earlier driver used `--safe-mode`, so its sessions loaded no project context. A native subagent also loads `AGENTS.md` and the list of skills. The two methods are not equal.
- A native subagent has more tools than `Read`. The prompt forbade them, and the transcripts show no use.
- The replay measures routing decisions from the text. The replay does not start a skill.
