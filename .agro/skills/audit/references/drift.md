# Audit drift

Read-only harness drift detector. Reports two drift classes and prints a
recommended remediation command for each finding — never executes any
remediation. This skill never mutates local branches, the working tree,
committed history, remote-tracking refs, the remote, or host state. It never
runs `git fetch`. It compares against the cached remote-tracking refs and
reports the age of those refs, because an old cache can hide drift. For a
current result, the operator runs the recommended fetch command. After the
fetch, the operator asks for the audit again.

## Instructions

Read the last fetch time of each ref. Then run both sections in order and collect the one-line summary for each.
At the end, emit the aggregate `DRIFT:` line only when at least one class
is non-clean.

---

### Last fetch time

Always read the time of each ref, also when the `upstream` remote does not exist.
Both sections use the result:

```bash
fetch_head=$(git rev-parse --git-path FETCH_HEAD)
for ref in origin/development upstream/development "origin/$(git branch --show-current)"; do
  sha=$(git rev-parse --verify --quiet "refs/remotes/$ref")
  url=$(git remote get-url "${ref%%/*}" 2>/dev/null \
    | sed -E -e 's#^([A-Za-z0-9+.-]+://)[^/@]*@#\1#' -e 's#^[^/:@]+@([^/:]+:)#\1#' -e 's#/+$##' -e 's#\.git$##')
  line=$(printf "%s\tbranch '%s' of %s" "$sha" "${ref#*/}" "$url")
  if cut -f1,3 "$fetch_head" 2>/dev/null | grep -Fxq -e "$line"; then
    echo "$ref last fetch $(date -r "$fetch_head" '+%Y-%m-%d %H:%M %z')"
  else
    echo "$ref last fetch unknown"
  fi
done
```

Each fetch rewrites `FETCH_HEAD`, also a fetch of a different remote and a fetch that
fails. The time of the file is the fetch time of a ref only when the file has a line for
that branch and that remote with the SHA of the cached ref. Otherwise, the last
fetch time of the ref is `unknown`. Never print the URL of a remote, because the URL can
contain a credential.

- Class A has a last fetch time only when `origin/development` and
  `upstream/development` have one. Otherwise, the time of class A is `unknown`.
- Class B uses the time of `origin/<branch>`. When Step B-3 gives `not applicable`, class B
  has no time of its own and reports the time of `origin/development`.

A class with an `unknown` time and without a finding prints `unknown` and not `OK`,
because an old cache can hide drift.

`<fetch command>` in both sections is `git fetch --multiple upstream origin`. This
command keeps the lines of both remotes. Do not recommend two separate fetches, because
the second fetch removes the line of the first. If the `upstream` remote does not
exist, `<fetch command>` is `git fetch origin`.

---

### (A) Framework drift (origin↔upstream)

**Goal**: detect how far `origin/development` lags behind `upstream/development`.

**Step A-1 — preflight upstream remote:**

```bash
git remote get-url upstream >/dev/null 2>&1
```

If this command exits non-zero, print:

```
DRIFT-CHECK: upstream remote not configured — framework drift cannot be checked
```

and skip the rest of Section (A).

**Step A-2 — age of the cached refs:**

```bash
for ref in origin/development upstream/development; do
  git log -1 --format="$ref %h, commit date %ci (%cr)" "$ref" --
done
```

Print:

```
REF-AGE (A): origin/development <hash>, commit date <date>; last fetch <time | unknown>
REF-AGE (A): upstream/development <hash>, commit date <date>; last fetch <time | unknown>
  Recommended: <fetch command>
```

If `git log` fails for one of the two refs, print:

```
DRIFT-CHECK: <ref> is not in the local cache — framework drift unknown
  Recommended: <fetch command>
```

and skip the rest of Section (A).

**Step A-3 — count divergence:**

```bash
git rev-list --left-right --count origin/development...upstream/development
```

Output is `<left>\t<right>` where `left` = commits origin is ahead,
`right` = commits origin is behind upstream. Report:

```
DRIFT-CHECK (A): origin/development is N behind upstream/development (M ahead)
```

If `right` is `0`, print one line for class A. Use the second line when the last
fetch time of class A is unknown:

```
(A) Framework drift: OK as of last fetch <time>
(A) Framework drift: unknown, last fetch unknown
```

**Step A-4 — derive changed paths and print remediation (only when N > 0):**

```bash
git diff --name-only origin/development...upstream/development
```

Capture the list of changed paths. Print the recommended remediation with
the real paths substituted — NEVER a bare pathless checkout, NEVER a
placeholder:

```
  Recommended: git checkout upstream/development -- <path1> <path2> ...
```

If the path list is empty despite a non-zero behind count (e.g., pure
rename history), print `  (no changed paths detected — inspect manually)`.

---

### (B) Branch-behind / append-file drift

**Goal**: detect whether HEAD is behind its remote tracking branch, the
working tree is dirty, or the current branch is unexpected. This section
is motivated by the stale-view trap: concurrent sessions push to the same
branch; if HEAD drifts behind `origin/<branch>`, the in-context view of
tracked files lags behind reality.

**Step B-1 — identify current branch:**

