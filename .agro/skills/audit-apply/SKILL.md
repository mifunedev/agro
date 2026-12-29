---
name: audit-apply
description: |
  Write to GitHub what /audit only reports: a proof comment on one pull request;
  proof comments, labels, or stale closes in the pull request queue; or an issue
  for an external proposal. Each write needs an exact preview and a confirmation.
  Manual-only: the operator types /audit-apply. The automatic partner /audit
  gives the verdicts and writes nothing to GitHub.
argument-hint: "<pr N --proof | prs --apply proof|labels|close | harness --external URL|path --apply issue> [options] [--dry-run]"
disable-model-invocation: true
---

# Audit apply

Do the GitHub writes for a result of [`/audit`](../audit/SKILL.md).

Arguments received: `$ARGUMENTS`

## Usage

```text
/audit-apply pr <N> [--repo O/N] [--base B] --proof [--dry-run]
/audit-apply prs [--repo O/N] [--label L] [--author A | --mine] [--base B] [--stale-days N]
                 --apply proof|labels|close [--close-stale-days N] [--dry-run]
/audit-apply harness --external <url|path> --apply issue [--confirm | --dry-run]
```

Before the first read, validate the arguments with the script that owns the argument rules. Pass
each argument in its own single quotes:

```bash
"$(git rev-parse --show-toplevel)/.agro/skills/audit-apply/scripts/validate-args.sh" '<arg1>' '<arg2>' ...
```

If the exit status is not 0, print the output of the script and stop. Do not correct the arguments.

- `--apply` is repeatable for `prs`. `--apply close` and `--close-stale-days N` require each other.
- Resolve an omitted repository once with `gh repo view --json nameWithOwner -q .nameWithOwner`
  from the repository root.

## Rules for each write

- Never call `gh pr ready` or merge.
- Actions are independent and require exact target/body/label/close previews plus confirmation.
- `--dry-run` prints the identical plan and writes nothing.
- Without a confirmation, write nothing and report `blocked`.
- After each write, read the target back from GitHub and report the observed state.

## Acquire and classify

Use the read-only scripts of `/audit`. Do not copy them, and do not derive their fields again. Set
one run ID, for example `audit-20261228T120000Z-apply`, and use it for each call of this run:

```bash
ROOT=$(git rev-parse --show-toplevel)
export AUDIT_RUN_ID=<run-id>
"$ROOT/.agro/skills/audit/scripts/pr-acquire.sh" pr --repo "$REPO" --pr "$N" --base "$BASE" \
  | "$ROOT/.agro/skills/audit/scripts/pr-classify.sh"
"$ROOT/.agro/skills/audit/scripts/pr-acquire.sh" prs --repo "$REPO" <filters> \
  | "$ROOT/.agro/skills/audit/scripts/pr-classify.sh"
```

The default of `--base` for `pr` is `development`. Run the calls under `set -o pipefail`. If the
acquisition fails, or if the evidence for a target is incomplete, do not write to that target.

Do this sequence for `pr` and `prs`:

1. Acquire and classify. Build the plan from the classifier JSON.
2. Print the exact preview. With `--dry-run`, stop here.
3. Ask for confirmation.
4. Immediately before the first write to a target, reacquire and classify one time under the same
   run, tagged `freshPreAction: true`. For `pr`, use the `pr` command. For `prs`, use the `prs`
   command of step 1 with the same filters, and compare only the entry of the target. The classifier
   finds `duplicate-issue-reference` only in a full queue snapshot. Ignore a difference
   that comes only from a close by this run, for example a removed `duplicate-issue-reference` flag.
   If another difference changes the plan for the target, or if the entry is absent, go back to step 2.
5. Do all confirmed actions for that target in this order: `close`, `proof`, `labels`. Do `close`
   directly after step 4, because a comment or a label from this run sets a new `updatedAt`. Do not
   reacquire between these actions. Read back each result. If `close` fails, do not do `proof` or
   `labels` for that target, because a retry then finds an active PR. Report the target as
   `failed` and continue with step 6.
6. Do steps 4 and 5 for the next target.

## `pr --proof`

`--proof` writes only one proof comment. The comment contains
`<!-- pr-audit-proof -->`. If the PR has a comment with this marker, update the marked comment.
Otherwise, create the comment.

## `prs --apply`

- `proof`: write the comment of § `pr --proof` on each target.
- `labels`: skip each label that the repository does not have. Do not create a label.
- `close`: close only targets older than `--close-stale-days`.

## `harness --external --apply issue`

Use the recommendation of `/audit harness --external <url|path>` from this conversation. If the
conversation has no such recommendation, run that report first.

Each issue create, update, comment, or label operation requires `--confirm`. Without
`--confirm`, stop after the preview.

The typed `--confirm` is the confirmation only if the operator saw the recommendation in this
conversation before the command. If this run made the report, stop after the preview and ask for
a new confirmation.

Do a fresh duplicate check before the preview. The preview shows the create-or-update decision,
the repository, the title or issue number, the body or comment summary, and the labels.

## Report

Give one terminal state for each target: `written`, `no-op`, `dry-run`, `blocked`, or `failed`.
Add the URL of each comment, PR, or issue that changed.

Report each unfinished confirmed write, with the PR number and the exact comment body or label.
A closed PR is absent from the open queue, so the same command cannot finish its `proof` or `labels`.
In this conversation, the operator can confirm a retry of these exact writes by PR number.

To undo a write, delete the comment, remove the label, or run `gh pr reopen <N>` or
`gh issue close <N>`. The operator decides each undo.
