# AGRO website hero terminal mock

Go-to-market hero mock: one simulated `agro` terminal session from install to fleet, with chapter markers.
The session data lives in `src/data/heroTerminal.ts`. All output is placeholder: `PLACEHOLDER_OUTPUT` is `true`, and the amber notice renders only while the flag is `true`.
The engine is `src/lib/useTerminalSession.ts`; the window is `src/components/TerminalSession.tsx`.
The background stage (`src/components/HeroStage.tsx`, with `StageNode`, `StageLink`, and `StageRegion`) renders `deriveStage(entries)` behind the hero content. `layoutHero` (`src/lib/heroLayout.ts`) places it from the measured `[data-stage]` rects. Every node and the console region keep 24px or more from the terminal card and the chapter row (`CARD_CLEARANCE`). The links are rounded elbows that run around the text block: docker.sock leaves the laptop above the headline and comes down a lane in the column gap into the brain; ssh climbs a second lane into the hand; api curves under the card to the console region. No link passes behind the headline, the subtitle, or the CTAs. Link labels are 12px pills on their wire.
When the full stage does not fit (below 1024px wide, or a short viewport that cannot hold the brain under the text), `StageStrip` replaces it: a labelled step strip, `laptop — brain — hand — base — console`, above the terminal. Each chip appears when the session creates its node and follows the same focus.
Each step's `focus` (`src/data/heroTerminal.ts`) names the nodes it touches from Enter. While a command is typed, `deriveFocus` (`src/lib/focus.ts`) shows a preview: `previewOf` outlines every part that the command will touch at a mid level and dims the rest; Enter promotes it to the full focus with the glow. From the frame where a line resolves, the focus moves to each created element, with its new edge and region. Dimmed shapes drop to 35% (edges 12%) against 100% for lit ones; dimmed text stays at 70%, which keeps every diagram label at 4.9:1 or more (`src/lib/palette.test.ts`). A step with `shellFocus` switches to that focus at the frame where the shell host changes. The "you are here" ring follows the shell host only (`hereOf`): the laptop until the prompt becomes `sandbox@agro-sbx-brain`, then the brain. After the fleet rows sweep, the `settle` step returns every element to one even resting level, so the idle prompt holds the attention.
Sandbox names follow `agro-sbx-<profile>[-<n>]` (`sandboxName`): a numeric suffix marks a second node of the same profile, so the console node is `agro-sbx-hand-2` and reads as `hand-2` with a `console` chip. The brain create command is `agro sbx create agro-sbx-brain --profile brain --harness claude`; the `claude installed` line follows from `--harness claude`. The install is a prelude without a chapter button; each chapter button lands on its own first command.
The session is a precomputed timeline (`src/lib/sessionTimeline.ts`) played by a clock (`src/lib/sessionPlayer.ts`). `SESSION_SPEED` (1.331) divides every keystroke, spinner, and hold duration. It keeps the per-key cadence and the spinner rhythm of a real shell but shortens one loop from 64 s to 48 s, so a visitor sees the whole story within a typical hero dwell.
Dev only: `http://localhost:3500/?step=<n>` opens the session paused. `n` from 0 to 8 opens the start of step `n` and shows only the elements created before it; `n = 9` opens the final state after the last step. Play resumes it.

## Commands

```sh
pnpm install
pnpm dev     # Vite dev server on http://localhost:3500
pnpm build   # type-check with tsc, then a production build in dist/
pnpm test    # Vitest: timeline, player loop, chapter jumps, focus and preview, stage, emphasis, layout and clearance, and contrast
```

`pnpm-workspace.yaml` is empty on purpose: it isolates the mock from the harness root workspace.

## Motion

`src/lib/motion.ts` is the single source for every duration and easing. `motionCssVars` writes them into CSS custom properties on `<main>`, and the keyframes in `src/index.css` read only those variables.
An element appears only when the session creates it. The diagram is empty at page load and after each loop restart. Each birth runs four phases in strict order (`birthSchedule`): appear (the node fades and scales in, with one ripple), trace (the edge draws from the source to the new node), link (the label pill fades in), and highlight (the focus glow).
Every birth phase is a CSS animation (`weave-spawn`, `weave-ripple`, `weave-draw`, `weave-fade`, `weave-highlight`, `weave-chip`, `stage-bar`) with its delay from `BIRTH` and `animation-play-state` bound to the session pause, so Pause and hover freeze a node mid-spawn or an edge mid-trace. Elements restored by a chapter jump or a `?step` link appear without a birth. Only the 0.32 s focus cross-fade of an element already on screen is a motion transition; the session clock does not advance while paused, so no new one starts.
`deriveEmphasis` (`src/lib/focus.ts`) allows one emphasized effect per beat: a birth step shows no breathe or flash ring; packets on a new edge start after its highlight phase, and packets replace the breathe ring; otherwise a spinner breathes and a resolved line flashes. A typing preview shows no emphasis.
Links carry no ambient effect; only packets on an edge in use move continuously. Hover or keyboard focus anywhere on the terminal window (title bar and scroll region) holds the session. The session button uses a label change, not `aria-pressed`: it reads "Pause" with ❚❚ while playing and "Play" with ▶ while paused, and its accessible name is "Pause session" or "Play session". A click on it releases the hold, so Play takes effect at once.
The chapter buttons mark the current chapter with `aria-current="step"`, not `aria-pressed`: a chapter button jumps the session and never toggles off, so a step marker is the honest semantic. Under reduced motion no animation class renders, the test bar shows an empty track until the tests pass, and the diagram phases switch instantly in the same order.

