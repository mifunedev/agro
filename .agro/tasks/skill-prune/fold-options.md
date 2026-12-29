# Options for validate-agro

Citations refer to `5d1a8977`.

## Facts

- `/validate-agro` is manual-only (`.agro/skills/validate-agro/SKILL.md:15`). Its driver creates and destroys billable VMs.
- `/agro` is automatic. An agent must start it to choose where a build runs.
- The field `disable-model-invocation` applies to a whole skill. One reference file cannot have its own flag.
- In gate G of #1887, an agent followed a file link to a flagged skill. The agent did the steps in 3 of 3 sessions (`.agro/tasks/skill-side-effect-audit/gate.md:24`). `/agro` already links to `/validate-agro` (`.agro/skills/agro/SKILL.md:137`). The Skill tool refuses the flagged skill, but the link does not.
- `/agro` § Shared safety requires explicit operator authority before a billable create (`.agro/skills/agro/SKILL.md:31-33`). `/validate-agro` uses the same section.
- `/agro` `SKILL.md` has 139 lines, and its test permits 140 (`.agro/scripts/__tests__/agro-skill.test.ts:45`). The same test forbids validation terms in the description (lines 39 to 41).
- A combined skill existed before. #1730 split it into `/hands` and `/validate-agro` on 2026-12-05.
- 13 files are hash-pinned (`.agro/scripts/__tests__/helpers/sandbox-routing.ts:5-19`). 5 of them are in `validate-agro`. An edit or a move of one file needs one paid replay of 17 cases. The last replay cost 13.11 USD.
- Callers of the folder: `docs/lifecycle-commands.md:29`, `.github/workflows/ci-harness.yml:128`, `.agro/skills/agro/SKILL.md:15` and `:137`, and 7 test files or helpers (`evidence/callers.md` § validate-agro).

## Option separate

Make no edit. `/validate-agro` stays a manual-only skill with 16 files. The operator types `/validate-agro`. No replay is necessary.

## Option fold

1. Move `references/`, `scripts/`, `adapters/`, and `checks/` of `validate-agro` into `.agro/skills/agro/`.
2. Move the route table and the file links of `validate-agro/SKILL.md` (68 lines) to `.agro/skills/agro/references/validation-index.md`.
3. Add one line to `/agro`: "Only when the operator types `/agro validate`, read `references/validation-index.md`. Do not start validation from another request."
4. Delete the folder `validate-agro`. Add `skills/validate-agro/**` to `retire` in `.agro/manifest.json`.
5. Update the callers and the tests in § Facts, and run one paid replay.

The result has one skill fewer in the list. The guard against an automatic start changes from the refusal of the Skill tool to one line of text.
