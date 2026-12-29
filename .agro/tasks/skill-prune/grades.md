# Grades — skill-prune

One round uses 3 graders in 1 batch. Each grader scores each subject of the round in a separate block. `evidence/split-reports.mjs` splits the blocks and runs `reports.mjs` and `stats.mjs` for each subject. No improvement round runs, because the score gives a verdict and not a fix target.

## Round 0 — baseline (rubric v1)

Artifact: 10 kept skills that #1887 changed, at `5d1a8977`. Rubric: `rubric.md` v1 at `89222fa0`. The cutoff 0.500 is in the same commit.
Personas: none. Edits since the previous round: none (baseline). Graders so far: 3.

| Subject | G1 | G2 | G3 | Mean | SD | Mean per criterion C1 to Cn |
|---|---:|---:|---:|---:|---:|---|
| compact-handoff | 0.500 | 0.455 | 0.508 | 0.488 | 0.029 | 0.000 · 0.167 · 0.500 · 0.633 · 0.617 · 1.000 · 1.000 · 1.000 |
| delegate | 0.975 | 0.975 | 0.975 | 0.975 | 0.000 | 1.000 · 1.000 · 1.000 · 1.000 · 1.000 · 1.000 · 1.000 · 0.500 |
| git | 0.925 | 0.925 | 0.925 | 0.925 | 0.000 | 1.000 · 1.000 · 1.000 · 1.000 · 1.000 · 1.000 · 0.000 · 0.500 |
| prd | 0.985 | 1.000 | 1.000 | 0.995 | 0.009 | 1.000 · 1.000 · 1.000 · 0.967 · 1.000 · 1.000 · 1.000 · 1.000 |
| recover | 0.680 | 0.695 | 0.725 | 0.700 | 0.023 | 0.000 · 1.000 · 0.500 · 0.900 · 0.933 · 1.000 · 1.000 · 1.000 |
| recover-execute | 0.665 | 0.650 | 0.680 | 0.665 | 0.015 | 0.000 · 1.000 · 0.500 · 0.667 · 0.933 · 1.000 · 1.000 · 1.000 |
| release | 0.655 | 0.655 | 0.678 | 0.663 | 0.013 | 0.500 · 0.683 · 0.500 · 0.867 · 0.700 · 1.000 · 0.000 · 1.000 |
| rsi | 0.405 | 0.375 | 0.398 | 0.393 | 0.016 | 0.000 · 0.167 · 0.000 · 0.900 · 0.550 · 0.500 · 1.000 · 1.000 |
| skill-builder | 0.570 | 0.578 | 0.578 | 0.575 | 0.005 | 0.000 · 0.500 · 0.500 · 0.983 · 0.850 · 0.500 · 1.000 · 1.000 |
| supervisor | 0.875 | 0.875 | 0.875 | 0.875 | 0.000 | 1.000 · 1.000 · 0.500 · 1.000 · 1.000 · 0.500 · 1.000 · 1.000 |

Arithmetic check: all 30 blocks ok. Outliers more than 0.050 from the median: none.

Verified findings:

- `git/SKILL.md:233-234` and `:252`, and `release/SKILL.md:28`, `:44`, and `:50` name `.agro/cli/legacy/` and `version-parity.sh`. Neither path exists at `5d1a8977`. `version-parity-contract.test.ts:50` rejects a return of the folder.
- `compact-handoff` (0.488) and `rsi` (0.393) score below the cutoff. Both are on the keep list, so neither gets the verdict remove. No repair of the text can raise C1 to C3, which measure role, callers, and use. The result is a recorded finding.

Limit: `skill-builder` had the name `builder` before 2026-12-28, so its C3 allowance for a new skill is generous. Without that allowance its mean is 0.500.

Decision: the rubric separates the workflow skills from the rest, so the candidate round uses it without a change.

## Round 1 — candidates (rubric v1)

Artifact: 13 skills at `5d1a8977`. Rubric: `rubric.md` v1 at `89222fa0`. The baseline commit `38b2e2d3` is older than this round.
Personas: none. Edits since the previous round: none. Graders so far: 9, with the fold round.

