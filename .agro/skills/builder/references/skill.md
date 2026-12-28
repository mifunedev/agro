# Skill Content

Decide the content, the optional fields, the arguments, and the resources of a skill.

## Contents

1. [Content](#content)
2. [Frontmatter](#frontmatter)
3. [Authoring protocol](#authoring-protocol)
4. [Resources](#resources)
5. [Validate](#validate)
6. [Registry check](#registry-check)

## Content

Beyond the structure rules in `SKILL.md`:

- Capture decision rules, failure modes, and realistic examples from the repository or
  the domain.
- Do not turn the skill into a broad tutorial, because general text hides the local
  rules.
- Do not encode a pattern that appears once, because one use does not prove a convention.

Create only the directories that the skill uses:

```text
<name>/
  SKILL.md
  references/   # schemas, policies, detailed domain material
  scripts/      # deterministic repeated logic
  assets/       # output-ready templates; not loaded as instructions
  evals/        # test cases; not loaded as instructions
```

## Frontmatter

Start from the minimum:

```yaml
---
name: api-conventions
description: |
  Apply this project's API boundary, validation, and error conventions. TRIGGER
  when: adding or reviewing API handlers, request schemas, or endpoint tests.
paths:
  - "src/api/**/*"
allowed-tools: Read Grep
---
```

These client extension fields are optional:

| Field | Use |
|-------|-----|
| `when_to_use` | Extra matching phrases for Claude Code. Omit by default and put the triggers in `description`, which every client reads. |
| `paths` | Globs for file-triggered loading. Add when specific files are a reliable loading signal. Use the narrowest globs that cover the intended files. |
| `argument-hint` / `arguments` | Use only when the skill consumes invocation arguments. |
| `user-invocable` | Set `false` only when hiding the slash-menu entry is intentional. Never set `false` on a manual-only skill, because no one can then start the skill. |
| `model` / `effort` | Omit to inherit unless a stable task requirement justifies an override. |
| `context: fork` | Use only when the body is a self-contained task and its intermediate work would pollute the parent session. |
| `shell` / `hooks` | Add only after verifying local runtime support and a concrete need. |

## Authoring protocol

1. Choose a name aligned with the domain, not an implementation detail.
2. Omit each field that only restates a default.
3. Put non-negotiable instructions first, in imperative form.
4. Include realistic examples when behavior is stylistic or easy to misread.
5. Keep behavior self-contained within the skill directory unless a shared harness
   primitive is intentionally canonical.

### Arguments and dynamic context

- Named arguments from the `arguments` list: use by default for stable positional
  syntax. Multi-word values require shell-style quoting. If the target client lacks the
  `arguments` field, tell the agent to read the values from the user's request.
- `$ARGUMENTS`: full input string. Use when syntax is naturally free-form.
- Shell injection embeds current state before the body loads. Use only fast, non-sensitive,
  read-only commands, because the injection runs on every load, before any check in the
  body. A policy can disable the injection. Do not use the injection for state that the
  agent can inspect after invocation, because the injection delays each load.

Make `argument-hint` match the accepted syntax exactly. Do not declare arguments that the
body ignores, because the hint then promises an effect without a result.

## Resources

- `references/`: add a contents list to any reference over 100 lines.
- `assets/`: do not tell the agent to load a large asset as context, because the
  output needs only a copy of the file.

Keep each reference usable without a second reference.

## Validate

Complete this checklist in step 4 of the protocol:

- [ ] Canonical file exists at `.agro/skills/<name>/SKILL.md` in AGRO.
- [ ] The validator passes, and the description puts purpose before triggers.
- [ ] `paths:` globs are narrow and match real files when present.
- [ ] `/<name>` syntax, `argument-hint`, and each example agree.
- [ ] The skill uses every declared argument, tool, script, reference, and asset.
- [ ] SKILL.md is within the size limits; references over 100 lines have a contents list.
- [ ] No deep reference chains or copied provider mirrors.
- [ ] Each model, effort, or fork field has a stated justification.
- [ ] Bundled scripts have executable permissions and pass a real invocation.

## Registry check

`builder` publishes nothing. When the operator plans to publish a portable copy to
`mifunedev/skills`, run the required read-only check before the registry pull request:

```bash
bash .agro/scripts/registry-portability.sh --registry <path-to-registry-checkout>
```

The check exits 0 against the registry today, so a nonzero exit means your change
added drift. Also read the `neither` count, which covers findings that
the exception list neither accepts nor triages. The count stays correct even when a
`KNOWN` backlog holds the exit code at 1. `neither: 0` means your change added no
new unportable reference.

See `.agro/scripts/registry-portability.md` for the rule set and the procedure
for adding an exception. The registry has no CI, so no other automated check
exists.
