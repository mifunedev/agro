# Callers, size, and age of each skill at 5d1a8977

Each caller list comes from `git grep` at `5d1a8977` for `/name`, `skills/name/`, and `../name/`. The list excludes the folder of the skill, `.agro/tasks/`, `CHANGELOG.md`, and the registry files `.agro/skills.lock`, `.claude/protected-paths.txt`, and `link-providers.sh`. A match can be a boundary note, not a call. Read the line before you score it.

| Skill | Lines in the folder | Lines of test files that name the folder | Commits in 90 days | First commit | Manual-only |
|---|---:|---:|---:|---|---|
| agent-browser | 1730 | 0 | 6 | 2026-09-07 | no |
| agro | 633 | 438 | 11 | 2026-12-18 | no |
| architect | 181 | 0 | 4 | 2026-09-07 | no |
| audit | 2539 | 299 | 8 | 2026-09-07 | no |
| audit-apply | 186 | 299 | 1 | 2026-12-29 | yes |
| behavioral-training | 7195 | 5723 | 5 | 2026-10-11 | yes |
| ci-status | 130 | 0 | 6 | 2026-09-07 | no |
| cloudflared | 268 | 212 | 0 | 2026-09-07 | no |
| compact-handoff | 109 | 0 | 1 | 2026-09-27 | no |
| council | 230 | 0 | 5 | 2026-09-16 | no |
| delegate | 1664 | 1771 | 23 | 2026-09-07 | no |
| escalate | 1452 | 1930 | 10 | 2026-09-07 | no |
| explainer-video | 1422 | 0 | 3 | 2026-12-27 | yes |
| git | 694 | 550 | 17 | 2026-09-07 | no |
| grade | 1193 | 0 | 2 | 2026-12-06 | no |
| health-check | 352 | 212 | 3 | 2026-09-07 | no |
| health-check-reclaim | 71 | 0 | 1 | 2026-12-29 | yes |
| herdr | 388 | 0 | 3 | 2026-09-07 | no |
| improve | 103 | 0 | 2 | 2026-10-25 | no |
| langfuse | 829 | 108 | 1 | 2026-10-11 | no |
| prd | 369 | 0 | 11 | 2026-09-07 | no |
| recover | 207 | 0 | 3 | 2026-12-26 | no |
| recover-execute | 74 | 0 | 1 | 2026-12-29 | yes |
| release | 212 | 0 | 9 | 2026-09-07 | yes |
| rsi | 369 | 0 | 3 | 2026-10-18 | yes |
| skill-builder | 524 | 0 | 2 | 2026-12-28 | no |
| spec | 2090 | 836 | 2 | 2026-09-07 | no |
| state-machines | 2049 | 0 | 2 | 2026-11-29 | no |
| ste | 1865 | 0 | 9 | 2026-09-07 | no |
| supervisor | 726 | 186 | 14 | 2026-09-12 | yes |
| t3 | 718 | 347 | 11 | 2026-09-07 | yes |
| typesafe-ai | 240 | 0 | 1 | 2026-09-20 | no |
| validate-agro | 1197 | 766 | 9 | 2026-12-05 | yes |
| worktrees | 291 | 430 | 7 | 2026-09-07 | no |

## agent-browser

- `.agro/cli/src/__tests__/tool-catalog.test.ts`: 514
- `.agro/skills/agro/references/tool.md`: 8
- `.agro/skills/audit/references/implementation.md`: 152, 160
- `.agro/skills/audit/references/skills.md`: 74
- `.agro/skills/explainer-video/SKILL.md`: 10, 237
- `.agro/skills/explainer-video/references/brand-and-layout.md`: 259
- `.agro/skills/git/references/manual-review.md`: 60, 69
- `.agro/skills/skill-builder/SKILL.md`: 310
- `.agro/skills/spec/references/evidence.md`: 11, 12, 18
- `.agro/skills/spec/references/serve.md`: 89
- `docs/integrations/agent-browser.md`: 8, 14, 16, 59, 81

## agro

