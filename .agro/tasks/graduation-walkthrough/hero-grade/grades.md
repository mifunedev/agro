# Grades — AGRO hero terminal mock

Source: `.agro/tasks/graduation-walkthrough/spec-agro-website-terminal/` in the main checkout (gitignored, uncommitted). Grading copy: `.agro/tasks/graduation-walkthrough/hero-grade/mock/` on `task/grade-sandbox-spec`. The copy excludes `node_modules/`, `dist/`, evidence iterations 0–5, `evidence/iter-7/video.mp4`, and `video.contact-sheet.png`.
Run: `--rounds 3 --workers 5 --batches 1 --persona`. Graders view screenshots by extracting them with `git show` into their own scratch folder (rubric rule 3).

## Round 0 (rubric v1)

Artifact: `.agro/tasks/graduation-walkthrough/hero-grade/mock/`@`c2c32c8766900284886d5ec9f99afe8308742ae5`. Rubric: v1 at `2bf8618c8fac0ae8b786100f7af19add358ea777`.
Personas: G1 Motion designer · G2 Brand and visual designer · G3 Product and UX designer · G4 Accessibility designer · G5 Front-end design engineer from `personas.md` at `2bf8618c8fac0ae8b786100f7af19add358ea777`
Edits since the previous round: none (baseline)
Graders so far: 5

| Grader | Batch | Total |
| --- | --- | ---: |
| R0-G1 | 1 | 0.770 |
| R0-G2 | 1 | 0.755 |
| R0-G3 | 1 | 0.761 |
| R0-G4 | 1 | 0.777 |
| R0-G5 | 1 | 0.766 |

n: 5 · mean: 0.766 · min: 0.755 · max: 0.777 · sd: 0.008

Arithmetic check: all ok. No outlier (median 0.766; every total is within 0.050 of it).
Mean per criterion: C1 0.896 · C2 0.888 · C3 0.750 · C4 0.682 · C5 0.796 · C6 0.770 · C7 0.834 · C8 0.704 · C9 0.826 · C10 0.100
First-gap counts: C10 4/5, C4 1/5
Top gaps: C10 (0.045), C4 (0.038), C3 (0.025), C8 (0.024), C6 (0.023), C5 (0.020), C7 (0.017), C2 (0.016), C1 (0.015), C9 (0.012)
Verified findings:
- README has no open decisions, known limits, brand sources, devDependency reasons, or `pnpm build` — `mock/README.md` (git grep finds none).
- Dim label opacity 0.25 and dim node opacity 0.35 — `mock/src/lib/focus.ts:15`.
- Timings and table head at `text-muted-foreground/60` — `mock/src/components/TerminalSession.tsx:40,49`.
- The Pause button changes its aria-label only and has no `aria-pressed` — `mock/src/components/TerminalSession.tsx:129`.
- Hand create has no `--profile`, and the fleet lists SIZE n4 for nodes created without `--spec` — `mock/src/data/heroTerminal.ts:115,136`.
- Long commands wrap mid-flag; content below the fold at 1280x650, 1366x657, 1000x700, and 390x844 — evidence/iter-6 screenshots.
- Motion timings are split across `index.css`, `focus.ts`, and inline literals in `HeroStage.tsx`.
Rejected findings: "`agro auth login` sits outside `agro sbx`" (G5) — it is the real auth verb in the spec, not a contradiction.
Decision: continue

Fix brief, round 1: rubric v1. Targets: C10, C4, C3, C8, C6, C5, C7, C9.
Verified findings: see Round 0.
Owned write path: `.agro/tasks/graduation-walkthrough/hero-grade/mock/`.
Growth allowed: README sections for open decisions and known limits, brand sources, devDependency reasons, and build and test commands (C10, C8, C5 need this text); new evidence screenshots in `evidence/iter-8/` (C4, C6).
Result: all targets done in e06cf234f40775352e07cd0fc8757efd68a123a1; no finding skipped. Operator requests added mid-round: the focus and the "you are here" ring stay on the laptop until the prompt switches to the brain; the diagram starts empty and each element appears, traces, links, then highlights.
Words: README 195 → 942 (growth allowed for C10, C8, C5). ste-check exit: not applicable (app source).
