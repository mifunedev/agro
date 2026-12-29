# Move of explainer-video to ryaneggz/pages

The operator decided this move on 2026-12-28, for now. The skill stays one self-contained folder. No edit starts before the rest of the operator decision.

1. **PR in `ryaneggz/pages`**, from a clone under `projects/` per `/worktrees`. The PR adds the skill folder and one new reference file. The operator merges it.
2. **The harness PR** removes the skill after that merge.

## Layout of ryaneggz/pages

- `main` has `.agro/tasks/` only. It has no `.agro/skills/`, `.claude/`, `.agents/`, or `AGENTS.md`, so that repository loads no skill today.
- Plan: put the skill at `.agro/skills/explainer-video/`, and add the links `.claude/skills` and `.agents/skills`. The commands in `SKILL.md:133-206` use that path, so they work from the root of that repository.
- A checkout exists at `projects/ryaneggz/pages` in the main harness folder. Read its state before use, because another session can own it.

## New reference

The reference explains how to build the pages for the videos: layout, assets, build and serve steps, and how a page feeds the video. It follows `/skill-builder` and `/ste`, has `file:line` or commit citations, and `SKILL.md` links it.

Candidate sources, from the file tree and the commit list. The pages are not read yet:

- `mifune-architecture-15s/`: 3 videos and 6 thumbnails (`7840c84d` to `cfd26bbd`).
- `getting-started-demo-walkthrough/`: slides and a shot sheet (`f4320238` to `39353112`).
- `one-brain-three-hands/`: walkthrough and article (`c73ae5df` to `3cd31218`).

Before the PR opens, grade the skill with its new reference against `.agro/tasks/skill-builder-eval/rubric-v2.md`, with at most 3 graders in 1 batch.

Known defect: `SKILL.md:107` and `references/brand-and-layout.md:247` name `website/public/brand/agents/`, which is not in this repository.
