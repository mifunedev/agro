import { AGRO_PRODUCT } from "./product.js";

const SEMVER = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/;

export const AGRO_INSTALL_PREFIX = "$HOME/.local";
export const AGRO_INSTALL_MARKER = `${AGRO_INSTALL_PREFIX}/share/agro/installed-version`;

export function isAgroVersion(version: string): boolean {
  return SEMVER.test(version);
}

export function installAgroScript(version: string): string {
  if (!isAgroVersion(version)) throw new Error(`agro install needs a SemVer version; got ${JSON.stringify(version)}`);
  return [
    "set -euf",
    `v='${version}'`,
    `m="${AGRO_INSTALL_MARKER}"`,
    `export PATH="${AGRO_INSTALL_PREFIX}/bin:$PATH"`,
    'reports() { out=$(agro --version 2>/dev/null) || return 1; for t in $out; do [ "$t" = "$v" ] && return 0; done; return 1; }',
    'if [ "$(cat "$m" 2>/dev/null)" = "$v" ] && reports; then echo "agro $v is already installed"; exit 0; fi',
    'rm -f "$m"',
    `NPM_CONFIG_PREFIX="${AGRO_INSTALL_PREFIX}" npm install -g --ignore-scripts "${AGRO_PRODUCT.packageName}@$v"`,
    'reports || { echo "agro --version did not report $v" >&2; exit 1; }',
    'mkdir -p "${m%/*}"',
    'printf "%s\\n" "$v" > "$m.tmp"',
    'mv "$m.tmp" "$m"',
    'echo "agro $v installed"',
  ].join("\n");
}