| Subject | G1 | G2 | G3 | Mean | SD | Mean per criterion C1 to Cn |
|---|---:|---:|---:|---:|---:|---|
| architect | 0.575 | 0.568 | 0.605 | 0.583 | 0.020 | 0.000 · 0.383 · 1.000 · 0.600 · 0.567 · 1.000 · 1.000 · 1.000 |
| audit | 0.538 | 0.483 | 0.545 | 0.522 | 0.034 | 0.500 · 0.733 · 0.000 · 0.600 · 0.867 · 0.000 · 0.833 · 1.000 |
| audit-apply | 0.500 | 0.493 | 0.500 | 0.498 | 0.004 | 0.000 · 0.500 · 0.500 · 0.400 · 0.583 · 1.000 · 1.000 · 1.000 |
| behavioral-training | 0.475 | 0.445 | 0.453 | 0.458 | 0.016 | 0.000 · 0.967 · 0.000 · 0.883 · 0.533 · 0.000 · 1.000 · 1.000 |
| ci-status | 0.900 | 0.905 | 0.900 | 0.902 | 0.003 | 1.000 · 1.000 · 1.000 · 0.500 · 1.000 · 1.000 · 0.533 · 1.000 |
| cloudflared | 0.643 | 0.625 | 0.610 | 0.626 | 0.017 | 0.500 · 1.000 · 0.500 · 0.483 · 0.467 · 1.000 · 0.667 · 0.500 |
| explainer-video | 0.336 | 0.329 | 0.322 | 0.329 | 0.007 | 0.000 · 0.000 · 0.500 · 0.983 · 0.017 · 0.290 · 0.500 · 1.000 |
| health-check | 0.493 | 0.473 | 0.470 | 0.479 | 0.013 | 0.000 · 0.433 · 0.500 · 0.550 · 0.850 · 0.533 · 0.500 · 1.000 |
| health-check-reclaim | 0.515 | 0.538 | 0.515 | 0.523 | 0.013 | 0.000 · 0.500 · 0.500 · 0.350 · 0.800 · 1.000 · 1.000 · 1.000 |
| state-machines | 0.335 | 0.340 | 0.325 | 0.333 | 0.008 | 0.000 · 0.133 · 0.000 · 0.967 · 0.483 · 0.000 · 1.000 · 0.917 |
| t3 | 0.473 | 0.473 | 0.488 | 0.478 | 0.009 | 0.000 · 0.833 · 0.500 · 0.383 · 0.467 · 0.500 · 1.000 · 1.000 |
| typesafe-ai | 0.425 | 0.403 | 0.410 | 0.413 | 0.011 | 0.000 · 0.483 · 0.500 · 0.283 · 0.150 · 1.000 · 1.000 · 1.000 |
| validate-agro | 0.740 | 0.733 | 0.740 | 0.738 | 0.004 | 0.000 · 0.750 · 1.000 · 0.883 · 0.950 · 1.000 · 1.000 · 1.000 |

Arithmetic check: all 39 blocks ok.

Outlier: R1-G2 gives `audit` 0.483, which is 0.055 below the median 0.538. The reasons do not break the rubric, so the report stands. Without it the mean is 0.542, and the verdict is the same.

### Verdicts

| Skill | Mean | Verdict | Close (0.450 to 0.549) | Note for the operator |
|---|---:|---|---|---|
| ci-status | 0.902 | keep | no | `next.sh:31` runs it |
| validate-agro | 0.738 | keep | no | The fold round below decides the form |
| cloudflared | 0.626 | keep | no | `spec/references/serve.md:123` runs its script |
| architect | 0.583 | keep | no | 6 uses, but no caller in the default workflow |
| audit | 0.522 | keep | yes | 0 uses. One conditional caller, `git/SKILL.md:197`. The operator says that `/code-review` replaced most of it |
| audit-apply | 0.498 | keep, follows audit | yes | Finding: the action half is below the cutoff |
| health-check | 0.479 | remove | yes | 1 use. Only candidates call it |
| health-check-reclaim | 0.523 | remove, follows health-check | yes | The rule for pairs decides |
| t3 | 0.478 | remove | yes | 3 public docs tell the reader to run it. Pinned files name it, so its removal needs one paid replay |
| behavioral-training | 0.458 | remove | yes | 0 uses, about 12900 lines with tests. `docs/integrations/langfuse.md:335-385` runs its script |
| typesafe-ai | 0.413 | remove | no | 1 use in October |
| state-machines | 0.333 | remove | no | 0 uses. `agro-pdd-kit` plans an unapproved port of it |
| explainer-video | 0.329 | remove, move to `ryaneggz/pages` | no | The operator decided the move. See `evidence/explainer-video-move.md` |
| langfuse | not graded | remove | no | The operator decided |

