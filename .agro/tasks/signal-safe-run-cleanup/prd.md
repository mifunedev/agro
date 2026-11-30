# PRD: signal-safe cleanup for `agro run` (#1686)

Approved by the operator (Ryan) on 2026-11-30; see the approval record in the state-machines run. The spec below is FIX_SPEC.md verbatim (sha256 a95b062995c1ae9366c8a62a126a20594d32e6e9ffcf303b0d54dcf9d3e805fe). Run-directory paths in it refer to the advisor's brain host; the proposed e2e diff is copied to `evidence/proposed-run-interrupt-leak.test.diff`.

## User stories

- US-001: As an operator or agent running `agro run`, I want the run's containers, networks, and microVM removed on SIGINT, SIGTERM, or SIGHUP so that interrupted runs leave nothing behind.


Source run: `harness-20261130T005341Z` (this directory). Finding F1, PLAUSIBLE-BUG, L2.
Base: `mifunedev/agro` `development` @ `d5f060176b6f6e43f39a4d903393aff842b317e7`. `origin/development` matched this commit when I wrote the spec. No `.agro/cli/src` drift.
Target branch for the fix: `development`.

## 1. Problem (from findings.md F1)

`agro run` creates per-run resources and removes them only in an in-process `finally`:

- the network path: `finally { removeNetwork(...) }` at `commands/run.ts:354-356`;
- the microVM path: `finally { target.destroy() }` at `commands/run.ts:275-281`.

Every child process runs through `spawnSync` (`lib/execution/runner.ts:26-43`). The run path installs no signal listener. SIGINT, SIGTERM, or SIGHUP therefore ends the process with exit 128+n, and the `finally` does not run. I tested this on Node v24.22.1: `traces/node-signal-probe.cjs` exits 130, 143, and 129, and its `finally` never runs.

The orphaned resources are:

- the networks `agro-run-<id>` and `agro-run-<id>-out`;
- the service containers `agro-run-<id>-<svc>`;
- the proxy container `agro-run-<id>-proxy`;
- the microVM `agro-run-<id>`;
- the temp directory `agro-run-egress-*`.

Nothing sweeps them. The model `spec/RunCleanup.tla` shows the bug: `RunCleanup.cfg` exits 12 and `RunCleanupLive.cfg` exits 13 with `loopTo:-1`.

Promise to restore: every network, service or proxy container, and microVM that one `agro run` creates is removed when that run ends, by any catchable path. An uncatchable path is handled by a sweep (§ 5).

## 2. Files, functions, and line ranges (at d5f06017)

