# Manual review: `agro vendor` retire list (US-004)

Observed on 2026-12-06. Each output block is copied from the observed run.

Shared values in the commands:

- `A=/home/exedev/.agro/workspaces/harness/.worktrees/task/1733-vendor-retire-skills/.agro/cli/dist/agro.js`
- `F=/home/exedev/.agro/workspaces/harness/.worktrees/task/1733-vendor-retire-skills`
- `T` is the temp directory that step 1 creates.

The source manifest `$F/.agro/manifest.json` holds:

```json
  "retire": [
    "skills/sandbox/**",
    "skills/remote-sandbox/**"
  ]
```

**A. Retire the `sandbox` skill from an old project**

Prerequisites: a checkout of the task branch `task/1733-vendor-retire-skills`, and Node 24 on `PATH`. Runs on the host, local.

1. Build the CLI from `$F`:

   ```bash
   pnpm --dir .agro/cli build
   ```

   Output (trimmed):

   ```text
     dist/agro.js  452.9kb

   ⚡ Done in 69ms
   ```

   Exit status: 0.

2. Create the temp project. It holds an old CLI version, the retired skill, and an operator skill:

   ```bash
   T=$(mktemp -d /tmp/claude-1000/s/783171841534/scratchpad/vendor-review.XXXXXX)
   cd "$T"
   mkdir -p .agro/cli .agro/skills/sandbox .agro/skills/my-skill
   printf '{\n  "name": "agro",\n  "version": "0.0.1"\n}\n' > .agro/cli/package.json
   printf '# sandbox\n' > .agro/skills/sandbox/SKILL.md
   printf '# my-skill\nOperator-authored skill.\n' > .agro/skills/my-skill/SKILL.md
   cat .agro/cli/package.json
   find .agro -type f | sort
   sha256sum .agro/skills/my-skill/SKILL.md
   ```

   Output:

   ```text
   T=/tmp/claude-1000/s/783171841534/scratchpad/vendor-review.ThLmhL
   {
     "name": "agro",
     "version": "0.0.1"
   }
   .agro/cli/package.json
   .agro/skills/my-skill/SKILL.md
   .agro/skills/sandbox/SKILL.md
   282e95ea3f1a8435aae5cf6c2e7731855d3c026353dad3940d8d2d78cf398403  .agro/skills/my-skill/SKILL.md
   ```

   Exit status: 0.

3. Run the dry run in `$T`. Save the full output, then filter it:

   ```bash
   node $A vendor --from $F --dry-run > ../dry.out 2>&1; echo "exit=$?"
   wc -l ../dry.out
   grep -E 'updating \.agro|remove |created, ' ../dry.out
   find .agro -type f | sort
   sha256sum .agro/skills/my-skill/SKILL.md
   ```

   The filter `grep -E 'updating \.agro|remove |created, '` keeps the header line, each `remove` line, and the summary line. It drops 1385 `create`, `overwrite`, and `skip` lines.

   Output:

   ```text
   exit=0
   1388 ../dry.out
   [dry-run] updating .agro: 0.0.1 -> 0.46.0
   [dry-run] remove skills/sandbox/SKILL.md
   [dry-run] agro update: 464 created, 1 overwritten, 1 removed, 920 skipped
   .agro/cli/package.json
   .agro/skills/my-skill/SKILL.md
   .agro/skills/sandbox/SKILL.md
   282e95ea3f1a8435aae5cf6c2e7731855d3c026353dad3940d8d2d78cf398403  .agro/skills/my-skill/SKILL.md
   ```

   Exit status: 0. The dry run prints `remove skills/sandbox/SKILL.md` and changes no file. `skills/sandbox/SKILL.md` and `skills/my-skill/SKILL.md` stay. The my-skill digest does not change.

4. Run the same command without `--dry-run` in `$T`:

   ```bash
   node $A vendor --from $F > ../real.out 2>&1; echo "exit=$?"
   wc -l ../real.out
   grep -E 'updating \.agro|remove |created, ' ../real.out
   ls .agro/skills
   ls -d .agro/skills/sandbox
   find .agro/skills -path '*sandbox*' | sort
   ls .agro/skills/my-skill
   sha256sum .agro/skills/my-skill/SKILL.md
   grep version .agro/cli/package.json
   ```

   The step uses the same filter as step 3.

   Output:

   ```text
   exit=0
   1388 ../real.out
   updating .agro: 0.0.1 -> 0.46.0
   remove skills/sandbox/SKILL.md
   agro update: 464 created, 1 overwritten, 1 removed, 920 skipped
   agent-browser
   architect
   audit
   behavioral-training
   builder
   ci-status
   cloudflared
   compact-handoff
   council
   delegate
   escalate
   git
   hands
   health-check
   herdr
   improve
   langfuse
   my-skill
   prd
   release
   rsi
   state-machines
   ste
   supervisor
   t3
   typesafe-ai
   validate-agro
   worktrees
   ls: cannot access '.agro/skills/sandbox': No such file or directory
   .agro/skills/audit/probes/context/probe-sandbox.md
   .agro/skills/t3/references/sandbox-processes.md
   SKILL.md
   282e95ea3f1a8435aae5cf6c2e7731855d3c026353dad3940d8d2d78cf398403  .agro/skills/my-skill/SKILL.md
     "version": "0.46.0",
   ```

   Exit status: 0. The run prints `remove skills/sandbox/SKILL.md` and deletes the `skills/sandbox/` folder. The two `*sandbox*` paths are shipped files of other skills. `skills/my-skill/SKILL.md` stays, with the same digest.

5. Failure path: give a source that does not exist. Run in `$T`:

   ```bash
   node $A vendor --from /tmp/claude-1000/s/783171841534/scratchpad/no-such-source; echo "exit=$?"
   ```

   Output:

   ```text
   agro update: update source not found at /tmp/claude-1000/s/783171841534/scratchpad/no-such-source/.agro. Pass --from <built-AGRO-checkout> or --from-remote [--ref <ref>].
   exit=1
   ```

   Exit status: 1. The command changes no file.

6. Equal version: run the vendor command again in `$T`. The target now holds v0.46.0:

   ```bash
   node $A vendor --from $F; echo "exit=$?"
   ```

   Output:

   ```text
   agro update: already up to date (v0.46.0)
   exit=0
   ```

   Exit status: 0. The command prints no `remove` line.

7. Cleanup: delete the temp directory and the two output files:

   ```bash
   rm -rf "$T" /tmp/claude-1000/s/783171841534/scratchpad/dry.out /tmp/claude-1000/s/783171841534/scratchpad/real.out
   ls -d "$T"; echo "exit=$?"
   ```

   Output:

   ```text
   ls: cannot access '/tmp/claude-1000/s/783171841534/scratchpad/vendor-review.ThLmhL': No such file or directory
   exit=2
   ```

   The temp directory is gone. The step deletes no other data.
