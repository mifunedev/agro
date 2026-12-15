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

## Round 1 (rubric v1)

Artifact: `.agro/tasks/graduation-walkthrough/hero-grade/mock/`@`e06cf234f40775352e07cd0fc8757efd68a123a1`. Rubric: v1 at `2bf8618c8fac0ae8b786100f7af19add358ea777`.
Personas: G1 Motion designer · G2 Brand and visual designer · G3 Product and UX designer · G4 Accessibility designer · G5 Front-end design engineer from `personas.md` at `2bf8618c8fac0ae8b786100f7af19add358ea777`
Edits since the previous round: fix round 1 (all round 0 targets) plus two operator requests (the laptop keeps the focus until the shell switch; elements appear, trace, link, then highlight).
Graders so far: 10

| Grader | Batch | Total |
| --- | --- | ---: |
| R1-G1 | 1 | 0.886 |
| R1-G2 | 1 | 0.891 |
| R1-G3 | 1 | 0.875 |
| R1-G4 | 1 | 0.886 |
| R1-G5 | 1 | 0.881 |

n: 5 · mean: 0.884 · min: 0.875 · max: 0.891 · sd: 0.006 · mean_prev: 0.766 · sd_prev: 0.008 · spread: 0.008 · delta: 0.118 · decision: continue

Arithmetic check: all ok. No outlier.
Mean per criterion: C1 0.932 · C2 0.894 · C3 0.884 · C4 0.776 · C5 0.908 · C6 0.868 · C7 0.872 · C8 0.908 · C9 0.912 · C10 0.908
First-gap counts: C4 5/5
Top gaps: C4 (0.027), C2 (0.015), C6 (0.013), C7 (0.013), C3 (0.012), C1 (0.009), C5 (0.009), C8 (0.007), C9 (0.006), C10 (0.005)
Verified findings:
- The visible Pause label never changes to Play — `mock/src/components/TerminalSession.tsx:176`.
- The placeholder pill and the pause/held labels are 10px — `mock/src/App.tsx:78`, `mock/src/components/TerminalSession.tsx:156,169`.
- The quiet mask covers the subtitle and CTAs, not the headline; the docker.sock curve still crosses the headline — `mock/src/components/HeroStage.tsx:322-327`, iter-8 1440x900 and 1920x1080.
- Dimmed labels and nodes at 0.5 are faint and likely below AA (4/5 graders; iter-8 step 4 and step 7).
- The laptop node crowds the headline top at 1280x650 and 1920x1080 (iter-8).
- The fleet step ends with every node lit; the auth beat lights an empty console region (iter-8 step 7 and step 9).
- At 1000x700 and 390x844 the terminal sits mostly below the fold; 1920x1080 leaves an empty band (iter-8).
- Stray blank line in TerminalSession.tsx; HeroStage.tsx is dense.
Rejected findings:
- "The brain stays dimmed during create brain" (G3) — operator decision: the laptop keeps the focus until the prompt switches.
- "`agro-sbx-hand-2` breaks `agro-sbx-<profile>`" (G3, G5) — operator-approved name.
- "`agro auth login` sits outside `agro sbx`" (G3) — the real auth verb.
- "The empty pnpm-workspace.yaml remains" (G3) — required to isolate the mock from the harness root workspace.
- "The hand and console creates omit `--profile`" (G3, G5) — the defaults are intentional and printed on screen (round 0 fix).
Decision: continue

Fix brief, round 2: rubric v1. Targets: C4, C2, C6, C7, C3, C10.
Verified findings: see Round 1.
Owned write path: `.agro/tasks/graduation-walkthrough/hero-grade/mock/`.
Growth allowed: README lines for any new known limit (C10); evidence `evidence/iter-9/` (C4, C6).
Result: all round 2 targets, the reinstated grader findings, and the chapter-jump fix done in 22eb7108145e2474b14d8dc2579390b1df7c1dc9. Skipped finding: "terminal mostly below the fold at 1000x700 and 390x844"; iter-8 already showed 7 or more lines, and the layout was tightened anyway. Chapter bug: the install step was tagged chapter brain (heroTerminal.ts:85); install is now a prelude with no chapter button.
Words: README 942 → 1287 (growth allowed for C10). ste-check exit: not applicable.

