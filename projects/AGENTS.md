# `projects/`

This folder holds durable clones of repositories. A clone here is an
independent project. The folder that contains `projects/` does not own the
clones.

Every coding harness reads this file directly.

The folder shape mirrors the remote:

```
projects/<owner>/<repo>/
```

Keep one clone for each `<owner>/<repo>`.

Each clone is its own git boundary, with its own remote, branches, CI, and
history. Run git commands for a clone inside the clone. Never commit a change
to a clone from a parent checkout. Never reset a parent checkout to resolve a
change in a clone.

Each clone keeps its own worktrees at `projects/<owner>/<repo>/.worktrees/`.

Use `git clone` to add a clone and `rm -rf` to remove a clone. Never use
`git worktree` to add a clone, because a clone is a separate repository and
not a checkout of a parent repository.
