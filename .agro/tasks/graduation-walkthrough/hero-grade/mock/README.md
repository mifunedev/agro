# AGRO website hero terminal mock

Go-to-market hero mock: one simulated `agro` terminal session from install to fleet, with chapter markers.
The session data lives in `src/data/heroTerminal.ts`; all output is placeholder (`PLACEHOLDER_OUTPUT`).
The engine is `src/lib/useTerminalSession.ts`; the window is `src/components/TerminalSession.tsx`.
The background stage (`src/components/HeroStage.tsx`) renders `deriveStage(entries)` behind the hero content: nodes sit in the negative space around the text and the card, and bezier links weave behind the headline and subtitle. `layoutHero` (`src/lib/heroLayout.ts`) places it from the measured `[data-stage]` rects; from 1024px wide it always uses the full layout (base stacks above hand when the card is narrow); below 1024px it uses a label-free weave of dots.
Each step's `focus` (`src/data/heroTerminal.ts`) names the nodes and edges it touches; `deriveFocus` (`src/lib/focus.ts`) lights them from Enter until the next command is typed and dims everything else. Continuous effects are CSS animations that pause with the session.
The session is a precomputed timeline (`src/lib/sessionTimeline.ts`) played by a clock (`src/lib/sessionPlayer.ts`); `pnpm test` runs the loop with fake timers.
Dev only: `http://localhost:3500/?step=<n>` opens the session paused at the start of step `n` (0–9); Play resumes it.

```sh
pnpm install
pnpm dev   # http://localhost:3500
```

Spec: [spec-agro-website.md § Hero terminal (W8)](../spec-agro-website.md).
