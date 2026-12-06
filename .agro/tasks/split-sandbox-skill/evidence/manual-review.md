# Manual review: split the sandbox skill

The transcript ran at commit `536c9795ee0ceb476ab04993cb303493523d99f8` on branch `skill/1729-split-sandbox-skill`. The working tree was clean.

Prerequisites: a checkout of the AGRO harness, Node 22 or newer, and `pnpm install`. Each step runs on the host, local, from the repository root.

The transcript creates no hand, no VM, and no provider resource. No step needs a cleanup step.

```bash
git rev-parse HEAD && git status --porcelain
```

```text
536c9795ee0ceb476ab04993cb303493523d99f8
```

Exit status: 0.

## A. Provider links

1. Check the provider links:

   ```bash
   bash .agro/scripts/link-providers.sh --check
   ```

   ```text
   note: cc-safety-net not on PATH (enforced only where CC_SAFETY_NET_STRICT=1, i.e. inside the sandbox)
   Providers OK: .agents/.claude skills -> .agro/skills (vendored pack present)
   ```

   Exit status: 0.

## B. Skill tests

1. Run the tests that guard the `hands` skill, the `validate-agro` skill, routing, triggers, and the validation adapters:

   ```bash
   pnpm exec vitest run .agro/scripts/__tests__/hands-skill.test.ts .agro/scripts/__tests__/validate-agro-skill.test.ts .agro/scripts/__tests__/sandbox-routing.test.ts .agro/scripts/__tests__/skill-triggers.test.ts .agro/scripts/__tests__/remote-sandbox.test.ts .agro/scripts/__tests__/remote-sandbox-adapters.test.ts .agro/scripts/__tests__/remote-sandbox-suite.test.ts
   ```

   ```text
    RUN  v4.1.12 /home/exedev/.agro/workspaces/harness/.worktrees/skill/1729-split-sandbox-skill


    Test Files  7 passed (7)
         Tests  107 passed (107)
      Start at  04:33:39
      Duration  3.93s (transform 290ms, setup 0ms, import 432ms, tests 2.35s, environment 1ms)
   ```

   Exit status: 0.

## C. STE check

1. Check the prose of the two skills:

   ```bash
   bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/hands/SKILL.md .agro/skills/validate-agro/SKILL.md
   ```

   ```text
   ste-check: no findings in 2 file(s). Two defects escape every detector: a condition that trails the action it guards (question 4), and a sentence that opens with a pronoun naming no antecedent (question 7). Run the 10-question check in /home/exedev/.agro/workspaces/harness/.worktrees/skill/1729-split-sandbox-skill/.agro/skills/ste/SKILL.md.
   ```

   Exit status: 0.

## D. No stale path

1. Search the tracked files for the old skill path:

   ```bash
   git grep -n "skills/sandbox" -- . ':!CHANGELOG.md' ':!.agro/tasks'
   ```

   The command printed no line. Exit status: 1. `git grep` returns 1 when it finds no match.

2. Confirm that the old skill directory is gone:

   ```bash
   test -d .agro/skills/sandbox
   ```

   The command printed no line. Exit status: 1.

3. List the two new skills:

   ```bash
   ls .agro/skills/hands .agro/skills/validate-agro
   ```

   ```text
   .agro/skills/hands:
   SKILL.md
   references

   .agro/skills/validate-agro:
   SKILL.md
   adapters
   checks
   references
   scripts
   ```

   Exit status: 0.

4. Confirm that git follows the history of the moved validation reference:

   ```bash
   git log --follow --oneline .agro/skills/validate-agro/references/validation.md | tail -3
   ```

   ```text
   f36f1008 FROM feat/1327-remote-sandbox-branch-workspace TO development (#1330)
   ccebf886 FROM bug/1325-hermes-host-install-home TO development (#1326)
   af67124f FROM skill/1315-remote-sandbox-skill TO development (#1316)
   ```

   Exit status: 0.

## E. Lock and manifest

1. Compare the skill lock and the manifest with the base commit:

   ```bash
   git diff --exit-code e196871759a5846aca6291076331ea6db152b7c6 -- .agro/skills.lock .agro/manifest.json
   ```

   The command printed no line. Exit status: 0.