| File | Lines | Change |
|---|---|---|
| `.agro/cli/src/lib/execution/runner.ts` | 15-43 | Add `AsyncLifecycleRunner` (same call shape, returns `Promise<RunResult>`). Add `spawnAsyncRunner` on `child_process.spawn`, with stdio `inherit` or `capture` and `timeoutMs` (kill with SIGKILL at the timeout). The result exposes the `ChildProcess` through an `onSpawn(child)` callback, so the caller can forward signals. Add `fromSyncRunner(run: LifecycleRunner): AsyncLifecycleRunner` so the existing sync fakes in tests keep working. Keep `spawnRunner` and `LifecycleRunner` unchanged for every other command. |
| `.agro/cli/src/commands/run.ts` | 33-52 `RunOptions` | Add `runAsync?: AsyncLifecycleRunner` (default `spawnAsyncRunner`, or `fromSyncRunner(opts.run)` when only `run` is given). Add `signals?: SignalSource` (default `process`), a minimal `{ on(sig, fn), off(sig, fn) }`. Add `graceMs?: number` (default 10_000) and `teardownCallTimeoutMs?: number` (default 30_000). Add `pid?: number` and `hostname?: string` for labels. |
| `.agro/cli/src/commands/run.ts` | 54-67 `RunNetwork`, `EgressProxy` | Keep these as the record of intent. Each `networkCreated`, `started`, and `containers.push` assignment moves before its create call (record intent, then create). Teardown also removes by label, so record order is no longer load-bearing (§ 4). |
| `.agro/cli/src/commands/run.ts` | 77-90 `captured`, `createNetwork` | Make them async on `runAsync`. `createNetwork` adds `--label agro.run.id=<id> --label agro.run.pid=<pid> --label agro.run.host=<hostname>`. |
| `.agro/cli/src/commands/run.ts` | 92-101 `waitReady` | Make it async. Check the abort flag before each attempt. Each probe gets `timeoutMs` (default 10_000), so a captured probe can no longer hang. |
| `.agro/cli/src/commands/run.ts` | 115-138 `startProxy` | Make it async. Add the same `--label` set to `docker run -d`. Check the abort flag between steps. |
| `.agro/cli/src/commands/run.ts` | 140-160 `startServices` | Make it async. Push the container name before `docker run -d`. Add labels. Check the abort flag before each service. |
| `.agro/cli/src/commands/run.ts` | 162-181 `startNetwork` | Make it async. Check the abort flag between phases. |
| `.agro/cli/src/commands/run.ts` | 196-208 `removeNetwork` | Replace it with `teardown(ctx)` (§ 4). Make it async, idempotent, and single-flight. Order: command container, proxy and service containers, then networks, then the temp directory. Each call is bounded by `teardownCallTimeoutMs`. "No such container" and "No such network" count as success. |
| `.agro/cli/src/commands/run.ts` | 210-212 `newRunId` | Use it for every container run, including the plain ephemeral path (331-334), so the command container always has a name and labels. |
| `.agro/cli/src/commands/run.ts` | 242-282 `runMicrovm` | Run under the same signal scope (§ 3). Forward the signal to the `msb run` child. On escalation, call `target.destroy()` (`msb rm --force`) without waiting for the child. Teardown calls `destroy()` exactly once. Keep the usage log write on the normal path only. |
| `.agro/cli/src/commands/run.ts` | 310-357 `runRun` | Wrap the body in `withRunSignals(ctx, body)` (§ 3). Return `128 + signo` of the first signal after teardown. Keep the current return codes on the normal and error paths. `--sandbox` and `runInMicrovm` (284-308) create nothing; they forward signals and do no teardown. |
| `.agro/cli/src/lib/execution/ephemeral-target.ts` | 27-36 options, 75-96 `exec`, 102-124 `runArgv` | Add `name?: string` and `labels?: Record<string,string>` options. Emit `--name <name>` and one `--label k=v` for each label. Take an `AsyncLifecycleRunner` for `exec` with an `onSpawn` hook. Keep `--rm`. `rmSync(identityDir)` stays in `finally`, and it also runs on the signal path because the promise settles. |
| `.agro/cli/src/lib/execution/microvm-target.ts` | 41-48 options, 90-111 `exec`/`destroy`, 117-133 `runArgv` | Use the async runner with `onSpawn` for `exec`. Make `destroy()` idempotent through a private `destroyed` promise, so a second call returns the same promise. Treat "not found" from `msb rm --force` as success. |
| `.agro/cli/src/cli.ts` | 1457-1469 | No change to the dispatch. `main` must not install its own signal handlers for `run`. Confirm that the top-level `process.exit(code)` at 1558 runs after `runRun` resolves. |
| `.agro/cli/src/__tests__/run.test.ts` | the whole file (fakes at 47-60; services tests at 317-500) | Adapt to the async runner through `fromSyncRunner`. Add the signal tests (§ 6.1). |
| `.agro/cli/src/__tests__/run-interrupt.e2e.test.ts` | new | The L3 test (§ 6.2). |
| `docs/lifecycle-commands.md` | 192-196, 248-265, 294-295, 299-330 | State that `agro run` removes its resources on SIGINT, SIGTERM, and SIGHUP. State the labels. Replace "agent stops the run … inspects owned resources" with the signal contract and the residual SIGKILL case (§ 5). |
| `CHANGELOG.md` | `[Unreleased]` → `### Fixed` | One sentence. |

Before you edit, re-read these exact line ranges. They are the ranges at d5f06017.

## 3. Signal handling contract (`withRunSignals`)

