# Vision review of the #1887 changes

Standard: `AGENTS.md` at `5d1a8977`. Changes: `vision-changes.md`. Three graders in 1 batch, no other round at the same time. Reports: `reports/vision/`. Prompt: `evidence/vision-prompt.md`. The verdict is the majority. Each path without a folder is in `.agro/skills/` at `5d1a8977`.

| ID | Change | G1 | G2 | G3 | Verdict | Agreement |
|---|---|---|---|---|---|---|
| V1 | Counting rulings | revise | aligned | revise | **revise** ruling 3 only | 2 of 3 |
| V2 | `escalate` is the only exception | revise | revise | revise | **revise** | 3 of 3 |
| V3 | Caller rule for existing skills | revise | revise | revise | **revise** | 3 of 3 |
| V4 | Flag on release | aligned | aligned | aligned | **aligned** | 3 of 3 |
| V5 | Flag on rsi | revert | aligned | revert | **revert** the flag | 2 of 3 |
| V6 | Flag on supervisor | revert | aligned | revert the flag | **revert** the flag, keep the `prd.json` text | 2 of 3 |
| V7 | Flag on validate-agro | aligned | aligned | aligned | **aligned** | 3 of 3 |
| V8 | Flag on explainer-video | revert | revert | revert | **revert**, moot here after the move | 3 of 3 |
| V9 | Flag on behavioral-training | aligned | aligned | aligned | **aligned**, moot if removed | 3 of 3 |
| V10 | No flag on compact-handoff | aligned | aligned | aligned | **aligned** | 3 of 3 |
| V11 | architect proposes the record | aligned | aligned | aligned | **aligned** | 3 of 3 |
| V12a | `/audit drift` without a fetch | revert | revert | revert | **revert** | 3 of 3 |
| V12b | `audit-apply` as a second skill | fold back | keep | fold back | **revise**: fold into audit | 2 of 3 |
| V13 | `health-check-reclaim` as a second skill | revise | revise | revise | **revise**, moot if removed | 3 of 3 |
| V14 | `recover-execute` as a second skill | fold back | keep | fold back | **revise**: fold into recover, keep the new guards | 2 of 3 |
| V15 | Task setup moves to `/delegate` | revise | revise | revise | **revise** the checkout parser only | 3 of 3 |
| V16 | Ten deferrals | revise | revise | aligned | **revise** through V2 and V3, no edit of its own | 2 of 3 |

## Reasons and evidence

- **V1.** Ruling 3 makes a sentence about a PR body equal to a deploy (`skill-builder/SKILL.md:68`). It is the direct ground for the flag on explainer-video (`explainer-video/SKILL.md:187-188`). Rulings 1, 2, and 4 are correct (`skill-builder/SKILL.md:64-69`).
- **V2.** "The only exception" (`skill-builder/SKILL.md:78-80`) is not true. The next paragraph keeps more skills automatic (`:86-87`), and `.agro/tasks/skill-side-effect-audit/audit.md:33-34` counts ten.
- **V3.** The caller test protects unattended work (`gate.md:20-22` of #1887). But it covers only an existing skill, and it reports a settled mode as an "open decision" (`skill-builder/SKILL.md:86-87`). `AGENTS.md` says: do not turn findings into backlog.
- **V4.** The push starts the public release (`release/SKILL.md:163-168`). No skill runs `/release`.
- **V5.** A run stops when an input is missing (`rsi/SKILL.md:50`), so an accidental start is improbable. The flag made a workaround of a second stop and a special approval (`rsi/SKILL.md:332-342`). G2 disagrees: a run starts many workers, so one typed command is proportionate.
- **V6.** `/herdr` stays automatic and starts agents (`herdr/SKILL.md:118-125`), so the flag hides the safeguards and not the effect. Advisor evidence: up to 2026-12-27, agents started `/supervisor` 4 times with the Skill tool, and nobody typed it (`evidence/usage.md:51`). The flag stops the only recorded form of start. G2 disagrees: the skill starts agents in bypass mode (`supervisor/SKILL.md:241-245`).
- **V7.** Each run creates billable VMs (`validate-agro/references/validation.md:26`).
- **V8.** The skill renders local files. The flag prevents no recorded failure (`explainer-video/SKILL.md:187-188`, `:235-238`).
- **V9.** The workflow stops at operator review gates (`behavioral-training/SKILL.md:40-44`), so the flag costs little.
- **V10.** The skill prints text only (`compact-handoff/SKILL.md:18-19`).
- **V11.** One changed step, and no new skill (`architect/SKILL.md:111-113`).
- **V12a.** A fetch changes only remote-tracking refs. The replacement parses `FETCH_HEAD`, adds `unknown` states, and makes the operator fetch (`audit/references/drift.md:5-57`, `audit/references/full.md:15`). An unattended check cannot refresh its evidence.
- **V12b.** Before #1887, each GitHub write already needed an explicit action, an exact preview, and a confirmation (`207934a3:audit/SKILL.md:102-103`, `207934a3:audit/references/prs.md:20`). The split adds a skill of 121 lines and a validator of 65 lines. No caller uses the actions.
- **V13.** The old skill pruned the build cache without a question (`207934a3:health-check/SKILL.md:135-144`). That repair is right. The second skill moves text, and 0 of 3 answers to a prune request named it (`triggers.md:17` of #1887).
- **V14.** The old text already needed an explicit operator request (`207934a3:recover/SKILL.md:180-184`). Now the skill refuses that request and asks for a typed command (`recover/SKILL.md:176-178`). The new stop and failure rules are real repairs (`recover-execute/SKILL.md:27-34`, `:47-55`, `:67-69`).
- **V15.** The move gives the setup one owner and stays automatic (`prd/SKILL.md:234-238`, `delegate/SKILL.md:163-183`). The inline parser and its result classes are too much for the problem (`delegate/SKILL.md:131-161`).
- **V16.** The ten skills must stay automatic (`gate.md:54-57`, `:70-75` of #1887). The label "still break the rule" is wrong. The record of a finished task gets no edit.

## Conflict that the graders missed

The rule still says: one side effect or more sets the flag (`skill-builder/SKILL.md:71-74`). The edits of V2 and V3 alone add only the caller exception. With them alone, supervisor, rsi, audit, and recover break the rule again after V5, V6, V12b, and V14. So the split verdicts need one more rule edit.

## Packages for the operator

**Package 1, the clear results.** Rule edits V1, V2, and V3. Revert V12a. Simplify the parser of V15. The flags on supervisor and rsi stay, and audit-apply and recover-execute stay.

**Package 2, recommended.** Package 1 and the split verdicts: remove the flags of V5 and V6, and fold audit-apply and recover-execute back with their useful guards. The rule changes from an effect count to this text:

> Set `disable-model-invocation: true` when a wrong start causes an external or irreversible effect, and nothing in the skill stops that effect first. A required argument, an explicit operator request, or a confirmation before the effect is such a stop. If another skill or an unattended session must start the skill, keep it automatic and gate the effect inside the skill. `escalate` is an example.

Under this text, `release` and `validate-agro` keep the flag.

Points for the decision:

- The operator approved the rulings of V1 and V2 for #1887. Both packages change them.
- `recover-execute` is on the keep list. Package 2 keeps its function and its guards and removes its separate folder. This needs explicit approval.
- Package 2 returns one risk: a model can start a supervisor or an rsi run without a typed command.
- No edit of either package touches a hash-pinned file, so neither needs a paid replay.

## Limits

- The three graders are the same model family.
- The effect of the flag in Codex, in Pi, and in an interactive session is not measured.
- No grader found a recorded incident of an unrequested start. That does not prove that none occurred.
