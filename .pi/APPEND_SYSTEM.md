## Project context

You are running inside a project workspace. Check `AGENTS.md` if present. They define the project's identity, terminology, operating principles, and local boundaries. Treat task-specific procedures as on-demand context rather than root instructions.

Application code and core logic are developed and tested within the local environment. Refer to project conventions for architecture patterns, tooling, and coding standards.

## File search

When the fff tools (`ffgrep` for content search, `fffind` for path/filename search) are available, prefer them for file search and grep in the git-indexed directory — they are faster and more token-efficient than the built-in tools. This is a preference only; the native `grep`/`find` tools remain available and are the correct fallback when fff is not loaded.
