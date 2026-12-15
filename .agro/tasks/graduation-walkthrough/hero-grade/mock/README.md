# AGRO website hero terminal mock

Go-to-market hero mock: one simulated `agro` terminal session from install to fleet, with chapter markers.
The session data lives in `src/data/heroTerminal.ts`; all output is placeholder (`PLACEHOLDER_OUTPUT`).
The engine is `src/lib/useTerminalSession.ts`; the window is `src/components/TerminalSession.tsx`.
The background stage (`src/components/HeroStage.tsx`) renders `deriveStage(entries)` behind the hero content: nodes sit in the negative space around the text and the card, and bezier links weave behind the headline and subtitle. `layoutHero` (`src/lib/heroLayout.ts`) places it from the measured `[data-stage]` rects; from 1024px wide it always uses the full layout (base stacks above hand when the card is narrow); below 1024px it uses a label-free weave of dots. A feathered mask (`layout.quiet`) fades every link to 15% under the subtitle and the CTAs.
Each step's `focus` (`src/data/heroTerminal.ts`) names the nodes and edges it touches; `deriveFocus` (`src/lib/focus.ts`) lights them from Enter until the next command is typed and dims everything else. A step with `shellFocus` switches to that focus at the frame where the shell host changes. The "you are here" ring follows the shell host only (`hereOf`): the laptop until the prompt becomes `sandbox@agro-sbx-brain`, then the brain.
The session is a precomputed timeline (`src/lib/sessionTimeline.ts`) played by a clock (`src/lib/sessionPlayer.ts`).
Dev only: `http://localhost:3500/?step=<n>` opens the session paused at the start of step `n` (0–9) and shows only the elements created before that step; Play resumes it.

## Commands

```sh
pnpm install
pnpm dev     # Vite dev server on http://localhost:3500
pnpm build   # type-check with tsc, then a production build in dist/
pnpm test    # Vitest: timeline, player loop, focus, stage, emphasis, and layout
```

## Motion

`src/lib/motion.ts` is the single source for every duration and easing. `motionCssVars` writes them into CSS custom properties on `<main>`, and the keyframes in `src/index.css` read only those variables.
An element appears only when the session creates it. The diagram is empty at page load and after each loop restart. Each birth runs four phases in strict order (`birthSchedule`): appear (the node fades and scales in, with one ripple), trace (the edge draws from the source to the new node), link (the edge label fades in), and highlight (the focus glow).
`deriveEmphasis` (`src/lib/focus.ts`) allows one emphasized effect per beat: a birth step shows no breathe or flash ring; packets on a new edge start after its highlight phase, and packets replace the breathe ring; otherwise a spinner breathes and a resolved line flashes.
Continuous effects are CSS animations that pause with the session. Hover or keyboard focus anywhere on the terminal window (title bar and scroll region) holds the session. A click on Pause releases the hold, so Play takes effect at once.

## Dependencies

Runtime: `react`, `react-dom`, and `motion` only.

| devDependency | Reason |
| --- | --- |
| `vite` | Dev server and production bundler. |
| `@vitejs/plugin-react` | JSX transform and fast refresh for Vite. |
| `tailwindcss` | Utility classes that match the website. |
| `@tailwindcss/vite` | Tailwind 4 integration for Vite. |
| `@fontsource-variable/montserrat` | Self-hosted Montserrat, the website's display font. |
| `typescript` | Type check in `pnpm build`. |
| `@types/react`, `@types/react-dom` | React types for TypeScript. |
| `vitest` | Unit tests for the pure timeline, focus, stage, and layout functions. |

## Brand sources

The mock copies these files of the website repository: `src/sections/HeroSection.tsx` (layout, grid background, green glow, CTA pair), `src/app/globals.css` (color tokens, radii, `oh-*` accents), and `src/app/layout.tsx` (Montserrat font). The mock adds two text tokens: `faint-foreground` (timings, table header, chapter numbers; 5.8:1 on the terminal background) and `stage-label` (node sublabels and chips).

## Open decisions and known limits

1. **Placeholder output.** Every output line, timing, and size is invented. Recommendation: replace them with lines from real release transcripts before the website merge, then set `PLACEHOLDER_OUTPUT` to `false` and remove the notice.
2. **Short viewports.** From 1024px wide and up to 760px tall, a smaller headline, a tighter rhythm, and an 18rem terminal keep every node, the console region, and the footer above the fold at 1280x650 and 1366x657. Recommendation: accept.
3. **Narrow views.** At 1000x700 and 390x844 the terminal starts below the CTAs, and only its title bar and first lines show above the fold. Recommendation: accept, because the headline and the install command come first; reconsider a terminal-first order on mobile if analytics show low scroll depth.
4. **Wrapped long commands.** The console create command and the hand create command wrap in the card at most widths. Lines break only at spaces, and the continuation is indented. Recommendation: accept, or shorten the brain host in the prompt (for example `sandbox@brain`) if the operator wants one-line commands.
5. **Defaults in output.** Commands that omit `--profile` or `--spec` print the default in a dim line (`profile hand · size n4 (defaults)`). Recommendation: confirm that the real CLI prints these defaults; if not, remove the lines or add the flags.
6. **Deviations from spec W8.** The Terminal|Console tab was removed, because one continuous session tells the story better. The pills became chapter markers that jump the session. The diagram moved from a side panel to the hero background. Recommendation: update W8 to match the mock.
7. **Reduced motion.** The session still advances, commands appear whole, and diagram phases switch instantly in the same order. Elements still appear only when created. Recommendation: accept.
8. **Hold on hover.** Hover or focus on the terminal window holds the session, and the `held` marker shows it. The chapter markers do not hold the session, so a jump plays at once. Recommendation: accept.
9. **Compact diagram.** Below 1024px the diagram is a label-free dot weave with no console region. Recommendation: accept; the terminal carries the names.

Spec: [spec-agro-website.md § Hero terminal (W8)](../spec-agro-website.md).
