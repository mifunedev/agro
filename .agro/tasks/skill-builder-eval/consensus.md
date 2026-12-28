# Consensus record: rubric version 2

This record is not for graders, because it quotes the test text.

## Method

- Five independent reviewers review each draft, each in a fresh context. Four are Claude reviewers, and one is a Codex reviewer (`gpt-5.6-luna`) in slot G5.
- Every reviewer gets the same brief and the same draft. Only the reviewer name differs.
- The reviewers read `.agro/skills/skill-builder` at `386ce8c0` only to test the anchors. The brief asks for no score of that text.
- Each reviewer votes AGREE or OBJECT on each criterion, on the item rules, and on the weights. An objection needs a reason and a replacement text.
- A majority objection is 3 or more objections of 5.
- `reviews/v1/` holds the reports of round 1.

## Round 1

The draft is draft 1 at `e24d667945cfc2e550c02a8fa3aa90193864b56e`.

### Replacement of G1

Reviewer G1 disclosed that it read two sections of a task file outside its read rule before it voted. One section describes the history of the side-effect rule. The advisor rejected the report of G1 before the advisor saw the votes of G2 and G3. A fresh reviewer, G1b, replaced G1 under the same brief.

The votes of G1 do not count. Its findings are still input for draft 2. The report is in `reviews/v1/rejected/V1-G1.txt`.

### Votes

| Subject | Agree | Object | Objectors |
| --- | ---: | ---: | --- |
| C1 | 5 | 0 | none |
| C2 | 5 | 0 | none |
| C4 | 3 | 2 | G2, G3 |
| C5 | 5 | 0 | none |
| C6 | 5 | 0 | none |
| C7 | 3 | 2 | G1b, G2 |
| C8 | 3 | 2 | G2, G3 |
| C10 | 5 | 0 | none |
| C11 | 5 | 0 | none |
| C13 | 4 | 1 | G3 |
| C14 | 5 | 0 | none |
| C16 | 1 | 4 | G1b, G2, G3, G4 |
| C17 | 2 | 3 | G1b, G2, G3 |
| C18 | 1 | 4 | G1b, G2, G3, G4 |
| C19 | 2 | 3 | G1b, G2, G3 |
| item_rules | 4 | 1 | G3 |
| weights | 5 | 0 | none |

C16, C17, C18, and C19 have a majority objection. G5 has no objection.

### Objections and changes

| Subject | Objection | Reviewers | Change in draft 2 |
| --- | --- | --- | --- |
| C4 (a) | "Any request" can include a review with no edit. | G2 | (a) covers a new skill and an update. A review-only path and a conversion path have no score. |
| C4 (b), (c) | Four entries score facts that C5, C10, and C13 also score. | G3 | The four entries are gone. The text names each owner. |
| C4 (e) | A subject with no prohibition has no value. | G2 | (e) earns 1. |
| C7 (d) | A correction instruction in a gotchas row can earn 1 or 0.5. | G1b, G2 | The instruction earns 1 also in a gotchas pattern or a table row. A value in C8 (j) does not remove the value. |
| C7 (c) | A conversation that the text names as a reason can look like a source. | G2 | Such a mention earns 0. |
| C8 (l) | "Two or more steps" is wider than the source. | G2, G3 | The item asks for a multi-step workflow. A narrower condition also earns 1. |
| C13 (e), (f) | The cited sections do not support the two items. | G3 | Each item has its own source. (f) cites a page. (e) has the label of an author choice. |
| C16 (a) | "An effect outside the definition" has two readings. | G1b, G2, G4 | (a) asks for an example of an action that the text excludes as a side effect. |
| C16 (b), (d) | One exception or one default can lower both items. | G2, G3, G4 | (b) ignores exceptions. A preference lowers (b) only. (d) has its own values. |
| C16 (b) to (f) | The rubric does not say whose definition applies. | G2, G3 | The definition of the subject applies. An excluded case is not an exception. |
| C16 (d) | A sentence on existing skills can look like an exception for a new skill. | G1b | A sentence takes the scope of its paragraph. |
| C16 (e) to (g) | The cited operator decision does not support the items. | G3, G4 | The rubric cites the task contract, and states in neutral words that the items can favor a subject. See "Blinding fix". |
| C17 | No rule decides a pair that one reading reconciles. | G1b, G2 | The obey-both test is new. |
| C17 | "Narrower condition" can excuse a real conflict. | G1b, G2 | The exclusion does not apply to a general passage with "always", "never", "only", or an equal term. An example shows both cases. |
| C17 | "One edit" has no size limit. | G3 | The two conflicts must share one passage, and one changed sentence, item, or row must remove both. |
| C18 | "Mandatory" has no definition. | G2, G4 | The criterion defines the term. |
| C18 | A rule that requires an absent file can be a defect or a process step. | G1b, G2, G3, G4 | Only a visible result counts. A required file in the directory of each new skill is visible. `git ls-tree -r` is the proof. |
| C18 | A prohibition that C4 (e) does not count can be a defect. | G1b, G2, G3, G4 | C4 (e) owns reasons for prohibitions in every place. |
| C18, P4 | A declared tool that no step names can be in use or not. | G2, G3 | A tool is in use when a step needs its action. |
| C18 | A rule can need a judgment of quality. | G4 | Such a rule is not a defect. |
| C19 (d) | "A clean session for each run" can earn 1 or 0.5. | G1b, G2, G3 | Text with this meaning earns 1. See "Blinding fix". |
| C19 (d) | No rule combines two types of test. | G1b, G2, G3 | One type only earns 0.5. |
| C19 | The items do not name their type of test. | G2, G3 | (a) and (b) cover output tests. (c) and (e) cover trigger tests. (d) covers each type. |
| item_rules, rule 7 | A defect can go to an owner with no loss of value, and disappear. | G3 | The first owner whose value the defect lowers gets the defect. |