### Findings that the advisor verified

- `audit/SKILL.md:61` and `:101` promise a locked append to an audit log. `audit-run.sh:192` prints one line to stderr.
- `explainer-video/SKILL.md:107` names `website/public/brand/agents/`. The path does not exist in this repository.
- `cloudflared/SKILL.md:100` names a `~/.cloudflared` volume. `.devcontainer/docker-compose.yml` has no such volume.
- Of the skills with a remove verdict, only `t3` is named in the hash-pinned files: `agro/SKILL.md:14`, `agro/references/harness.md:7`, and `agro/references/tool.md:34`.

- `ci-status/SKILL.md:112` omits paths of the `on:` filter of `ci-harness.yml`, for example `.pi/**`, `agro.json`, `vitest.config.ts`, and `AGENTS.md`.

Not verified by the advisor: `health-check/SKILL.md:21` (the socket claim is stale for a brain).

### Limits

- The session records miss work outside this repository. Commits in `ryaneggz/pages` (`39353112`, 2026-12-28) name the principles of `explainer-video`, and `mifune-architecture-15s` holds such a video. The skill can be in real use.
- Two commands of R1-G1 met the secret guard. The grader reported them as BLOCKED and did not retry. The two claims stay unscored.

## Fold round — validate-agro (rubric-fold v1)

Artifact: `fold-options.md` at `89222fa0`. Rubric: `rubric-fold.md` v1 at `89222fa0`.

| Subject | G1 | G2 | G3 | Mean | SD | Mean per criterion C1 to Cn |
|---|---:|---:|---:|---:|---:|---|
| fold | 0.285 | 0.295 | 0.270 | 0.283 | 0.013 | 0.000 · 0.450 · 0.400 · 0.467 · 0.000 · 0.650 · 0.433 |
| separate | 0.750 | 0.750 | 0.750 | 0.750 | 0.000 | 0.500 · 0.500 · 1.000 · 1.000 · 1.000 · 1.000 · 1.000 |

Arithmetic check: all 6 blocks ok. Outliers: none.

Decision: **keep `validate-agro` separate.** The fold needs a mean above 0.763 and has 0.283. A fold replaces the refusal of the Skill tool with one line of text, saves no file, and needs one paid replay. The option separate needs no edit and no replay.

Verified finding: `fold-options.md` and `evidence/callers.md` miss an eighth test file, `remote-sandbox-suite.test.ts:8`. The pattern of `callers.md` needs a slash after the skill name. The removal work must also search for `skills/<name>"`.

## Process deviation

Round 1 and the fold round ran at the same time, so 6 graders ran in parallel. The operator limit is 3 graders at a time. The supervisor repeated the limit on 2026-12-28. Each later round runs alone.

## Pages round 0 — explainer-video with the page reference (skill rubric v2)

Artifact: `.agro/skills/explainer-video/` at `a75929f` on the local branch `page/explainer-video-skill` of the private repository `ryaneggz/pages`. Rubric: `.agro/tasks/skill-builder-eval/rubric-v2.md` at `b6393845`.
Personas: none. Batch: 3 graders, with no other grader round at the same time. The full reports stay out of this public repository.

| Measure | G1 | G2 | G3 | Mean | SD |
|---|---:|---:|---:|---:|---:|
| Full rubric, 14 criteria | 0.284 | 0.281 | 0.282 | 0.282 | 0.002 |
| Criteria that fit: C1, C2, C4, C14, C18, with weight 0.32 scaled to 1 | 0.855 | 0.855 | 0.847 | 0.853 | 0.005 |

Mean per criterion that fits: C1 1.000 · C2 0.929 · C4 0.387 · C14 1.000 · C18 1.000.

Arithmetic check: all 3 reports ok. Outliers: none.

The rubric measures a skill that teaches skill authoring, so 9 criteria do not fit a video skill. The supervisor accepted the report of both scores. C4 also has 2 of 5 items that only a skill-authoring skill can earn.

Citations: each grader checked more than 40 citations of the page reference and found none false.

Deviation: G2 read the subject files from the working tree, against the read rule. The tree was clean at `a75929f`, so the content is the same, and the report stands.

Decision: repair the verified findings before the PR opens.
