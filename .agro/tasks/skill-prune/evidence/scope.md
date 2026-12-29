# Search for an earlier scope in ryaneggz/pages

**Result: no skill-prune scope exists on `main` of `ryaneggz/pages`.** Read at `476747b4`, 2026-12-28.

## Method

- `gh search code --repo ryaneggz/pages` returned no result for `skill`, `prune`, `langfuse`, `/audit`, and other terms. It also returned no result for words that the files contain, so an empty result proves nothing.
- `gh api` downloaded 163 text files of at most 700 KB (`.md`, `.html`, `.json`, `.txt`) without grade reports and replays, plus `agro-plan/index.html`. A local `grep` searched them.
- The names of all branches and pull requests have no match for `skill`, `prune`, `legacy`, or `audit` that concerns this task. `page/agro-retire-agro-run*` matches `retire` only.
- Not read: the content of branches other than `main`, images, and videos.

## Adjacent scope that bears on this task

| Folder | What it says | Use here |
|---|---|---|
| `agro-plan` | Epic E10, story S3: one `/agro` skill replaces `/hands`, so that "each agro rule has one source". It keeps `/validate-agro` as a separate skill that points to `/agro`. One routing replay cost 11.02 USD | Input to the fold decision |
| `agro-retire-agro-run` | Decision D3: shrink the `sandbox` skill, and keep its validation machinery in the same skill. #1730 split that skill into `/hands` and `/validate-agro` on 2026-12-05 | Input to the fold decision |
| `agro-pdd-kit` | Stage 2 and Stage 3 plan a port of the `state-machines` checker from everystate to TLC. The operator did not approve these stages. "Retire nothing" today | Input to the grade of `state-machines` |
| `mifune-principles-page` | Publishes the seven Mifune principles on the website. It says nothing about skills | None |
| `mifune-ovh-storage` | The build workflow is plan, `/delegate`, `/code-review`, retro, and a ready PR. It does not name `/audit` | Supports the default workflow |