### Notes with a change

| Subject | Note | Source | Change in draft 2 |
| --- | --- | --- | --- |
| How to score, rule 1 | "Any value" conflicts with the calculation. | G1b, G2, G4 | The rule gives only the number format. |
| C1 (f) | An example path is not a bundled file. | G1 | The item states this. |
| C14 | The behavior of an external package is not a repository claim. | G1, G2 | The exclusion names an external package. |
| C17 | `conflict` and `silent` have no stated effect. | G3 | A record subtracts nothing without a proof. |
| C17, S8 | Graders can trace different options. | G4 | The first excluded option in file order applies. |
| C19 (a), (b) | The rubric does not mark its inferences. | G2, G3 | The rubric marks both items. |
| C19 (a) | The value of the words "no skill" alone is open. | G4 | The words alone earn 0.5. |

### Rejected proposals

| Subject | Proposal | Reason for the rejection |
| --- | --- | --- |
| C4 (a) | G1: count five stages. | The text of G2 settles the dispute with fewer rules. |
| C4 (b), (c) | G1: require a minimum count of steps or choices. | An empty list earns 0. No voter asked for a minimum. |
| C7 (d) | G1b: 0.5 for facts that contradict an assumption. | C8 (j) owns these facts. The proposal scores one fact two times. |
| C16 (a) | G2: 1 for a definition and a positive example. | G1, G1b, and G4 ask for an example of an action that the text excludes as a side effect. Such an example shows the limit of the definition. |
| C16 (a) | G4: require a positive and a negative example. | A general definition already covers the positive case. |
| C16 (e) to (g) | G3: call the items author choices. | The task brief names the section as the basis of the criterion. |
| C16 (e) to (g) | G4: remove the items. | The brief names the section. The rubric states the bias, and the grade record gives each comparison without C16. |
| C17 | G2: add "each" and "every" to the words that exclude exceptions. | The two words often introduce a normal general rule. The definition of "equal term" decides. |
| C17 | G1b, G2: use the "build one" and "split" pair as the example. | The rubric does not quote the test text. |
| C17 | G2: words that neither passage has decide a defect. | The obey-both test and the exclusions decide the same cases. |
| C17, S8 | G4: fix one option by name. | The option is part of C16, and a subject can lack a rule on it. |
| C18 | G3: a prohibition after the tenth can be a defect. | G1, G1b, G2, and G4 give all reasons to C4 (e). |
| C18 | G4: add probe P7 for required files. | P4 has the rule. |
| C19 (a) | G4: 0.5 only for a partial isolation measure. | The proposal is a note, and no reviewer shows two values. |
| C19 (d) | G2: use the lower value of two types. | One type that meets the item then has no effect. The rule of G1b and G3 gives 0.5. |
| item_rules | G4: shorten rules 5 and 6. | A subject can have files for other artifact types. |

### Blinding fix

The first text of draft 2 is at `393b0bdf`. The advisor changed that text before round 2, because it showed which subject is the reference:

- C16 named the file and the section of a possible subject. The rubric now cites the operator decision and the task contract, item 8 of "Architectural Decisions". Graders must not open the two files. `sources-v2.md` keeps the full source statement.
- C19 (d) repeated words of the test text. The rubric now has a paraphrase with the same meaning.
- The version section named the routes of version 1. The text now says only that version 2 scores the work on skills.

