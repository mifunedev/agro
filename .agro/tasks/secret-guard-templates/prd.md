# PRD: The secret guard allows only exact env template names

Status: APPROVED

## User Stories

### US-001: Allow env templates by exact name and deny each real env file

**Description:** As an operator, I want the secret guard to recognize an env template by its exact name so that agents can edit the tracked templates and can never open a real env file.

**Acceptance Criteria:**

- [x] `deny-secret-paths.sh` allows Read, Edit, and Write of `.example.env`, `deploy/vps/infra/.example.env`, `deploy/.example.broker.env`, `deploy/.example.connector.env`, `.env.example`, and `.env.local.example`.
- [x] `deny-env-dump.sh` allows `cat`, `grep`, `sed -i`, `cp` to a non-env path, `git diff`, `git add`, and `git show` of the same names, with quotes, an absolute path, a `$VAR/` directory, a `<rev>:` prefix, or a redirect after the name.
- [x] Both hooks deny `.env`, `.env.local`, `.env.production`, `.broker.env`, `.connector.env`, `broker.env`, `prod.env`, `.local.env`, `.env.example.local`, `.env.example.bak`, `.example.env.local`, `.example.env.bak`, `.env.template-prod`, `.myexample.env`, and `.example/.env`.
- [x] `deny-env-dump.sh` denies a command that names a template and a real secret path: `cat .example.env .env`, `cp .example.env .env`, `cat .example.env ~/.aws/credentials`, `cat .env>.example.env`, `cat {.example,}.env`, and `cat .example.env,.env`.
- [x] The search filters `*.example.env` and `.example.*.env` are allowed. The filters `*.env`, `.example*.env`, and `{.example.env,.env}` are denied.
- [x] A test proves that both hooks hold the same template pattern.
- [x] A test proves that no `permissions.deny` rule for `Read`, `Edit`, or `Write` in `.claude/settings.json` matches a template name that does not start with `.env`.
- [x] `deny-secret-paths.sh` allows a source or doc file such as `jest.env.js` and `src/vite.env.d.ts`, and denies `prod.env.bak`.
- [x] `deny-env-dump.sh` denies a real secret path in the directory part of a template path, such as `cat ".env"$IFS/x/.example.env`.
- [x] Each deny case for a gap that this task closes fails on `90fc54fc` and passes after the change. The other deny cases pass on both. Each existing case of `hooks.test.ts` and `agy-hooks.test.ts` keeps its result.
- [x] `docs/security-considerations.md` states the exact template names. `CHANGELOG.md` has one entry under `## [Unreleased]` › `### Fixed`.
- [x] Typecheck passes.

## Summary

Issue #1906. Both hooks already allow the templates, but the exemption is a substring match on `example`, `sample`, or `template`. The file hook also misses a real env file whose name does not start with `.env`. One template name in a command exempts each other secret path in the same command.

The fix defines one anchored pattern for a template file name and uses it in both hooks. The file hook denies each `<name>.env` that is not a template. The command hook replaces each template path with a placeholder and then applies the secret-path check to the rest of the command.

## Key Integration Points

| File | Symbol | Role |
|---|---|---|
| `.agro/hooks/deny-secret-paths.sh` | `DENY_PATH`, `ENV_TEMPLATE` | File tools and search filters |
| `.agro/hooks/deny-env-dump.sh` | `secret_path_cmd`, `ENV_TEMPLATE` | Shell commands |
| `.agro/scripts/__tests__/hooks.test.ts` | Command and file cases | Regression tests |
| `.agro/scripts/__tests__/agy-hooks.test.ts` | `deny-secret-paths.sh glob input` | Search filter cases |

## Architectural Decisions

- Keep the pattern in both hooks and compare the two copies in a test. A shared file that is missing makes a hook exit with an error, and the harness then allows the action.
- Keep `.claude/settings.json` unchanged. Its `Read` rules match only names that start with `.env`. A `**/*.env` rule would also match the templates, and a deny rule has no exception.
- Fail closed. A name that the pattern cannot read, for example one with a brace list, stays denied.

## Out of Scope

- Commands that open a file without a word in `READ_WORDS`.
- The Codex file-tool guard, which covers `settings.local.json` only.
- False denials for the bare word `env` in a search command.

## Open Questions

None.

## Lessons

1. **The templates were never denied by name.**
   - Claim: both hooks already allowed each named template. The defect was the opposite: the exemption and the file pattern let real env files through.
   - Evidence: a probe of `90fc54fc`. 43 of the new test cases fail on the old hooks.
   - Outcome: fixed in this PR.
2. **The first repair of the command hook opened new gaps.**
   - Claim: `cat .example.env | sh .env` changed from deny to allow, because the check needed a read word before the secret path. `cat ".env"$IFS/x/.example.env` changed from deny to allow, because the mask removed the directory part.
   - Evidence: the advisor found the first gap in the worker report. The security review found the second gap.
   - Outcome: fixed in this PR. The final comparison with the old hooks found no denial lost, except for commands that read only templates, source file filters such as `*.env.ts`, and lesson 6.
3. **The first file pattern denied source files.**
   - Claim: the Read, Edit, and Write tools denied `jest.env.js` and `src/vite.env.d.ts`.
   - Evidence: the code review.
   - Outcome: fixed in this PR.
4. **The code review and the security review left small findings.**
   - Claim: a few search patterns and prose forms around a template name are denied, for example `'^\.example\.env'`. The file hook denies a source file with a space, `+`, or a bracket in its name. A command that reads a template and names a `.pem` file is denied.
   - Evidence: the recheck of `cb4b5f8a`.
   - Outcome: dropped. Each form fails closed, and a plain name works.
5. **The guard refused commands of the advisor, the worker, and a reviewer.**
   - Claim: no refused command ran. (a) The advisor: two commands with a search for the bare word `env`, one list of tracked file names, and one record edit of this task. The operator then approved that edit with the Edit tool. (b) The worker: one command that joined a timing check of the hook with the commit of the repair. The worker stopped. The advisor dropped the timing check and made the commit, because the operator had ordered the repair and the push. (c) A reviewer: one command with a list of tracked file names. A later command of the same reviewer ran a search that overlaps with it, and the guard allowed that command. That search is a variant of a refused command and breaks the guard rule.
   - Evidence: the reports of the agents.
   - Outcome: dropped. The advisor told the reviewer not to run a variant again.
6. **Older gaps of the guard stay open.**
   - Claim: a search filter with a list such as `.env,deploy/.example.env` is checked only at its end. The file hook allows `.env/`, `prod.envrc`, and `prod.env2`. The command hook does not check a name that the shell builds, such as `.en*`. `cat $(dirname a/.example.env)/.en*` changed from deny to allow, but `cat .en*` was always allowed. A command with thousands of names can take longer than a hook timeout.
   - Evidence: the security review.
   - Outcome: dropped from this PR, because the gaps are older than the change. The operator decides on an issue.
