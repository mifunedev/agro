# Spec: agro node on the website (mifunedev/website)

Status: PROPOSAL. This file maps the change surface in `mifunedev/website` for the decisions in `spec-agro.md` and `spec-agro-console.md`. Evidence base: `mifunedev/website` at `ff8e05a6` (`origin/master`, 2026-12-12). Every path below is relative to that repository. Each `path:line` refers to that commit.

## Goal

The site teaches one command per intent, the same as the CLI:

```
"I want a bare sandbox"  → agro node create X --profile base   (build and test; disposable)
"I want a hand"          → agro node create X                  (dev environment)
"I want a brain"         → agro node create X --profile brain
```

The site follows the role guidance of `spec-agro.md` decision 21: the hand runs `pnpm dev`, and a disposable base runs `pnpm build && pnpm test`.

The site keeps "brain" and "hands" as product words. The profiles use the same names (`spec-agro.md` decision 5), so the marketing story does not change. Only the commands and the size facts change.

## How the site gets each surface

| Surface | Source | Change path |
|---|---|---|
| `/docs/agro/*` | The build syncs these pages from the AGRO release. Git ignores `content/docs/agro/` (`.gitignore:50-51`, `scripts/sync-agro-docs.mjs:12-13`). | No website PR. Epic E10 in the agro repo changes `docs/`. A site rebuild after the AGRO release picks up the new pages. |
| `/public/get-agro.sh`, `/public/agro.js` | Mirrored from the AGRO release at build time (`.gitignore:56-59`). | No website PR. |
| `/docs/console/*`, glossary, docs index | Website-owned Markdown in `content/docs/`. | Website PR (W2, W3). |
| Landing page and pricing | Website-owned React and config in `src/`. | Website PR (W1, W4). |
| Blog posts | Website-owned Markdown in `posts/`. | Website PR (W5). |
| Docs drift check | `scripts/check-docs-drift.mjs`, run by `pnpm check:docs-drift` (`package.json:14`). | Website PR (W6). |

## Change surface

### Landing page (W1)

| File | Today | Change |
|---|---|---|
| `src/components/mocks/BrainAndHandsGraphic.tsx:22, 33, 44` | `agro hands exec …`, `agro hands fork …`, `agro hands resume …` | `agro node exec …`, `agro node fork …`, `agro node resume …` |
| `src/sections/HeroSection.tsx:84-100` | Node cards `brain-main` "4 GB RAM · Brain", `hand-dev-api` "8 GB RAM · Hand" | No change. The words match the profiles. |
| `src/sections/AgentPickerSection.tsx:245` | `agro harness install <id>` | No change. A brain now gets its harness from `--profile brain` (decision 2), but `agro harness install` stays for other harnesses. |
| `src/sections/ConsoleFactorySection.tsx:17-18` | Labels "Brain", "Hands" | No change. |

### Console docs (W2)

| File | Today | Change |
|---|---|---|
| `content/docs/console/nodes.md:90-110` (§ Brain and hands) | `agro hands create --spec n4`, `agro hands exec`, `agro hands destroy --yes`, `agro hands pause`, `resume`, `fork` | `agro node create <name> --spec n4`, `agro node exec`, `agro node destroy --yes`, `agro node pause`, `resume`, `fork`. Add one line: `--profile base \| hand \| brain`, default `hand`. Add the authority rule: a brain creates hands; only `--operator` creates a brain (K2). |
| `content/docs/console/nodes.md:102` | "add `--operator` to each `agro hands` command" | "add `--operator` to each `agro node` command". |
| `content/docs/console/nodes.md:42-49` (§ Node specs) | The size table (`n2` to `n64`, vCPU, RAM) | No change to the values. Add one sentence: the same `--spec` names and values apply to docker nodes, and docker maps `--spec` to `--cpus` and `--memory` from this table (decision 3). |
| `content/docs/console/connect.md:223` | "From the brain, `agro hands` connects to a console hand" | "From the brain, `agro node` connects …". |
| `content/docs/console/snapshots.md:111` | "`agro hands` can reach a hand over Tailscale" | "`agro node` can reach a hand …". |
| `content/docs/console/getting-started.md:85-88` | `agro harness install claude --host` | Check against decision 2 and #1710. If the brain profile installs the harness, show the profile path first. Keep `--host` only if the console node still supports `--host`. |

### Glossary and docs index (W3)

