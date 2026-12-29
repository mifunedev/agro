# Changes of #1887 to review against the vision

Base before #1887: `207934a3`. After #1887: `5d1a8977`. Read each change with `git diff 207934a3 5d1a8977 -- <path>`.

| ID | Change | Paths under `.agro/skills/` |
|---|---|---|
| V1 | Side-effect rule: four counting rulings (reach, handoff, an instruction is a step, a request that stores nothing) | `skill-builder/SKILL.md` § Side-effect rule |
| V2 | Side-effect rule: `escalate` is the only exception | `skill-builder/SKILL.md` § Side-effect rule |
| V3 | Side-effect rule for existing skills: a skill that another skill or an unattended workflow must start stays automatic, with a report of an open decision | `skill-builder/SKILL.md` § Side-effect rule |
| V4 | Flag `disable-model-invocation: true` on `release` | `release/SKILL.md` |
| V5 | Flag on `rsi`, with the new text of the tracked path | `rsi/SKILL.md` |
| V6 | Flag on `supervisor`, with the new text for `prd.json` | `supervisor/SKILL.md` |
| V7 | Flag on `validate-agro` | `validate-agro/SKILL.md` |
| V8 | Flag on `explainer-video` | `explainer-video/SKILL.md` |
| V9 | Flag on `behavioral-training` | `behavioral-training/SKILL.md` |
| V10 | Removal of the flag from `compact-handoff` | `compact-handoff/SKILL.md` |
| V11 | Split of `architect`: the skill proposes the record and writes no issue | `architect/SKILL.md` |
| V12 | Split of `audit` into `audit` and `audit-apply`, with `scripts/validate-args.sh`, and `/audit drift` without a fetch | `audit/`, `audit-apply/` |
| V13 | Split of `health-check` into `health-check` and `health-check-reclaim` | `health-check/`, `health-check-reclaim/`, `supervisor/SKILL.md` § Resource guard |
| V14 | Split of `recover` into `recover` and `recover-execute` | `recover/`, `recover-execute/` |
| V15 | Split of `prd`: the task setup moved to `/delegate`, with § Find the task checkout and § Set up the task | `prd/SKILL.md`, `delegate/SKILL.md`, `git/SKILL.md` § Draft PR for a task |
| V16 | Deferrals: agent-browser, agro, cloudflared, delegate, git, grade, herdr, langfuse, spec, and worktrees still break the rule, and stay automatic | `.agro/tasks/skill-side-effect-audit/gate.md`, `audit.md` |

The measured facts of #1887 are in `.agro/tasks/skill-side-effect-audit/gate.md` and `triggers.md`.
