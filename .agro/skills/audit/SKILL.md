---
name: audit
description: >-
  Explicit eight-target audit dispatcher for implementation promotability, one PR,
  the open PR queue, harness health, context budget, skill integrity, drift, and
  correlated full campaigns. TRIGGER when: audit this task; verify this
  implementation; is this the simplest approach; audit PR N; classify this pull request; audit open PRs; triage
  the PR queue; audit the harness; find harness improvements; audit context budget;
  audit skills; find stale or broken skills; check framework drift; run a full audit
  campaign; audit everything; cross-target next actions.
argument-hint: "<implementation|pr|prs|harness|context|skills|drift|full> [target options]"
---

# Audit — explicit target dispatcher

Usage validation happens before any reference is read, run identity is created, or state changes.
The dispatcher never guesses a missing target from prose. Trigger families include:
audit this task; audit PR N; triage the PR queue; audit the harness; audit context budget;
audit skills; check framework drift; and full audit campaign.

## Canonical usage

```text
usage: /audit <implementation|pr|prs|harness|context|skills|drift|full> [target options]
```

| Target | Invocation | Native result |
|---|---|---|
| `implementation` | `/audit implementation <slug> [--pr N --repo O/N] [--base B] [--branch B]` | `AUDIT-PASS` / `AUDIT-FAIL` / `AUDIT-TOOLING-BLOCKED` |
| `pr` | `/audit pr <N> [--repo O/N] [--base B] [--deep]` | `PR-AUDIT-PROMOTABLE` / `PR-AUDIT-BLOCKED` / `PR-AUDIT-UNKNOWN` / `PR-AUDIT-TOOLING-BLOCKED` |
| `prs` | `/audit prs [--repo O/N] [filters]` | buckets + `PRS-AUDIT-COMPLETE` / `PRS-AUDIT-PARTIAL` |
| `harness` | `/audit harness [--focus area] [--external URL|path] [--dry-run]` | Tier 1/2/3 + Recommended Next 3 Actions |
| `context` | `/audit context [all|--baseline]` | `KEEP` / `TRIM` / `DEMOTE` / `CUT` |
| `skills` | `/audit skills [all|root|name]` | `CURRENT` / `STALE` / `BROKEN` / `DELETE` |
| `drift` | `/audit drift` | per-class `OK as of last fetch` or `unknown` / aggregate `DRIFT:` |
| `full` | `/audit full [--repo O/N] [--focus area] [--health-target target]` | `AUDIT-CAMPAIGN-COMPLETE` / `AUDIT-CAMPAIGN-PARTIAL` |

For missing/unknown targets or missing required arguments, print the exact usage line and this table, then stop. Exactly these eight cases are public:

| Target | Authoritative route |
|---|---|
| implementation | `references/implementation.md` |
| pr | `references/pr.md` |
| prs | `references/prs.md` |
| harness | `references/harness.md` |
| context | `references/context.md` |
| skills | `references/skills.md` |
| drift | `references/drift.md` |
| full | `references/full.md` |

Use the executable lifecycle boundary
`$AUDIT_ROOT/.agro/skills/audit/scripts/audit-run.sh <target> [target options] -- <route-driver>`
for every valid invocation. The route driver is mandatory and is the actual selected-target
execution (not a preflight command); it reads the exported `AUDIT_ROUTE`. The boundary
validates all target arguments and the driver before lifecycle creation, resolves and exports
immutable `AUDIT_ROOT` and `AUDIT_RUN_ID`, maps the target to exactly one
route, supplies invocation-scoped `AUDIT_TMP_ROOT` and `AUDIT_EVIDENCE_PATH`, changes to
`AUDIT_ROOT`, and invokes the driver with `<target> <validated-target-args...>` verbatim
(also exporting `AUDIT_TARGET` and `AUDIT_TARGET_ARGS_JSON`). It keeps the lifecycle open
while the driver runs, forwards TERM/INT/HUP to the complete child process group, waits for
termination, and performs exactly one locked terminal append (`complete`, `failed`, or
`interrupted`, with the nonzero exit) after that driver exits.

Exit zero is transport success, never completion evidence. Before logging `complete`, the
boundary requires an atomic schema-v1 evidence file bound to the exact `AUDIT_RUN_ID`, target,
validated target-argument array, terminal `state: complete`, and native machine verdict. A
no-op such as `-- true`, stale evidence, a symlink, or mismatched target fails closed. Scripted
routes publish it with `scripts/audit-evidence.sh complete <NATIVE-VERDICT>` only after their
checks finish.

The shipped production driver is a script. Use it rather than substituting a preflight
callback:

```bash
ROOT=$(git rev-parse --show-toplevel)
"$ROOT/.agro/skills/audit/scripts/audit-run.sh" \
  implementation <slug> --pr <N> --repo <owner/name> -- \
  "$ROOT/.agro/skills/audit/scripts/route-driver.sh"
```

The driver runs the deterministic gates itself for the `implementation` and `pr` targets,
prints the gate report with a final `AUDIT-EVIDENCE: <NATIVE-VERDICT>` line, and atomically
publishes the correlated evidence. It launches no nested inference CLI. The active session
reads the report-only routes (`prs`, `harness`, `context`, `skills`, `drift`, `full`)
directly; they never gated a merge, and the driver exits 64 for them
without evidence.

**What the boundary requires is target-correlated schema-v1 evidence, not a particular process
shape.** This driver is the shipped way to produce it; any protocol that publishes evidence
bound to the exact run id, target, and validated argument array satisfies the contract equally.
A protocol that cannot publish it fails closed.
Do not run the boundary merely to obtain environment JSON and then execute route work outside
it. An inherited ID identifies child mode and is never replaced or independently logged. The
generated ID matches `audit-[0-9]{8}T[0-9]{6}Z-[A-Za-z0-9._-]+`.

Read exactly the route returned by that boundary; supporting scripts/references are private,
never targets. Children inherit all roots and the ID, return structured observations, and
suppress their own memory append. Native verdicts are preserved; the dispatcher does
not normalize them.

Each route is report-only except disclosed local state: invocation-scoped temp/recovery files and the single audit log.
No route may ready or merge a PR. No route fetches remote refs, or writes a GitHub comment,
label, close, or issue. When a report leads to one of these writes, tell the operator the exact
command to type, then stop:

| Write | Command that the operator types |
|---|---|
| Proof comment on one PR | `/audit-apply pr <N> [--repo O/N] [--base B] --proof` |
| Proof comments, labels, or closes in the queue | `/audit-apply prs [--repo O/N] [filters] --apply proof\|labels\|close [--close-stale-days N]` |
| Issue for an external proposal | `/audit-apply harness --external <url\|path> --apply issue [--confirm]` |

Add `--dry-run` to print the plan and write nothing. Without `--confirm`, the issue command stops after the preview. A close requires `--close-stale-days N`.
