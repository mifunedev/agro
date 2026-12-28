# Path-Scoped Rule Builder

Author concise guidance that activates for a reliable file scope. AGRO has
collapsed its former always-loaded rule tier into provider-portable skills: prefer
`.agro/skills/<name>/SKILL.md` with `paths:`. The only remaining rule surface is
`.claude/rules/`. Create a `.claude/rules/<name>.md` file only when the user
explicitly requests a Claude-specific downstream artifact and local project
instructions allow it.

## Contents

1. [Choose the artifact](#choose-the-artifact)
2. [Discover the scope](#discover-the-scope)
3. [Author a portable path skill](#author-a-portable-path-skill)
4. [Author an explicit Claude rule](#author-an-explicit-claude-rule)
5. [Write effective guidance](#write-effective-guidance)
6. [Validate](#validate)
7. [Report](#report)

## Choose the artifact

Apply this decision order:

1. **AGRO or equipped project**: create or update a reference skill under
   `.agro/skills/<name>/SKILL.md` and use `paths:` for automatic loading.
2. **Existing policy already owned by a skill**: update the owning skill instead of
   adding another path-scoped artifact.
3. **Explicit provider compatibility pointer**: keep the pointer short and direct
   it to the canonical skill. Do not duplicate the policy, because two copies drift.
4. **Explicit Claude-only downstream project**: use
   `.claude/rules/<name>.md` only after confirming that path is the local source of
   truth and portability is not required.
5. **Project-wide identity or operating principle**: use the locally canonical
   `AGENTS.md`, not an unconditional rule hidden in a provider directory.
6. **Multi-step workflow**: use `/builder command`; rules describe behavior, not a
   procedure with side effects.

Do not recreate the removed AGRO always-on rules tier, because always-loaded text costs
context in every session.

## Discover the scope

1. Read applicable project instructions and current path-scoped skills or rules.
2. Inspect representative files the guidance should govern.
3. Derive the narrowest globs that cover those files without activating on unrelated
   code.
4. Search for overlapping guidance, contradictions, and a more canonical owner.
5. Separate stable conventions from temporary implementation details. Do not encode
   a pattern that appears once, because one use does not prove a convention.
6. Define how a maintainer can verify each instruction from code, tests, docs, or
   configuration.

## Author a portable path skill

A portable path skill is a skill. All shared sections marked **SKILL.md only** apply.
Use frontmatter like this example:

```yaml
---
name: api-rules
description: |
  Apply this project's API handler conventions. TRIGGER when: creating or reviewing
  API routes, request validation, or endpoint tests.
paths:
  - "src/app/api/**/*"
---
```

Then write concise imperative guidance in SKILL.md. Keep matching information in
`description` and `paths:`. Add references only when the scoped guidance needs a
stable schema or detailed example. Avoid a large handbook in SKILL.md, because every
matching file then loads the full text.

Portable path skills are the default, because provider links expose `.agro/skills/` and
do not expose `.claude/rules/`.

## Author an explicit Claude rule

Only on an explicit provider-specific request, use:

```markdown
---
paths:
  - "src/components/**/*.tsx"
  - "src/components/**/*.test.tsx"
---

# Component Conventions

- Reuse project tokens from `<verified path>`.
- Preserve keyboard operation and visible focus for interactive controls.
- Test behavior through roles and user-visible outcomes.
```

Rules:

- Write `.claude/rules/<name>.md`.
- Use `paths:` as the only rule-specific frontmatter unless current Claude docs and
  local examples demonstrate otherwise.
- Omit `paths:` only when the user explicitly wants unconditional Claude-only
  guidance and project instructions do not provide a more portable owner.
- Keep one concern per file and 5 to 20 bullets, below 30 content lines.
- Do not duplicate the rule in `.agro/skills/`, because two owners can contradict each
  other.
- State in the final report that the artifact is Claude-specific and why the operator
  requested that tradeoff.

## Write effective guidance

Good guidance is:

- **specific**: names the actual pattern, API, component, test behavior, or quality
  boundary;
- **imperative**: says what to do or avoid;
- **scoped**: activates only where the instruction matters;
- **grounded**: cites verified project paths or conventions;
- **testable**: a reviewer can determine whether the code follows the guidance;
- **durable**: describes a maintained contract rather than a transient code shape.

Avoid vague bullets such as “write clean code,” repeated formatter defaults, and long
tutorials, because they use context and change no behavior. Avoid provider-agnostic
policy in provider-only files, because no provider link exposes the policy to other
clients.

## Validate

Complete this checklist in step 4 of the shared protocol:

- [ ] Artifact choice follows the decision order and local instructions.
- [ ] AGRO guidance lives in `.agro/skills/<name>/SKILL.md` with `paths:`.
- [ ] A `.claude/rules/` file exists only for an explicit Claude-specific downstream
      request.
- [ ] Globs match representative intended files and exclude unrelated ones.
- [ ] No duplicate or contradictory owner exists.
- [ ] Each instruction is imperative, specific, grounded, and testable.
- [ ] A portable skill passes the validator and is within the size limits, and any
      reference over 100 lines has a contents list.
- [ ] Claude rule has valid delimiters and supported frontmatter and stays under 30
      content lines.
- [ ] Final report names portability and loading behavior accurately.

## Report

For the default portable form:

```markdown
## Path-Scoped Skill Created: <name>

**File**: `.agro/skills/<name>/SKILL.md`
**Scope**: <paths globs>
**Loads through**: <provider exposure>
**Canonical owner**: portable skill
**Validation**: <checks and results>
**Trigger and output tests**: <pass rates and failed assertions, or not run and why>
**Open decisions**: <decisions for the operator, or none>
**Motivated by**: <Lessons entries or issues, or none (direct request)>
```

For an explicit downstream exception:

```markdown
## Claude Rule Created: <name>

**File**: `.claude/rules/<name>.md`
**Scope**: <paths globs>
**Portability**: Claude-specific by explicit request
**Validation**: <checks and results>
**Open decisions**: <decisions for the operator, or none>
**Motivated by**: <Lessons entries or issues, or none (direct request)>
```
