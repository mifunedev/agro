# Worker rules: tier-model

Every worker of this task obeys these rules. The dispatch record in your
assignment adds the story, the owned paths, and the execution directory.

## Sources

- Plan: `.agro/tasks/tier-model/prd.md` (your story and its criteria). Read the
  whole plan once: § Target model, § Resolved decisions, § Consolidation.
- ADR #1756 (accepted). Draft source, readable but untracked:
  `/home/sandbox/harness/.agro/tasks/tiered-nodes/adr-tier-model.md`. Also
  `gh issue view 1756`.
- Phase 1 record: `.agro/tasks/tiered-nodes/prd.md`, `.agro/tasks/tiered-nodes/evidence/`.
- Root `AGENTS.md` and each scoped `AGENTS.md` on your paths.
- Baseline: `.agro/tasks/tier-model/evidence/baseline.md`. No test fails at
  baseline. A baseline failure does not fail your criterion.

## Edits

- Edit only your owned write paths. Read anything.
- Work only in your execution directory. Commit there. Never push.
- Never write `prd.json`, `prd.md`, or `brief.md`.
- Add no explanatory comments to tracked code (AGENTS.md non-negotiable 5).
- TDD: write the failing test first. Run it red and keep the red output for your
  report. Then implement until green.
- Run the gates before you report, from the execution directory:
  `pnpm typecheck`, `pnpm build`, `pnpm test`. Report each exit status.
- Use no bare `git stash` or `git stash pop`.
- Remove a worktree only with `bash .agro/scripts/git-maintenance.sh worktree-remove <path>`.
  Delete a branch only with `bash .agro/scripts/git-maintenance.sh branch-delete <branch>`.

## Guard rule

Do not route around a guard. Do not encode, split, pipe, or relocate text,
commands, or secret reads to get past a hook. This covers scripts on stdin,
`docker exec`, remote exec, and base64. Use only the remedy that the guard
names, or stop and report `BLOCKED` with the need. Disclose any earlier
workaround in your report.

When the guard blocks a heredoc or an inline script, do not write the same
script to a file and run it: that is a bypass. Use the Write or Edit tool for
file content, and run plain single commands (`git grep`, `sed -n`, `jq`, `awk`
with a program argument) for reads.

## Live Docker resources

The Docker socket in this sandbox is the host daemon. The operator approved test
hands, test brains `agro-sbx-<test>`, and test volumes for this plan, under
these rules:

- Never stop, restart, destroy, recreate, exec into, or move the container
  `agro-sbx-local`. Never mount (in any mode), copy into, or delete the volume
  `agro-sbx-local_workspace`.
- Never touch a resource that exists in `.agro/tasks/tier-model/evidence/pre-docker.txt`.
  That list includes the operator hand `agro-hand-mifune` and `pgadmin`.
- Name every resource that you create with the prefix `p2tm` (for example
  hand `p2tm-001`, container `agro-hand-p2tm-001`, brain `agro-sbx-p2tm-001`,
  volume `p2tm-001-copy`). Use your story number in the name so that two
  workers never share a name.
- Before you create each resource, run one zero-cost read-only check through
  the same path (for example `docker ps -a --filter name=p2tm` or
  `docker volume ls --filter name=p2tm`) and record it.
- Do not run `agro hands list` live with the docker provider. It reads every
  hand, including the operator hand `agro-hand-mifune` (`list --json` runs
  `docker exec` in each running hand). Use `docker ps -a --filter name=p2tm`
  and `docker volume ls --filter name=p2tm` as the zero-cost check.
- Remove every container, volume, image tag, and network that you create before
  you report. Record each removal command and its exit status in your evidence
  file. Never remove a resource that you did not create.
- `agro hands destroy <hand>` removes the hand volume. That is expected for your
  own test hands.
- A `p2tm` brain that you created (with the Docker socket mounted) cannot be
  removed from inside a sandbox: `agro hands destroy` refuses it, and
  `agro destroy` runs only on the host. After `agro hands destroy` refuses it,
  remove only your own `p2tm` container and volume with
  `docker rm -f <container>` and `docker volume rm <volume>`. Record the
  refusal and both commands with their exit statuses in your evidence file.
  This is the advisor-approved cleanup path; the advisor discloses it in the PR
  Lessons.
- Never run `agro sandbox`, `agro destroy`, `agro stop`, `agro restart`, or raw
  `docker compose` for the current project (`agro-sbx-local`).
- No public tunnel. Stop each process that you start.

## Reporting

- Report through your final output only. Send no Herdr message, run no
  `/escalate`, use no `AGRO_SUPERVISOR_PANE` or other inherited destination,
  and use no Slack.
- Create no GitHub issue. Touch no pull request.
- Call the human "operator".
- Report each criterion as **executed** (command and exit status) or
  **reasoned** (a one-line argument). Report the commit SHA, the red test run,
  the gate exits, each live resource created and removed, and each `BLOCKED`
  action.
