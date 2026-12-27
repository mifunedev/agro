# Grades for PR #1871

Rubric version: 1. Each round has 3 independent graders with one identical brief.

## Round 0

Revision: `0e23fd33`.

| Grader | Score | C1 | C2 | C3 | C4 | C5 | C6 | C7 |
|---|---|---|---|---|---|---|---|---|
| G1 | 0.930 | 0.970 | 0.950 | 0.950 | 0.900 | 0.880 | 0.850 | 0.950 |
| G2 | 0.918 | 0.970 | 0.930 | 0.950 | 0.900 | 0.850 | 0.820 | 0.900 |
| G3 | 0.930 | 0.970 | 0.950 | 0.950 | 0.900 | 0.880 | 0.850 | 0.950 |

Mean: 0.926. Spread: 0.012.

Verified gaps, fixed in `241592bf`: a wrong command count in the docs, an incomplete rule for a kept volume, an incomplete changelog entry, no test for the `fetch` remedy after a rename, no recorded resource lists, and missing parts of the PR body.
Rejected gap: the names of a fork had a test before the round. That test compares the full `docker run` argument list.
