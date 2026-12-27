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

## Round 1

Revision: `b8862e05`.

| Grader | Score | C1 | C2 | C3 | C4 | C5 | C6 | C7 |
|---|---|---|---|---|---|---|---|---|
| G1 | 0.955 | 0.980 | 0.970 | 0.950 | 0.930 | 0.930 | 0.950 | 0.970 |
| G2 | 0.948 | 1.000 | 0.960 | 0.900 | 0.930 | 0.950 | 0.920 | 1.000 |
| G3 | 0.963 | 0.980 | 0.980 | 0.960 | 0.930 | 0.960 | 0.920 | 1.000 |

Mean: 0.955. Spread: 0.015. Delta: 0.029.

Closed gaps: live runs of an interrupted recreate and of a taken name, the changelog note for the changed remote, the wider volume refusal in the PR body, and the build commit of the live run.
Rejected gaps:

- A restore refuses with the Docker error when an unrelated container has the original name. The error names that container, and nothing changes.
- A kept volume with labels of the same hand on a container of CLI 0.57.0. That CLI refused such a mount.
- A brain with a host name that differs from its container name. The operator must set that name by hand, and the pattern is older than this PR.

## Round 2

Revision: `90213f8e`.

| Grader | Score | C1 | C2 | C3 | C4 | C5 | C6 | C7 |
|---|---|---|---|---|---|---|---|---|
| G1 | 0.957 | 1.000 | 0.980 | 0.900 | 0.950 | 0.950 | 0.950 | 1.000 |
| G2 | 0.949 | 0.970 | 0.950 | 0.960 | 0.920 | 0.930 | 0.930 | 0.970 |
| G3 | 0.945 | 0.970 | 0.930 | 0.950 | 0.920 | 0.930 | 0.940 | 1.000 |

Mean: 0.950. Spread: 0.012. Delta: -0.005. Outcome: `STOP-CONVERGED`.

## Post-final edit (ungraded)

Revision: `a803e6ba`. Defect: `destroy` deleted a kept `<name>_workspace` volume that CLI 0.57.0 mounted (`docker-provider.ts:1575` at `90213f8e`). The advisor reproduced the defect on real containers, and section Q of `evidence/live.log` shows the fix.
The same commit rewrites one changelog entry that credited this PR with an older remedy.
Reason for no graded round: a code review of the fix replaces the round.
