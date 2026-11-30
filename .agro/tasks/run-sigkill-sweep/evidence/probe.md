# US-001 probe: msb 0.7.13 on agro-sbx-dev-001

Run by the advisor on 2026-11-30 over SSH, with `PATH="$HOME/.local/bin:$PATH"`. The probe created no microVM.

1. `msb --version` printed `msb 0.7.13`.
2. `msb rm --force agro-run-probe-missing` printed this line to stderr, with nothing on stdout, and exited 1:

   ```text
   error: sandbox not found: agro-run-probe-missing
   ```

   `msb rm agro-run-probe-missing` (without `--force`) printed the same line and exited 1.
3. `msb run --help` lists `--label <KEY[=VALUE]>`: "Attach a label to the sandbox for metrics attribution (`KEY=VALUE`, or bare `KEY` for a valueless marker). Repeatable." `msb ls --help` lists `--label <LABEL>`: "Show only sandboxes carrying this label (`KEY=VALUE`). Repeatable; AND-matched", and `--format json`. The plan keeps the run records of PR #1687 as the source of truth for the microVM sweep.
4. `msb ls` printed `No sandboxes found.` and exited 0.