- `.agro/cli/src/__tests__/destroy.test.ts`: 381
- `.agro/cli/src/__tests__/execution-target.test.ts`: 371, 374
- `.agro/cli/src/__tests__/harness.test.ts`: 578
- `.agro/cli/src/__tests__/lifecycle.test.ts`: 825
- `.agro/cli/src/__tests__/remote.test.ts`: 184
- `.agro/cli/src/__tests__/retired-verbs.test.ts`: 280
- `.agro/cli/src/__tests__/self-upgrade.test.ts`: 698
- `.agro/cli/src/__tests__/tool.test.ts`: 262, 293
- `.agro/cli/src/commands/__tests__/hands-docker.test.ts`: 2145
- `.agro/cli/src/commands/__tests__/hands.test.ts`: 3170
- `.agro/cli/src/lib/__tests__/agro-config.test.ts`: 51, 57
- `.agro/cli/src/lib/__tests__/version.test.ts`: 19
- `.agro/cli/src/lib/clipboard/__tests__/page.test.ts`: 199
- `.agro/scripts/__tests__/agro-skill.test.ts`: 38, 44, 101, 222, 253, 424, 425
- `.agro/scripts/__tests__/cli-first-install-smoke.test.ts`: 22
- `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json`: 6, 7, 8, 9, 10, 11, 39, 95, 111, 191, 217, 274, and 4 more
- `.agro/scripts/__tests__/helpers/sandbox-routing.ts`: 6, 7, 8, 9, 10, 11
- `.agro/scripts/__tests__/install.test.ts`: 130, 851
- `.agro/scripts/__tests__/provision-python.test.ts`: 76
- `.agro/scripts/__tests__/release-latest.test.ts`: 73
- `.agro/scripts/__tests__/release-reservation.test.ts`: 481, 501
- `.agro/scripts/__tests__/sandbox-routing.test.ts`: 32
- `.agro/scripts/__tests__/standard-skills-link.test.ts`: 336
- `.agro/scripts/__tests__/typesafe.test.mjs`: 184, 201, 202, 203
- `.agro/scripts/__tests__/validate-agro-skill.test.ts`: 33, 35, 40, 45, 46, 55, 74, 84, 102, 125, 141, 155
- `.agro/skills/delegate/SKILL.md`: 256
- `.agro/skills/validate-agro/SKILL.md`: 21, 25, 37
- `.agro/skills/validate-agro/checks/cg-probe.sh`: 19
- `.agro/skills/validate-agro/references/exedev.md`: 8, 20
- `.agro/skills/validate-agro/references/validation.md`: 20
- `.agro/skills/worktrees/SKILL.md`: 264
- `docs/harnesses/overview.md`: 29
- `docs/lifecycle-commands.md`: 25, 873

## architect

- `.agro/skills/council/SKILL.md`: 142
- `.agro/skills/council/references/scenarios.md`: 75
- `.agro/skills/state-machines/SKILL.md`: 261

## audit

- `.agro/scripts/__tests__/audit-skill-scripts.test.ts`: 9
- `.agro/skills/audit-apply/SKILL.md`: 4, 7, 15, 51, 57, 58, 59, 60, 98
- `.agro/skills/council/SKILL.md`: 143
- `.agro/skills/council/references/scenarios.md`: 75
- `.agro/skills/git/SKILL.md`: 165, 197
- `.agro/skills/grade/SKILL.md`: 14, 446
- `.agro/skills/improve/SKILL.md`: 10
- `.agro/skills/skill-builder/SKILL.md`: 11
- `.agro/skills/state-machines/SKILL.md`: 13, 263, 294
- `.github/workflows/ci-harness.yml`: 128

## audit-apply

- `.agro/scripts/__tests__/audit-skill-scripts.test.ts`: 8, 11, 86
- `.agro/skills/audit/SKILL.md`: 108, 109, 110

## behavioral-training

- `.agro/scripts/__tests__/behavioral-training-access.test.ts`: 6, 20, 21
- `.agro/scripts/__tests__/behavioral-training-docs.test.ts`: 8, 9
- `.agro/scripts/__tests__/behavioral-training-evaluation.test.ts`: 6, 7, 22, 26
- `.agro/scripts/__tests__/behavioral-training-facts.test.ts`: 6, 7, 8, 9, 13, 14
- `.agro/scripts/__tests__/behavioral-training-normalize.test.ts`: 6, 7, 8, 9
- `.agro/scripts/__tests__/behavioral-training-publish.test.ts`: 6, 7, 8, 13, 14
- `.agro/scripts/__tests__/behavioral-training-replay.test.ts`: 26, 27
- `.agro/scripts/__tests__/behavioral-training-report.test.ts`: 23, 36, 37, 40, 537, 541
- `.agro/scripts/__tests__/behavioral-training-sample.test.ts`: 7, 8, 15, 23, 26
- `.agro/scripts/__tests__/unrequested-action-replay.test.ts`: 19, 20
- `.agro/skills/rsi/SKILL.md`: 14
- `docs/integrations/langfuse.md`: 337, 341, 379, 380, 381, 382, 383, 384, 385, 452

## ci-status

