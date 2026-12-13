# Completeness rubric — Hand shell and cross-provider hands list PRD

Subject: `.agro/tasks/hand-shell-provider-list/prd.md` in `mifunedev/agro`.
Evidence base: `mifunedev/agro` at commit `e049fc78da95a2f4afed0015a167f4ef53b54d69` (development).

Rubric version: 1.

Purpose: the PRD must cover the scope that the operator agreed. The agreed scope has two parts and one evidence matrix.

- Part A: `agro shell <hand>` attaches to a hand as user `sandbox` in `/home/sandbox`. The command refuses an ambiguous name. A docker hand gets the agro zsh theme from `.agro/install/.zshrc` only when `~/.zshrc` is empty. The prompt shows the hand name through `SANDBOX_NAME`. The `mifunetu` image stage does not change.
- Part B: `agro hands list` without `--provider` covers every provider and skips a failing provider. The table has `NAME`, `PROVIDER`, `STATUS`, and `DESC`. `--json` only adds keys. A brain-local store holds descriptions. `--desc` on create and a `describe` verb set them. A list prunes stale keys.
- Evidence matrix: A1 shell user and home, A2 theme, A3 operator edits survive, A4 ambiguity refused, A5 image stays agro-free, B1 list across providers, B2 one provider down, B3 all down exits 1, B4 descriptions stored, B5 prune, B6 json additive, B7 `--provider` filters, D1 docs and skill. A manual review transcript proves the change.

## How to score

1. Score each criterion with any value from 0 to 1, with at most 3 decimals (for example 0.725). The 0, 0.5 and 1 anchors below are reference points, not the only allowed values. Interpolate between them by how much of the next anchor the artifact meets.
2. Artifact score = Σ (weight × criterion score). Report it from 0 to 1 with at most 3 decimals.
3. A "grounded" claim about current behavior cites `mifunedev/agro` at `e049fc78` with a file and a symbol or line range, and the cited source supports the claim. A claim with no such citation counts as grounded only when the artifact labels it a proposal.
4. Score what the artifact says. Do not credit intent that the artifact does not state.
5. Name the top 3 gaps, highest weight × missing score first.

Weights sum to 1.00.

| ID | Criterion | Weight |
| --- | --- | --- |
| C1 | Scope, goals and non-goals | 0.08 |
| C2 | Current-state claims grounded at `e049fc78` | 0.10 |
| C3 | Hand attach behavior | 0.12 |
| C4 | Ambiguous and unmatched names | 0.07 |
| C5 | Theme seed, hand name, image unchanged | 0.12 |
| C6 | Cross-provider list and failure handling | 0.13 |
| C7 | Description store, flags, verb, prune, JSON | 0.13 |
| C8 | Binary criteria and test mapping | 0.10 |
| C9 | Manual review evidence and docs | 0.08 |
| C10 | Open operator decisions | 0.07 |

## Anchors

### C1 — Scope, goals and non-goals (0.08)

- **1:** The artifact states the goal, the in-scope surfaces, and explicit non-goals or exclusions.
- **0.5:** Goal and scope are stated, but non-goals are absent or only implied.
- **0:** Scope must be inferred from scattered text.

### C2 — Current-state claims grounded at `e049fc78` (0.10)

Sample every "today", "current" or "already" claim.

- **1:** Every current-state claim that a design decision depends on cites a file and a symbol or line range, and a spot check of at least 5 citations finds them accurate.
- **0.5:** Most such claims cite sources, but at least one decision-bearing claim is uncited, or one citation is wrong, stale or does not support its claim.
- **0:** Current-state claims are mostly uncited, or two or more citations are wrong.

### C3 — Hand attach behavior (0.12)

- **1:** The artifact states how `agro shell <hand>` finds the hand, the transport, the remote command, and binary checks for user `sandbox` and home `/home/sandbox` (matrix A1).
- **0.5:** The attach path is stated, but the user or the home check is missing or not binary.
- **0:** The artifact does not say how `agro shell` reaches a hand.

### C4 — Ambiguous and unmatched names (0.07)

- **1:** The artifact gives binary checks with exit codes for a sandbox and hand collision, a hand name in two providers, and no match (matrix A4).
- **0.5:** One or two of the three cases have binary checks.
- **0:** No case has a binary check.

### C5 — Theme seed, hand name, image unchanged (0.12)

- **1:** The artifact states the theme source, the seed on create and fork, the empty-file condition with a test that keeps a non-empty file, how `SANDBOX_NAME` reaches an SSH login, and a check that the `mifunetu` stage stays unchanged (matrix A2, A3, A5).
- **0.5:** The seed is stated, but one of the condition, the hand name path, or the image check is missing.
- **0:** The theme is not addressed.

### C6 — Cross-provider list and failure handling (0.13)

- **1:** The artifact states the provider set and order, the preflight timeout, the skip message, the exit codes for some down and all down, the table columns, and the `--provider` filter, each as a binary check (matrix B1, B2, B3, B7).
- **0.5:** The fan-out is stated, but the failure rules or the filter lack binary checks.
- **0:** The list change is absent.

### C7 — Description store, flags, verb, prune, JSON (0.13)

- **1:** The artifact states the store path, the key format, the write safety under concurrency, `--desc`, the `describe` verb and its registry entry, the prune rule and its guard for a failed provider, and additive `--json` keys (matrix B4, B5, B6).
- **0.5:** The store and one setter are stated, but prune, concurrency, or JSON compatibility is missing.
- **0:** Descriptions are absent.

### C8 — Binary criteria and test mapping (0.10)

- **1:** Every story criterion is binary and executable, each matrix row maps to a story criterion, and the test plan names a test file and cases for each story.
- **0.5:** Most criteria are binary, but at least one matrix row has no criterion or one story has no test file.
- **0:** Criteria are mostly vague, or the test plan is absent.

### C9 — Manual review evidence and docs (0.08)

- **1:** A last story names the transcript path, a zero-cost read-only check before any resource is created, each command through the user entry point, the observed values to show, and cleanup; a story updates docs, the hands skill, and the changelog (matrix D1).
- **0.5:** The transcript or the docs story exists, but the pre-check, the cleanup, or one doc surface is missing.
- **0:** Neither exists.

### C10 — Open operator decisions (0.07)

- **1:** The artifact lists each decision that needs the operator, or states "None" and records each settled choice (for example the breaking text output, the provider selection of other verbs, brain-local descriptions) as a decision.
- **0.5:** Some settled choices are recorded, but at least one choice with operator impact is neither listed as open nor recorded as decided.
- **0:** No decision section, or a choice with operator impact is hidden.

## Grader output format

grader: <id>
score: <0.000–1.000>
C1: <0.000–1.000> — <one-line reason>
C2: <0.000–1.000> — <one-line reason>
C3: <0.000–1.000> — <one-line reason>
C4: <0.000–1.000> — <one-line reason>
C5: <0.000–1.000> — <one-line reason>
C6: <0.000–1.000> — <one-line reason>
C7: <0.000–1.000> — <one-line reason>
C8: <0.000–1.000> — <one-line reason>
C9: <0.000–1.000> — <one-line reason>
C10: <0.000–1.000> — <one-line reason>
top_gaps:
1. <criterion> — <gap>
2. <criterion> — <gap>
3. <criterion> — <gap>
citation_errors: <file:line claims checked and found wrong, or none>
