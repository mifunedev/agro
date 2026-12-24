# Manual review: ste-check on mawk

## Scope

- Commit: `a847c653dcde9b53ec1ba11f8456b5c6e870acdc` (contains the fix `a0b99a40`).
- Branch: `bug/1358-ste-check-mawk-bullets`.
- Location: sandbox, worktree `/home/sandbox/harness/.worktrees/bug/1358-ste-check-mawk-bullets`.

## Fixture

The review creates a new temp fixture at
`/tmp/claude-1000/s/469865625148/scratchpad/fixture-206663ca.md`.
Line 3 is a bullet with a hedge. Line 6 is a table separator row.

```text
     1	# Fixture
     2	
     3	- Maybe the build is good.
     4	
     5	| Name | Value |
     6	| --- | --- |
     7	| a | b |
```

## Transcript

The first command shows the awk version.

```console
$ awk -W version 2>&1 | head -1; echo "exit=$?"
mawk 1.3.4 20250131
exit=0
```

The second command runs the checker on the fixture.

```console
$ bash /home/sandbox/harness/.worktrees/bug/1358-ste-check-mawk-bullets/.agro/skills/ste/scripts/ste-check.sh /tmp/claude-1000/s/469865625148/scratchpad/fixture-206663ca.md 2>&1; echo "exit=$?"
/tmp/claude-1000/s/469865625148/scratchpad/fixture-206663ca.md:3: HEDGE remove the hedge "maybe"
ste-check: 1 finding(s) in 1 file(s). Standard: /home/sandbox/harness/.worktrees/bug/1358-ste-check-mawk-bullets/.agro/skills/ste/SKILL.md
exit=1
```

## Result

- The checker reports a finding on line 3, the bullet line.
- The checker reports no finding on line 6, the separator row.
- The checker exits with status 1 because the fixture has one finding.

## Cleanup

The review deletes the fixture and confirms that the file is gone.

```console
$ rm /tmp/claude-1000/s/469865625148/scratchpad/fixture-206663ca.md; echo "exit=$?"
exit=0
$ test -e /tmp/claude-1000/s/469865625148/scratchpad/fixture-206663ca.md && echo present || echo absent
absent
```
