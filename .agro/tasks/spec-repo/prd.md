# PRD: Spec pages live in the operator's spec repository

## User Stories

### US-001: Resolve the spec repository

As the operator, I want `/spec` to choose `<owner>/pages`, or `<owner>/specs` when `<owner>/pages` is taken, so that every spec page lands in one known repository.

- `bash .agro/skills/spec/scripts/resolve-repo.sh` prints exactly one line on standard output: `use <owner>/<name>` or `create <owner>/<name>`.
- Without `--owner <login>`, the script reads `<owner>` from `gh api user --jq .login`.
- A repository is a spec repository when `gh api repos/<owner>/<name>` succeeds and `gh api repos/<owner>/<name>/contents/.agro/tasks` returns a JSON array.
- A repository is taken when `gh api repos/<owner>/<name>` succeeds, the contents request for `.agro/tasks` fails with HTTP 404, and `gh api repos/<owner>/<name>/commits?per_page=1` succeeds.
- A repository is empty when the contents request fails with HTTP 404 and the commits request fails with HTTP 409. The script treats an empty repository as a spec repository and prints `use`.
- A repository is missing when `gh api repos/<owner>/<name>` fails with HTTP 404.
- Decision table, tested case by case: pages spec gives `use <owner>/pages`; pages missing gives `create <owner>/pages`; pages taken and specs spec gives `use <owner>/specs`; pages taken and specs missing gives `create <owner>/specs`; both taken exits 3 with a message on standard error and no standard output.
- Each other `gh` failure exits 1 with a message on standard error.
- The test runs the script against a stub `gh` on `PATH`. The ryaneggz case (pages exists and holds `.agro/tasks/`) gives `use ryaneggz/pages`.
- The script has no explanatory comments.

### US-002: Generate the repository index

As the operator, I want one generated `index.html` at the root of the spec repository so that I can find each spec page by text and by date.

- `python3 .agro/skills/spec/scripts/build-index.py <repo-root>` writes `<repo-root>/index.html` and prints `indexed <N> pages`.
- The generator lists each `index.html` one or two directories below the root, for example `<slug>/index.html` and `docs/<slug>/index.html`. The generator skips the root `index.html` and each path with a segment that starts with `.`.
- The generator lists each `.agro/tasks/<slug>/` with `prd.md` or `prd.json`. A record joins the page at `<slug>/index.html`. A record without that page is an entry without a link.
- Each entry has: the link path, the slug, the title, the status, the story IDs, and the date.
- Title: the first `<title>` of the page, else the first `# ` heading of `prd.md` without a `PRD: ` prefix, else the slug.
- Status: `blocked` when `prd.json` has a non-empty `blocked`; `done` when each story has `passes: true`; `in progress <k>/<n>` otherwise; `page` without `prd.json`.
- Date: the ISO commit date of the last commit that touched the page or the record, from `git log -1 --format=%cI`; else the file modification time.
- The page has a text filter that matches, without case, across title, slug, status, story IDs, and path, and a sort control for date (newest first, oldest first) and title.
- The page is self-contained: the data is inline JSON, the script and styles are inline, and the page makes no network request.
- Each field that reaches the page is escaped. A title that holds `</script>` or markup does not break out of the data block.
- Two runs on the same input give the same bytes.
- The test builds a temporary git repository fixture and checks the count, the joins, the exclusions, the escaping, the absence of external URLs, and the repeat run.

### US-003: Serve the whole spec repository from one server

As the operator, I want one long-running server at the spec repository root so that the index and each page are reachable under one port.

- `serve.py --directory <repo-root>` redirects exactly `/` to `/index.html` with HTTP 302, with or without credentials.
- `serve.py` keeps each existing guard: Basic Auth on every other path, no directory listing, HTTP 404 for each path segment that starts with `.`, HTTP 404 for a symbolic link that leaves the directory or points at a dot path, `127.0.0.1` only, exit 1 on a busy port, exit 2 on a short passphrase.
- The spec skill tests pass with the new redirect target.