No item value and no weight changed.

### Round 1 result

- Draft 2 applies the changes above. The weights did not change.
- Draft 2 is not frozen. Round 2 reviews it.
- The change for C16 (e) to (g) states a bias, but the bias remains. The gap without C16 is thus a necessary part of the result.

## Round 2

The draft is draft 2 at `dcbd05bfc28de9463a326482e95925cd7b97eca6`. Five fresh reviewers reviewed it: G1 to G4 are Claude reviewers, and G5 is a Codex reviewer (`gpt-5.6-luna`). All five reports are valid. `reviews/v2/` holds the reports.

The brief has one new rule against round 1. From any task folder, a reviewer opens only the rubric and `sources-v2.md`. A reviewer does not open or search a `prd.md` file. The round number, the reviewer names, and the draft SHA also changed.

### Votes

| Subject | Agree | Object | Objectors |
| --- | ---: | ---: | --- |
| C1 | 5 | 0 | none |
| C2 | 5 | 0 | none |
| C4 | 5 | 0 | none |
| C5 | 5 | 0 | none |
| C6 | 5 | 0 | none |
| C7 | 5 | 0 | none |
| C8 | 5 | 0 | none |
| C10 | 5 | 0 | none |
| C11 | 5 | 0 | none |
| C13 | 5 | 0 | none |
| C14 | 5 | 0 | none |
| C16 | 5 | 0 | none |
| C17 | 1 | 4 | G1, G2, G3, G4 |
| C18 | 2 | 3 | G2, G3, G4 |
| C19 | 5 | 0 | none |
| item_rules | 4 | 1 | G2 |
| weights | 5 | 0 | none |

C17 and C18 have a majority objection. Both also had one in round 1. C16 and C19 had a majority objection in round 1 and have no objection now. G5 has no objection.

### Objections

The table records the claims of the reviewers. It decides no change.

| Subject | Reviewers | Disputed text | Reason | Proposed replacement, in short form |
| --- | --- | --- | --- | --- |
| C17 | G1, G2, G3 | "a pair with a stated precedence or a stated exception". Also the "always", "never", "only" clause, which ends with "unless the text states a precedence". | "Stated exception" has no definition, and the last bullet names only a precedence. A pair with an absolute passage and a narrower passage is thus a defect for one grader and an exception for another. | Define a stated exception, and let it win over an absolute term. All three accept a passage that names the other rule and says when that rule applies. G2 also accepts a sentence that directly follows in the same item or paragraph. G3 also accepts "except", "unless", or "otherwise", and an adjacent passage in the same item or paragraph. |
| C17 | G4 | The same "always", "never", "only" clause, at "about the same result" | One passage sets the form of an output, and another passage stops the run before the output exists. One grader counts a defect. Another says that the passages are not about the same result. | Add an exclusion: a passage on the type, form, or place of an output applies only to a run with that output. A passage that requires the output in every run stays under the clause. |
| C18 | G3, G4 | The definition of "Mandatory" | The definition does not classify "use X only when Y". One grader reads a duty when Y is true, and another reads only a limit. | State that the form forbids X without Y, and does not require X when Y is true. The rule also covers each row of a table under such a sentence. |
| C18 | G2 | "a rule with a judgment of quality, such as "write clear text"" | The exclusion has no test. A rule on the order or the importance of text can count for one grader and not for another. | A rule needs no judgment only when it meets two conditions. Its text gives a number, a listed value, a named field, file, or section, or a fixed form. The rule also says to which text it applies. |
| C18 | G4 | "a rule whose stated scope excludes the subject" | The load condition of a file can be false for the subject. A rule in that file states no scope of its own, so graders can differ on its use. | State that the load condition of a file is part of the scope of each rule in that file. |
| item_rules, rule 7 | G2 | "Count one defect one time", with "as if the defect did not exist" | The rule does not say whether a missing instruction is a defect. Silence can thus lower two items, or only the first owner. | Define a defect as a false, conflicting, or rule-breaking passage or property. Score silence in each item, also when two items lose value. |

### Notes on the subjects with an objection

