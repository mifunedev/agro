# Manual review

Tested revision: `9c646dead6c6d7028ac9b665310b35575a60f80a`. Location for each step: the dedicated VM, on the host, remote.
Each output comes from one observed run in one shell. The temporary folder of that run was `/tmp/tmp.4dR6R1djju`.

Prerequisites: a checkout of the branch with installed dependencies, and a VM with no isolation marker. Run each command from the repository root.

No step writes to `/etc`. No step creates `/etc/agro/dedicated-vm`.

**A. Failure path: the block from the skill on a VM with no marker**

1. Confirm that the folder `/etc/agro` does not exist:

   ```bash
   ls -ld /etc/agro
   ```

   ```text
   ls: cannot access '/etc/agro': No such file or directory
   ```

   Exit status: 2.

2. Extract the block without a change, then run the block:

   ```bash
   REVIEW="$(mktemp -d)"
   sed -n '/^isolated_node() {$/,/^isolated_node$/p' .agro/skills/supervisor/SKILL.md > "$REVIEW/isolated-node.sh"
   bash "$REVIEW/isolated-node.sh" > "$REVIEW/stdout"
   ```

   Output on stderr:

   ```text
   No isolation marker on this node. Do not launch.
   ```

   Exit status: 1. The `stdout` file holds 0 bytes.

**B. Pass path: the same block with relocated marker paths**

This step does not test the real `/etc/agro/dedicated-vm` path. The copy of the script reads each marker below `$REVIEW/root`.

1. Make the copy, then compare the two scripts:

   ```bash
   sed "/for marker in/s# /# $REVIEW/root/#g" "$REVIEW/isolated-node.sh" > "$REVIEW/relocated.sh"
   diff "$REVIEW/isolated-node.sh" "$REVIEW/relocated.sh"
   ```

   ```text
   3c3
   <   for marker in /etc/agro/sandbox /etc/mifunetu-contract /.dockerenv /etc/agro/dedicated-vm; do
   ---
   >   for marker in /tmp/tmp.4dR6R1djju/root/etc/agro/sandbox /tmp/tmp.4dR6R1djju/root/etc/mifunetu-contract /tmp/tmp.4dR6R1djju/root/.dockerenv /tmp/tmp.4dR6R1djju/root/etc/agro/dedicated-vm; do
   ```

   Exit status: 1, because the marker line differs. No other line differs.

2. Run the copy before the relocated marker exists:

   ```bash
   bash "$REVIEW/relocated.sh"
   ```

   ```text
   No isolation marker on this node. Do not launch.
   ```

   Exit status: 1.

3. Create the relocated marker:

   ```bash
   install -D -m 0644 /dev/null "$REVIEW/root/etc/agro/dedicated-vm"
   ```

   Exit status: 0.

4. Run the copy again:

   ```bash
   bash "$REVIEW/relocated.sh"
   ```

   ```text
   /tmp/tmp.4dR6R1djju/root/etc/agro/dedicated-vm
   ```

   Exit status: 0.

**C. The supervisor skill test**

1. Run the test file:

   ```bash
   pnpm exec vitest run .agro/scripts/__tests__/supervisor-skill.test.ts
   ```

   ```text
    Test Files  1 passed (1)
         Tests  23 passed (23)
   ```

   Exit status: 0.

**D. Cleanup**

1. Remove the temporary folder:

   ```bash
   rm -r "$REVIEW"
   ```

   Exit status: 0.

2. Confirm that the temporary folder does not exist:

   ```bash
   ls -d "$REVIEW"
   ```

   ```text
   ls: cannot access '/tmp/tmp.4dR6R1djju': No such file or directory
   ```

   Exit status: 2.

3. Confirm that the folder `/etc/agro` still does not exist:

   ```bash
   ls -ld /etc/agro
   ```

   ```text
   ls: cannot access '/etc/agro': No such file or directory
   ```

   Exit status: 2.
