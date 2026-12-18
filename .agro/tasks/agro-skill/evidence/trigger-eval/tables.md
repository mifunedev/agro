### train: agro

| ID | should_trigger | Query | Triggers | Rate | Result |
|---|---|---|---|---|---|
| agro-01 | true | Run the full test suite on a hand so it does not slow down this machine. | 3/3 | 1.00 | pass |
| agro-02 | true | Where should I run this long Docker build: here on the host, on a hand, or on a disposable base? | 3/3 | 1.00 | pass |
| agro-03 | true | List my nodes and show which ones are running. | 3/3 | 1.00 | pass |
| agro-04 | true | Create a new hand for the payments-api project. | 3/3 | 1.00 | pass |
| agro-05 | true | Pause hand sbx-dev-001 until tomorrow. | 3/3 | 1.00 | pass |
| agro-06 | true | Fork hand sbx-dev-001 so I can try a risky migration in isolation. | 3/3 | 1.00 | pass |
| agro-07 | false | restart my sandbox | 3/3 | 1.00 | FAIL |
| agro-08 | false | install herdr | 0/3 | 0.00 | pass |
| agro-09 | false | set a secret | 0/3 | 0.00 | pass |
| agro-10 | false | Split this Herdr pane and start the dev server in the new pane. | 0/3 | 0.00 | pass |
| agro-11 | false | Audit the AGRO harness for stale skills. | 0/3 | 0.00 | pass |
| agro-12 | false | Validate a fresh AGRO install on a new exe.dev VM. | 0/3 | 0.00 | pass |

### validation: agro

| ID | should_trigger | Query | Triggers | Rate | Result |
|---|---|---|---|---|---|
| agro-13 | true | Destroy the hand I created yesterday for the benchmark experiment. | 3/3 | 1.00 | pass |
| agro-14 | true | Exec pnpm build on hand sbx-dev-002 and fetch the dist folder back. | 3/3 | 1.00 | pass |
| agro-15 | true | Resume my paused hand and check its status. | 3/3 | 1.00 | pass |
| agro-16 | true | Offload the nightly data import to an isolated machine instead of running it here. | 3/3 | 1.00 | pass |
| agro-17 | false | create a worktree | 0/3 | 0.00 | pass |
| agro-18 | false | release v0.47.0 | 0/3 | 0.00 | pass |
| agro-19 | false | Edit AGENTS.md in AGRO to tighten the glossary. | 0/3 | 0.00 | pass |
| agro-20 | false | Write the AGRO changelog entry for the next release. | 0/3 | 0.00 | pass |