1. At the start of `runRun`, before the first resource is created, register listeners on `opts.signals` for `SIGINT`, `SIGTERM`, and `SIGHUP`. Remove them in a `finally` after teardown completes. A registered listener removes Node's default exit, so the process stays alive for teardown.
2. Shared state is `ctx = { aborted: false, firstSignal: undefined, escalated: false, child: undefined, teardown: undefined }`.
3. The first signal does these things:
   - It sets `aborted = true` and records `firstSignal`.
   - It forwards the signal to `ctx.child`, if a child exists. Exception: SIGINT is not forwarded when `process.stdin.isTTY` is true, because the terminal already delivered it to the foreground process group. Forwarding it again would double-deliver to the `docker` CLI.
   - It starts a grace timer of `graceMs`.
4. The setup steps check `ctx.aborted` between calls and throw `RunAborted`. Control then reaches the single teardown.
5. The second signal, or the end of the grace timer, escalates. Escalation sets `escalated = true`:
   - on the container path, it runs `docker rm -f agro-run-<id>-cmd`, which stops a command whose PID 1 ignores SIGTERM;
   - on the microVM path, it calls `target.destroy()`, then `child.kill("SIGKILL")`.
   Escalation never skips teardown.
6. A third or later signal is ignored. Each teardown call is bounded by `teardownCallTimeoutMs`. Teardown therefore always completes in at most (number of resources × `teardownCallTimeoutMs`) after the signal.
7. Exit code: when `firstSignal` is set, `runRun` returns `128 + os.constants.signals[firstSignal]`: 130, 143, or 129. A cleanup failure on the signal path does not change that code. Otherwise, the existing codes stay: the command's exit code, or 1 on a setup error.
8. Process groups: children keep the default `detached: false`, so terminal job control still reaches them. agro does not call `process.kill(-pgid)`.

## 4. Teardown: idempotent, single-flight, ordered

`teardown(ctx)` memoizes its promise in `ctx.teardown`. Every caller awaits the same promise: the normal `finally`, the setup-abort throw, and the signal path. The steps run in order:

1. Command container: when it may still run (the child exists and has not closed, or escalation happened), run `docker rm -f agro-run-<id>-cmd`. Not found counts as success.
2. Proxy and service containers: run `docker rm -f` for each name in `net.containers` and `egress.container`. Then remove by label as a safety net: `docker ps -aq --filter label=agro.run.id=<id>`, then `docker rm -f` on the result. This step covers a signal that arrives after the daemon created a container and before the in-memory record. It also covers a failed `docker run -d` start that left a created container behind. The model's `CreateDone`/`Record` gap is closed.
3. Networks: `docker network rm` for `egress.network` and `net.network`, then `docker network ls -q --filter label=agro.run.id=<id>` and `rm` on the result. Containers must be gone first, or `network rm` fails with "has active endpoints".
4. Temp directory: `rmSync(egress.configDir)`.
5. MicroVM: `target.destroy()`. The memoized `destroy` makes this safe when escalation already called it.

Each failure is reported once to stderr (`agro run: could not remove …`), and teardown continues. Teardown never throws.

## 5. Uncatchable termination (SIGKILL, OOM, host crash)

Handlers cannot cover SIGKILL, the OOM killer, or a power loss. Labels make the leftovers findable:

- Labels on every container and network: `agro.run.id`, `agro.run.pid`, `agro.run.host`, and `agro.run.started` (ISO time).
- MicroVM: msb 0.7.13 label support is unverified. Write a run record `~/.agro/runs/<id>.json` with `{ id, pid, host, kind: "microvm", name, started }` before `msb run`, and delete it after `destroy()` succeeds.

Sweep (the second PR):

- At the start of each `agro run`, select the labeled resources where `agro.run.host` equals this hostname and `agro.run.pid` is not alive (`process.kill(pid, 0)` throws ESRCH), and remove them in the § 4 order.
- Do the same for the microVM run records: `msb rm --force <name>`, then delete the record.
- Add `agro run --prune` to run only the sweep.
- Never touch resources of a live pid or another host.

Split:

| PR | Contents | Covers |
|---|---|---|
| PR1 (this delegation) | §§ 2-4, labels, the microVM run record write and delete, tests §§ 6.1-6.2, the model update § 6.3, docs, and the changelog | SIGINT, SIGTERM, SIGHUP, the second signal, a signal mid-setup, setup errors, and the normal exit |
| PR2 (later; not in this delegation) | The startup sweep and `--prune` for labeled Docker resources and the microVM run records | SIGKILL, OOM, and a host crash, at the next `agro run` |