Operator direction during fix round 2: "graders take priority." These round 1 rejected findings are reinstated as fix targets:
- Focus on the created element. The brain takes the focus when it is created; the "you are here" ring still follows the shell host.
- `--profile hand` is now explicit on the hand and console creates.
- The `agro-sbx-<profile>[-<n>]` convention is documented, and the hand-2 diagram label is aligned with the table.
- The README now gives the reason for `pnpm-workspace.yaml`.
The `agro auth login` finding stays rejected (the real verb).
Open items approved by the operator per advisor recommendation: transfer the graded copy to the live mock after the run ends; launch the website advisor after the transfer.

## Round 2 (rubric v1)

Artifact: `.agro/tasks/graduation-walkthrough/hero-grade/mock/`@`22eb7108145e2474b14d8dc2579390b1df7c1dc9`. Rubric: v1 at `2bf8618c8fac0ae8b786100f7af19add358ea777`.
Personas: G1 Motion designer · G2 Brand and visual designer · G3 Product and UX designer · G4 Accessibility designer · G5 Front-end design engineer from `personas.md` at `2bf8618c8fac0ae8b786100f7af19add358ea777`
Edits since the previous round: fix round 2 (round 1 targets, the reinstated grader findings, and the chapter-jump fix).
Graders so far: 15

| Grader | Batch | Total |
| --- | --- | ---: |
| R2-G1 | 1 | 0.917 |
| R2-G2 | 1 | 0.889 |
| R2-G3 | 1 | 0.906 |
| R2-G4 | 1 | 0.908 |
| R2-G5 | 1 | 0.903 |

n: 5 · mean: 0.905 · min: 0.889 · max: 0.917 · sd: 0.010 · mean_prev: 0.884 · sd_prev: 0.006 · spread: 0.010 · delta: 0.021 · decision: continue

Arithmetic check: all ok. No outlier (median 0.906).
Mean per criterion: C1 0.950 · C2 0.908 · C3 0.892 · C4 0.836 · C5 0.908 · C6 0.880 · C7 0.914 · C8 0.910 · C9 0.934 · C10 0.928
First-gap counts: C4 5/5
Top gaps: C4 (0.020), C2 (0.013), C6 (0.012), C3 (0.011), C5 (0.009), C7 (0.009), C8 (0.007), C1 (0.007), C9 (0.005), C10 (0.004)
Verified findings:
- The focus returns to rest while each command is typed — `mock/src/lib/focus.ts:110`.
- The stage-bar fill animation is not gated under reduced motion — `mock/src/components/StageNode.tsx:35`, `mock/src/index.css:41-47`.
- `PLACEHOLDER_OUTPUT` does not drive the placeholder notice; `SessionPlayer.isPaused` has no caller — `mock/src/data/heroTerminal.ts:1`, `mock/src/lib/sessionPlayer.ts:33`.
- The README says `?step` takes 0–9, but there are 9 steps (0–8) — `mock/README.md:10`.
- The hand node nearly touches the top edge of the terminal card at 1280x650, 1366x657, and 1440x900; the docker.sock and ssh labels read faint; the docker.sock draw hides under the quiet mask; the ssh path hooks at 1920x1080 (iter-9).
- The terminal renders in a fallback Courier-like monospace at 11–12px (iter-9).
- At 1000x700 the chapter row and the lower terminal are below the fold; the compact dot weave carries little meaning; 1920x1080 leaves an empty band (iter-9).
- Spawn and highlight transitions do not freeze on pause.
Rejected findings: "`agro auth login` sits outside `agro sbx`" (G5) — the real verb.
Decision: continue

