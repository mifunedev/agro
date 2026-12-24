# PRD: C2, the console node profiles `base`, `hand`, and `brain`, with #1813

Status: APPROVED

## User Stories

### US-001: Send the profiles `base`, `hand`, and `brain` to the console

**Description:** As an operator, I want `agro node create --provider console` to take the same profile names as a docker node so that one profile model covers each provider.

**Acceptance Criteria:**

- [ ] `agro node create` for the console accepts `--profile base|hand|brain`. The default is `hand`. The create request sends the profile name without a change.
- [ ] `--profile agro` exits 1 with `--profile agro is now --profile brain`. `--profile sandbox` exits 1 with `--profile sandbox is now --profile hand`. Neither command sends a request.
- [ ] `--docker`, `--t3`, and `--code-server` require `--profile brain`. Each refusal names `--profile brain`.
- [ ] `--profile base` with `--desktop` or `--disposable` exits 1 before a request, and the error names `--profile hand`.
- [ ] `--desktop` sends `tools: ["agro", "docker", "desktop"]` for `hand` and `tools: ["docker", "desktop"]` for `brain`. With brain authority, the request sends the `hand` tools.
- [ ] The refusal for HTTP 422 `DISPOSABLE_PROFILE_UNSUPPORTED` says `only a hand can be disposable: drop --disposable, or use --profile hand`.
- [ ] The help of `agro node` names `--profile base|hand|brain` for the console and states that the console decides what a `base` holds.
- [ ] Each changed test in `hands.test.ts` and `console-provider.test.ts` fails before the change and passes after it.
- [ ] Typecheck passes.

### US-002: Print the full help through a pipe, and correct two help statements (#1813)

**Description:** As an agent, I want the full and correct help in a pipe so that I see each section and each flag rule.

**Acceptance Criteria:**

- [ ] A test spawns the built bundle with `node --help` and a pipe for stdout. The byte count equals the byte count of the same help written to a file. The test fails before the fix.
- [ ] `cli.ts` exits only after stdout and stderr drain. The PR states the cause.
- [ ] The help states that `--profile` applies to `create` for the console and docker providers.
- [ ] The help states that `create --project` and `create --clone` refuse a base, and that `exec --project` accepts a base.
- [ ] Typecheck passes.

### US-003: Update the docs, the `/agro` skill, and the changelog

**Description:** As a reader, I want the docs and the `/agro` skill to name the console profiles `base`, `hand`, and `brain` to match the CLI.

**Acceptance Criteria:**

- [ ] The console section of `docs/lifecycle-commands.md` names `--profile base|hand|brain`, the default `hand`, the `brain` rule of the three app flags, the `hand` tools and `brain` tools of `--desktop`, and the refusal of `agro` and `sandbox`.
- [ ] The text states that `agro node list` shows the stored console profile, which can still be `agro` or `sandbox`.
- [ ] `.agro/skills/agro/SKILL.md` § Profiles and roles names the same three profiles for the console.
- [ ] `CHANGELOG.md` has one `### Changed` entry for C2 and one `### Fixed` entry for #1813 under `## [Unreleased]`.
- [ ] `git grep -n "profile agro\|profile sandbox\|agro|sandbox" -- docs .agro/skills .agro/cli/src ':!*__tests__*'` prints no line about the console request profile.

### US-004: Record the routing replay and the manual review

**Description:** As the advisor, I want one paid routing replay and a CLI transcript so that the hashed text and the new refusals have evidence.

**Acceptance Criteria:**

- [ ] The advisor freezes the hashed files after a second review, then runs one replay with a 13 USD cap. The replay stops at the first mismatch.
- [ ] `.agro/tasks/console-node-profiles/evidence/replay.md` records the cost, the commits, and one result for each case. Each case matches its oracle.
- [ ] `decisions.json` holds the new provenance, and `sandbox-routing.test.ts` passes.
- [ ] `.agro/tasks/console-node-profiles/evidence/manual-review.md` holds a transcript of the built CLI. The transcript shows the `--profile agro` refusal, the `--profile base --docker` refusal, and the piped help byte count. The commands send no request to a provider.