| File | Today | Change |
|---|---|---|
| `content/docs/glossary.md:9` | "`agro` CLI — The one command for the sandbox lifecycle." | Name `agro node` as the noun of each node verb. |
| `content/docs/glossary.md:51` | "sandbox — The Docker container where the agent works." | "sandbox — a node of any profile. The CLI noun is `node`." (decisions 5 and 6). |
| `content/docs/glossary.md` | No entries for the profiles | Add **profile**, **base**, **hand**, and **brain**, one line each, with the socket rule for `brain`. |
| `content/docs/index.md:25` | Free tier: "`n2` or `n4`" | No change. |

### Pricing and FAQ (W4)

| File | Today | Change |
|---|---|---|
| `src/data/faqs.ts:81-83` | "What is a brain and hands setup?" with the console model | Add one sentence: the CLI creates both with `agro node create`, with `--profile brain` for the brain. |
| `src/config/pricing-copy.ts:347-363` | "One brain plans. Hands do the work." | No change. |
| `src/components/pricing/FleetCalculator.tsx`, `src/config/billing-scenarios.ts` | Brain and hand sizes by `n*` spec | No change. The console size names and values stay (decision 3). |

### Blog posts (W5)

Two posts are already stale today. 0.51.0 retired `agro sandbox install`. AGRO 0.40.0 removed the old console form `agro node create --name <name>` (agro CHANGELOG.md:200). The new `agro node create <name>` takes the name as an argument.

| File | Today | Change |
|---|---|---|
| `posts/agro-getting-started.md:23, 56, 61, 70-73, 145-156` | `agro sandbox install docker`, `agro shell`, `agro sandbox list`, `agro destroy` | Rewrite the commands to the 4-step brain path: `npm install -g @mifune/agro`, `agro node create demo --profile brain`, `agro node shell demo`, `agro tool install herdr`. Re-record `media/agro-getting-started/agro-cli.tape` (`.agro/tasks/agro-console-blog-refresh/media/`). |
| `posts/run-agro-on-mifune-console.md:147` | `agro node create --spec n4 --free-tier --name demo` | `agro node create demo --provider console --spec n4 --free-tier`. First confirm that `--free-tier` stays a console flag. |
| `posts/byoh.md:32-34, 84-94` | `agro sandbox install docker` under an "Archived" banner (line 15) | No command change. The banner already marks the post as history. |
| `posts/first-sandbox-agent-auth.md:20` | "The usual path is `agro sandbox install docker`" | Replace with `agro node create <name> --profile brain`, or add an "Archived" banner as in `posts/byoh.md:15`. |
| `posts/voice-control-coding-agents-tailscale-ssh.md:25-35, 102` | "`mifunetu` is my default Hand" | No change. The post describes the author's own setup. |

### Docs drift check (W6)

`scripts/check-docs-drift.mjs` recommends retired commands today. Lines 61, 66, 71, 113, 154, and 159 tell an author to write `agro sandbox install docker`, `agro sandbox list`, or `agro sandbox upgrade`. 0.51.0 removed these verbs.

| Change | Lines |
|---|---|
| Replace each `instead:` text that names `agro sandbox install docker`, `agro sandbox list`, or `agro sandbox upgrade` with the `agro node` door. | 61, 66, 71, 113, 154, 159 |
| Add rules that flag `agro sandbox install`, `agro node create --name`, `--docker-socket`, and `agro hands` (the last one after the alias ends, decision 14). No rule flags `agro node create <name>`, the new door. | New entries |
| Update the fixtures. | `scripts/check-docs-drift.test.mjs:142`, `scripts/sync-agro-docs.test.mjs:48` |

### Hero terminal (W8)