## Type

The terminal and every mono label use JetBrains Mono (`--font-mono`). The website brand sources (`src/app/layout.tsx`, `src/sections/HeroSection.tsx`) load only Montserrat and Space Grotesk, and their `font-mono` is Tailwind's system stack. That stack renders SF Mono on macOS, Consolas on Windows, and a Courier-like fallback in headless Chrome on Linux, so the evidence and the visitor saw different terminals. The mock bundles JetBrains Mono, an OFL mono close to SF Mono in proportion, through the same `@fontsource` pattern as Montserrat. Terminal text is 13px from 1024px wide and 12px from 640px. Below 640px it stays 11px: at 12px the 48-column fleet table wraps on a 390px phone.

## Dependencies

Runtime: `react`, `react-dom`, and `motion` only.

| devDependency | Reason |
| --- | --- |
| `vite` | Dev server and production bundler. |
| `@vitejs/plugin-react` | JSX transform and fast refresh for Vite. |
| `tailwindcss` | Utility classes that match the website. |
| `@tailwindcss/vite` | Tailwind 4 integration for Vite. |
| `@fontsource-variable/montserrat` | Self-hosted Montserrat, the website's display font. |
| `@fontsource-variable/jetbrains-mono` | Self-hosted mono, so the terminal renders the same on every OS and in headless Chrome (see Type). |
| `typescript` | Type check in `pnpm build`. |
| `@types/react`, `@types/react-dom` | React types for TypeScript. |
| `vitest` | Unit tests for the pure timeline, focus, stage, and layout functions. |

## Brand sources

The mock copies these files of the website repository: `src/sections/HeroSection.tsx` (layout, grid background, green glow, CTA pair), `src/app/globals.css` (color tokens, radii, `oh-*` accents), and `src/app/layout.tsx` (fonts). The mock adds one text token, `faint-foreground` (timings, table header, chapter numbers; 5.8:1 on the terminal background), and the bundled mono (see Type). `src/lib/palette.ts` holds the diagram colors, including lighter tints for the link labels.

## Open decisions and known limits

1. **Placeholder output.** Every output line, timing, and size is invented. Recommendation: replace them with lines from real release transcripts before the website merge, then set `PLACEHOLDER_OUTPUT` to `false`; the notice then disappears without a code change.
2. **Mono font on the website.** The mock bundles JetBrains Mono; the website uses the system stack. Recommendation: adopt the same `@fontsource` mono on the website, or the hero terminal will differ per OS.
3. **Column gap.** The hero grid gap grew from 56px to 72px at 1024px and up, so the docker.sock and ssh lanes and the ssh pill fit between the text and the card. Recommendation: accept.
4. **Short viewports.** At heights up to 760px the top padding is 80px. At 1280x650 and 1366x657 every node, the console region, and the chapter row stay above the fold with 24px of card clearance. Recommendation: accept.
5. **Strip fallback from 1024px.** At 1024x700 and 1100x700 the three-line headline leaves no room for the brain under the text, so the step strip replaces the stage. Recommendation: accept; the strip tells the same story.
6. **Narrow views.** Below 1024px the chapter row moves above the terminal and the step strip sits between them. Chapter numbers hide below 640px so the five chapters fit one row. At 1000x700 the chapter row and 9 session lines show above the fold; at 390x844, 11. Recommendation: accept.
7. **Terminal size below 640px.** The terminal stays 11px on phones so the fleet table keeps its columns. Recommendation: accept, or shorten the table on phones if the operator wants 12px.
8. **Wrapped long commands.** The brain, hand, and console create commands wrap in the card at most widths. Lines break only at spaces, and the continuation is indented. Recommendation: accept.
9. **Defaults in output.** A create without `--spec` prints `size n4 (default)` in a dim line. Recommendation: confirm that the real CLI prints this default; if not, remove the line or add `--spec`.
10. **Deviations from spec W8.** The Terminal|Console tab was removed, because one continuous session tells the story better. The pills became chapter markers that jump the session. The diagram moved from a side panel to the hero background, with a step strip on narrow views. Recommendation: update W8 to match the mock.
11. **Typing preview.** A preview may name a node that the command is about to create; that node is not on screen yet, so only its source shows the outline. Recommendation: accept.
12. **Hold on hover.** Hover or focus on the terminal window holds the session, and the `held` marker shows it. The chapter markers do not hold the session, so a jump plays at once. Recommendation: accept.
13. **Auth beat.** `agro auth login` lights only the brain, and the console region appears together with its first node. Recommendation: accept.
14. **Contrast model.** The 70% dim level is checked against a modeled background (`STAGE_BACKING`: the node backing over the brightest grid and glow pixel), not a pixel sample. Recommendation: accept; sample the rendered page if the website changes the glow.
15. **Install prelude.** The install step has no chapter button, so no chapter is marked during the first command. Recommendation: accept, or add an Install chapter if the operator wants a jump target for it.

Spec: [spec-agro-website.md § Hero terminal (W8)](../spec-agro-website.md).
