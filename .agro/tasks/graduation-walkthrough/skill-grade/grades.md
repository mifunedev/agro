# Grades — spec-agro-skill.md

Artifact: `.agro/tasks/graduation-walkthrough/spec-agro-skill.md` on branch `task/grade-sandbox-spec`. Evidence base: `fd4ad46e9d261e67677c35f9644dbb305d2db107`. Council: 5 workers × 1 batch, `--persona`, `--rounds 3`.

## Round 0 (rubric v1)

Artifact: `.agro/tasks/graduation-walkthrough/spec-agro-skill.md@74c7e3a45ad1c53a49cd3665dfd3ba81999ee6d6`. Rubric: v1 at `74c7e3a45ad1c53a49cd3665dfd3ba81999ee6d6`.
Personas: G1 skill author · G2 routing and eval engineer · G3 operator who must accept the design · G4 E10 implementer · G5 citation auditor from `personas.md` at `74c7e3a45ad1c53a49cd3665dfd3ba81999ee6d6`
Edits since the previous round: none (baseline). The pinned revision holds the approved decisions and the trigger-eval decision (commit `6e1e372d`).
Graders so far: 5

| Grader | Batch | Total |
| --- | --- | ---: |
| R0-G1 | 1 | 0.753 |
| R0-G2 | 1 | 0.726 |
| R0-G3 | 1 | 0.730 |
| R0-G4 | 1 | 0.771 |
| R0-G5 | 1 | 0.729 |

```
n: 5
mean: 0.742
min: 0.726
max: 0.771
sd: 0.020
```

Arithmetic check: all ok. No outlier (median 0.730; the largest distance is R0-G4 at 0.041).
Mean per criterion: C1 0.950 · C2 0.684 · C3 0.770 · C4 0.845 · C5 0.530 · C6 0.640 · C7 0.780 · C8 0.904 · C9 0.730 · C10 0.720
First-gap counts: C5 3/5, C2 2/5
Top gaps: C5 (0.12 × 0.470 = 0.056), C2 (0.16 × 0.316 = 0.051), C6 (0.12 × 0.360 = 0.043), C3 (0.12 × 0.230 = 0.028), C4 (0.12 × 0.155 = 0.019), C10 (0.07 × 0.280 = 0.020), C7 (0.09 × 0.220 = 0.020)
Verified findings:
- V1 C2: `link-providers.sh:29-32` defines `retired_links` (`.pi/skills`, `.codex/skills`), which the script retires; the spec cites them as live links — link-providers.sh:23-32 at fd4ad46e.
- V2 C8/C2: the one-release alias is decision 4 (spec-agro.md:127), not decision 14 — spec-agro-skill.md:62.
- V3 C2: Shared safety source cited as `validate-agro/SKILL.md:22-36` and `24-36`; line 22 is the heading — validate-agro/SKILL.md:22-23 at fd4ad46e.
- V4 C5: files that restate `agro hands` have no fate: AGENTS.md (4 lines), README.md (3), 17 `docs/*.md` files besides lifecycle-commands.md, `.agro/scripts/__tests__/remote-sandbox-adapters.test.ts:50-55, 133-153` (asserts the console.sh calls that E10 renames), `hooks.test.ts`, `tier-banner.test.ts`, `install.test.ts`, `provision-python.test.ts`, and CLI tests — `git grep -c 'agro hands' fd4ad46e -- AGENTS.md README.md 'docs/*.md' '.agro/scripts/__tests__/*.ts' '.agro/cli/src/**/*.test.ts'`. Also `validate-agro/references/rationale.md:46` (`agro shell`, decision 16) and `ste/SKILL.md:134` (`agro restart`).
- V5 C10/C3: the route `hands` and owner `agro-hands` rename in `sandbox-routing/cases.json` is left open ("unless E10 renames them") — spec-agro-skill.md:181; helpers/sandbox-routing.ts:18-19.
- V6 C6: criteria 2 and 8 are not runnable commands; no criterion runs the changed vitest suites (agro-skill, validate-agro-skill, skill-triggers, remote-sandbox-adapters).
- V7 C7: the routing replay has no call cap or cost cap of its own; precedent costs 9.2444, 9.2968, 10.1073 USD for 17 cases — tiered-nodes/evidence/replay.md:3, replay-2.md:3, phase-2-replay.md:3; helpers/sandbox-routing.ts:20 (R1-R17).
- V8 C4: the trigger "an agro CLI command" also catches `agro tool`, `agro harness`, `agro auth`, `agro config`, which Out of scope leaves with other skills; the draft neither excludes nor routes them. The draft is not checked against the builder name form and the 1,536 listing limit (builder/references/skill.md:76-77).
- V9 C3: skill decisions 2 and 5 name no rejected alternative; skill decision 3 says "deletes" while Retirement uses `git mv`; the Status line says the operator approved each item while item 6 is settled from the sources.
- V10 C9: the eval size, cap, and near-miss rows repeat across skill decision 6, Validation, the replay section, and Tradeoffs.
- V11 C8: decision 16 (`agro shell` and `agro destroy` aliases) is not addressed in the skill scope.
Rejected findings: none
Decision: continue

Fix brief, round 1: rubric v1. Targets: C5, C2, C6, C3, C10, C7, C4, C9.
Verified findings: V1–V11 above, with their source locations.
Owned write path: `.agro/tasks/graduation-walkthrough/spec-agro-skill.md` (and the E10 row of `spec-agro.md` only if a change there is needed for consistency).
Growth allowed: V4 (an inventory of the omitted files and their fate), V6 (runnable criteria), V7 (replay caps). Offset growth with V10 (remove repetition).
Result: commit `b46da887`. V1–V11 done; no finding skipped. New skill decision 7 (fixture names: route `hands` stays, owner `agro-hands` becomes `agro-node`, trigger-fixture key `hands` becomes `agro`). Criteria 2 and 8 runnable; criteria 9 and 10 added. Replay caps: 17 calls, 12 USD, one run. Draft description 768 characters, scoped to `agro node`, `agro app`, `agro domain`.
Words: 3708 → 4342. Growth beyond V4, V6, V7 comes from V5 (a new decision the brief asked for) and V8 (the exclusion clause and the limit check); the advisor accepted it as mapped to brief targets. ste-check exit: 0.
