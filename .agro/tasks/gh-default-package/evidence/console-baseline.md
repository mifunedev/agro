# agro-console baseline at 576378b1 (origin/development)

Worktree: projects/agro-console/.worktrees/feat/951-gh-host-default. Date: 2026-12-05.

## In the agro image (`agro run --`, ghcr.io/mifunedev/agro:0.43.0)

- `pnpm layering:test`: exit 0.
- `pnpm type-check`: exit 0.
- `pnpm --filter @agro-console/shared test`: exit 1, 612/622 pass. The image has no `rsync` and a partial Python stdlib, so `cloud-init.test.ts` aborts at load (`sh -c command -v rsync` status 127) and 9 cold-pause-directives tests fail (`No module named 'shutil'`). Environment only.

## On the host (node v24.22.2, rsync, python3)

`cd packages/shared && node --import tsx --test src/__tests__/cloud-init.test.ts`: exit 1, 462/469 pass. The 7 failures:

- a heartbeat of a pool node reports the tailnet address and the MagicDNS name that tailscale status prints as the sandbox user, and the console accepts them
- a heartbeat reports no tailnet address before the node joins a tailnet or when tailscale prints an address outside the tailnet range
- a heartbeat reports the tailnet address without a name when the tailnet has no MagicDNS name
- a desktop heartbeat reports the first failed readiness check when the tailnet backend is not Running, and heals only a heal-owned reason
- a desktop heartbeat reports the first failed readiness check when tailscale status prints nothing, and heals only a heal-owned reason
- a desktop heartbeat keeps the app report and omits the desktop readiness when systemctl is-active prints nothing
- a desktop heartbeat keeps the app report and omits the desktop readiness when the heal state path cannot be written

No brain-prepare test fails. CI (ubuntu-24.04) is the authority for the full suite.