### US-004: Update the /spec procedure and references

As the operator, I want the `/spec` procedure to name the spec repository, its layout, the index, and the one server so that each agent writes pages to the same place.

- `SKILL.md` names the resolution step with `scripts/resolve-repo.sh`, the definitions of spec repository, taken, and missing, and the rule: on `create`, create the repository with `gh repo create <owner>/<name> --private` only with operator authority; without it, stop and report.
- `SKILL.md` names the layout of the spec repository: `<slug>/index.html` with sibling evidence images, `.agro/tasks/<slug>/prd.md`, `prd.json`, and `evidence/` as a copy of the task record, and the generated root `index.html`.
- The procedure runs `scripts/build-index.py` each time it writes or updates a spec page.
- `references/serve.md` describes one `serve.py` server at the spec repository root in the tmux session `spec-<name>`, the local view through that server, and the passphrase share path through the same server and a tunnel.
- `references/evidence.md` puts evidence images next to `<slug>/index.html`.
- `CHANGELOG.md` has one line under `## [Unreleased]`.
- `bash .agro/skills/ste/scripts/ste-check.sh` passes on each changed Markdown file of the skill.
- `bash .agro/scripts/link-providers.sh --check` passes.

### US-005: Make the passphrase optional for local viewing

As the operator, I want no passphrase for local viewing or viewing behind an authenticating proxy, and a required passphrase for a public tunnel, so that local viewing is simple and public sharing stays gated.

- Without `--share`, `serve.py` serves without Basic Auth and prints that it runs without a passphrase. Each other guard stays: no directory listing, HTTP 404 for dot segments and symbolic link escapes, `/` redirects to `/index.html`.
- With `--share`, `serve.py` requires the passphrase as today: `SPEC_PASSPHRASE` of at least 16 characters, or a generated passphrase printed one time.
- `SPEC_PASSPHRASE` set without `--share` exits 2 without echoing the value, so a passphrase never silently goes unused.
- `--host <address>` sets the bind address. The default is `127.0.0.1`.
- Tests cover the open mode, the share mode, the `SPEC_PASSPHRASE` without `--share` refusal, and the default bind address.

### US-006: Name the passphrase modes and the process placement in /spec

As the operator, I want `references/serve.md` and `SKILL.md` to name the two modes and where each process runs so that each agent starts the right server in the right place.

- `references/serve.md` names the open mode for local viewing and for an authenticating proxy, and the share mode with a required passphrase for each public tunnel.
- The open server runs in a Herdr `dev-*` tab for interactive viewing, or in the named tmux session `spec-<name>` when headless.
- The share server runs in the named tmux session `spec-<name>-share`. The tunnel runs in named tmux, as `run.sh` does.
- The rule "never write a passphrase to a tracked file or an env file" stays.
- `ste-check.sh` passes on each changed Markdown file, and `link-providers.sh --check` passes.

## Summary

Today `/spec` writes `.agro/tasks/<slug>/spec.html` in the task repository. The operator decided that spec pages default to `<owner>/pages`, with `<owner>/specs` as the fallback when `<owner>/pages` is taken. The operator added a generated repository index and one server for the whole spec repository.

## Key Integration Points

| File | Role |
|---|---|
| `.agro/skills/spec/scripts/resolve-repo.sh` | New. Resolves the spec repository. |
| `.agro/skills/spec/scripts/build-index.py` | New. Generates the root `index.html`. |
| `.agro/skills/spec/scripts/serve.py` | Redirect `/` to `/index.html`. |
| `.agro/skills/spec/SKILL.md` | Resolution step, layout, index step. |
| `.agro/skills/spec/references/serve.md` | One server at the repository root. |
| `.agro/skills/spec/references/evidence.md` | Evidence image location. |

## Interface Integration Points

| Surface | Change | Description |
|---|---|---|
| `/spec` | Modify | The page moves to the spec repository. |
| `resolve-repo.sh` | New | Prints `use` or `create` and the repository. |
| `build-index.py` | New | Writes the root `index.html`. |

