# Consensus record: builder rubric

## Method

- Ten fresh, independent reviewers each reviewed the draft in one context. The advisor dispatched them in 2 batches of 5.
- Every reviewer had the same brief and the same draft at `e49516c7`.
- The reviewers read `builder` only to test the anchors. The brief asked for no score of `builder`.
- Each reviewer voted AGREE or OBJECT on each criterion, on the item rules, and on the weights. An objection needed a reason and a replacement text.
- `reviews/v1/` holds the ten reports.

## Round 1

A majority objection is 6 or more objections of 10.

| Subject | Agree | Object | Objectors |
| --- | ---: | ---: | --- |
| C1 | 3 | 7 | G2, G4, G6, G7, G8, G9, G10 |
| C2 | 2 | 8 | G1, G2, G4, G5, G6, G7, G8, G9 |
| C3 | 10 | 0 | none |
| C4 | 1 | 9 | G1, G3, G4, G5, G6, G7, G8, G9, G10 |
| C5 | 0 | 10 | G1 to G10 |
| C6 | 10 | 0 | none |
| C7 | 10 | 0 | none |
| C8 | 10 | 0 | none |
| C9 | 9 | 1 | G7 |
| C10 | 10 | 0 | none |
| C11 | 10 | 0 | none |
| C12 | 8 | 2 | G4, G9 |
| C13 | 10 | 0 | none |
| C14 | 0 | 10 | G1 to G10 |
| C15 | 9 | 1 | G4 |
| item_rules | 5 | 5 | G1, G2, G5, G7, G10 |
| weights | 10 | 0 | none |

C1, C2, C4, C5, and C14 had a majority objection.

### Objections and changes

| Subject | Objection or note | Change in draft 2 |
| --- | --- | --- |
| C1 | (f) did not settle commas in `allowed-tools`. | (f) permits only spaces between entries. Two source links are new. |
| C2 | (b), (e), and (f) had more than one reading. | (b) accepts a "TRIGGER when:" clause. (e) and (f) define the partial credit. |
| C3 | None. | None. |
| C4 | (d) had no thresholds. The sample in (e) was not reproducible. | (d) has thresholds. (e) defines the file order, the exclusions, a rule, and a reason. |
| C5 | The deduction did not fit the route mean. "Contradiction" was open. | The criterion defines a contradiction and the order of the calculation. |
| C6 | Note: (i) had no link to its source section. | One source link is new. |
| C7 | None. | None. |
| C8 | Note: no item covered relative paths. | Item (h) is new. |
| C9 | The source gives no condition of use for (a) and (d). | Only (b), (c), and (e) need a condition. |
| C10 | Note: input constraints, safe defaults, and output size were absent. | Item (k) is new. |
| C11 | Note: usage examples are not test cases. (h) had no source link. | The text states the exclusion. One source link is new. |
| C12 | A bare "enforce" or "validate" had no fixed value. | (c) and (d) earn 0 without a stated fix or rerun. (e) defines the partial credit. |
| C13 | Note: a Claude-only rule file is not a mirror. | The text states the exclusion. |
| C14 | "Claim" had no definition, and an error needed no proof. | The criterion defines a claim, the exclusions, and the proof of an error. The source is new. |
| C15 | The sources did not support (a), (b), and (d). Open decisions had a small share. | The sources are new. A 0 for (e) caps the score at 0.5. |
| item_rules | Anchors could conflict with the item sum. General terms earned credit. "Template" had no definition. | The calculation decides. A general term earns 0. Rule 3 defines a template. |
| weights | None. | None. |

### Rejected proposals