## Summary

C1 is in console production (console v1.29.0). The console API accepts the request profiles `hand`, `brain`, `agro`, and `sandbox`, and maps them to the stored profiles `sandbox` and `agro` for one release. The API refuses `base` until the console adds a `base` category (operator decision G2). The CLI at `41cc2f48` still sends `agro` and `sandbox` (`provider.ts` `HAND_PROFILES`, `hands.ts` `--profile` parser).

C2 makes the console use the docker profile names. The old names end in v0.54.0, the same release that ends the verb aliases (§ 18 decision 3). Thus the CLI refuses the old names and names the new name. The operator decided that the CLI sends `base`. v0.54.0 waits for the console `base` deploy (§ 21, G2).

#1813: `cli.ts` calls `process.exit(code)` at once. A pipe gets only part of a long help. Two help sentences are wrong.

PR #1827 changed `console-api.ts` and `console-provider.ts` for the SSH proxy. This task starts from `41cc2f48`, which holds #1827.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/hands/provider.ts` | `HAND_PROFILES`, `HandProfile` | The console profile names |
| `.agro/cli/src/commands/hands.ts` | `--profile` parser, `APP_FLAGS` check, help text | Parse, refuse, and describe |
| `.agro/cli/src/lib/hands/console-provider.ts` | `DESKTOP_ROLE_TOOLS`, `toolsField`, `create`, `CREATE_REFUSAL_LINES` | The create request |
| `.agro/cli/src/cli.ts` | the `runCli(...).then` exit | #1813 |
| `docs/lifecycle-commands.md` | console section | Hashed docs |
| `.agro/skills/agro/SKILL.md` | § Profiles and roles | Hashed skill |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` | `provenance` | Replay record |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro node create --provider console --profile` | Changed | `base`, `hand`, `brain`; `agro` and `sandbox` refused |
| Console create request | Changed | Sends the new profile names |
| CLI exit | Fixed | Output drains before the exit |

## Storage

N/A. No stored format changes.

## Architectural Decisions

- One profile type for the console request: `base`, `hand`, `brain`. The console maps the names to its stored profiles.
- The CLI refuses the old names in v0.54.0 and names the new name. A silent map would keep an alias past the release that ends the aliases.
- The CLI refuses `--desktop` and `--disposable` with `base`, because the console has not defined what a `base` holds.
- `agro node list` keeps the stored console profile. A change of the list belongs to C5.
- The exit fix sets `process.exitCode` and lets the process end, or waits for the drain of both streams, whichever the worker proves with the pipe test. The worker states the choice in the report.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/commands/__tests__/hands.test.ts` | profile parse, old-name refusals, app-flag rule, base refusals, help text | US-001, US-002 |
| `.agro/cli/src/lib/hands/__tests__/console-provider.test.ts` | request profile, desktop tools, disposable refusal line | US-001 |
| A test that spawns `.agro/cli/dist/agro.js` | piped help equals file help | US-002 |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | provenance | US-004 |

## Design Principles

- Fail closed with a remedy that names the new flag.
- One profile vocabulary for each provider.
- No comments in tracked code. No new dependency.

## Out of Scope

- The end of the verb aliases `agro hands`, `agro shell`, and `agro destroy`. Section 21 asks for C2 with #1813 only.
- C3 to C8, including the `PROFILE` column of console nodes (C5).
- The console `base` category. The console advisor owns that change.
- A live console request. The operator or the console team confirms the HTTP 403 of G3.

## Open Questions

None. § Architectural Decisions holds the recommended answers. No answer changes scope or safety.

## Acceptance Criteria

- [ ] The CLI never sends `agro` or `sandbox` as a console request profile.
- [ ] The replay ran once at 13 USD or less, and each case matches.
- [ ] `pnpm typecheck`, `pnpm build:harness`, and the full `npx vitest run` show no failure that the baseline does not have.
- [ ] The PR merges only after the console `base` category is on console `development`.

## Lessons
