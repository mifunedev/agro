# Herdr workspace wB: status and carried items

Date: 2026-12-15. The supervisor wrote this record after housekeeping.

## Tabs kept

| Tab | Pane | Purpose | State |
|---|---|---|---|
| `supervisor` | `wB:p1` | The supervisor session. | Running. |
| `dev-hero-mock-3500` | `wB:pB` | Vite dev server for `projects/ryaneggz/pages/agro-website-hero` on port 3500. The plan page is at `/plan/`. | Serving. Do not stop. |
| `dev-agro-plan-3501` | `wB:pE` | Python static server for `projects/ryaneggz/pages/agro-plan/` on port 3501. | Serving. Run `pnpm plan:html` in `agro-website-hero` to refresh the file. |
| `advisor-agro-skill` | `wB:pF` | Advisor for `brief-agro-skill.md`: finish and grade `spec-agro-skill.md`. | Paused before any change. The 7-day usage limit is at 99% until Thu Dec 17 18:00. |

## Tabs closed

- `advisor-p2-impl`: tiered nodes Phase 2. PR #1758 merged. Release 0.51.0 shipped (PR #1759). The routing replay passed 17 of 17 cases at 10.11 USD of the 12 USD cap. 4516 tests passed.
- `advisor-term-fix`: the mifunetu `SHELL` fix. PR #1764 merged. Release 0.51.2 shipped (PR #1765, tag `v0.51.2` at `fd4ad46e`).
- The quick tunnel `cloudflared-agro-website-hero`: stopped. Its hostname never resolved.

## Carried items

1. P2-US-007 part B: the end-user walkthrough with the operator. Owner: the supervisor and the operator. The record is `.agro/tasks/tier-model/prd.json` (P2-US-007, `passes: false`) and the "Where it diverged" section of PR #1758. Issue #1757 closed when PR #1758 merged.
2. Recreate `agro-sbx-grad` on `mifunetu:0.51.2`, then confirm that a Herdr pane there runs zsh. Owner: the operator. Agents do not touch `agro-sbx-grad`.
3. Check the image digests in the registry. Owner: the operator. A guard blocks the agent forms of this check. Run `docker buildx imagetools inspect ghcr.io/mifunedev/mifunetu:0.51.2` and the same command for `0.51.0`.
4. Remove the merged worktree `.worktrees/feat/1757-tier-model`. Owner: the operator. Its only change is `.agro/tasks/tier-model/brief.md`, and the main-checkout copy holds the same text. A guard blocks `git worktree remove --force` for agents.
5. Delete the merged remote branches `agro-website-hero` in `ryaneggz/pages` and `feat/1757-tier-model` in `mifunedev/agro`. Owner: the operator. A guard blocks remote branch deletion for agents.
6. Resume `advisor-agro-skill` after the 7-day reset. Owner: the supervisor. Send "continue the brief" after a guarded prompt check.
7. Push the 8 local commits on `main` of `ryaneggz/pages`. Owner: the operator decides.