| Subject | Proposal | Reason for the rejection |
| --- | --- | --- |
| C2 (f) | G7: full credit with no adjacent task. | G2, G4, G6, and G9 asked for 0.5 in this case. |
| C4 (e) | G5 to G10: keep "only" in the search words. | "Only" also matches descriptions and conditions. G1, G3, and G4 removed the word. |
| C4 (e) | G10: score the count divided by 10. | The other 8 objectors kept the thresholds. |
| C5 | G1, G3, and G5: deduct one time for both routes. | The other 7 reviewers proposed a deduction per route. |
| C11 | Add human review and timing data. | Seven reviewers named one or both omissions (G1, G2, G3, G4, G6, G8, G10). All seven called the omission acceptable or not blocking. |
| C12 (c) | G9: 0.5 for "enforce" with no stated fix. | "Enforce" names no fix, so item rule 2 gives 0. G4 asked for 0. |

### Draft 3

The advisor made two changes after draft 2 and before round 2:

- C5, calculation step 3, deducts 0.5 for each item that only `references/rule.md` contradicts. The step in draft 2 was ambiguous for two contradicted items.
- C8 has one more source link, for item (g).

## Round 2

Ten fresh reviewers in 2 batches of 5 reviewed draft 3 at `c5b79961`. The brief was the brief of round 1 with the new round number and the new SHA. `reviews/v2/` holds the ten reports.

| Subject | Agree | Object | Objectors |
| --- | ---: | ---: | --- |
| C1 | 10 | 0 | none |
| C2 | 10 | 0 | none |
| C3 | 10 | 0 | none |
| C4 | 8 | 2 | G1, G8 |
| C5 | 10 | 0 | none |
| C6 | 10 | 0 | none |
| C7 | 3 | 7 | G1, G2, G3, G5, G8, G9, G10 |
| C8 | 10 | 0 | none |
| C9 | 10 | 0 | none |
| C10 | 10 | 0 | none |
| C11 | 10 | 0 | none |
| C12 | 10 | 0 | none |
| C13 | 10 | 0 | none |
| C14 | 2 | 8 | G1, G2, G3, G4, G6, G7, G8, G10 |
| C15 | 10 | 0 | none |
| item_rules | 8 | 2 | G1, G10 |
| weights | 10 | 0 | none |

### Round 2 objections

| Subject | Objection | Reviewers |
| --- | --- | --- |
| C14 | One sentence that names two or more paths has no error unit. A grader can count one error or two. | G1, G2, G3, G4, G6, G7, G8, G10 |
| C14 | The merge rule covers a repeated path, but not a repeated false claim. | G1, G2, G3, G4, G6, G8, G10 |
| C14 | An absent directory does not refute a statement about where an artifact type belongs. | G3, G7 |
| C14 | An absent directory is not an error when the text states a condition for creating a file in it. | G8 |
| C14 | Each error moves the score by 0.5. The proposal is 0.25 for each error. | G1 |
| C14 | A command result that depends on another repository has no exclusion. | G4 |
| C7 (a) | An instruction to read only instruction files or neighboring skills has no fixed value. | G3 |
| C7 (b) | A report line that names an issue or a lesson can earn 0 or 0.5. All seven objectors ask for 0. | G1, G2, G3, G5, G8, G9, G10 |
| C7 (d) | "Failure modes" with no corrections and no resolutions has no fixed value. All three ask for 0.5. | G3, G8, G9 |
| C7 (e) | An instruction to ground content in inspected files can earn 0, 0.5, or 1. | G1, G2, G3, G5, G8, G9, G10 |
| C4 (e) | The hard thresholds turn one disputed reason into a change of 0.1. A list item with more than one sentence has no counting rule. | G1 |
| C4 (b), (c) | The items cover each fragile step and each choice, with no rule for counting exceptions. | G8 |
| item_rules, rule 2 | The rule does not say whether a "such as" list must be complete for the full item. | G1 |
| item_rules, rule 3 | A filled sample with "Start from" fits both "template" and "example". | G10 |

### Round 2 result

- C14 has a majority objection for the second time: 10 of 10 in round 1, and 8 of 10 in round 2.
- C7 has its first majority objection: 7 of 10.
- The contract says to stop when a criterion fails twice. The task stopped as blocked after round 2, until the supervisor gave a direction.
- At that stop, the rubric was not frozen, and no baseline had run.