In PR1, the docs must name the residual SIGKILL case and give the manual remedy: `docker rm -f $(docker ps -aq --filter label=agro.run.id)` and `docker network rm $(docker network ls -q --filter label=agro.run.id)`, scoped by `agro.run.host`.

## 6. Verification

### 6.1 Unit tests (`run.test.ts`, fake runner plus a fake `SignalSource`)

Each item must hold:

1. SIGTERM during the command (services path): the signal is forwarded to the child, teardown removes the command container, the service, and the network in that order, the code is 143, and the listeners are removed afterward.
2. SIGINT with a TTY stdin is not forwarded. With a non-TTY stdin, it is forwarded. The code is 130.
3. SIGHUP gives code 129.
4. A second signal during the grace wait runs `docker rm -f agro-run-<id>-cmd` immediately. Teardown still runs exactly once: each `rm` appears once in the recorded calls.
5. The grace timer expires without a second signal: escalation as in item 4.
6. A signal during `startServices`, after `docker run -d` returned and before the next service: no further create runs, and teardown removes the started service and the network.
7. A signal when the daemon created the container and the in-memory record is missing (simulate it: the fake returns a non-zero code for `docker run -d` while the container appears in the `docker ps --filter label` output): teardown removes it by label.
8. Idempotence: a teardown called twice performs each removal once. `MicrovmExecutionTarget.destroy()` called twice runs `msb rm` once.
9. MicroVM path: SIGTERM forwards the signal to the `msb run` child, escalation calls `destroy` once, and the code is 143. The run record is written before `msb run` and deleted after `destroy`.
10. Labels: every `docker run -d` and `network create` carries the four `--label` flags. The command container carries `--name agro-run-<id>-cmd` and the labels.
11. Regression: every existing `run.test.ts` test passes unchanged, apart from the adapter.

### 6.2 L3 end-to-end (`run-interrupt.e2e.test.ts`)

Adapt `proposed/run-interrupt-leak.test.diff`:

- Gate it with `describe.skipIf(!dockerAvailable || process.env.AGRO_E2E_DOCKER !== "1")`. CI does not run Docker end-to-end tests today, so it skips there.
- Drop the hypothetical `AGRO_RUN_ID`. Filter on `label=agro.run.pid=${child.pid}`, which the spawned `agro` process writes itself.
- The service is `redis:7-alpine` with no `ready` probe. The run image is `alpine:3.20`. The command is `sleep 60`.
- For each of SIGINT, SIGTERM, and SIGHUP: wait until the labeled service container exists, send the signal to the child, await its exit, then assert:
  - the exit code is 128+n;
  - `docker ps -a` lists no container with that label;
  - `docker network ls` lists no network with that label.
- Add one case for a second signal sent 200 ms after the first: the same assertions.
- Add a microVM case only behind `describe.skipIf(!msbAvailable)`.
- Evidence for the PR: run the test with `AGRO_E2E_DOCKER=1`, first on the base commit and then on the fix:
  - on d5f06017 it must FAIL;
  - on the fix it must PASS.
  Paste both outputs. A test that never failed proves nothing.
- `afterAll` removes every resource that carries the test's labels, and nothing else.

### 6.3 Model update (`spec/RunCleanup.tla`, in this run directory)

Add to the model:

- New constants `Handlers`, `LabelTeardown`, `HardKill`, and `SweepOn`.
- `Kill` splits into two actions:
  - `Signal`: catchable, enabled when `Handlers`. It moves `agro` to `"stopping"` while the command runs, or to `"cleaning"` during setup.
  - `HardKill`: uncatchable, enabled when `HardKill`. It moves `agro` to `"killed"`.
- `Escalate`: `"stopping"` → `"cleaning"` (the grace timeout or a second signal), with WF.
- `CmdExit` is also enabled from `"stopping"`.
- `Remove(i)` requires `created[i] /\ (recorded[i] \/ LabelTeardown)`. Label removal also removes created resources that were never recorded.
- `Sweep(i)`: enabled when `SweepOn /\ agro = "killed" /\ created[i]`, with WF. It stands for the next `agro run` or `--prune`.
- `TypeOK` adds `"stopping"`.