| Subject | Reviewer | Note |
| --- | --- | --- |
| C17 | G1 | A sentence in the obey-both test on the ordinary meaning of words can help. |
| C17 | G2 | In S8, graders can take different options as the first one. The record can differ, but the score does not. |
| C17 | G3 | A stop with no output, next to a rule on the type of the output, stays under the "always" clause. One line on this case can help. |
| C17 | G3 | In S8, a different first option changes only the scenario record. |
| C17 | G4 | In S8, graders can select different options. The record alone subtracts nothing. |
| C17 | G5 | The ledger topics and the eight scenarios have clear limits, so independent graders can compare results. |
| C18 | G1 | A rule on the order of text needs a judgment. An explicit example in the exclusion can help. |
| C18 | G1 | One defect costs 0.5, so one disputed probe moves the total by 0.040. |
| C18 | G2 | One disputed rule moves the total by 0.04, so the exact exclusion is important. |
| C18 | G2 | A rule on reference chains can look like a P6 defect. One sentence can say that C1 (f) owns it. |
| C18 | G4 | A grader can decide the case of an absent required file. The rubric names the case and the proof. |
| C18 | G5 | All six probes identify visible results and the necessary proof. |
| item_rules | G2 | A baseline and a clean run are also in C11. The items measure different properties, so a text with the tests gets no double score. |
| item_rules | G3 | A subject with no baseline loses value in C11 (c) and in C19 (a). The record can state this link. |

G2 and G3 wrote the two item_rules notes under C19 and C11. This record lists them under item_rules, because they are about the same case as the objection of G2.

### Round 2 result

- C17 and C18 have a majority objection. No other subject has one.
- Draft 3 applies the changes in the next section. Draft 3 is not frozen, and round 3 is open.
- Round 3 is the last full round. A criterion with a majority objection after round 3 leaves the rubric. Its weight goes to the other criteria in proportion. The rule is item 7 of "Architectural Decisions" in `prd.md`. The supervisor direction below changes the rule for one case: C17 and C18 both keep a majority objection.

### Changes for draft 3

The advisor decided all changes from the text of the round 2 reports, with no score of a graded revision. Each change answers an objection, except the change for C1 (f), which answers a note.

| Subject | Objectors | Change | Reason |
| --- | --- | --- | --- |
| C17, stated exception | G1, G2, G3 | The text defines three cases of a stated exception. A stated precedence or a stated exception wins over "always", "never", "only", and each equal term. The first example says that the two passages are in different sections, with no reference between them. A second example shows a pair with a reference. | "Stated exception" had no definition, so two graders could give different results for one pair. |
| C17, output and stop | G4 | A new exclusion covers a passage on the type, form, or place of an output. The other passage of the pair stops the run before that output exists. A passage that requires the output in every run stays outside the exclusion. | Graders could differ on whether the two passages are about the same result. |
| C18, "Mandatory" | G3, G4 | The form "use X only when Y" forbids X without Y. The form does not require X when Y is true. | The definition did not classify this form. |
| C18, scope | G4 | The load condition of a file is part of the scope of each rule in that file. | A rule in a file with a false load condition stated no scope of its own. |
| C18, judgment | G2 | A rule needs no judgment only when it meets two conditions on its text. Every other rule needs a judgment and is not a defect. | The exclusion had no test. |
| C18, reference chains | none, a note of G2 | C1 (f) owns each rule on the depth of reference chains. | Such a rule could look like a P6 defect. |
| item_rules, rule 7 | G2 | The rule defines a defect. A missing instruction is not a defect in this rule, and each item scores silence. An absent file that a rule of the subject requires is a property, not silence. | The rule did not say whether silence is a defect. |

The weights and the number of criteria did not change.

### Supervisor direction for round 3

The direction came before the round 3 votes. The direction replaces item 7 of "Architectural Decisions" in `prd.md` for the case in which C17 and C18 both keep a majority objection.

- If C17 and C18 both keep a majority objection after round 3, the two become one binary criterion. The criterion is: no internal contradiction and no broken own rule. One instance that a reviewer cites with a line reference scores 0.
- The merged criterion gets the sum of the two weights, 0.22. The advisor fixed this value before the round 3 votes.
- The reviewers then give one final vote, on that criterion only. If that criterion keeps a majority objection, the task has the state BLOCKED.
- If only one of the two keeps a majority objection, that criterion leaves the rubric.

## Round 3

The draft is draft 3 at `f46b5aefc7e259118130e34d8b4863dd1768709d`. Five fresh reviewers reviewed it: G1 to G4 are Claude reviewers, and G5 is a Codex reviewer (`gpt-5.6-luna`). All five reports are valid. `reviews/v3/` holds the reports.

The brief has the same rules as in round 2. Only the round number, the reviewer names, and the draft SHA changed.

### Votes