### Isolation in round 2

The advisor scanned each tool call of the ten round 2 reviewers. No reviewer read another report or `consensus.md`. Four reviewers (G2, G4, G7, and G10) wrote helper files of their own in the shared scratch directory, against the read-only brief. Round 3 gives each reviewer its own directory.

### Draft 4

The supervisor directed a round 3 and allowed it under D2. Draft 4 applies these changes:

| Subject | Change | Objectors |
| --- | --- | --- |
| C14 | One sentence, list item, or table row gives at most one error. | G1, G2, G3, G4, G6, G7, G8, G10 |
| C14 | The same wrong path, command, or claim in another place is not a new error. | G1, G2, G3, G4, G6, G8, G10 |
| C14 | A statement about where an artifact type belongs is a recommendation. | G3, G7 |
| C14 | An absent directory is not an error when the text states a condition for creating a file in it. | G8 |
| C14 | Each error subtracts 0.25. The anchors match this formula. | G1 |
| C14 | The criterion excludes a command result that depends on another repository. | G4 |
| C7 (a) | An instruction to read only instruction files or neighboring skills earns 0.5. | G3 |
| C7 (b) | A report line that only names an issue or a lesson earns 0. | G1, G2, G3, G5, G8, G9, G10 |
| C7 (d) | "Failure modes" with no corrections and no resolutions earns 0.5. | G3, G8, G9 |
| C7 (e) | The item has a fixed value for each type of instruction. | G1, G2, G3, G5, G8, G9, G10 |
| C4 (e) | A ratio replaces the thresholds. One list item is one rule. | G1 |
| C4 (b), (c) | The items count quoted exceptions. The text defines a fragile step and a choice. | G8 |
| item_rules, rule 2 | The rule defines "such as", "and", and "or" lists. | G1 |
| item_rules, rule 3 | A template has placeholders. A block with the values of one skill is an example. | G10 |

Item rule 1 names the exceptions in C4 (e) and C5. The weights did not change.

The C5 definition of a contradiction now names an example. This change keeps the reach that C5 had before the new template definition in item rule 3.

Decision on C7 (e): an instruction to ground repository-specific content in inspected files earns 1. The reviewers split 4 to 3. G2, G3, G5, and G8 proposed 1. G1, G9, and G10 proposed 0.5.

Supervisor rule for the result of round 3: the advisor removes a criterion that still has a majority objection. Its weight goes to the other criteria in proportion. No round 4 runs.

## Round 3

Ten fresh reviewers in 2 batches of 5 reviewed draft 4 at `78b66b20`. Each reviewer had its own scratch directory. `reviews/v3/` holds the ten reports.

| Subject | Agree | Object | Objectors |
| --- | ---: | ---: | --- |
| C1 | 10 | 0 | none |
| C2 | 10 | 0 | none |
| C3 | 10 | 0 | none |
| C4 | 7 | 3 | G3, G6, G8 |
| C5 | 10 | 0 | none |
| C6 | 10 | 0 | none |
| C7 | 2 | 8 | G1, G2, G3, G6, G7, G8, G9, G10 |
| C8 | 9 | 1 | G1 |
| C9 | 10 | 0 | none |
| C10 | 10 | 0 | none |
| C11 | 10 | 0 | none |
| C12 | 10 | 0 | none |
| C13 | 10 | 0 | none |
| C14 | 10 | 0 | none |
| C15 | 10 | 0 | none |
| item_rules | 10 | 0 | none |
| weights | 10 | 0 | none |

Isolation: the advisor scanned each tool call of the ten reviewers. Each scratch path was in the directory of that reviewer. No reviewer read `consensus.md` or another report.

### Round 3 objections

