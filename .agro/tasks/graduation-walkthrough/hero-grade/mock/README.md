# AGRO website hero terminal mock

Go-to-market hero mock: one simulated `agro` terminal session from install to fleet, with chapter markers.
The session data lives in `src/data/heroTerminal.ts`; all output is placeholder (`PLACEHOLDER_OUTPUT`).
The engine is `src/lib/useTerminalSession.ts`; the window is `src/components/TerminalSession.tsx`.
The background stage (`src/components/HeroStage.tsx`, with `StageNode`, `StageLink`, and `StageRegion`) renders `deriveStage(entries)` behind the hero content: nodes sit in the negative space around the text and the card, and bezier links weave behind the text. `layoutHero` (`src/lib/heroLayout.ts`) places it from the measured `[data-stage]` rects; from 1024px wide it always uses the full layout (base stacks above hand when the card is narrow, and the laptop keeps 24px above the headline); below 1024px it uses a label-free weave of dots. A feathered mask (`layout.quiet`) fades every link to 15% under the headline, the subtitle, and the CTAs.
Each step's `focus` (`src/data/heroTerminal.ts`) names the nodes it touches from Enter. `deriveFocus` (`src/lib/focus.ts`) moves the focus to each created element, with its new edge and region, from the frame its line resolves, and dims everything else. Dimmed nodes and edges drop to 50% and 18%; dimmed text stays at 75%, which keeps every diagram label at 5.4:1 or more (`src/lib/palette.test.ts`). A step with `shellFocus` switches to that focus at the frame where the shell host changes. The "you are here" ring follows the shell host only (`hereOf`): the laptop until the prompt becomes `sandbox@agro-sbx-brain`, then the brain. After the fleet rows sweep, the `settle` step returns every element to one even resting level, so the idle prompt holds the attention.
Sandbox names follow `agro-sbx-<profile>[-<n>]` (`sandboxName`): a numeric suffix marks a second node of the same profile, so the console node is `agro-sbx-hand-2` and reads as `hand-2` with a `console` chip. The install is a prelude without a chapter button; the Brain button starts at `agro sbx create agro-sbx-brain`.
The session is a precomputed timeline (`src/lib/sessionTimeline.ts`) played by a clock (`src/lib/sessionPlayer.ts`).
Dev only: `http://localhost:3500/?step=<n>` opens the session paused at the start of step `n` (0–9) and shows only the elements created before that step; Play resumes it.

## Commands

```sh
pnpm install
pnpm dev     # Vite dev server on http://localhost:3500
pnpm build   # type-check with tsc, then a production build in dist/
pnpm test    # Vitest: timeline, player loop, chapter jumps, focus, stage, emphasis, layout, and contrast
```

`pnpm-workspace.yaml` is empty on purpose: it isolates the mock from the harness root workspace.

## Motion

`src/lib/motion.ts` is the single source for every duration and easing. `motionCssVars` writes them into CSS custom properties on `<main>`, and the keyframes in `src/index.css` read only those variables.
An element appears only when the session creates it. The diagram is empty at page load and after each loop restart. Each birth runs four phases in strict order (`birthSchedule`): appear (the node fades and scales in, with one ripple), trace (the edge draws from the source to the new node), link (the edge label fades in), and highlight (the focus glow).
`deriveEmphasis` (`src/lib/focus.ts`) allows one emphasized effect per beat: a birth step shows no breathe or flash ring; packets on a new edge start after its highlight phase, and packets replace the breathe ring; otherwise a spinner breathes and a resolved line flashes.
Links carry no ambient effect; only packets on an edge in use move continuously. Continuous effects are CSS animations that pause with the session. Hover or keyboard focus anywhere on the terminal window (title bar and scroll region) holds the session. The session button uses a label change, not `aria-pressed`: it reads "Pause" with ❚❚ while playing and "Play" with ▶ while paused, and its accessible name is "Pause session" or "Play session". A click on it releases the hold, so Play takes effect at once.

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

The mock copies these files of the website repository: `src/sections/HeroSection.tsx` (layout, grid background, green glow, CTA pair), `src/app/globals.css` (color tokens, radii, `oh-*` accents), and `src/app/layout.tsx` (Montserrat font). The mock adds one text token, `faint-foreground` (timings, table header, chapter numbers; 5.8:1 on the terminal background). `src/lib/palette.ts` holds the diagram colors, including lighter tints for the link labels.

## Open decisions and known limits

1. **Placeholder output.** Every output line, timing, and size is invented. Recommendation: replace them with lines from real release transcripts before the website merge, then set `PLACEHOLDER_OUTPUT` to `false` and remove the notice.
2. **Short and tall viewports.** From 1024px wide and up to 760px tall, a smaller headline, a tighter rhythm, and an 18rem terminal keep every node, the console region, and the footer above the fold at 1280x650 and 1366x657. From 960px tall, a 38rem terminal fills the band that 1920x1080 left empty. Recommendation: accept.
3. **Narrow views.** Below 1024px the docs button sits beside the install command (from 640px), the open-source line moves under the terminal, and the subtitle drops to 16px on mobile. The terminal title bar and at least 9 session lines show above the fold at 1000x700 and 390x844. Recommendation: accept.
4. **Wrapped long commands.** Every create command now passes `--profile`, so the console create command and the hand create command wrap in the card at most widths. Lines break only at spaces, and the continuation is indented. Recommendation: accept.
5. **Defaults in output.** A create without `--spec` prints `size n4 (default)` in a dim line. Recommendation: confirm that the real CLI prints this default; if not, remove the line or add `--spec`.
6. **Deviations from spec W8.** The Terminal|Console tab was removed, because one continuous session tells the story better. The pills became chapter markers that jump the session. The diagram moved from a side panel to the hero background. Recommendation: update W8 to match the mock.
7. **Reduced motion.** The session still advances, commands appear whole, and diagram phases switch instantly in the same order. Elements still appear only when created. Recommendation: accept.
8. **Hold on hover.** Hover or focus on the terminal window holds the session, and the `held` marker shows it. The chapter markers do not hold the session, so a jump plays at once. Recommendation: accept.
9. **Compact diagram.** Below 1024px the diagram is a label-free dot weave with no console region. Recommendation: accept; the terminal carries the names.
10. **Quiet socket link.** The headline now sits over the quiet mask, so the docker.sock link reads as a short lead from the laptop, a faint pass behind the text, and a short lead into the brain. Recommendation: accept; reroute it around the text block only if the operator wants one continuous visible line.
11. **Auth beat.** `agro auth login` lights only the brain, and the console region appears together with its first node. An empty lit region read as a missing element. Recommendation: accept.
12. **Contrast model.** The 75% dim level is checked against a modeled background (`STAGE_BACKING`: the node backing over the brightest grid and glow pixel), not a pixel sample. Recommendation: accept; sample the rendered page if the website changes the glow.
13. **Install prelude.** The install step has no chapter button, so no chapter is marked during the first command. Recommendation: accept, or add an Install chapter if the operator wants a jump target for it.

Spec: [spec-agro-website.md § Hero terminal (W8)](../spec-agro-website.md).
