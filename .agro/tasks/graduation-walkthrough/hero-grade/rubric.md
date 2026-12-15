# Completeness rubric — AGRO hero terminal mock

Subject: the grading copy `.agro/tasks/graduation-walkthrough/hero-grade/mock/` in `mifunedev/agro` (harness), branch `task/grade-sandbox-spec`. The copy holds the Vite app source (`src/`), `README.md`, `package.json`, and the screenshot evidence (`evidence/`).
Purpose: the hero section of the AGRO website. A visitor sees a simulated `agro` terminal session and an animated diagram that shows what each command does. The page must sell the product (go-to-market) in the first seconds.
Evidence base: the grading copy itself, at the artifact SHA. The source code and the committed screenshots are the evidence. No external repository is cited.

Rubric version: 1.

## How to score

1. Score each criterion with any value from 0 to 1, with at most 3 decimals (for example 0.725). The 0, 0.5 and 1 anchors below are reference points, not the only allowed values. Interpolate between them by how much of the next anchor the artifact meets.
2. Artifact score = Σ (weight × criterion score). Report it from 0 to 1 with at most 3 decimals.
3. Judge rendered output from the committed screenshots under `evidence/` (the latest `iter-*` folder is the current state). To view a screenshot, extract it with `git show <sha>:<path> > <your scratch dir>/<name>.png` and open the file with the image viewer of your harness. Judge motion and timing from the source (`src/`) and from frame sequences in `evidence/`. A behavior counts only when the source implements it or a screenshot shows it.
4. Score what the artifact shows or implements. Do not credit intent that the artifact does not show.
5. Name the top 3 gaps, highest weight × missing score first.

Weights sum to 1.00.

| ID | Criterion | Weight |
| --- | --- | --- |
| C1 | Terminal session realism | 0.14 |
| C2 | Diagram sync and focus highlighting | 0.14 |
| C3 | Node and edge animation craft | 0.10 |
| C4 | Visual hierarchy and readability | 0.12 |
| C5 | Brand fidelity and GTM message | 0.10 |
| C6 | Responsive layouts | 0.10 |
| C7 | Accessibility and reduced motion | 0.10 |
| C8 | Engineering quality and minimal dependencies | 0.08 |
| C9 | Story coherence and data accuracy | 0.07 |
| C10 | Open operator decisions | 0.05 |

## Anchors

### C1 — Terminal session realism (0.14)

- **1:** The terminal reads as one continuous real shell session: window chrome with a title that follows the shell, a colored `user@host:cwd $` prompt, a caret, typing with varied cadence, spinners that resolve into ✔ lines with timings, output in a muted tone and commands in the foreground tone, auto-scroll in a fixed height, and a loop that clears and restarts. Screenshots at two or more steps show these.
- **0.5:** The session plays and loops, but two or more of these features are absent, or one breaks the illusion (for example a line that overflows sideways, a misaligned table, or a reset per command).
- **0:** The terminal shows static text or a component demo with no simulated session.

### C2 — Diagram sync and focus highlighting (0.14)

- **1:** Each terminal step maps to a diagram beat that the source derives from session state. The nodes and edges that the current step touches are highlighted, and the others are dimmed, so the active part of the process is clear at a glance. Pause, chapter jump, and loop reset keep the diagram in sync. Screenshots at several steps show a distinct focus for each step.
- **0.5:** The diagram builds with the session, but the focus is weak or absent for some steps, or one control (pause, jump, or loop) can leave the diagram out of sync.
- **0:** The diagram is static, unrelated to the terminal, or not visible.

### C3 — Node and edge animation craft (0.10)

- **1:** Nodes spawn with an intentional motion (scale, fade, ring). New edges draw from source to target. Edges in use carry a directional pulse. Timings and easings are consistent and named in one place. The motion is smooth and not busy: no more than one emphasized beat at a time.
- **0.5:** Nodes and edges animate, but the motion is generic, inconsistent, or competes with the terminal.
- **0:** No node or edge animation, or the animation glitches (jumps, flicker, clipping) in the evidence.

### C4 — Visual hierarchy and readability (0.12)

- **1:** The headline reads first, the terminal second, and the diagram third. All text in the screenshots is legible: diagram names are 14px or larger and labels 11px or larger. Foreground text keeps a clear contrast where diagram lines pass behind it. No label is clipped or collides with another element.
- **0.5:** The hierarchy holds, but one or more labels are small, faint, clipped, or collide, or a diagram line visibly harms text legibility.
- **0:** The diagram competes with the headline or the terminal, or text is illegible in the evidence.

### C5 — Brand fidelity and GTM message (0.10)

- **1:** Colors, type, radii, and layout follow the website brand (the README names the brand sources). The headline and subhead state the value in plain words. A primary CTA (a copyable install command with feedback) and a secondary CTA (docs) are visible above the fold at 1440x900. A placeholder notice is present but does not distract.
- **0.5:** The brand and CTAs are present, but the message is vague, a CTA is below the fold, or the placeholder notice distracts.
- **0:** No CTA, an off-brand look, or no clear value message.

### C6 — Responsive layouts (0.10)

- **1:** The evidence covers desktop sizes (at least 1280, 1440, and 1920 wide), short laptop viewports (650–760 tall), and mobile (390 wide). Each size shows an intentional layout with no overflow, clipping, or overlap. Narrow sizes use a deliberate simplified diagram.
- **0.5:** Most sizes work, but one size shows overflow, clipping, overlap, or important content below the fold without a reason.
- **0:** The layout breaks at a common size, or the evidence covers only one size.

### C7 — Accessibility and reduced motion (0.10)

- **1:** `prefers-reduced-motion` keeps the story (the session still advances, or a static final state with a clear focus) without motion. A visible pause/play control exists. Hover and keyboard focus pause the session. The diagram is `aria-hidden`. The terminal region has an accessible name. Controls have pressed or selected states. Contrast is AA for text.
- **0.5:** Reduced motion and pause exist, but one of the other items is missing or wrong.
- **0:** No reduced-motion handling, or no way to stop the animation.

### C8 — Engineering quality and minimal dependencies (0.08)

- **1:** Runtime dependencies are limited to react, react-dom, and motion. Each devDependency has a reason in the README. Session timing and diagram layout are pure functions with tests. One data file holds the session. No dead code from earlier approaches remains. The build and the test commands are documented.
- **0.5:** The dependencies are minimal, but tests are thin, a pure-function boundary is missing, or dead code remains.
- **0:** Extra runtime dependencies, no tests, or the data is spread across components.

### C9 — Story coherence and data accuracy (0.07)

- **1:** The session tells one coherent story (install, brain, hand for `mifunedev/website`, base, console node, fleet list). Node names follow `agro-sbx-<profile>` and are unique. The fleet table matches the nodes that the session created. Commands use the `agro sbx` CLI with `--profile` and `--spec`. Placeholder output is flagged in the data (`PLACEHOLDER_OUTPUT`).
- **0.5:** The story holds, but one name, row, or command contradicts another part of the session.
- **0:** The story is incoherent, or the commands do not match the `agro sbx` CLI.

### C10 — Open operator decisions (0.05)

- **1:** The README lists each open decision or known limit (for example placeholder output, viewports where content falls below the fold, deviations from the hero spec) with a recommendation.
- **0.5:** Some open items are listed, but without recommendations, or one known limit visible in the evidence is missing.
- **0:** No open decisions or limits are listed.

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