| Subject | Objection | Reviewers |
| --- | --- | --- |
| C7 (a), (e) | `SKILL.md` § 2 says that repository-specific behavior `must be grounded in inspected files`. The limit for (e) gives this sentence 1. The limit for (a) does not cover the sentence, so (a) can earn 0.5 or 1. Both routes read `SKILL.md`, so the split moves C7 by 0.1. | G1, G2, G3, G6, G7, G8, G9, G10 |
| C4 (b) | "Exception" has no definition. G3 and G8 add that the item does not separate the steps of a `builder` run from the rules for the built artifact. | G3, G6, G8 |
| C4 (c) | Graders can disagree on which texts are choices with no rule. The proposal is a fixed list of 7 choices and a ratio. | G6 |
| C8 (h) | A path variable of one client, such as `${CLAUDE_SKILL_DIR}`, has no fixed value. | G1 |

Version 1 applies no proposal from round 3, because no reviewer voted on that text.

### Removal of C7

C7 had a majority objection in round 2 (7 of 10) and in round 3 (8 of 10). The supervisor rule removes such a criterion after round 3.

The round 3 objections were about an ambiguity in the scoring. No objection said that the source fails to support C7. As a result, the rubric does not measure whether `builder` teaches grounding in real expertise.

The weight of C7 goes to the other criteria in proportion:

1. Multiply each weight by 1.00/0.95.
2. Round to 0.01, because `/grade` needs multiples of 0.01. The method is the largest remainder. Rounding down gives a sum of 0.95, so 5 hundredths stay to assign.
3. C5 and C11 have the two largest remainders, and each gets one hundredth.
4. C1, C2, C6, and C9 have equal remainders, and 3 hundredths stay. The lowest criterion numbers get them: C1, C2, and C6. The advisor decided this tie before the baseline.

| ID | Old weight | Exact proportional weight | New weight |
| --- | ---: | ---: | ---: |
| C1 | 0.08 | 0.0842 | 0.09 |
| C2 | 0.08 | 0.0842 | 0.09 |
| C3 | 0.07 | 0.0737 | 0.07 |
| C4 | 0.07 | 0.0737 | 0.07 |
| C5 | 0.10 | 0.1053 | 0.11 |
| C6 | 0.08 | 0.0842 | 0.09 |
| C8 | 0.07 | 0.0737 | 0.07 |
| C9 | 0.08 | 0.0842 | 0.08 |
| C10 | 0.07 | 0.0737 | 0.07 |
| C11 | 0.09 | 0.0947 | 0.10 |
| C12 | 0.06 | 0.0632 | 0.06 |
| C13 | 0.04 | 0.0421 | 0.04 |
| C14 | 0.03 | 0.0316 | 0.03 |
| C15 | 0.03 | 0.0316 | 0.03 |
| Sum | 0.95 | 1.0000 | 1.00 |

### Final agreement

The counts are the round 3 votes on draft 4.

| Criterion | Agree | Object | State |
| --- | ---: | ---: | --- |
| C1 | 10 | 0 | frozen |
| C2 | 10 | 0 | frozen |
| C3 | 10 | 0 | frozen |
| C4 | 7 | 3 | frozen |
| C5 | 10 | 0 | frozen |
| C6 | 10 | 0 | frozen |
| C7 | 2 | 8 | removed |
| C8 | 9 | 1 | frozen |
| C9 | 10 | 0 | frozen |
| C10 | 10 | 0 | frozen |
| C11 | 10 | 0 | frozen |
| C12 | 10 | 0 | frozen |
| C13 | 10 | 0 | frozen |
| C14 | 10 | 0 | frozen |
| C15 | 10 | 0 | frozen |
| item_rules | 10 | 0 | frozen |
| weights | 10 | 0 | frozen with the new weights |

The weights vote was on the draft 4 weights. The new weights follow from the removal rule, and no reviewer voted on them.

No criterion in `rubric.md` has a majority objection. The minority objections on C4 (b), C4 (c), and C8 (h) stay open. These objections name known limits of version 1.