Fix brief, round 3: rubric v1. Targets: C4, C2, C6, C3, C5, C7, C8.
Verified findings: see Round 2.
Owned write path: `.agro/tasks/graduation-walkthrough/hero-grade/mock/`.
Growth allowed: README lines for new limits (C10); evidence `evidence/iter-10/` including a frame sequence (C3).
Result: all round 3 targets and the operator brain-command change (--harness claude) done in 4b13d75a79943307d72401a70d59e8ed9bf1b42c. Deviations: 11px terminal text below 640px (a 12px fleet table wraps at 390); column gap 72px; short-height top padding 80px. No finding skipped.
Words: README 1287 → 1793 (growth allowed for C10). ste-check exit: not applicable.

Operator request during fix round 3: ask the graders whether `agro sbx` should switch to `agro node`. Round 3 grader briefs add one unscored question after `citation_errors:`, as a `naming:` line. The question does not change the rubric, the anchors, or the score lines. reports.mjs reads only the score lines. Context: spec decision 6 rejected `agro node` (a docker container is a process, not a machine), and ADR #1766 records that rejection.

## Round 3 (rubric v1)

Artifact: `.agro/tasks/graduation-walkthrough/hero-grade/mock/`@`4b13d75a79943307d72401a70d59e8ed9bf1b42c`. Rubric: v1 at `2bf8618c8fac0ae8b786100f7af19add358ea777`.
Personas: G1 Motion designer · G2 Brand and visual designer · G3 Product and UX designer · G4 Accessibility designer · G5 Front-end design engineer from `personas.md` at `2bf8618c8fac0ae8b786100f7af19add358ea777`
Edits since the previous round: fix round 3 (round 2 targets) plus the operator brain command `--harness claude`. The briefs added one unscored `naming:` question.
Graders so far: 20

| Grader | Batch | Total |
| --- | --- | ---: |
| R3-G1 | 1 | 0.899 |
| R3-G2 | 1 | 0.900 |
| R3-G3 | 1 | 0.892 |
| R3-G4 | 1 | 0.908 |
| R3-G5 | 1 | 0.891 |

n: 5 · mean: 0.898 · min: 0.891 · max: 0.908 · sd: 0.007 · mean_prev: 0.905 · sd_prev: 0.010 · spread: 0.010 · delta: -0.007 · decision: stop

Arithmetic check: all ok. No outlier.
Mean per criterion: C1 0.928 · C2 0.908 · C3 0.888 · C4 0.850 · C5 0.886 · C6 0.870 · C7 0.900 · C8 0.914 · C9 0.918 · C10 0.942
First-gap counts: C4 4/5, C6 0/5, C5 0/5 (G2: C4; G5: C4; G3: C4; G1: C4; G4: C4)
Top gaps: C4 (0.018), C6 (0.013), C3 (0.011), C5 (0.011), C2 (0.013), C7 (0.010)
Verified findings:
- Citation error: README § Motion claims `motion.ts` is the single source of every duration, but `mock/src/components/StageStrip.tsx:53` hard-codes `duration-300`. This is a defect (a false claim).
- The top terminal line is half-clipped at the scroll edge (iter-10 step7 and step9).
- The brain node sits far below the text column; the docker.sock lane runs close to the subhead (iter-10).
- At 390x844 and 1000x700 most of the terminal is below the fold.
Rejected findings: none new.
Unscored naming question (`agro sbx` vs `agro node`): 5/5 "switch to node". Reasons given: the hero copy and the output already say "node"; "sbx" is an opaque abbreviation; screen readers spell "sbx" letter by letter; `agro sbx create agro-sbx-brain` stutters. Graders did not see spec decision 6, which rejected `agro node`.
Decision: stop: STOP-CONVERGED (delta -0.007 ≤ spread 0.010). The --rounds 3 cap is also reached.

## Post-final edit (ungraded)

Revision: bc1048b99897773da81e7ecb5c795470c4e0a012. Defect: README § Motion claimed `motion.ts` is the single source of every duration, but `mock/src/components/StageStrip.tsx:53` hard-coded `duration-300`. StageStrip now reads `cssTransition(...)` from motion.ts (0.32s focus curve).
Reason for no graded round: the --rounds 3 cap is reached.

Outcome: STOP-CONVERGED · final mean 0.898 (round 3) · rubric v1 · 3 improvement rounds after the baseline · transferred to `spec-agro-website-terminal/` (operator-approved).
