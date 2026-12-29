---
name: health-check-reclaim
description: |
  Reclaim Docker storage on the machine that runs the daemon: prune the build
  cache, then propose and confirm the removal of exited containers, dangling
  images, and orphaned volumes. Manual-only: the operator types
  /health-check-reclaim. The automatic partner /health-check gives the read-only
  diagnosis and ranks the candidates.
argument-hint: "[target] [--dry-run]"
disable-model-invocation: true
---

# Health Check Reclaim

Do the reclaim part of [`/health-check`](../health-check/SKILL.md). `target` is free text that names what the operator intends to start.

Arguments received: `$ARGUMENTS`

## 1. Classify the scope — always first

```bash
SNAP=${SNAP:-$(mktemp -d)}
bash .agro/skills/health-check/scripts/scope-preflight.sh | tee "$SNAP/scope.txt"
```

Every lever here acts on the Docker daemon's storage and requires `DOCKER_TRIAGE=available`. Under `host-only` or `unreachable`, run no Docker command and change nothing. Report `blocked`, and give the operator the host-side procedure of [`/health-check`](../health-check/SKILL.md#host-side-docker-triage). There is no in-container substitute; a sandboxed agent cannot free a byte of the host's image store.

## 2. Get the candidates

Do steps 1, 2, and 4 of [`/health-check`](../health-check/SKILL.md#instructions) for the snapshot, the Docker breakdown, and the ranked candidates. If the same session ran them for the current state, reuse those files.

## 3. Reclaim ladder (safest → most destructive)

Walk the ladder top-down. Run tier 1 freely. Stop and **confirm** before tiers 2–4.

| Tier | Lever | Yield | Risk | Gate |
|---|---|---|---|---|
| 1 | `docker builder prune -f` | Often the biggest single win (regenerable cache) | None — cache rebuilds, only costs future build time | Run freely (skip if `--dry-run`) |
| 2 | Remove **exited/abandoned** containers (`docker rm <id>`) + their images | High (stale sandboxes hoard GBs) | Destructive — data in the container is gone | Confirm; never auto-remove a container you didn't create |
| 3 | Dangling images (`docker image prune -f`) | Medium | Low — only untagged layers | Confirm |
| 4 | Orphaned volumes (`docker volume prune` / named `docker volume rm`) | Usually small, occasionally large | Destructive — may hold DB state | Confirm each named volume individually |

Rank candidates by **safety × yield**, not yield alone. The default action of this skill is tier 1 only; everything below is a proposal.

An exited sandbox that is not one of the live ones is the prototypical safe-to-reclaim target — but still confirm, per the don't-delete-what-you-didn't-create rule.

## 4. Run tier 1

Unless `--dry-run`, run the build-cache prune and show before/after with the smallest useful recheck:

```bash
df -h / | tail -1
docker builder prune -f
df -h / | tail -1
docker system df
```

## 5. Propose-then-confirm for tiers 2–4

If tier-1 reclaim already clears the target, say so and present the rest as **optional headroom** — don't push destructive removal that isn't needed. When you do propose it, quote the concrete artifact (container name, age, size) so the user can judge:

```
Optional further reclaim:
- <name> (exited <N>d ago, <size>) — removing frees ~<X>G → <new free>/<new %>.
```

Build this list from the baseline files and, when needed, one cached verbose snapshot. For volume candidates, read the `Local Volumes` section from `$SNAP/docker-df-v.txt`; never run `docker system df -v` once per volume.

Then ask (use `AskUserQuestion`). Run the removal only on explicit approval. With `--dry-run`, propose everything and write nothing — including skipping the tier-1 prune.

## 6. Report

Recheck with `df -h /` and `docker system df`. Report one state: `reclaimed`, `no-op`, `dry-run`, `blocked`, or `failed`. List each removed artifact and the space that it freed. No removal has a rollback. Only the build cache rebuilds.