## Storage

- Persistence layer: the spec repository on GitHub, cloned at `$PROJECTS_ROOT/<owner>/<name>`.
- Location: `<slug>/index.html`, `.agro/tasks/<slug>/`, root `index.html`.
- Pattern: the existing ryaneggz/pages layout.

## Architectural Decisions

- Source of truth: `prd.md` and `prd.json` in the task repository stay the record for `/delegate`. The copy in the spec repository is a snapshot for the page.
- Spec repository marker: a `.agro/tasks/` directory at the root of the default branch.
- Page file name: `<slug>/index.html`, as 23 of 23 pages in ryaneggz/pages use.
- One server: `serve.py` for local view and for share. `python3 -m http.server` lists directories and serves dot paths, so the procedure drops it.
- Process: the server is headless infrastructure, so the server runs in the named tmux session `spec-<name>`.

## Test Plan (TDD)

| Test file | Validates |
|---|---|
| `.agro/skills/spec/scripts/__tests__/resolve-repo.test.mjs` | The decision table and the error exits. |
| `.agro/skills/spec/scripts/__tests__/build-index.test.mjs` | Discovery, joins, escaping, no network, determinism. |
| `.agro/scripts/__tests__/spec-skill.test.ts` | Skill text and `serve.py` behavior. |

## Design Principles

- Change the smallest set of files.
- Use only the Python standard library and POSIX shell with `gh`.

## Out of Scope

- A push to ryaneggz/pages. The operator decides when to adopt the index there.
- A change to `.agro/skills/grade`. The grade skill names no spec location.
- Directory index serving for `/<slug>/`.

## Open Questions

None.

## Acceptance Criteria

- [ ] `npx vitest run .agro/scripts/__tests__/spec-skill.test.ts .agro/skills/spec` passes.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` passes on each changed Markdown file of the skill.
- [ ] `bash .agro/scripts/link-providers.sh --check` passes.
- [ ] `build-index.py` on a temporary clone of ryaneggz/pages prints a page count and writes an index that lists the pages.
- [ ] `resolve-repo.sh` prints `use ryaneggz/pages` for the operator account.
- [ ] Draft PR opened against `development`.

## Lessons

- Claim: an empty spec repository classified as `taken` would send a rerun after `create` to `<owner>/specs`. Evidence: `/code-review low 1739` finding on `resolve-repo.sh`; the new `empty` state and its tests pass (70 tests). Outcome: fixed in this PR.
- Claim: the index linked raw directory names as `href`, so a name such as `javascript:x` or `a#b` gave an unsafe or broken link. Evidence: advisor review of US-002; the encoded-href test passes. Outcome: fixed in this PR.
- Claim: "stop after use" in `serve.md` contradicted the long-running server that the operator asked for. Evidence: advisor review of US-004. Outcome: fixed in this PR.
- Claim: an unlinked record without `prd.json` shows the status `page` although it has no page. Evidence: the fixture entry `delta-plan` in `evidence/index-all.png`. Outcome: dropped, because the documented status rule gives `page`, and the entry has no link, so the reader can tell it apart.
- Claim: `gh repo clone` used SSH on this host and failed with "Host key verification failed". Evidence: the acceptance clone of ryaneggz/pages. Outcome: dropped as tooling friction; `git clone https://…` worked.
- Claim: an open server bound to `127.0.0.1` may not be reachable from the exe.dev HTTPS proxy, which can connect over the VM network address. Evidence: the VM has `eth0` 10.42.0.42, and the proxy route was not observed. Outcome: fixed in this PR with `--host <address>` (default `127.0.0.1`) and a warning in `serve.md`; live proxy routing stays unverified.
- Claim: the second `/code-review low 1739` pass found no bug in `serve.py`, `resolve-repo.sh`, or `build-index.py`. Evidence: review output "(none)". Outcome: dropped, no finding.
