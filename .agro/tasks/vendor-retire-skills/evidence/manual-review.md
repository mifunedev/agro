# Manual review: `agro vendor` retire list (US-004 round 1)

- Date: 2026-12-06.
- Head: `34ae27faf7da0585070cd31df11ffa5f6a5bb3d7` (from `git rev-parse HEAD`). Its code is the same as `e0f6b5b0`. `git diff --stat e0f6b5b0 HEAD` shows only `.agro/tasks/vendor-retire-skills/prd.json`.
- Source CLI version: `0.46.0`.

Each output block is copied from the observed run.

Shared values in the commands:

- `S=/tmp/claude-1000/s/783171841534/scratchpad`
- `F=/home/exedev/.agro/workspaces/harness/.worktrees/task/1733-vendor-retire-skills`
- `A=$F/.agro/cli/dist/agro.js`

Prerequisites for every step: a checkout of the branch `task/1733-vendor-retire-skills` at the head above, and Node 24 on `PATH`. Every step runs on the host, local.

**1. Build the CLI**

Run in `$F`:

```bash
pnpm --dir .agro/cli build
```

Output (trimmed):

```text
  dist/agro.js  456.1kb

⚡ Done in 52ms
```

Exit status: 0.

**2. Upgrade path: retire `skills/sandbox` from an old project**

2.1. Create the first target. It holds CLI version `0.0.1`, the retired skill, and an operator skill:

```bash
T1=$(mktemp -d $S/vendor-up.XXXXXX)
cd "$T1"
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
T1=/tmp/claude-1000/s/783171841534/scratchpad/vendor-up.KlRUqB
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

2.2. Run the dry run in `$T1`:

```bash
node $A vendor --from $F --dry-run > $S/r1-dry.out 2>&1; echo "exit=$?"
wc -l < $S/r1-dry.out
grep -E 'updating \.agro|remove |created, ' $S/r1-dry.out
find .agro -type f | sort
sha256sum .agro/skills/my-skill/SKILL.md
```

The filter `grep -E 'updating \.agro|remove |created, '` keeps the header line, each `remove` line, and the summary line. It drops the `create`, `overwrite`, and `skip` lines.

Output:

```text
exit=0
1389
[dry-run] updating .agro: 0.0.1 -> 0.46.0
[dry-run] remove skills/sandbox/SKILL.md
[dry-run] agro update: 464 created, 1 overwritten, 1 removed, 921 skipped
.agro/cli/package.json
.agro/skills/my-skill/SKILL.md
.agro/skills/sandbox/SKILL.md
282e95ea3f1a8435aae5cf6c2e7731855d3c026353dad3940d8d2d78cf398403  .agro/skills/my-skill/SKILL.md
```

Exit status: 0. The dry run prints `remove skills/sandbox/SKILL.md` and changes no file.

2.3. Run the same command without `--dry-run` in `$T1`. The step uses the same filter:

```bash
node $A vendor --from $F > $S/r1-real.out 2>&1; echo "exit=$?"
wc -l < $S/r1-real.out
grep -E 'updating \.agro|remove |created, ' $S/r1-real.out
ls -d .agro/skills/sandbox; echo "ls exit=$?"
ls .agro/skills/my-skill
sha256sum .agro/skills/my-skill/SKILL.md
grep '"version"' .agro/cli/package.json
```

Output:

```text
exit=0
1389
updating .agro: 0.0.1 -> 0.46.0
remove skills/sandbox/SKILL.md
agro update: 464 created, 1 overwritten, 1 removed, 921 skipped
ls: cannot access '.agro/skills/sandbox': No such file or directory
ls exit=2
SKILL.md
282e95ea3f1a8435aae5cf6c2e7731855d3c026353dad3940d8d2d78cf398403  .agro/skills/my-skill/SKILL.md
  "version": "0.46.0",
