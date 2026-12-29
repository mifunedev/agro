# Use of each skill in the session records

The script `skill-usage.py` reads the local records of Claude Code, Pi, and Codex on this node. It prints counts and dates only. One count is one record file, and a subagent has its own file.

- **Skill tool**: the agent started the skill with the Skill tool.
- **Typed**: the operator typed `/name`.
- **Script run**: a command ran a script in the skill folder. The count includes tests of the script.
- **Read**: a command or a read named the `SKILL.md`. This is weak evidence, because an edit or a review also reads the file. Pi has no Skill tool, so Pi use appears only here.

A record that reads 10 or more skills is maintenance. The script excludes its read and script-run counts.

**Use the first table for the scores.** It ends before #1882 and #1887, whose workers read most skills. The second table shows the inflation.

## Up to 2026-12-27

records: 1328 files, 2026-09-19 to 2026-12-27; 9 files that read 10 or more skills are excluded from the read and run counts
| skill | Skill tool | typed | read | script run | last |
|---|---:|---:|---:|---:|---|
| agent-browser | 8 | 0 | 34 | 7 | 2026-12-26 |
| agro | 0 | 0 | 58 | 0 | 2026-12-27 |
| architect | 6 | 0 | 13 | 0 | 2026-12-27 |
| audit | 0 | 0 | 3 | 0 | 2026-11-12 |
| audit-apply | 0 | 0 | 0 | 0 | none |
| behavioral-training | 0 | 0 | 0 | 0 | none |
| ci-status | 16 | 0 | 34 | 0 | 2026-12-27 |
| cloudflared | 1 | 0 | 4 | 2 | 2026-12-27 |
| code-review | 23 | 0 | 0 | 0 | 2026-12-27 |
| compact-handoff | 0 | 4 | 0 | 0 | 2026-12-27 |
| council | 3 | 0 | 4 | 0 | 2026-12-27 |
| delegate | 7 | 0 | 115 | 38 | 2026-12-27 |
| escalate | 0 | 0 | 18 | 11 | 2026-12-19 |
| explainer-video | 0 | 0 | 0 | 0 | none |
| git | 2 | 0 | 116 | 31 | 2026-12-27 |
| grade | 4 | 0 | 18 | 8 | 2026-12-27 |
| health-check | 0 | 0 | 9 | 1 | 2026-12-19 |
| health-check-reclaim | 0 | 0 | 0 | 0 | none |
| herdr | 3 | 0 | 15 | 0 | 2026-12-26 |
| improve | 0 | 0 | 0 | 0 | none |
| langfuse | 0 | 0 | 1 | 0 | 2026-12-27 |
| prd | 14 | 0 | 38 | 0 | 2026-12-27 |
| recover | 0 | 0 | 0 | 0 | none |
| recover-execute | 0 | 0 | 0 | 0 | none |
| release | 2 | 0 | 24 | 0 | 2026-12-27 |
| rsi | 0 | 0 | 0 | 0 | none |
| security-review | 0 | 0 | 0 | 0 | none |
| simplify | 8 | 1 | 0 | 0 | 2026-12-27 |
| skill-builder | 0 | 0 | 0 | 0 | none |
| spec | 4 | 0 | 4 | 8 | 2026-12-27 |
| state-machines | 0 | 0 | 0 | 0 | none |
| ste | 1 | 0 | 115 | 228 | 2026-12-27 |
| supervisor | 4 | 0 | 51 | 0 | 2026-12-27 |
| t3 | 0 | 0 | 4 | 1 | 2026-12-18 |
| typesafe-ai | 0 | 0 | 1 | 1 | 2026-10-07 |
| validate-agro | 0 | 0 | 53 | 8 | 2026-12-27 |
| worktrees | 6 | 0 | 100 | 0 | 2026-12-27 |

## Up to 2026-12-29

records: 1328 files, 2026-09-19 to 2026-12-29; 18 files that read 10 or more skills are excluded from the read and run counts
| skill | Skill tool | typed | read | script run | last |
|---|---:|---:|---:|---:|---|
| agent-browser | 9 | 0 | 47 | 17 | 2026-12-28 |
| agro | 0 | 0 | 59 | 0 | 2026-12-29 |
| architect | 6 | 0 | 13 | 0 | 2026-12-27 |
| audit | 0 | 0 | 83 | 1 | 2026-12-29 |
| audit-apply | 0 | 0 | 6 | 0 | 2026-12-29 |
| behavioral-training | 0 | 0 | 0 | 0 | none |
| ci-status | 17 | 0 | 38 | 0 | 2026-12-29 |
| cloudflared | 1 | 0 | 5 | 4 | 2026-12-29 |
| code-review | 29 | 0 | 0 | 0 | 2026-12-29 |
| compact-handoff | 0 | 5 | 1 | 0 | 2026-12-29 |
| council | 8 | 1 | 10 | 0 | 2026-12-29 |
| delegate | 7 | 0 | 180 | 44 | 2026-12-29 |
| escalate | 0 | 0 | 21 | 13 | 2026-12-29 |
| explainer-video | 0 | 0 | 0 | 0 | none |
| git | 3 | 0 | 141 | 38 | 2026-12-29 |
| grade | 4 | 0 | 85 | 14 | 2026-12-29 |
| health-check | 0 | 0 | 19 | 3 | 2026-12-29 |
| health-check-reclaim | 0 | 0 | 2 | 0 | 2026-12-29 |
| herdr | 4 | 0 | 17 | 0 | 2026-12-29 |
| improve | 0 | 0 | 0 | 0 | none |
| langfuse | 0 | 0 | 1 | 0 | 2026-12-27 |
| prd | 16 | 0 | 65 | 0 | 2026-12-29 |
| recover | 0 | 0 | 2 | 0 | 2026-12-29 |
| recover-execute | 0 | 0 | 2 | 0 | 2026-12-29 |
| release | 2 | 0 | 26 | 0 | 2026-12-28 |
| rsi | 0 | 0 | 5 | 0 | 2026-12-29 |
| security-review | 0 | 0 | 0 | 0 | none |
| simplify | 12 | 1 | 0 | 0 | 2026-12-29 |
| skill-builder | 0 | 0 | 35 | 0 | 2026-12-29 |
| spec | 4 | 0 | 4 | 8 | 2026-12-27 |
| state-machines | 0 | 0 | 0 | 0 | none |
| ste | 1 | 0 | 130 | 256 | 2026-12-29 |
| supervisor | 5 | 1 | 68 | 0 | 2026-12-29 |
| t3 | 0 | 0 | 5 | 1 | 2026-12-28 |
| typesafe-ai | 0 | 0 | 1 | 2 | 2026-12-29 |
| validate-agro | 0 | 0 | 54 | 8 | 2026-12-29 |
| worktrees | 6 | 0 | 110 | 0 | 2026-12-29 |

## Limits

- The records are from this node only. Other nodes and other operators are not visible.
- A missing record does not prove that nobody used the skill.
- Before 2026-10-11, only Pi records exist.
