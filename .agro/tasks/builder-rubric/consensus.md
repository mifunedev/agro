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

Pending.
