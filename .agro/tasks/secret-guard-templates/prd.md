# PRD: The secret guard allows only exact env template names

Status: APPROVED

## User Stories

### US-001: Allow env templates by exact name and deny each real env file

**Description:** As an operator, I want the secret guard to recognize an env template by its exact name so that agents can edit the tracked templates and can never open a real env file.

**Acceptance Criteria:**

- [ ] `deny-secret-paths.sh` allows Read, Edit, and Write of `.example.env`, `deploy/vps/infra/.example.env`, `deploy/.example.broker.env`, `deploy/.example.connector.env`, `.env.example`, and `.env.local.example`.
- [ ] `deny-env-dump.sh` allows `cat`, `grep`, `sed -i`, `cp` to a non-env path, `git diff`, `git add`, and `git show` of the same names, with quotes, an absolute path, a `$VAR/` directory, a `<rev>:` prefix, or a redirect after the name.
- [ ] Both hooks deny `.env`, `.env.local`, `.env.production`, `.broker.env`, `.connector.env`, `broker.env`, `prod.env`, `.local.env`, `.env.example.local`, `.env.example.bak`, `.example.env.local`, `.example.env.bak`, `.env.template-prod`, `.myexample.env`, and `.example/.env`.
- [ ] `deny-env-dump.sh` denies a command that names a template and a real secret path: `cat .example.env .env`, `cp .example.env .env`, `cat .example.env ~/.aws/credentials`, `cat .env>.example.env`, `cat {.example,}.env`, and `cat .example.env,.env`.
- [ ] The search filters `*.example.env` and `.example.*.env` are allowed. The filters `*.env`, `.example*.env`, and `{.example.env,.env}` are denied.
- [ ] A test proves that both hooks hold the same template pattern.
- [ ] A test proves that no `permissions.deny` rule for `Read`, `Edit`, or `Write` in `.claude/settings.json` matches a template name that does not start with `.env`.
- [ ] `deny-secret-paths.sh` allows a source or doc file such as `jest.env.js` and `src/vite.env.d.ts`, and denies `prod.env.bak`.
- [ ] `deny-env-dump.sh` denies a real secret path in the directory part of a template path, such as `cat ".env"$IFS/x/.example.env`.
- [ ] Each deny case for a gap that this task closes fails on `90fc54fc` and passes after the change. The other deny cases pass on both. Each existing case of `hooks.test.ts` and `agy-hooks.test.ts` keeps its result.
- [ ] `docs/security-considerations.md` states the exact template names. `CHANGELOG.md` has one entry under `## [Unreleased]` › `### Fixed`.
- [ ] Typecheck passes.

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