- `.agro/skills/audit/references/context.md`: 100
- `.agro/skills/audit/references/implementation.md`: 28, 31, 119
- `.agro/skills/audit/references/skills.md`: 74
- `.agro/skills/delegate/SKILL.md`: 70, 330
- `.agro/skills/delegate/scripts/__tests__/next.test.mjs`: 361, 402, 671
- `.agro/skills/delegate/scripts/next.sh`: 31
- `.agro/skills/git/SKILL.md`: 197, 346, 367, 397, 414

## cloudflared

- `.agro/scripts/__tests__/hermes-links.test.ts`: 125
- `.agro/skills/agro/references/tool.md`: 8
- `.agro/skills/spec/references/serve.md`: 26, 120, 123
- `.agro/skills/t3/SKILL.md`: 132
- `docs/connecting.md`: 166, 306, 341
- `docs/harnesses/openclaw.md`: 126
- `docs/harnesses/pi-roam.md`: 78
- `docs/harnesses/t3code.md`: 98

## compact-handoff

- `.agro/skills/recover/SKILL.md`: 13, 186

## council

- `.agro/skills/grade/SKILL.md`: 13, 444
- `.agro/skills/improve/SKILL.md`: 17, 18, 42, 54, 66, 70

## delegate

- `.agro/hooks/task-next-stop.sh`: 16, 47, 99
- `.agro/scripts/__tests__/agro-skill.test.ts`: 421, 423
- `.agro/scripts/__tests__/audit-skill-scripts.test.ts`: 10
- `.agro/scripts/__tests__/hooks.test.ts`: 667, 718, 772, 841, 842, 843, 857, 930, 934, 935, 936, 937, and 7 more
- `.agro/scripts/__tests__/spec-skill.test.ts`: 69
- `.agro/skills/architect/SKILL.md`: 37, 179
- `.agro/skills/audit/references/harness.md`: 99
- `.agro/skills/ci-status/SKILL.md`: 16
- `.agro/skills/council/SKILL.md`: 57, 63, 68, 70, 74, 92, 105, 141
- `.agro/skills/council/references/scenarios.md`: 36, 76
- `.agro/skills/git/SKILL.md`: 285, 337, 344, 354
- `.agro/skills/grade/SKILL.md`: 48, 66, 132, 347, 349, 449
- `.agro/skills/improve/SKILL.md`: 95
- `.agro/skills/prd/SKILL.md`: 236, 237
- `.agro/skills/prd/references/tracker.md`: 58, 63
- `.agro/skills/recover/SKILL.md`: 189
- `.agro/skills/rsi/SKILL.md`: 13, 191, 192, 333, 339, 355
- `.agro/skills/spec/SKILL.md`: 26
- `.agro/skills/spec/assets/spec-template.html`: 234
- `.agro/skills/spec/references/gantt.md`: 13
- `.agro/skills/ste/references/rules.md`: 141, 371
- `.agro/skills/supervisor/SKILL.md`: 14, 49, 340, 359, 497, 499, 500, 502, 680, 719
- `.agro/skills/worktrees/SKILL.md`: 121
- `AGENTS.md`: 69, 166
- `docs/harnesses/claude-code.md`: 86, 93
- `docs/harnesses/codex.md`: 105, 112
- `docs/harnesses/pi.md`: 172

## escalate

- `.agro/hooks/task-next-stop.sh`: 89
- `.agro/logs/AGENTS.md`: 11
- `.agro/scripts/__tests__/escalate-env.test.ts`: 9
- `.agro/scripts/__tests__/prompt-miner-retirement.test.ts`: 23
- `.agro/skills/agro/SKILL.md`: 127
- `.agro/skills/agro/references/gateway.md`: 6
- `.agro/skills/delegate/SKILL.md`: 76, 324
- `.agro/skills/skill-builder/SKILL.md`: 80
- `.agro/skills/state-machines/SKILL.md`: 264
- `.agro/skills/state-machines/references/counterexamples.md`: 127
- `.agro/skills/supervisor/SKILL.md`: 46, 52, 331, 332, 559, 616, 623, 628, 722
- `.example.env`: 90, 91, 94
- `.github/workflows/ci-harness.yml`: 128
- `docs/harnesses/claude-code.md`: 95
- `docs/harnesses/codex.md`: 119
- `docs/integrations/slack.md`: 14, 293, 295, 311
- `docs/lifecycle-commands.md`: 97

## explainer-video


## git

