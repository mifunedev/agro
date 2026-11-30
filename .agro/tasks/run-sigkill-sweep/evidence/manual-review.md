# Manual review: dead-run sweep and `agro run --prune` (#1690)

Recorded by the advisor on `agro-sbx-dev-001` on 2026-11-30 with operator approval. Raw output: `live-transcript.txt`. Script: `live.sh`.

The `agro` entry point is the branch build `node .agro/cli/dist/agro.js` at `12170f19` (final code after review round 2). Each command passes `AGRO_HOME=<new temp dir>` inline, and `PATH` starts with `$HOME/.local/bin`.

## Gates

- `docker info --format '{{.ServerVersion}}'` printed `29.1.3`.
- `msb ls` printed `No sandboxes found.`
- Pre-existing containers `postgres` and `driverjs-walkthroughs-db` stayed untouched.

## A. Container path

1. Start `agro run -- sleep 300` with one service in the background. `docker ps --filter label=agro.run.pid=<pid>` lists `agro-run-27e155ea859e-cmd` and `agro-run-27e155ea859e-cache`.
2. Send `kill -KILL <pid>`. Both containers keep running (`Up 1 second`, `Up 2 seconds`), and the network `agro-run-27e155ea859e` stays.
3. Run `agro run --prune`. Output:

   ```text
   removed container d7ba30513317 (run 27e155ea859e)
   removed container d1286365bcab (run 27e155ea859e)
   removed network e9fe079950b5 (run 27e155ea859e)
   ```

   Exit status: 0. The label listings for that PID then count 0 containers and 0 networks.
4. Failure path: `agro run --prune -- true` printed `agro run: --prune takes no command and no other flag`. Exit status: 1.

## B. MicroVM path

1. Start `agro run --isolation microvm --image ghcr.io/mifunedev/mifunetu:0.41.1 -- sleep 300` in the background. The record `runs/e800a57abd7f.json` holds `"pid":3959649`, the PID of the CLI.
2. Send `kill -KILL 3959649`. `msb ls` still lists `agro-run-e800a57abd7f` as `running`.
3. Run `agro run --prune`. Output: `removed microVM agro-run-e800a57abd7f (run e800a57abd7f)`. Exit status: 0. `msb ls` then printed `No sandboxes found.`, and the `runs` directory was empty.

## Live-owner guard (observed by accident)

Two earlier attempts captured the PID of a wrapper process, not of the CLI. The kill missed the CLI, and `agro run --prune` kept the resources of the live run on both paths. After the advisor stopped the two CLI processes, `agro run --prune` removed the Docker resources (`live-cleanup-1.txt`, `live-cleanup-2.txt`). The microVM records of those attempts were gone with their temp directories, so the advisor removed the two VMs with `msb rm --force`.

## Cleanup

The script ran a final `agro run --prune` and deleted its temp directory. Afterwards, `docker ps -a` listed only `driverjs-walkthroughs-db` and `postgres`, `docker network ls` listed only `bridge`, `host`, and `none`, and `msb ls` printed `No sandboxes found.`
