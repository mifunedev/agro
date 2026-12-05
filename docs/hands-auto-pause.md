# Hands auto-pause

A console hand pauses itself after the idle timeout passes with no activity.
`agro hands lifecycle` reads and sets the idle timeout of an existing hand.
`agro hands create --idle-timeout` sets the idle timeout of a new hand.
The command reference is [Lifecycle commands](lifecycle-commands.md).

## Synopsis

```bash
agro hands lifecycle <hand> [--idle-timeout <minutes|off|default>] [--json]
agro hands create --idle-timeout <minutes|off|default>
```

## Example

```bash
agro hands lifecycle 4 --operator                      # read the auto-pause setting of hand 4
agro hands lifecycle 4 --operator --idle-timeout 60    # pause hand 4 after 60 idle minutes
agro hands lifecycle 4 --operator --idle-timeout off   # turn auto-pause off
agro hands lifecycle 4 --operator --idle-timeout default
agro hands create --idle-timeout 30                    # create a hand that pauses after 30 idle minutes
```

## Read the setting

- `agro hands lifecycle <hand>` prints the auto-pause setting of a console hand
  in five lines: `hand`, `tier`, `auto-pause`, `range`, and `last auto-pause`.
- `--json` prints one JSON line with `id`, `index`, `alias`, `tier`,
  `autoPauseApplies`, `idleTimeoutMinutes`, `storedIdleTimeoutMinutes`,
  `idleMinutes`, and `lastAutoPauseAt`.

## Set the idle timeout

- `--idle-timeout <minutes>` sets the idle timeout to a whole number of minutes
  greater than 0.
- `--idle-timeout off` turns auto-pause off.
- `--idle-timeout default` removes the stored value, and the console default
  applies.
- Another value makes `lifecycle` and `create` print
  `--idle-timeout must be a whole number of minutes, off, or default` and exit
  1 before they send a request.
- The console checks the range of the tier. If the console returns HTTP 422
  `LIFECYCLE_SETTING_OUT_OF_RANGE`, the command prints
  `--idle-timeout <value> is outside the allowed range for hand <hand>; run agro hands lifecycle <hand> --operator to see the range`
  and exits 1. For `create`, the line is
  `--idle-timeout <value> is outside the allowed range for this account; run agro hands lifecycle <hand> --operator to see the range`.

## Authority

- `lifecycle` needs operator authority. Add `--operator` before or after the
  verb. With brain authority, the console refuses the request, and the command
  prints `lifecycle needs operator authority: rerun with --operator` and exits
  1.
- `create --idle-timeout` sets the idle timeout of the new hand with brain
  authority or operator authority. With `default`, `create` sends no value. The
  `create --json` line does not change.

## Scope

- `lifecycle` and `--idle-timeout` apply only to console hands. The exe.dev and
  docker providers refuse them and exit 1.
