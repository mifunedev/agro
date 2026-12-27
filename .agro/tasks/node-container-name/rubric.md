# Completeness rubric — PR #1871, docker node names

Subject: PR #1871 in `mifunedev/agro`: the diff and `pr-body.md` in `.agro/tasks/node-container-name/`.
Evidence base: `mifunedev/agro` at commit `09974df7e3e8dbb0b2417fe34eca4f8d7bf731fc` (development), and the PR head.

Rubric version: 1.

## How to score

1. Score each criterion with any value from 0 to 1, with at most 3 decimals (for example 0.725). The 0, 0.5 and 1 anchors below are reference points, not the only allowed values. Interpolate between them by how much of the next anchor the artifact meets.
2. Artifact score = Σ (weight × criterion score). Report it from 0 to 1 with at most 3 decimals.
3. Score what the artifact says and what the diff does. Do not credit intent that the artifact does not state. The pending routing replay and the CI result are out of scope for the score, because they run after the grading.
4. Name the top 3 gaps, highest weight × missing score first.

Weights sum to 1.00.

| ID | Criterion | Weight |
| --- | --- | --- |
| C1 | Operator outcome: names of new nodes | 0.20 |
| C2 | Legacy nodes keep working | 0.18 |
| C3 | Safety of containers and home data | 0.22 |
| C4 | Test and live evidence | 0.14 |
| C5 | Docs, help, skills, and changelog match the code | 0.14 |
| C6 | PR body: scope, divergence, and unverified items | 0.07 |
| C7 | Open operator decisions and next steps | 0.05 |

## Anchors

### C1 — Operator outcome: names of new nodes (0.20)

- **1:** For each profile, the diff sets the container name and the host name to the node name and the default volume to `<name>_workspace`, for `create` and `fork`, and tests pin these values.
- **0.5:** One profile, one verb, or one of the three names keeps the prefix or has no test.
- **0:** New nodes still get the generated prefix.

### C2 — Legacy nodes keep working (0.18)

- **1:** Each verb finds `agro-hand-<name>` by `<name>`, `recreate` gives the plain name and keeps the mounted volume, an interrupted recreate restores both forms, and a legacy brain identifies itself. Tests cover each part.
- **0.5:** One part is absent or has no test.
- **0:** A legacy node becomes unreachable.

### C3 — Safety of containers and home data (0.22)

- **1:** No verb acts on an unlabeled container or on another node, collisions refuse before a change, and `destroy` of a hand cannot remove a volume that `--volume` mounted. Tests cover each refusal.
- **0.5:** One path acts on a wrong target or removes kept data in a named scenario, or one refusal has no test.
- **0:** Two or more such paths exist.

### C4 — Test and live evidence (0.14)

- **1:** The unit tests cover each acceptance criterion with behavior, and a committed transcript shows real containers for create, rename, collision, kept volume, brain, and cleanup.
- **0.5:** The transcript or the tests leave two or more acceptance criteria without evidence.
- **0:** The evidence is only claims.

### C5 — Docs, help, skills, and changelog match the code (0.14)

- **1:** `docs/lifecycle-commands.md`, the CLI help, `node.md`, the validation check, and the changelog state the behavior of the diff. No sentence contradicts the code.
- **0.5:** One surface is stale or contradicts the code.
- **0:** Two or more surfaces are stale.

### C6 — PR body: scope, divergence, and unverified items (0.07)

- **1:** The body states what was asked, what was built, each divergence from the plan or an ADR with its reason, steps that a reviewer can run with observed results, and each unverified item.
- **0.5:** One of these parts is absent or vague.
- **0:** The body does not let a reviewer judge the change.

### C7 — Open operator decisions and next steps (0.05)

- **1:** The body states what the operator must do for an existing brain after the release, and each decision that stays open, or states that no decision stays open.
- **0.5:** One of the two is absent.
- **0:** Both are absent.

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
top_gaps:
1. <criterion> — <gap>
2. <criterion> — <gap>
3. <criterion> — <gap>
citation_errors: <file:line claims checked and found wrong, or none>
