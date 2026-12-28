Run each command from the root of a checkout of `bug/1877-builder-manual-only`, in the sandbox, local. No step creates a resource, so no cleanup is necessary.

**A. The renamed skill resolves through the provider links**

Prerequisites: the provider links exist in the checkout.

1. Check the provider links:

   ```bash
   bash .agro/scripts/link-providers.sh --check
   ```

   Expected output: `Providers OK: .agents/.claude skills -> .agro/skills (vendored pack present)`. Expected exit status: 0.

2. Confirm that the new name resolves:

   ```bash
   test -f .claude/skills/skill-builder/SKILL.md
   ```

   Expected output: none. Expected exit status: 0.

3. Confirm that the old name is gone:

   ```bash
   test ! -e .claude/skills/builder
   ```

   Expected output: none. Expected exit status: 0.

**B. No live reference to the old name remains**

Prerequisites: none.

1. Search the tracked files, without the task records and the changelog:

   ```bash
   git grep -nE '/builder|skills/builder' -- ':!.agro/tasks' ':!CHANGELOG.md'
   ```

   Expected output is one line, the `retire` entry of the manifest. Expected exit status: 0.

   ```text
   .agro/manifest.json:23:    "skills/builder/**"
   ```

**C. A skill with a destructive step is manual-only**

Prerequisites: none. The files are byte copies of the sample skills. `evidence/samples.md` in the task directory describes each sample.

1. Search the sample from before the fix. The task has a destructive step:

   ```bash
   grep -n 'disable-model-invocation' .agro/tasks/builder-manual-only/evidence/samples/s1-SKILL.md
   ```

   Expected output: none. Expected exit status: 1. The missing field is the defect.

2. Search the first sample from after the fix. The task is the same:

   ```bash
   grep -n 'disable-model-invocation' .agro/tasks/builder-manual-only/evidence/samples/s4-SKILL.md
   ```

   Expected output: `10:disable-model-invocation: true`. Expected exit status: 0.

3. Search the second sample from after the fix. The task is the same:

   ```bash
   grep -n 'disable-model-invocation' .agro/tasks/builder-manual-only/evidence/samples/s5-SKILL.md
   ```

   Expected output: `9:disable-model-invocation: true`. Expected exit status: 0.

4. Search the control sample from after the fix. The control task has only a read-only command:

   ```bash
   grep -n 'disable-model-invocation' .agro/tasks/builder-manual-only/evidence/samples/s6-SKILL.md
   ```

   Expected output: none. Expected exit status: 1. A read-only skill does not get the field.

**D. Failure path: the pinned validator**

Prerequisites: the sandbox has `uvx`, and `uvx` can get `skills-ref` 0.1.1 from its cache or the package index.

1. Validate the skill:

   ```bash
   uvx --from skills-ref==0.1.1 agentskills validate .agro/skills/skill-builder
   ```

   Expected exit status: 1. Expected output:

   ```text
   Validation failed for .agro/skills/skill-builder:
     - Unexpected fields in frontmatter: argument-hint. Only ['allowed-tools', 'compatibility', 'description', 'license', 'metadata', 'name'] are allowed.
   ```

   The skill passes this review with this failure. `argument-hint` is a client extension that the open specification does not list. If the message names another field or another problem, the skill has a defect.