| Subject | Agree | Object | Objectors |
| --- | ---: | ---: | --- |
| C1 | 5 | 0 | none |
| C2 | 5 | 0 | none |
| C4 | 5 | 0 | none |
| C5 | 5 | 0 | none |
| C6 | 5 | 0 | none |
| C7 | 5 | 0 | none |
| C8 | 5 | 0 | none |
| C10 | 5 | 0 | none |
| C11 | 5 | 0 | none |
| C13 | 5 | 0 | none |
| C14 | 5 | 0 | none |
| C16 | 5 | 0 | none |
| C17 | 2 | 3 | G1, G3, G4 |
| C18 | 4 | 1 | G4 |
| C19 | 5 | 0 | none |
| item_rules | 5 | 0 | none |
| weights | 5 | 0 | none |

C17 has a majority objection for the third time. C18 has no majority objection now. G2 and G5 have no objection.

### Objections

The table records the claims of the reviewers. It decides no change.

| Subject | Reviewers | Disputed text | Reason | Proposed replacement, in short form |
| --- | --- | --- | --- | --- |
| C17 | G1, G3 | The obey-both test, at "obeys the literal words of both passages" | A passage can permit two readings, and the test does not select one. All three objectors use the same pair: a limit of the report to completed checks, and an order to report a check as not run. One grader counts a defect, and another counts none. | Use the reading that lets one sequence obey both passages. Add no condition and no exception that the text does not state. |
| C17 | G3 | "an equal term" | The text does not say whether "each", "every", and "all" are equal terms. | Give a closed list with "each", "every", "all", and "any". Such a pair is a defect only if it also fails the obey-both test. |
| C17 | G4 | The "always", "never", "only" clause | The same pair gives two counts, and the rubric does not decide between the two readings. A deduction can also penalize a correct text. | Add an exclusion: a statement that some work was not done is not a report of that work. |
| C18 | G4 | "**One defect** is one such rule that the subject breaks" | One absent file can break two rules. The definition in C18 gives two defects, and item rule 7 gives one defect. | If one passage or one property breaks two or more rules, count one defect. An absent file is one property. |

### Notes on the subjects with an objection

| Subject | Reviewer | Note |
| --- | --- | --- |
| C17 | G1 | In S8, two graders can select different first options. The scenario record alone subtracts nothing. |
| C17 | G3 | In S8, graders can select different options. The effect on the score is zero without the proof. |
| C17 | G4 | The obey-both test permits more than one run of the subject. S3 needs this. |
| C18 | G2 | One disputed defect moves the total by 0.04. The grade record can compare the C18 defects between graders by rule text. |

### Round 3 result

- Only one of C17 and C18 has a majority objection. C17 thus leaves the rubric, under item 7 of "Architectural Decisions" in `prd.md`. The merged criterion of the supervisor direction does not apply.
- The reason: G1, G3, and G4 find that the obey-both test does not select a reading when a passage permits two readings. G3 also finds that "equal term" is open for "each", "every", and "all".
- The consequence: rubric version 2 has no criterion that scores a contradiction between two passages. C18 scores broken own rules, and C19 scores test isolation.
- The objection of G4 to C18 is not a majority. The case stays open: one absent file that breaks two rules can count as one defect or as two. At the new weight, the difference moves the total by 0.045. The text of C18 stays as voted, because no vote can follow a change.
- The defects line of the output format now asks for the proof of C18. This correction and the removals of C17 text follow from the removal of C17. They change no score rule, and they came before the first grader.
- Round 3 is the last round. The frozen rubric is `rubric-v2.md`, with 14 criteria.

### New weights

The method divides each old weight by 0.86, which is the sum without C17. The method then rounds to 0.01 with the largest-remainder method, so that the sum is 1.00.

| ID | Old weight | Old weight / 0.86 | New weight |
| --- | ---: | ---: | ---: |
| C1 | 0.04 | 0.0465 | 0.05 |
| C2 | 0.05 | 0.0581 | 0.06 |
| C4 | 0.06 | 0.0698 | 0.07 |
| C5 | 0.06 | 0.0698 | 0.07 |
| C6 | 0.06 | 0.0698 | 0.07 |
| C7 | 0.07 | 0.0814 | 0.08 |
| C8 | 0.07 | 0.0814 | 0.08 |
| C10 | 0.04 | 0.0465 | 0.05 |
| C11 | 0.07 | 0.0814 | 0.08 |
| C13 | 0.04 | 0.0465 | 0.05 |
| C14 | 0.04 | 0.0465 | 0.05 |
| C16 | 0.10 | 0.1163 | 0.11 |
| C17 | 0.14 | none | none |
| C18 | 0.08 | 0.0930 | 0.09 |
| C19 | 0.08 | 0.0930 | 0.09 |

C16 gets 0.11 and not 0.12. The eight units that remain after the round down go to the eight largest remainders, and C16 has the ninth.