The cfgs and the exit each must give:

| cfg | Constants | Expected exit |
|---|---|---|
| `RunCleanup.cfg` (the old code, kept as the bug witness) | `Handlers=FALSE, HardKill=TRUE, LabelTeardown=FALSE, SweepOn=FALSE` | 12 |
| `RunCleanupFixed.cfg` | `N=2, Handlers=TRUE, LabelTeardown=TRUE, HardKill=FALSE, SweepOn=FALSE`; `INVARIANTS TypeOK NoOrphanAfterRun`, `PROPERTY EventuallyReleased` | 0, distinct > 0 |
| `RunCleanupFixedN3.cfg` (bound+1) | as above, `N=3` | 0; report the counts |
| `RunCleanupFixedBroken.cfg` (mutation) | `Handlers=TRUE, LabelTeardown=FALSE` (a signal between `CreateDone` and `Record`) | 12 |
| `RunCleanupFixedNoEscalate.cfg` (mutation) | Fixed, with `Escalate` removed from the fairness conjunct and a command that never exits on its own (no WF on `CmdExit`) | 13 |
| `RunCleanupReach.cfg` (witness) | Fixed constants, `INVARIANT NeverRanWithAll` | 12 |
| `RunCleanupLive.cfg` (PR1 residual) | `Handlers=TRUE, LabelTeardown=TRUE, HardKill=TRUE, SweepOn=FALSE`, `PROPERTY EventuallyReleased` only | 13, `loopTo:-1` (the documented SIGKILL residual) |
| `RunCleanupLiveSweep.cfg` (PR2 gate) | as above with `SweepOn=TRUE` | 0 |

PR1 passes when every row except `RunCleanupLiveSweep.cfg` gives its expected exit. That row is the acceptance gate for PR2. The advisor runs these checks with `scripts/check.sh` in this run directory. The model stays out of the repo, and the worker does not edit it.

### 6.4 Repository checks

`pnpm install --frozen-lockfile`, `pnpm run typecheck`, `pnpm run build`, and `pnpm test` all pass. Any failure must match the baseline failures recorded before the first edit.

## 7. Risks and edge cases

