# Completeness rubric — `/recover` skill

Subject: `.agro/skills/recover/SKILL.md` in `mifunedev/agro`.
Evidence base: `mifunedev/agro` at commit `1b437eb8052dafa79ca87e198e0d910fdd29d820` (`feat/1854-recover-skill`).

Rubric version: 2.
Change from version 1: Updated C4 anchor to explicitly require operator-supplied target harness filtering (`--harness <agy|claude|codex|pi>` or named harness) combined with search-string matching, multi-match disambiguation, and fallback to all installed harnesses when omitted (per operator requirement). Weights unchanged.

## How to score

1. Score each criterion with any value from 0 to 1, with at most 3 decimals (for example 0.725). The 0, 0.5 and 1 anchors below are reference points, not the only allowed values. Interpolate between them by how much of the next anchor the artifact meets.
2. Artifact score = Σ (weight × criterion score). Report it from 0 to 1 with at most 3 decimals.
3. Score what the artifact says. Do not credit intent that the artifact does not state.
4. Name the top 3 gaps, highest weight × missing score first.

Weights sum to 1.00.

| ID | Criterion | Weight |
| --- | --- | --- |
| C1 | Scope, triggers, and skill boundaries | 0.12 |
| C2 | Read-only safety, secret handling, and anti-fabrication guards | 0.14 |
| C3 | Multi-harness session stores and CLI resume commands | 0.15 |
| C4 | Bounded session discovery, harness filtering, and disambiguation | 0.15 |
| C5 | Transcript extraction and live Herdr/Git drift reconciliation | 0.16 |
| C6 | Recovery bundle output contract | 0.12 |
| C7 | Open operator decisions and failure-path handling | 0.08 |
| C8 | Concision, STE compliance, and skill format hygiene | 0.08 |

## Anchors

### C1 — Scope, triggers, and skill boundaries (0.12)

- **1:** Frontmatter states positive `TRIGGER when:` conditions and negative `Do NOT trigger` exclusions; body includes a boundary table separating `/recover` from `/compact-handoff`, `/supervisor`, `/herdr`, and `/delegate` with accurate relative links.
- **0.5:** Positive triggers and scope are stated, but negative triggers or one or more boundary distinctions are missing or vague.
- **0:** Scope or triggers must be inferred from scattered text, or boundaries overlap existing skills without distinction.

### C2 — Read-only safety, secret handling, and anti-fabrication guards (0.14)

- **1:** States explicit non-negotiable rules: strictly read-only (never launches harnesses, sends pane input, kills panes, mutates Git, or dispatches workers); permission-bypass flags are opt-in only when explicitly requested; scrubs secrets/tokens from transcripts; never invents IDs/paths/handles and marks missing values with `<unknown: ...>`.
- **0.5:** States read-only intent, but omits one of: opt-in bypass rule, secret redaction rule, or explicit `<unknown: ...>` placeholder rule.
- **0:** Allows mutating actions by default, omits safety guards, or permits guessing missing session identifiers.

### C3 — Multi-harness session stores and CLI resume commands (0.15)

- **1:** Covers all four AGRO harnesses (`agy`, `claude`, `codex`, `pi`) with exact store paths, exact resume command syntax, exact opt-in permission-bypass flag (or explicit note when none exists), and `agy conversations list`; instructs checking only stores present on the machine.
- **0.5:** Covers at least three harnesses accurately, or omits opt-in flags, store paths, or missing-store handling for one harness.
- **0:** Covers fewer than three harnesses, or gives wrong or placeholder CLI syntax.

### C4 — Bounded session discovery, harness filtering, and disambiguation (0.15)

- **1:** Supports operator-supplied target harness filtering (e.g., `--harness <agy|claude|codex|pi>` or naming the harness) combined with a search string (snippet, branch/PR/task name, error text, or phrase), falls back to all installed harness stores when no harness is specified, defines exact-ID fast path (including extracting UUID from `<uuid>/task-<n>`), bounds text search to recent files first (with operator confirmation before widening), prints a multi-match disambiguation table without guessing, and lists checked stores on zero matches.
- **0.5:** Describes search and disambiguation, but omits explicit harness-filtered + search-string lookup, all-harness fallback, bounded-search protection, UUID extraction from task handles, or zero-match reporting.
- **0:** Uses unbounded recursive grep, ignores harness filters, or guesses among multiple matches.

### C5 — Transcript extraction and live Herdr/Git drift reconciliation (0.16)

- **1:** Specifies tail inspection of JSONL transcripts to extract objective/phase, worktree/branch/PR/contract refs, monitor handles, and constraints; cross-checks live `herdr agent list`, `herdr pane list`, `herdr pane read <pane> --source visible`, and live Git/PR state; explicitly reconciles drift so completed phases or merged PRs are not re-run.
- **0.5:** Covers transcript tail reading and Herdr checks, but omits Git/PR cross-checks, monitor handle extraction, or explicit drift reconciliation.
- **0:** Relies solely on transcript text without verifying live Herdr or Git state.

### C6 — Recovery bundle output contract (0.12)

- **1:** Specifies an exact 3-part output order (session summary, single fenced resume command, single fenced continuation prompt) and requires the continuation prompt to reconcile monitors (`manage_task list` / `MonitorList`), verify live child panes before steering or launching, resume from the first unresolved step, and preserve out-of-scope constraints.
- **0.5:** Defines the output parts, but omits one required element of the continuation prompt (monitor reconciliation, duplicate-launch prevention, or constraint preservation).
- **0:** Output format is unspecified or omits either the resume command or the continuation prompt.

### C7 — Open operator decisions and failure-path handling (0.08)

- **1:** Explicitly handles edge/failure cases and operator decisions: no clue given (lists recent sessions and asks), ambiguous multi-match (asks operator), unavailable Herdr daemon or missing `gh`/harness binary (degrades cleanly and marks unverified state `<unknown: ...>`), and permission-bypass opt-in choice.
- **0.5:** Handles at least two failure/decision cases (e.g., no clue and multi-match), but omits degraded-environment handling (Herdr/gh unavailable) or working-directory/cwd considerations for resume commands.
- **0:** Assumes happy-path single match with all tools available.

### C8 — Concision, STE compliance, and skill format hygiene (0.08)

- **1:** Valid YAML frontmatter (`name` matches directory, `argument-hint` wired in body, narrow `allowed-tools`), under 500 lines, concise with no repeated sections, concrete examples covering main modes, and written in clean Simplified Technical English (short declarative sentences, imperative procedures, no vague pronouns or filler like "as needed").
- **0.5:** Valid structure and under 500 lines, but contains minor STE/vague-wording issues, minor repetition, or incomplete examples.
- **0:** Invalid frontmatter, over 500 lines, missing examples, or verbose/contradictory prose.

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
top_gaps:
1. <criterion> — <gap>
2. <criterion> — <gap>
3. <criterion> — <gap>
citation_errors: <file:line claims checked and found wrong, or none>
