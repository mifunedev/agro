# Where state-machines fits in the advisor workflow

Status: a proposal for the operator. No workflow edit exists. Paths without a folder are in `.agro/skills/state-machines/`.

## Recommendation

Add one conditional step between `prd` and `delegate`: **2a. `state-machines`, only for a risky lifecycle.** Run the step when both conditions are true:

1. The plan changes a state that a second writer, a retry, a timeout, or a crash can reach.
2. A break harms a user, loses money, or leaks a paid resource.

Otherwise, skip the step and record one line with the reason in `prd.md`. Most tasks skip it.

At this step the advisor models one promise and puts the fixed-model table of § 6b in `prd.md`. The operator then approves the plan with the design already checked. The repro test in `proposed/` becomes an acceptance criterion of the story.

Proposed text for `supervisor/SKILL.md` § Default advisor workflow, after step 2:

> - **2a. `state-machines`, if the plan changes a risky lifecycle:** Use it when a second writer, a retry, a timeout, or a crash can reach the changed state, and a break harms a user or leaks a paid resource. Model one promise, and put the fixed-model table in `prd.md` before the operator approves the plan. Otherwise, record why you skip it.

## What the skill catches

The skill finds bad orders of correct steps. It does not find a wrong result of one function: `SKILL.md:12-14` sends that work to property tests.

- **Its target:** races, retries, timeouts, leases, stuck work, and a resource that lives after its row is terminal (`SKILL.md:8-11`, `:104-106`).
- **More than diagrams:** the skill runs a model checker on each order of steps. A pass counts only if a broken variant of the model fails first (§ 4, "Pass gates").
- **An honest limit:** the checker verifies the model and not the code. A confirmed bug needs a failing repro and a human ruling (`SKILL.md:47`, § 5).

| Recorded run | Result | Source |
|---|---|---|
| `agro run` cleanup, 2026-11-30 | A signal left networks and containers behind. A Docker test reproduced it on the old code. The fix merged, and its model has 1 passing design and 2 failing mutations | PR #1687, issue #1686 |
| The same run | The model also showed the case that the fix did not cover: a kill that no handler can catch. The PR documented that residual | PR #1687 § What remains unverified |
| Seeded fixtures | 4 of 4 seeded defects found, and 0 false positives. The skill was tuned on these fixtures | PR #1689 § Verification |
| Private trial, December 2026 | One order defect that only everystate found. The tests, the blind code review, and PDD Kit missed it. A fake ledger reproduced it, not SQL, and the path looks latent | `ryaneggz/pages`, `.agro/tasks/agro-pdd-kit/evidence/console-verdict.md` § Findings |

The session records of this node hold 0 uses of the skill up to 2026-12-29 (`evidence/usage.md`). The first run was on another node.

## Comparison with PDD Kit

`ryaneggz/pages` holds two trials of PDD Kit. The operator's belief is right for order defects:

| Question | state-machines | PDD Kit |
|---|---|---|
| What does it check? | Each order of the steps, within small bounds | One pure function, for each input |
| Unique find in the trial | 1 order defect | None. The property tests and the review each caught all 19 frozen defects |
| Weak point in the trial | 14 of 19 frozen defects by its two promises. Two more needed a restated rule | It covers no storage, SQL, or call sites. Its gate took 11 to 17 minutes |
| Verdict | Not judged there | Rejected as a workflow stage |

The frozen defects were mostly calculation errors, so property tests won that part. The tools do not compete. Use property tests for values, and state-machines for order.

## Other places considered

| Place | Why not |
|---|---|
| Inside `/spec` | The spec has no code locations yet, and the skill maps each action to a `file:line` |
| Inside `/architect` | Useful for a redesign, but most risky fixes never go through `/architect` |
| At `code-review` | The design is already built, so a finding costs a rework |
| On each task | The cost has no return for a change without a lifecycle |

## Cost and risk

- One promise needs a spec, 3 or more configurations, and a pinned checker of about 20 MB. No record gives a reliable time for one run.
- A wrong model gives false comfort. The pass gates reduce that risk and do not remove it.
- The evidence is thin: 1 confirmed bug and 1 latent defect. After 5 eligible tasks, compare the findings with the time, and remove the step if it finds nothing.
- The graded score was 0.333, mostly because no workflow calls the skill and nobody used it. This step repairs that cause. It does not repair the size of the skill.

## Decision for the operator

1. Add step 2a as written (recommended).
2. Keep the skill without a workflow step.
3. Remove the skill in a later PR.
