# Grades: hillclimb of the `builder` skill

Command shape: `/grade .agro/skills/builder --rubric .agro/tasks/builder-rubric/rubric.md --workers 5 --batches 2`.

In this file, `SKILL.md` and `references/` are paths in `.agro/skills/builder/`. Each round names the revision of its line numbers.

## Round 0 (rubric v1)

The baseline is Round 0 of `.agro/tasks/builder-rubric/grades.md`. This task does not repeat it. The artifact is `.agro/skills/builder@eae6f0bfa56fa1ed787b462b053cfc0350108f19`, and the ten reports are in `.agro/tasks/builder-rubric/reports/r0/`.

- Totals: 0.523, 0.519, 0.505, 0.523, 0.519, 0.512, 0.520, 0.523, 0.519, 0.521.
- Statistics: n 10, mean 0.518, min 0.505, max 0.523, sd 0.006. No outlier.
- Mean per criterion: C1 0.833 · C2 0.843 · C3 1.000 · C4 0.700 · C5 0.364 · C6 0.256 · C8 0.628 · C9 0.259 · C10 0.275 · C11 0.000 · C12 0.400 · C13 1.000 · C14 0.750 · C15 0.500

Fix brief, round 1: rubric v1. Targets: C11, C5, C6, C9, C10, C12, C8, C4, C1, C15, C2, C14.
Verified findings, at `eae6f0bf`:

1. `SKILL.md:95-108` checks files and links only. No text runs the finished skill on a task (C11).
2. `references/skill.md:77` permits 1,536 characters for `description` with `when_to_use`. The specification permits 1024 for `description`. `references/command.md:69` gives no limit and no format (C5).
3. No text tests a trigger. `references/skill.md:93-94` asks for trigger examples only (C6).
4. No text names gotchas, a workflow checklist, or a default instead of a menu. The other patterns have no condition of use (C9).
5. `references/command.md:112-119` has partial script rules. `references/skill.md:125-126` has fewer (C10).
6. No text gives a validator command, a fix, a rerun, or a pass condition (C12).
7. No text gives the 5000-token limit, moderate detail, or skill-root-relative paths. Only `references/skill.md:104` says when to load a file (C8).
8. Nine of the first 10 prohibitions have no reason. `SKILL.md:66-67` and `references/command.md:115` give a choice with no rule (C4).
9. `SKILL.md:11` has commas between the `allowed-tools` entries (C1).
10. No report lists the decisions that stay open for the operator (C15).
11. The description names no context by user need and no adjacent task (C2).
12. `SKILL.md:59-61` says that `.codex/` and `.pi/` expose skills. `.agro/scripts/link-providers.sh:32-35` retires both links (C14).
13. For C12, the PyPI package `skills-ref` 0.1.1 has the executable `agentskills`, not `skills-ref`. `uvx --from skills-ref==0.1.1 agentskills validate <skill-dir>` exits 0 for `ste` and exits 1 for `builder`, only because `argument-hint` is a client extension field. The text must state how to read that result.

Owned write path: `.agro/skills/builder/SKILL.md` and `.agro/skills/builder/references/`.
Growth allowed: findings 1, 3, 4, 5, 6 need new sections, and findings 2, 7, 8, 10, 11, 13 need added sentences, because `builder` has no text on these topics. Keep the total below 5400 words.
