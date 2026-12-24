#!/usr/bin/env bash
set -euo pipefail

if [ "${AGRO_HERMES_SMOKE:-}" != "1" ] || [[ "${SANDBOX_NAME:-}" != oh-hermes-* ]]; then
  echo "ERROR: use AGRO_HERMES_SMOKE=1 only in a disposable oh-hermes-* sandbox" >&2
  exit 64
fi
NODE_USER="$( { getent passwd 1000 || getent passwd | awk -F: '$6 == "/home/" $1 { print; exit }'; } | cut -d: -f1)"
if [ -S /var/run/docker.sock ] || [ -z "$NODE_USER" ] || [ "$(id -un)" != "$NODE_USER" ]; then
  echo "ERROR: Hermes smoke requires the uid 1000 user (${NODE_USER:-none}) and no Docker socket" >&2
  exit 64
fi

hermes_dir="$HOME/.local/lib/hermes-agent"
launcher="$hermes_dir/.hermes/bin/hermes"
if [ ! -x "$launcher" ]; then
  echo "ERROR: Hermes launcher not found at $launcher; run agro harness install hermes" >&2
  exit 1
fi
program=$(mktemp "$hermes_dir/agro_smoke_XXXXXX.py")
trap 'rm -f "$program"' EXIT
cat >"$program" <<'PY'
import hashlib
import json
import os
import sys
from pathlib import Path

root = Path(os.environ['AGRO_PROJECT_ROOT'])
sys.path.insert(0, str(Path.home() / '.local/lib/hermes-agent'))
from hermes_constants import get_hermes_home

home = get_hermes_home()
assert home == root / '.hermes', str(home)
assert (home / 'config.yaml').is_file(), 'configuration not in project home'
pack = root / '.agro/skills'
link = home / 'skills/agro'
assert link.is_symlink() and link.resolve() == pack.resolve(), str(link)
shared_name = 'oh-layout-smoke-shared'
native_name = 'oh-layout-smoke-native'
content = lambda name: f'---\nname: {name}\ndescription: Disposable AGRO integration fixture\n---\nTest fixture for {name}.\n'
shared = pack / shared_name
assert not shared.is_symlink(), 'occupied shared fixture link'
shared.mkdir(exist_ok=True)
shared_md = shared / 'SKILL.md'
assert not shared_md.is_symlink(), 'occupied shared file link'
if shared_md.exists():
    assert shared_md.read_text() == content(shared_name), 'occupied shared fixture'
else:
    shared_md.write_text(content(shared_name))

def pack_hashes():
    return {str(p.relative_to(pack)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in pack.rglob('*') if p.is_file()}

before = pack_hashes()
from tools.skill_manager_tool import _create_skill
native = home / 'skills' / native_name / 'SKILL.md'
assert not native.parent.is_symlink() and not native.is_symlink(), 'occupied native fixture link'
if native.exists():
    assert native.read_text() == content(native_name), 'occupied native fixture'
else:
    created = _create_skill(native_name, content(native_name))
    assert created.get('success'), created
assert native.is_file(), 'native creation did not use runtime skills'
assert pack_hashes() == before, 'native creation modified canonical pack'

from tools.skills_tool import skills_list, skill_view
listed = json.loads(skills_list())
assert listed.get('success'), listed
names = {s['name'] for s in listed['skills']}
assert {shared_name, native_name} <= names, sorted(names)
for name in [shared_name, native_name]:
    viewed = json.loads(skill_view(name))
    assert viewed.get('success'), viewed
    assert content(name).strip() in viewed['content'], viewed

atomic = home / 'oh-layout-smoke-atomic.json'
temporary = home / 'oh-layout-smoke-atomic.tmp'
for p in [atomic, temporary]:
    assert not p.is_symlink(), 'occupied atomic fixture link'
    if p.exists():
        assert p.read_text() == '{"synthetic":true}\n', 'occupied atomic fixture'
temporary.write_text('{"synthetic":true}\n')
os.replace(temporary, atomic)
assert atomic.read_text() == '{"synthetic":true}\n'
print(json.dumps({'home': str(home), 'cwd': os.getcwd(), 'uid': os.getuid(),
                  'shared': shared_name, 'native': native_name,
                  'canonical_files_unchanged': len(before), 'atomic_replace': True,
                  'skill_count': len(names), 'result': 'PASS'}, sort_keys=True))
PY
"$launcher" --run-module "$(basename "$program" .py)"