- `.agro/cli/src/__tests__/remote.test.ts`: 119, 170, 184
- `.agro/scripts/__tests__/behavioral-training-replay.test.ts`: 141
- `.agro/scripts/__tests__/behavioral-training-report.test.ts`: 121, 123, 362
- `.agro/scripts/__tests__/hermes-links.test.ts`: 15
- `.agro/scripts/__tests__/install.test.ts`: 169
- `.agro/scripts/__tests__/standard-skills-link.test.ts`: 68, 229, 275, 336
- `.agro/scripts/__tests__/unrequested-action-replay.test.ts`: 131
- `.agro/skills/agent-browser/SKILL.md`: 199
- `.agro/skills/agent-browser/references/annotation.md`: 133
- `.agro/skills/agent-browser/references/recording.md`: 184
- `.agro/skills/audit/references/drift.md`: 279
- `.agro/skills/audit/references/pr.md`: 11
- `.agro/skills/audit/references/reviewer-evidence-doc.md`: 7, 66
- `.agro/skills/delegate/SKILL.md`: 74, 171, 260, 305, 336, 341, 435, 437
- `.agro/skills/delegate/scripts/__tests__/next.test.mjs`: 9, 327
- `.agro/skills/delegate/scripts/next.sh`: 29
- `.agro/skills/prd/SKILL.md`: 189
- `.agro/skills/prd/references/tracker.md`: 14
- `.agro/skills/rsi/SKILL.md`: 325, 336, 348, 366
- `.agro/skills/spec/SKILL.md`: 114
- `.agro/skills/state-machines/SKILL.md`: 304
- `.agro/skills/worktrees/SKILL.md`: 19, 62, 241
- `.github/ISSUE_TEMPLATE/feat.md`: 33
- `.github/pull_request_template.md`: 34
- `.worktrees/AGENTS.md`: 12, 21
- `docs/contributing.md`: 10
- `docs/security-considerations.md`: 260

## grade

- `.agro/scripts/__tests__/supervisor-skill.test.ts`: 121
- `.agro/skills/explainer-video/SKILL.md`: 238
- `.agro/skills/explainer-video/references/brand-and-layout.md`: 261
- `.agro/skills/skill-builder/SKILL.md`: 12
- `.agro/skills/supervisor/SKILL.md`: 352, 355

## health-check

- `.agro/scripts/__tests__/hermes-links.test.ts`: 125
- `.agro/skills/audit/references/full.md`: 17
- `.agro/skills/health-check-reclaim/SKILL.md`: 7, 15, 23, 26, 30

## health-check-reclaim

- `.agro/skills/health-check/SKILL.md`: 5, 19, 209, 218, 240

## herdr

- `.agro/scripts/__tests__/agro-skill.test.ts`: 31, 85
- `.agro/skills/agro/SKILL.md`: 135
- `.agro/skills/agro/references/tool.md`: 8
- `.agro/skills/recover/SKILL.md`: 14, 188
- `.agro/skills/supervisor/SKILL.md`: 15, 284, 721
- `.agro/skills/validate-agro/SKILL.md`: 66

## improve


## langfuse

- `.agro/cli/src/lib/__tests__/agro-config.test.ts`: 413, 414, 415, 416, 417
- `.agro/scripts/__tests__/behavioral-training-docs.test.ts`: 106
- `.agro/skills/behavioral-training/SKILL.md`: 13, 60
- `docs/integrations/langfuse.md`: 367

## prd

- `.agro/scripts/__tests__/spec-skill.test.ts`: 49
- `.agro/skills/architect/SKILL.md`: 4, 14, 23, 65, 176, 178, 180
- `.agro/skills/council/SKILL.md`: 144
- `.agro/skills/council/references/scenarios.md`: 76
- `.agro/skills/delegate/SKILL.md`: 50, 109
- `.agro/skills/delegate/scripts/__tests__/next.test.mjs`: 328
- `.agro/skills/git/SKILL.md`: 296
- `.agro/skills/grade/SKILL.md`: 15, 447
- `.agro/skills/improve/SKILL.md`: 11, 75, 95
- `.agro/skills/rsi/SKILL.md`: 78, 329, 357
- `.agro/skills/skill-builder/SKILL.md`: 11
- `.agro/skills/spec/SKILL.md`: 14, 100
- `.agro/skills/state-machines/SKILL.md`: 13, 262, 268
- `.agro/skills/supervisor/SKILL.md`: 49, 681, 720

## recover

- `.agro/skills/recover-execute/SKILL.md`: 7, 14, 22, 25

## recover-execute

- `.agro/skills/recover/SKILL.md`: 177, 185

## release

- `.agro/skills/audit/references/context.md`: 100
- `.agro/skills/audit/references/skills.md`: 74
- `.agro/skills/git/SKILL.md`: 280
- `.agro/skills/improve/SKILL.md`: 95
- `docs/contributing.md`: 108