```

Exit status: 0. The run deletes `skills/sandbox/`. `skills/my-skill/SKILL.md` stays, with the same digest.

**3. Equal-version path**

3.1. Read the source CLI version, then create the second target with that version:

```bash
V=$(node -p "require('$F/.agro/cli/package.json').version"); echo "V=$V"
T2=$(mktemp -d $S/vendor-eq.XXXXXX)
cd "$T2"
mkdir -p .agro/cli .agro/skills/sandbox .agro/skills/my-skill
printf '{\n  "name": "agro",\n  "version": "%s"\n}\n' "$V" > .agro/cli/package.json
printf '# sandbox\n' > .agro/skills/sandbox/SKILL.md
printf '# my-skill\nOperator-authored skill.\n' > .agro/skills/my-skill/SKILL.md
cat .agro/cli/package.json
find .agro -type f | sort
sha256sum .agro/skills/my-skill/SKILL.md
```

Output:

```text
V=0.46.0
T2=/tmp/claude-1000/s/783171841534/scratchpad/vendor-eq.1bg2ZX
{
  "name": "agro",
  "version": "0.46.0"
}
.agro/cli/package.json
.agro/skills/my-skill/SKILL.md
.agro/skills/sandbox/SKILL.md
282e95ea3f1a8435aae5cf6c2e7731855d3c026353dad3940d8d2d78cf398403  .agro/skills/my-skill/SKILL.md
```

Exit status: 0.

3.2. Run vendor without `--force` in `$T2`:

```bash
node $A vendor --from $F; echo "exit=$?"
ls -d .agro/skills/sandbox; echo "ls exit=$?"
find .agro -type f | sort
sha256sum .agro/skills/my-skill/SKILL.md
```

Output (complete):

```text
remove skills/sandbox/SKILL.md
agro update: 1 removed
agro update: already up to date (v0.46.0)
exit=0
ls: cannot access '.agro/skills/sandbox': No such file or directory
ls exit=2
.agro/cli/package.json
.agro/skills/my-skill/SKILL.md
282e95ea3f1a8435aae5cf6c2e7731855d3c026353dad3940d8d2d78cf398403  .agro/skills/my-skill/SKILL.md
```

Exit status: 0. The retire step runs with an equal version. The copy step does not run.

3.3. Run the same command again in `$T2`:

```bash
node $A vendor --from $F; echo "exit=$?"
```

Output (complete):

```text
agro update: already up to date (v0.46.0)
exit=0
```

Exit status: 0. The run prints no `remove` line.

**4. Failure path: the guard refuses a wildcard retire entry**

4.1. Create a bad source with CLI version `99.0.0` and `retire: ["**"]`, and a third target that holds one file:

```bash
SRC=$(mktemp -d $S/vendor-badsrc.XXXXXX); T3=$(mktemp -d $S/vendor-guard.XXXXXX)
mkdir -p $SRC/.agro/cli
printf '{\n  "name": "agro",\n  "version": "99.0.0"\n}\n' > $SRC/.agro/cli/package.json
printf '{"include":["**"],"exclude":[],"retire":["**"]}\n' > $SRC/.agro/manifest.json
(cd $SRC && find .agro -type f | sort && cat .agro/manifest.json)
cd "$T3"
mkdir -p .agro/cli .agro/skills/my-skill
printf '{\n  "name": "agro",\n  "version": "0.0.1"\n}\n' > .agro/cli/package.json
printf '# my-skill\nOperator-authored skill.\n' > .agro/skills/my-skill/SKILL.md
find .agro -type f | sort
sha256sum .agro/skills/my-skill/SKILL.md
```

Output:

```text
SRC=/tmp/claude-1000/s/783171841534/scratchpad/vendor-badsrc.bq0cyK
T3=/tmp/claude-1000/s/783171841534/scratchpad/vendor-guard.B7Wijq
.agro/cli/package.json
.agro/manifest.json
{"include":["**"],"exclude":[],"retire":["**"]}
.agro/cli/package.json
.agro/skills/my-skill/SKILL.md
282e95ea3f1a8435aae5cf6c2e7731855d3c026353dad3940d8d2d78cf398403  .agro/skills/my-skill/SKILL.md
```

Exit status: 0.

4.2. Run vendor from the bad source in `$T3`. Capture stdout and stderr apart:

```bash
node $A vendor --from $SRC 2>$S/r1-guard.err >$S/r1-guard.out; echo "exit=$?"
echo "-- stdout:"; cat $S/r1-guard.out
echo "-- stderr:"; cat $S/r1-guard.err
find .agro -type f | sort
sha256sum .agro/skills/my-skill/SKILL.md
grep '"version"' .agro/cli/package.json
```

Output (complete):

```text
exit=1
-- stdout:
-- stderr:
agro update: refusing retire entry "**": the entry must start with a named folder or file
.agro/cli/package.json
.agro/skills/my-skill/SKILL.md
282e95ea3f1a8435aae5cf6c2e7731855d3c026353dad3940d8d2d78cf398403  .agro/skills/my-skill/SKILL.md
  "version": "0.0.1"
```

Exit status: 1. The refusal goes to stderr, and stdout is empty. The target file stays with the same digest. The run copies nothing: the target holds no `manifest.json`, and the CLI version stays `0.0.1`.

**5. Failure path: missing source**

Run in `$T3`:

```bash
node $A vendor --from $S/no-such-source; echo "exit=$?"
```

Output (complete):

```text
agro update: update source not found at /tmp/claude-1000/s/783171841534/scratchpad/no-such-source/.agro. Pass --from <built-AGRO-checkout> or --from-remote [--ref <ref>].
exit=1
```

Exit status: 1.

**6. Cleanup**

Delete each temp directory and output file that the steps created:

```bash
cd $S
rm -rf "$T1" "$T2" "$SRC" "$T3" $S/r1-dry.out $S/r1-real.out $S/r1-guard.out $S/r1-guard.err
for d in "$T1" "$T2" "$SRC" "$T3"; do ls -d "$d"; echo "exit=$?"; done
```

Output:

```text
ls: cannot access '/tmp/claude-1000/s/783171841534/scratchpad/vendor-up.KlRUqB': No such file or directory
exit=2
ls: cannot access '/tmp/claude-1000/s/783171841534/scratchpad/vendor-eq.1bg2ZX': No such file or directory
exit=2
ls: cannot access '/tmp/claude-1000/s/783171841534/scratchpad/vendor-badsrc.bq0cyK': No such file or directory
exit=2
ls: cannot access '/tmp/claude-1000/s/783171841534/scratchpad/vendor-guard.B7Wijq': No such file or directory
exit=2
```

Each temp directory is gone. The step deletes no other data.