- **TTY SIGINT double delivery:** handled by the `isTTY` rule. Without a TTY (an agent's pane, CI), forwarding is required.
- **PID 1 in the container ignores SIGTERM** (`sleep` as PID 1): escalation `docker rm -f` covers it after `graceMs`.
- **Long image pull inside `docker run -d` during setup:** with the async runner, the signal handler runs at once and forwards the signal to the child. The `docker` CLI aborts the pull. The labels catch a container that the daemon created anyway.
- **`docker network rm` races container removal:** teardown orders containers first, then networks. On "active endpoints", retry once after 1 s.
- **Async conversion changes `run.test.ts` call timing:** keep `fromSyncRunner` so call order assertions stay valid.
- **`stdio: "inherit"` with async spawn:** the parent must not read stdin. Use `spawn(cmd, args, { stdio: "inherit" })` and await `close`, not `exit`, so the stdio streams drain first.
- **The Windows host:** `os.constants.signals.SIGHUP` exists, and Windows does not send SIGHUP or SIGTERM in the same way. `agro run` is POSIX-only (`ephemeral-target.ts:158-160`). No change.
- **The exit code when the command itself died by a signal** (the child `status` is null and `signal` is set): return `128 + signo` of the child's signal. Today `r.status ?? 1` returns 1, a small behaviour change that the changelog must note.
- **Label collisions across hosts that share one Docker daemon:** the `agro.run.host` label scopes the PR2 sweep. PR1 removes only its own `agro.run.id`.
- **The microVM run record directory `~/.agro/runs/`** already exists for `microvm.jsonl` (`run.ts:222-229`). Honor `AGRO_HOME` the same way.

## 8. Estimated PR scope (PR1)

- `runner.ts`: +60 lines.
- `run.ts`: about +150 / −60 lines.
- `ephemeral-target.ts`: +20 lines.
- `microvm-target.ts`: +25 lines.
- `run.test.ts`: about +250 lines.
- The new end-to-end test: about 90 lines.
- `docs/lifecycle-commands.md`: about ±30 lines.
- `CHANGELOG.md`: +1 line.

The total is about 600 changed lines in one story, owned by one worker, because the files are coupled. The issue prefix is `bug`. The branch is `bug/<N>-signal-safe-run-cleanup`, and the PR is `FROM bug/<N>-signal-safe-run-cleanup TO development`, as a draft.

## 9. Acceptance criteria (binary)

1. The unit tests in § 6.1 (items 1-11) exist and pass.
2. The § 6.2 end-to-end test fails on d5f06017 and passes on the fix with `AGRO_E2E_DOCKER=1`, with both outputs attached.
3. § 6.3: every PR1 row gives its expected exit. The advisor runs this in the run directory.
4. § 6.4: the checks match the baseline.
5. The docs and the changelog are updated as § 2 lists. The docs name the residual SIGKILL case and its manual remedy.
6. No change outside the files that § 2 lists, apart from the task folder `.agro/tasks/<slug>/` on the task branch.

## Lessons

- **Claim:** a docs edit to `docs/lifecycle-commands.md` or a sandbox reference invalidates `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json`. **Evidence:** rounds 3 and 4 each needed a 17-case fresh decision-only replay. **Outcome:** fixed in this PR (replay refreshed twice, `replay17-*`).
- **Claim:** escalation waited for removal before it SIGKILLed the child (review R1-1). **Evidence:** a test holds the removal pending and sees SIGKILL first. **Outcome:** fixed in this PR.
- **Claim:** a failed microVM run-record write aborted the run (R1-2). **Evidence:** test with an injected write failure. **Outcome:** fixed in this PR.
- **Claim:** the docs said `--sandbox` forwards signals into the sandbox (R1-3). **Evidence:** `docker exec` and `msb exec` clients do not pass signals on. **Outcome:** fixed in this PR (docs).
- **Claim:** the label sweep printed cleanup errors when Docker was missing, and cost two calls on every plain run (R1-4, R2-5). **Evidence:** tests for the missing-Docker case and the plain run. **Outcome:** fixed in this PR.
- **Claim:** a service named `proxy` collided with the egress proxy container (R1-6, pre-existing). **Evidence:** allowlist test. **Outcome:** fixed in this PR (`svc.proxy`).
- **Claim:** microVM escalation could remove the VM while `msb run` was still creating it (R2-1). **Evidence:** test on the order of calls. **Outcome:** fixed in this PR.
- **Claim:** e2e flake on a half-written record, and fragile `afterAll` (R2-6, R2-7). **Evidence:** harness regression tests. **Outcome:** fixed in this PR.
- **Claim:** the `onSpawn` target option was dead (R2-8). **Outcome:** fixed in this PR.
- **Claim:** with a TTY on stdin, SIGINT is not forwarded, so a `kill -INT` waits for the 10 s escalation (R1-5, R2-2, R3-1). **Outcome:** dropped. It is the accepted trade-off of spec § 3.3; the alternatives break job control.
- **Claim:** a Ctrl-C during cleanup after the command has exited returns 130 (R3-2). **Outcome:** dropped. Specified contract (§ 3.7).
- **Claim:** the msb "not found" match is broad (R3-3). **Outcome:** dropped. It needs msb 0.7.13's exact message, and no msb host was available; verify in the sweep follow-up on a KVM host.
- **Claim:** a rejected `destroy()` stays memoized (R3-4). **Outcome:** dropped. No caller retries in this PR.
- **Claim:** lifecycle step 5 reads as guaranteed cleanup (R3-5). **Outcome:** dropped. `### Interrupting a run` states the best-effort and SIGKILL limits; changing the wording costs another replay refresh.
- **Claim:** SIGKILL, OOM, or host-crash leaks remain. **Evidence:** TLA+ `RunCleanupLive.cfg` exits 13 (residual); `RunCleanupLiveSweep.cfg` passes. **Outcome:** dropped from this PR by approved scope (PR2: startup sweep and `--prune`).