## rsi

- `.agro/skills/grade/SKILL.md`: 14, 445
- `.agro/skills/improve/SKILL.md`: 11
- `.agro/skills/state-machines/SKILL.md`: 316

## skill-builder

- `.agro/scripts/registry-portability.md`: 216
- `.agro/skills/council/SKILL.md`: 146
- `.agro/skills/council/references/scenarios.md`: 77

## spec

- `.agro/scripts/__tests__/spec-skill.test.ts`: 90
- `.agro/skills/explainer-video/SKILL.md`: 11
- `.agro/skills/grade/SKILL.md`: 15, 447

## state-machines

- `.github/workflows/ci-harness.yml`: 128

## ste

- `.agro/scripts/registry-portability.md`: 38
- `.agro/skills/council/SKILL.md`: 147
- `.agro/skills/council/references/scenarios.md`: 77
- `.agro/skills/git/references/manual-review.md`: 137, 145
- `.agro/skills/grade/SKILL.md`: 355
- `.agro/skills/prd/SKILL.md`: 23, 32, 216, 225
- `.agro/skills/supervisor/SKILL.md`: 724

## supervisor

- `.agro/scripts/__tests__/supervisor-skill.test.ts`: 9
- `.agro/skills/council/SKILL.md`: 145
- `.agro/skills/council/references/scenarios.md`: 76
- `.agro/skills/delegate/SKILL.md`: 239, 240
- `.agro/skills/escalate/SKILL.md`: 69
- `.agro/skills/herdr/SKILL.md`: 120, 121
- `.agro/skills/recover/SKILL.md`: 14, 187
- `AGENTS.md`: 126

## t3

- `.agro/scripts/__tests__/hermes-links.test.ts`: 121, 126
- `.agro/scripts/__tests__/t3-code.test.ts`: 8
- `.agro/skills/agro/SKILL.md`: 14
- `.agro/skills/agro/references/harness.md`: 7
- `.agro/skills/agro/references/tool.md`: 34
- `docs/connecting.md`: 202, 256, 258, 289, 302, 320, 326, 327
- `docs/harnesses/overview.md`: 7, 94, 132, 141, 160, 161
- `docs/harnesses/t3code.md`: 21, 25, 28, 43, 63, 82

## typesafe-ai

- `.agro/skills/behavioral-training/SKILL.md`: 143
- `.github/workflows/ci-harness.yml`: 128
- `docs/configuration.md`: 222

## validate-agro

- `.agro/scripts/__tests__/agro-skill.test.ts`: 31, 64
- `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json`: 12, 13, 14, 15, 16, 191, 217, 295
- `.agro/scripts/__tests__/helpers/sandbox-routing.ts`: 12, 13, 14, 15, 16
- `.agro/scripts/__tests__/node-user-resolution.test.ts`: 46, 47
- `.agro/scripts/__tests__/remote-sandbox-adapters.test.ts`: 8
- `.agro/scripts/__tests__/remote-sandbox.test.ts`: 17
- `.agro/scripts/__tests__/validate-agro-skill.test.ts`: 101
- `.agro/skills/agro/SKILL.md`: 137
- `.github/workflows/ci-harness.yml`: 128
- `docs/lifecycle-commands.md`: 29

## worktrees

- `.agro/scripts/__tests__/agro-skill.test.ts`: 31, 61, 86, 110, 162, 200, 421, 422
- `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json`: 17, 217, 364, 384
- `.agro/scripts/__tests__/helpers/sandbox-routing.ts`: 17
- `.agro/skills/agro/SKILL.md`: 67, 88, 104, 136
- `.agro/skills/agro/references/node.md`: 97, 195
- `.agro/skills/agro/references/workspace.md`: 8
- `.agro/skills/delegate/SKILL.md`: 195, 197, 211, 300
- `.agro/skills/git/SKILL.md`: 143, 169, 298
- `.agro/skills/herdr/SKILL.md`: 130
- `.agro/skills/herdr/references/command-map.md`: 88
- `.agro/skills/improve/SKILL.md`: 36, 102
- `.agro/skills/rsi/SKILL.md`: 166, 249, 304, 311
- `.agro/skills/spec/SKILL.md`: 71
- `.agro/skills/supervisor/SKILL.md`: 635, 723
- `.worktrees/AGENTS.md`: 23
- `AGENTS.md`: 70, 71
- `docs/harnesses/claude-code.md`: 99
- `docs/harnesses/codex.md`: 130
- `projects/AGENTS.md`: 26