```bash
BRANCH=$(git branch --show-current)
echo "Current branch: $BRANCH"
```

**Step B-2 — unexpected-branch check:**

The expected branch is `development`. Any other branch is flagged as
unexpected UNLESS it matches the regex `^(feat|fix|task|audit|skill|agent)/`
(a legitimate work branch). A work-branch warning is informational only,
not an error.

```bash
# Pseudocode — implement as inline shell logic:
if [ "$BRANCH" != "development" ]; then
  if echo "$BRANCH" | grep -qE '^(feat|fix|task|audit|skill|agent)/'; then
    echo "DRIFT-CHECK (B): on work branch '$BRANCH' (expected: development) — informational"
  else
    echo "DRIFT-CHECK (B): UNEXPECTED branch '$BRANCH' (expected: development or a feat/fix/task/audit/skill/agent/ work branch)"
  fi
fi
```

**Step B-3 — age of the cached ref:**

```bash
git log -1 --format="origin/$BRANCH %h, commit date %ci (%cr)" "origin/$BRANCH" --
```

Print:

```
REF-AGE (B): origin/<branch> <hash>, commit date <date>; last fetch <time | unknown>
  Recommended: <fetch command>
```

If `$BRANCH` is empty (a detached HEAD), or if `git log` fails and
`origin/development` has a last fetch time, behind/ahead is `not applicable`.
Print the lines for that case, skip Step B-4, and continue with Step B-5:

```
(B) Branch-behind drift: not applicable, HEAD is detached; origin/development last fetch <time | unknown>
(B) Branch-behind drift: not applicable, origin/<branch> is unpushed or not fetched; origin/development last fetch <time>
  Recommended: <fetch command>
```

If `git log` fails and `origin/development` has no last fetch time, print the next
lines, skip Step B-4, and continue with Step B-5:

```
DRIFT-CHECK (B): origin/<branch> is not in the local cache — behind/ahead unknown
  Recommended: <fetch command>
```

**Step B-4 — behind/ahead count:**

```bash
git rev-list --left-right --count HEAD...origin/$BRANCH
```

Output is `<ahead>\t<behind>`. Report:

```
DRIFT-CHECK (B): HEAD is N behind / M ahead of origin/<branch>
```

If both counts are `0` and the working tree is clean and the branch is
expected, print one line for class B. Use the second line when the last fetch
time of `origin/<branch>` is unknown:

```
(B) Branch-behind drift: OK as of last fetch <time>
(B) Branch-behind drift: unknown, last fetch unknown
```

**Step B-5 — dirty working tree:**

```bash
git status --porcelain
```

If output is non-empty, print:

```
DRIFT-CHECK (B): working tree is dirty — N uncommitted change(s)
  Recommended: git status to review, then git add / git commit or git restore as appropriate
```

When behind count > 0, print:

```
  Recommended: git pull --ff-only origin <branch>
```

---

## Output Contract

- Each class that has its refs in the cache prints one `REF-AGE (<letter>): ...` line for each ref, then the recommended fetch command. The `REF-AGE` lines are not findings.
- After these lines, each class prints exactly one summary line when clean: `(A) Framework drift: OK as of last fetch <time>`, `(B) Branch-behind drift: OK as of last fetch <time>`.
- When the last fetch time of a class is unknown, the class prints `(<letter>) <class>: unknown, last fetch unknown` as its summary line if the class has no finding. The summary line is then not a finding and does not cause the aggregate line.
- When behind/ahead is `not applicable`, class B prints the `not applicable` line of Step B-3 and no `REF-AGE` line. For an unpushed or not fetched branch, the recommended fetch command follows. The `not applicable` line is not a finding and does not cause the aggregate line. Class B still prints the findings of Steps B-2 and B-5.
- When a class has findings, it prints one or more `DRIFT-CHECK (<letter>): ...` detail lines followed by a `Recommended:` block.
- When at least one class is non-clean, print a final aggregate line:

```
DRIFT: <comma-separated summary of non-clean classes>
```

Example (all clean):

```
REF-AGE (A): origin/development 5d6e7f8, commit date 2026-12-28 08:40:00 +0000; last fetch 2026-12-28 09:15 +0000
REF-AGE (A): upstream/development 1a2b3c4, commit date 2026-12-27 18:02:11 +0000; last fetch 2026-12-28 09:15 +0000
  Recommended: git fetch --multiple upstream origin
(A) Framework drift: OK as of last fetch 2026-12-28 09:15 +0000
REF-AGE (B): origin/development 5d6e7f8, commit date 2026-12-28 08:40:00 +0000; last fetch 2026-12-28 09:15 +0000
  Recommended: git fetch --multiple upstream origin
(B) Branch-behind drift: OK as of last fetch 2026-12-28 09:15 +0000
```

Example (A non-clean, `REF-AGE` lines omitted):

```
DRIFT-CHECK (A): origin/development is 3 behind upstream/development (0 ahead)
  Recommended: git checkout upstream/development -- .agro/skills/git/SKILL.md
(B) Branch-behind drift: OK as of last fetch 2026-12-28 09:15 +0000
DRIFT: framework drift (3 behind upstream)
```
