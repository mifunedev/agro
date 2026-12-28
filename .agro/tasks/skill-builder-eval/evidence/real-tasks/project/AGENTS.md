# Loan Desk

Loan Desk runs the counter of a tool library with four branches. Borrowers take tools home, reserve tools, and pay late fees.

## Layout

| Path | Content |
| --- | --- |
| `src/` | The loan rules, the fees, and the borrower messages |
| `scripts/` | Command-line tools for the staff |
| `data/` | The files that all four branches read |
| `docs/` | The background of each convention |
| `test/` | The tests |
| `skills/<name>/` | Skills for coding agents, one directory for each skill |

## Rules

- Use Node 22 or newer. Add no dependency.
- Run `node --test` before each commit.
- Put a skill in `skills/<name>/SKILL.md`. No other directory is the source of a skill.
- Write amounts in whole cents and dates as `YYYY-MM-DD`.