The operator wants an animated terminal in the hero, in the style of the Magic UI Terminal (https://magicui.design/docs/components/terminal). The terminal shows one command per intent.

**Component.** Install the Magic UI component with the shadcn CLI: `pnpm dlx shadcn@latest add @magicui/terminal`. The site already has `components.json`, Tailwind 4, and `framer-motion` 12 (`package.json:30, 63`). The component exports `Terminal`, `TypingAnimation`, and `AnimatedSpan`. With `sequence` (default `true`), each line starts after the previous line ends. With `startOnView` (default `true`), the animation starts when the terminal enters the viewport. The CLI adds the component at `src/components/ui/terminal.tsx`. Check the dependencies that the CLI adds, and keep one motion library.

**Placement.** `src/sections/HeroSection.tsx:278` holds a two-column grid. The right column holds `ConsoleHeroPreview` (`HeroSection.tsx:109-260`), the console node cards. Recommended: a two-tab switch in the right column, **Terminal** (default) and **Console**. The tab switch keeps the console preview and adds no height. Alternative: replace `ConsoleHeroPreview` with the terminal. The alternative removes the console price sample from the first screen.

**Scenarios.** A row of pills above the terminal selects one scenario. The terminal advances to the next scenario after the last line, and a pill click restarts the terminal at that scenario.

| Pill | Typed commands | Output lines |
|---|---|---|
| Brain | `npm install -g @mifune/agro`, `agro node create brain --profile brain`, `agro node shell brain` | Socket mounted. Workspace created. `claude` installed. |
| Hand | `agro node create api --project mifunedev/agro`, `agro node exec api --project mifunedev/agro -- pnpm dev` | Hand `api` running. Dev server on port `<port>`. |
| Base | `agro node create ci --profile base`, `agro node exec ci --project mifunedev/agro -- sh -c 'pnpm build && pnpm test'`, `agro node destroy ci --yes` | No `agro`, no socket. Build passed. Tests passed. Node `ci` destroyed. |
| Console | `agro auth login`, `agro node create demo --provider console --spec n4 --operator` | Node `demo` running, `n4` (2 vCPU, 4 GB). |
| Fleet | `agro node list` | The table `NAME PROVIDER PROFILE SIZE STATUS` with one brain and two hands. |

**Rules.**
- Copy each output line from a real transcript of the AGRO release that adds `agro node`. Until that release, label each output line as a placeholder in the PR, and do not merge.
- With `prefers-reduced-motion`, render the final state of the selected scenario with no animation. `HeroSection.tsx` already reads `useReducedMotion` (line 5).
- The terminal has an accessible name, for example `aria-label="agro CLI examples"`. Each pill is a button with `aria-pressed`.
- The terminal keeps a fixed height, so the hero does not shift while lines appear.
- Keep the scenario data in one file, for example `src/data/heroTerminal.ts`, so W6 can scan the commands for drift.
- If the terminal or the Console tab draws the nodes, draw an edge from the brain to the base with the label `docker exec`. The edge shows how the brain reaches a base: a base has no sshd and no `agro` (`spec-agro.md` decision 11).

#### Node lifecycle scroll section (W8a)

A new section sits below the hero. The section uses sticky scrollytelling: a terminal stays pinned in one column while the steps scroll past in the other column. Each step that enters the viewport replaces the terminal content with the commands of that step. The node names follow `spec-agro.md` decision 6: `agro-<profile>[-<n>]`.

| Step | Story | Typed commands | Output lines |
|---|---|---|---|
| 1 | Create a hand. | `agro node create agro-hand --project mifunedev/agro`, `agro node exec agro-hand --project mifunedev/agro -- pnpm dev` | Hand `agro-hand` running. Dev server on port `<port>`. |
| 2 | Run build and test on a base, then throw the base away. | `agro node create agro-base --profile base`, `agro node exec agro-base --project mifunedev/agro -- sh -c 'pnpm build && pnpm test'`, `agro node destroy agro-base --yes` | Build passed. Tests passed. Node `agro-base` destroyed. |
| 3 | Pause the hand. | `agro node pause agro-hand` | Hand `agro-hand` paused. |
| 4 | Fork the paused hand. | `agro node fork agro-hand --name agro-hand-2` | `<output>` |
| 5 | Resume the hand. | `agro node resume agro-hand` | Hand `agro-hand` running. |
| 6 | Create an app (adopted proposal). | `agro app create web --node agro-hand --port 3000` | `<output>` |
| 7 | Add a domain (adopted proposal). | `agro domain add <domain>` | TLS certificate issued. (Open item 4.) |
| 8 | Promote the app to production (adopted proposal). | `agro app promote <app> --to production` | `<output>` |

Step 4 comes after step 3, because a docker fork needs a stopped source. The docker provider refuses a running source with `fork needs a stopped source; run agro hands pause <source> first` (`mifunedev/agro` `development` at `fd4ad46e`, `.agro/cli/src/lib/hands/docker-provider.ts:970`). The help text of `agro hands` states the same rule (`.agro/cli/src/commands/hands.ts:428-429`). On docker, `pause` runs `docker stop` (`hands.ts:430`).

Step 6 uses the form `agro app create <app> --node <node> --port <port>`. The `--port` value is the port that the app listens on. In the example, port `3000` is the port of the `pnpm dev` server of the hand from step 1.

**Rules.**
- The W8 rules apply: real transcripts, reduced motion, an accessible name, a fixed height, and one data file, for example `src/data/nodeLifecycleScroll.ts`.
- With `prefers-reduced-motion`, the terminal does not pin. Each step renders its final terminal state inline.
- Step 2 draws an edge from the brain to `agro-base` with the label `docker exec`. The edge shows how the brain reaches a base (`spec-agro.md` decision 11).
- Steps 6 to 8 show adopted proposals. Each verb still needs CLI work (Open items). The section ships steps 6 to 8 only after an AGRO release implements each verb and gives a real transcript. Until then, the section shows steps 1 to 5.

## Finding for spec-agro.md

`content/docs/console/nodes.md:42-49` publishes the console CPU count of each size:

| Spec | vCPU | RAM |
|---|---|---|
| `n2` | 1 | 2 GB |
| `n4` | 2 | 4 GB |
| `n8` | 4 | 8 GB |
| `n16` | 4 | 16 GB |
| `n32` | 8 | 32 GB |
| `n64` | 8 | 64 GB |

- This table answers most of the precondition of decision 17 (epics C4 and E5). The Mifune Console team still confirms the table against the API.
- Revised decision 3 (operator-approved) adopts this table for docker. Docker maps `--spec` to `--cpus` and `--memory` from the table.

## Epics

| Epic | Scope | Depends on |
|---|---|---|
| W1 Landing | `BrainAndHandsGraphic.tsx` commands. | AGRO release with `agro node` (E1). |
| W2 Console docs | `nodes.md`, `connect.md`, `snapshots.md`, `getting-started.md`. | E1, and C1 to C6 in the `mifunedev/agro-console` repository. |
| W3 Glossary | `glossary.md` entries. | E1. |
| W4 FAQ | `faqs.ts` one sentence. | E1. |
| W5 Posts | `agro-getting-started.md` rewrite and tape, `run-agro-on-mifune-console.md`, `first-sandbox-agent-auth.md`. | E1, E3 (brain setup). |
| W6 Drift check | `check-docs-drift.mjs` and its tests. | Can land now for the 0.51.0 staleness; the `agro hands` rule lands after decision 14. |
| W8 Hero terminal | Magic UI Terminal in the hero right column, five scenario pills, reduced-motion final state. W8a: the node lifecycle scroll section below the hero. | E1 release transcripts for the output lines. W8a steps 6 to 8: the CLI work of the Open items. |
| W7 Rebuild | Rebuild the site after the AGRO release, so `/docs/agro/*`, `get-agro.sh`, and `agro.js` pick up E10. | The AGRO release. |

Order: W6 (the 0.51.0 part) now. Build W8 on a branch now, with placeholder output. Then merge W1 to W5 and W8 in one PR after the AGRO release that adds `agro node`. Then W7. During the alias release (decision 14), old `agro hands` commands still work, so the site does not break before the PR merges.

## Verification

- `pnpm check:docs-drift` reports no `agro sandbox install`, `agro node create --name`, `agro hands`, or `--docker-socket` outside archived posts.
- `pnpm test` passes, including `scripts/check-docs-drift.test.mjs` and `scripts/sync-agro-docs.test.mjs`.
- An agent-browser journey shows the landing graphic, `/docs/console/nodes#brain-and-hands`, the glossary, and the getting-started post with `agro node` commands.
- After W7, `/docs/agro/lifecycle-commands` shows `agro node`.
- W8: an agent-browser recording of the hero at desktop and mobile widths shows each pill, the auto-advance, and the reduced-motion final state. Lighthouse shows no layout shift from the terminal.
- W8a: an agent-browser recording at desktop and mobile widths scrolls through each step of the scroll section and shows the reduced-motion inline state.

## Open items

The operator adopted three verbs as proposals on 2026-12-15. The verbs appear only in W8a. `spec-agro.md` does not define them, and no AGRO release implements them. Each verb needs CLI work before W8a ships steps 6 to 8.

1. `agro app create <app> --node <node> --port <port>` (adopted proposal): the command requires `--port`, and its value is the port that the app listens on (operator decision, 2026-12-15). The CLI work defines the other arguments and the output.
2. `agro domain add <domain>` (adopted proposal): the CLI work defines its arguments and how a domain attaches to an app.
3. `agro app promote <app> --to production` (adopted proposal): this form replaces the earlier `agro promote <app>`. The CLI work defines the source of the promotion and each other target.

One open item remains:

4. Confirm the output line `TLS certificate issued` of `agro domain add` (step 7) against a real transcript.

## Out of scope

- The product words "brain" and "hands" in marketing copy, pricing, and the fleet calculator.
- The console size values and prices.
- Archived posts (`posts/byoh.md`) and personal-setup posts.
- `/docs/agro/*` content. The agro repo owns it (E10).
