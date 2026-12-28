# Reference Skill Builder

Author a domain or guidance skill that Claude loads inline when relevant. In AGRO,
write `.agro/skills/<name>/SKILL.md`. Codex and Pi use `.agents/skills`;
Claude uses `.claude/skills`. These exposure surfaces link to the canonical pack.

## Contents

1. [Choose a reference skill](#choose-a-reference-skill)
2. [Design for progressive disclosure](#design-for-progressive-disclosure)
3. [Frontmatter](#frontmatter)
4. [Authoring protocol](#authoring-protocol)
5. [Resources](#resources)
6. [Validate](#validate)
7. [Report](#report)
8. [Publish to the registry](#publish-to-the-registry)

## Choose a reference skill

Use this type for conventions, domain knowledge, decision guidance, or contextual
instructions Claude should consult while doing another task. If the request is a
deliberate end-to-end procedure such as deploy, release, publish, sync, or sweep,
use `/builder command` instead. A durable specialist role is a skill too — the
active session adopts it; there is no project-agent artifact to author.

Keep reference skills model-invocable by default. Add `paths:` when
specific files provide a reliable loading signal. Do not use `context: fork` for
pure reference content: in a fork, the body becomes a task prompt and passive
guidance has no useful task to complete.

## Design for progressive disclosure

Apply the structure rules in step 3 of the shared protocol. For a reference skill, also:

- Capture decision rules, failure modes, and realistic examples from the repository or
  the domain.
- Do not turn the skill into a broad tutorial, because general text hides the local
  rules.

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

The rules for `name`, `description`, and `allowed-tools` are in step 3 of the shared protocol.
These client extension fields are optional:

| Field | Use |
|-------|-----|
| `when_to_use` | Extra matching phrases for Claude Code. Omit by default and put the triggers in `description`, which every client reads. |
| `paths` | Globs for file-triggered loading. |
| `argument-hint` / `arguments` | Use only when the skill consumes invocation arguments; wire every declared argument in the body. |
| `user-invocable` | Set `false` only when hiding the slash-menu entry is intentional. |
| `disable-model-invocation` | Omit for reference skills. `true` makes it manual-only and prevents subagent preload. |
| `model` / `effort` | Omit to inherit unless a stable task requirement justifies an override. |
| `context: fork` | Avoid for passive reference content; use only when the body is an actionable isolated task. |
| `shell` / `hooks` | Add only after verifying local runtime support and a concrete need. |

## Authoring protocol

1. Define the decisions or behavior that the skill improves.
2. Choose a name aligned with the domain, not an implementation detail.
3. Write minimal frontmatter. Omit inherited defaults and unsupported fields.
4. Put non-negotiable instructions first, in imperative form.
5. Include realistic examples when behavior is stylistic or easy to misread.
6. Keep behavior self-contained within the skill directory unless a shared harness
   primitive is intentionally canonical.

### Arguments and dynamic context

- `$ARGUMENTS` is the complete invocation string.
- `$0`, `$1`, and named variables from the `arguments` list expose
  positional values. Multi-word values require shell-style quoting.
- Shell injection embeds current state before the body loads. The injection delays
  loading, and a policy can disable the injection. Use only fast, non-sensitive commands.

Do not declare arguments that the body ignores, because the hint then promises an
effect without a result. Do not use dynamic shell context for state that the agent
can inspect after invocation, because the injection runs on every load.

## Resources

- `references/`: detailed material read on demand. Add a contents list to any
  reference over 100 lines.
- `scripts/`: deterministic logic that follows the shared script rules.
- `assets/`: files copied or transformed into outputs. Do not tell the agent to load a
  large asset as context, because the output needs only a copy of the file.

Keep each reference usable without a second reference.

## Validate

Complete this checklist in step 4 of the shared protocol:

- [ ] Canonical file exists at `.agro/skills/<name>/SKILL.md` in AGRO.
- [ ] The validator passes, and the description front-loads its triggers.
- [ ] `paths:` globs are narrow and match real files when present.
- [ ] The skill uses every declared argument, tool, script, reference, and asset.
- [ ] SKILL.md is within the size limits; references over 100 lines have a contents list.
- [ ] No deep reference chains or copied provider mirrors.
- [ ] Each model, fork, or side-effect field has a stated justification.
- [ ] Bundled scripts have executable permissions and pass a real invocation.

## Report

```markdown
## Skill Created: <name>

**File**: `.agro/skills/<name>/SKILL.md`
**Loads when**: <description and optional paths>
**Resources**: <references/scripts/assets or none>
**Invocation**: `/<name> <arguments, if any>`
**Validation**: <checks and results>
**Trigger and output tests**: <pass rates and failed assertions, or not run and why>
**Open decisions**: <decisions for the operator, or none>
**Motivated by**: <Lessons entries or issues, or none (direct request)>
```

## Publish to the registry

When the operator asks to publish the skill as a portable copy to `mifunedev/skills`, run
the required gate before you open the registry pull request:

```bash
bash .agro/scripts/registry-portability.sh --registry <path-to-registry-checkout>
```

The check exits 0 against the registry today, so a nonzero exit means your change
added drift. Read the `neither` count as well. The `neither` count covers findings that
the exception list neither accepts nor triages. The count stays correct even when a
`KNOWN` backlog holds the exit code at 1. `neither: 0` means your change added no
new unportable reference.

See `.agro/scripts/registry-portability.md` for the rule set and the procedure
for adding an exception. The registry has no CI, so this gate is the only
automated check on the portable copy.
