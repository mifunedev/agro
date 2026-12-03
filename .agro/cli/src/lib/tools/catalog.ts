import { HARNESS_PREFIX_TOKEN } from "../harnesses/catalog.js";

export type ToolKind = "baked-in" | "installable";

export interface ToolEntry {
  readonly id: string;
  readonly title: string;
  readonly kind: ToolKind;
  readonly binary: string;
  readonly verifyArgv: readonly string[];
  readonly versionArgv?: readonly string[];
  readonly installArgv?: readonly string[];
  readonly hostInstallArgv?: readonly string[];
  readonly installUser?: "root" | "sandbox";
  readonly hostInstallUser?: "root";
  readonly downloadSize?: string;
  readonly notInstallableReason?: (bin: string) => string;
  readonly hostOnly?: true;
  readonly uninstallArgv: readonly string[] | null;
  readonly startScript?: string;
  readonly docsPath: string;
}

const TOOLS_DOC = "docs/installation.md";

const commandCheck = (binary: string): readonly string[] =>
  Object.freeze(["bash", "-lc", `command -v ${binary} >/dev/null`]);

export const TOOL_HOST_PLATFORM = "linux";

export const TOOL_CATALOG: readonly ToolEntry[] = Object.freeze([
  Object.freeze({
    id: "agent-browser",
    title: "agent-browser",
    kind: "installable",
    binary: "agent-browser",
    verifyArgv: commandCheck("agent-browser"),
    installArgv: Object.freeze([
      "bash",
      "-lc",
      "pnpm add -g agent-browser@0.38.1 && find \"$PNPM_HOME\" -name \"agent-browser-linux-*\" -exec chmod +x {} \\; && agent-browser install --with-deps",
    ]),
    installUser: "sandbox",
    downloadSize: "~1 GB",
    uninstallArgv: Object.freeze(["bash", "-lc", "pnpm remove -g agent-browser"]),
    docsPath: TOOLS_DOC,
  }),
  Object.freeze({
    id: "herdr",
    title: "Herdr",
    kind: "installable",
    binary: "herdr",
    verifyArgv: commandCheck("herdr"),
    versionArgv: Object.freeze(["herdr", "--version"]),
    installArgv: Object.freeze([
      "bash",
      "-lc",
      [
        "set -e",
        'version=0.7.4',
        'case "$(dpkg --print-architecture)" in',
        "  amd64) arch=x86_64; sha=bc0fc02d4ba500f9cac2353a43e67fe036785ecca6eb55378e050fac3c103059 ;;",
        "  arm64) arch=aarch64; sha=544e0002de42806d1ab64ccdef3a7e7414f24717b0b6b022bc9e57d2eefd26a2 ;;",
        '  *) echo "no pinned Herdr build for $(dpkg --print-architecture)" >&2; exit 1 ;;',
        "esac",
        'prefix="${NPM_USER_PREFIX:-$HOME/.local}"',
        'tmp="$(mktemp -d)"',
        "trap 'rm -rf \"$tmp\"' EXIT",
        'curl -fsSL "https://github.com/ogulcancelik/herdr/releases/download/v$version/herdr-linux-$arch" -o "$tmp/herdr"',
        'echo "$sha  $tmp/herdr" | sha256sum -c -',
        'install -d "$prefix/bin"',
        'install -m 0755 "$tmp/herdr" "$prefix/bin/herdr"',
        'test "$("$prefix/bin/herdr" --version)" = "herdr $version"',
      ].join("\n"),
    ]),
    installUser: "sandbox",
    uninstallArgv: Object.freeze(["rm", "-rf", `${HARNESS_PREFIX_TOKEN}/bin/herdr`]),
    docsPath: TOOLS_DOC,
  }),
  Object.freeze({
    id: "cloudflared",
    title: "cloudflared",
    kind: "installable",
    binary: "cloudflared",
    verifyArgv: commandCheck("cloudflared"),
    versionArgv: Object.freeze(["cloudflared", "--version"]),
    installArgv: Object.freeze([
      "bash",
      "-lc",
      [
        "set -e",
        "version=2026.8.2",
        'case "$(dpkg --print-architecture)" in',
        "  amd64) sha=fcfb02b575a52ca1af2e3267af4e1517bcdeb30ac48c834c69abaed3c0576ad2 ;;",
        "  arm64) sha=7747d94570fb390cf47dcb4f9555c193c6355cda9793f0d878d9049e5d6a7790 ;;",
        '  *) echo "no pinned cloudflared build for $(dpkg --print-architecture)" >&2; exit 1 ;;',
        "esac",
        'arch="$(dpkg --print-architecture)"',
        'prefix="${NPM_USER_PREFIX:-$HOME/.local}"',
        'tmp="$(mktemp -d)"',
        "trap 'rm -rf \"$tmp\"' EXIT",
        'curl -fsSL "https://github.com/cloudflare/cloudflared/releases/download/$version/cloudflared-linux-$arch" -o "$tmp/cloudflared"',
        'echo "$sha  $tmp/cloudflared" | sha256sum -c -',
        'install -d "$prefix/bin"',
        'install -m 0755 "$tmp/cloudflared" "$prefix/bin/cloudflared"',
        '"$prefix/bin/cloudflared" --version >/dev/null',
      ].join("\n"),
    ]),
    installUser: "sandbox",
    uninstallArgv: Object.freeze(["rm", "-rf", `${HARNESS_PREFIX_TOKEN}/bin/cloudflared`]),
    docsPath: TOOLS_DOC,
  }),
  Object.freeze({
    id: "microsandbox",
    title: "MicroSandbox CLI",
    kind: "installable",
    binary: "msb",
    verifyArgv: commandCheck("msb"),
    versionArgv: Object.freeze(["msb", "--version"]),
    installArgv: Object.freeze([
      "bash",
      "-lc",
      [
        "set -e",
        "sha=800af0b3ee6343f25a8f4bb95e1b7cc300cf08812a47aaad4c9fa6e577032be7",
        'prefix="${NPM_USER_PREFIX:-$HOME/.local}"',
        'tmp="$(mktemp -d)"',
        "trap 'rm -rf \"$tmp\"' EXIT",
        'curl -fsSL "https://raw.githubusercontent.com/superradcompany/microsandbox/v0.7.13/scripts/install.sh" -o "$tmp/install-msb.sh"',
        'echo "$sha  $tmp/install-msb.sh" | sha256sum -c -',
        "sed -i 's/^    get_latest_version$/    VERSION=v0.7.13/' \"$tmp/install-msb.sh\"",
        'MSB_HOME="$prefix/microsandbox" sh "$tmp/install-msb.sh"',
        '"$prefix/bin/msb" --version | grep -qF 0.7.13',
      ].join("\n"),
    ]),
    installUser: "sandbox",
    hostOnly: true,
    uninstallArgv: Object.freeze([
      "rm",
      "-rf",
      `${HARNESS_PREFIX_TOKEN}/bin/msb`,
      `${HARNESS_PREFIX_TOKEN}/microsandbox`,
    ]),
    docsPath: "docs/runtimes/microsandbox.md",
  }),
  Object.freeze({
    id: "docker-cli",
    title: "Docker CLI + Compose",
    kind: "baked-in",
    binary: "docker",
    verifyArgv: commandCheck("docker"),
    versionArgv: Object.freeze(["docker", "--version"]),
    notInstallableReason: (bin: string): string =>
      `The Docker CLI is installed in the base image. Note that the CLI being present says nothing about whether a daemon is reachable — \`${bin} ps <name>\` answers that.`,
    uninstallArgv: null,
    docsPath: TOOLS_DOC,
  }),
  Object.freeze({
    id: "gh",
    title: "GitHub CLI",
    kind: "baked-in",
    binary: "gh",
    verifyArgv: commandCheck("gh"),
    versionArgv: Object.freeze(["gh", "--version"]),
    notInstallableReason: (): string =>
      "The GitHub CLI is installed in the base image. Run `gh auth login` inside the sandbox to authenticate it.",
    uninstallArgv: null,
    docsPath: TOOLS_DOC,
  }),
  Object.freeze({
    id: "tailscale",
    title: "Tailscale",
    kind: "installable",
    binary: "tailscale",
    verifyArgv: commandCheck("tailscale"),
    versionArgv: Object.freeze(["tailscale", "--version"]),
    installArgv: Object.freeze([
      "bash",
      "-lc",
      "set -e\narch=\"$(dpkg --print-architecture)\"\ncase \"$arch\" in\n  amd64) tarball=tailscale_1.102.3_amd64.tgz; sha=36ddd9b51be57ffc2990cf76323cfa13643bfbb1b8a969f6183fa164741cdef5 ;;\n  arm64) tarball=tailscale_1.102.3_arm64.tgz; sha=a0fa1b154af8c61f862a2259f559f7396d96c0225f4a863eae2333e1546bbe25 ;;\n  *) echo \"no pinned Tailscale build for $arch\" >&2; exit 1 ;;\nesac\nprefix=\"${NPM_USER_PREFIX:-$HOME/.local}\"\ntmp=\"$(mktemp -d)\"\ntrap 'rm -rf \"$tmp\"' EXIT\ncurl -fsSL \"https://pkgs.tailscale.com/stable/$tarball\" -o \"$tmp/$tarball\"\necho \"$sha  $tmp/$tarball\" | sha256sum -c -\ntar -xzf \"$tmp/$tarball\" -C \"$tmp\"\ninstall -d \"$prefix/bin\"\ninstall -m 0755 \"$tmp/tailscale_1.102.3_$arch/tailscale\" \"$prefix/bin/tailscale\"\ninstall -m 0755 \"$tmp/tailscale_1.102.3_$arch/tailscaled\" \"$prefix/bin/tailscaled\"\ninstall -d -m 0700 \"$HOME/.tailscale\"",
    ]),
    installUser: "sandbox",
    uninstallArgv: Object.freeze([
      "rm",
      "-rf",
      `${HARNESS_PREFIX_TOKEN}/bin/tailscale`,
      `${HARNESS_PREFIX_TOKEN}/bin/tailscaled`,
    ]),
    startScript: "scripts/tailscaled.sh",
    docsPath: TOOLS_DOC,
  }),
  Object.freeze({
    id: "code-server",
    title: "code-server",
    kind: "installable",
    binary: "code-server",
    verifyArgv: commandCheck("code-server"),
    versionArgv: Object.freeze(["code-server", "--version"]),
    installArgv: Object.freeze([
      "bash",
      "-lc",
      [
        "set -e",
        "version=4.129.0",
        'arch="$(dpkg --print-architecture)"',
        'case "$arch" in',
        "  amd64) sha=889b09ff3a167a293f53cb68a5a7f38dbab6bd2b50d7a5951c757e56ba51a2b0 ;;",
        "  arm64) sha=62f7886018923a18cc16112ccfbcd51aee80f8e0c1bb7abc48773d1fd32a7617 ;;",
        '  *) echo "no pinned code-server build for $arch" >&2; exit 1 ;;',
        "esac",
        'prefix="${NPM_USER_PREFIX:-$HOME/.local}"',
        'dest="$prefix/lib/code-server-$version"',
        'tmp="$(mktemp -d)"',
        "trap 'rm -rf \"$tmp\"' EXIT",
        'curl -fsSL "https://github.com/coder/code-server/releases/download/v$version/code-server-$version-linux-$arch.tar.gz" -o "$tmp/code-server.tar.gz"',
        'echo "$sha  $tmp/code-server.tar.gz" | sha256sum -c -',
        'install -d "$tmp/release" "$prefix/lib" "$prefix/bin"',
        'tar -xzf "$tmp/code-server.tar.gz" -C "$tmp/release" --strip-components=1',
        'rm -rf "$dest"',
        'mv "$tmp/release" "$dest"',
        'ln -sfn "$dest/bin/code-server" "$prefix/bin/code-server"',
        'if ! "$prefix/bin/code-server" --version | grep -q "^$version "; then',
        '  echo "$prefix/bin/code-server does not report version $version" >&2',
        "  exit 1",
        "fi",
      ].join("\n"),
    ]),
    installUser: "sandbox",
    uninstallArgv: Object.freeze([
      "rm",
      "-rf",
      `${HARNESS_PREFIX_TOKEN}/bin/code-server`,
      `${HARNESS_PREFIX_TOKEN}/lib/code-server-4.129.0`,
    ]),
    docsPath: TOOLS_DOC,
  }),
  Object.freeze({
    id: "ffmpeg",
    title: "FFmpeg + FFprobe",
    kind: "installable",
    binary: "ffmpeg",
    verifyArgv: Object.freeze(["bash", "-lc", "command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null"]),
    versionArgv: Object.freeze(["ffmpeg", "-version"]),
    installArgv: Object.freeze([
      "bash",
      "-lc",
      [
        "set -e",
        "release=b6.1.1",
        'case "$(dpkg --print-architecture)" in',
        "  amd64) arch=x64; ffmpeg_sha=bfe8a8fc511530457b528c48d77b5737527b504a3797a9bc4866aeca69c2dffa; ffprobe_sha=25d9b6ccb05e3d9de9e04e31e2506d8dd7f9f0418981965ac6df12e8d3afd067 ;;",
        "  arm64) arch=arm64; ffmpeg_sha=754a678672298bc68156adff58aa7385a592c2b30b1d0ae8750c45c915c4bac0; ffprobe_sha=2ab6aba60ee84412dff9188720703376cb4e7aaf7e0b5e43aa8249f2acae5bf8 ;;",
        '  *) echo "no pinned FFmpeg build for $(dpkg --print-architecture)" >&2; exit 1 ;;',
        "esac",
        'prefix="${NPM_USER_PREFIX:-$HOME/.local}"',
        'tmp="$(mktemp -d)"',
        "trap 'rm -rf \"$tmp\"' EXIT",
        "for name in ffmpeg ffprobe; do",
        '  curl -fsSL "https://github.com/eugeneware/ffmpeg-static/releases/download/$release/$name-linux-$arch.gz" -o "$tmp/$name.gz"',
        "done",
        'echo "$ffmpeg_sha  $tmp/ffmpeg.gz" | sha256sum -c -',
        'echo "$ffprobe_sha  $tmp/ffprobe.gz" | sha256sum -c -',
        'install -d "$prefix/bin"',
        "for name in ffmpeg ffprobe; do",
        '  gzip -dc "$tmp/$name.gz" > "$tmp/$name"',
        '  install -m 0755 "$tmp/$name" "$prefix/bin/$name"',
        "done",
        '"$prefix/bin/ffprobe" -version >/dev/null',
        'if ! "$prefix/bin/ffmpeg" -hide_banner -encoders | grep -qw libx264; then',
        '  echo "$prefix/bin/ffmpeg lists no libx264 encoder" >&2',
        "  exit 1",
        "fi",
      ].join("\n"),
    ]),
    installUser: "sandbox",
    uninstallArgv: Object.freeze([
      "rm",
      "-rf",
      `${HARNESS_PREFIX_TOKEN}/bin/ffmpeg`,
      `${HARNESS_PREFIX_TOKEN}/bin/ffprobe`,
    ]),
    docsPath: TOOLS_DOC,
  }),
  Object.freeze({
    id: "docker-engine",
    title: "Docker Engine + Compose",
    kind: "installable",
    binary: "docker",
    verifyArgv: Object.freeze([
      "bash",
      "-lc",
      'command -v docker >/dev/null && docker compose version >/dev/null && systemctl is-enabled --quiet docker && id -nG "${SUDO_USER:-$(id -un)}" | tr " " "\\n" | grep -qx docker',
    ]),
    versionArgv: Object.freeze(["docker", "--version"]),
    hostInstallArgv: Object.freeze([
      "bash",
      "-lc",
      [
        "set -e",
        ". /etc/os-release",
        'if [ "${ID:-}" != ubuntu ]; then',
        '  echo "docker-engine installs from Docker\'s Ubuntu repository; this host is ${ID:-unknown}" >&2',
        "  exit 1",
        "fi",
        "fingerprint=9DC858229FC7DD38854AE2D88D81803C0EBFCD88",
        'user="${SUDO_USER:-$(id -un)}"',
        "export DEBIAN_FRONTEND=noninteractive",
        'tmp="$(mktemp -d)"',
        "trap 'rm -rf \"$tmp\"' EXIT",
        "printf 'DPkg::Lock::Timeout \"600\";\\n' > \"$tmp/apt.conf\"",
        'export APT_CONFIG="$tmp/apt.conf"',
        "apt_update() { for _ in $(seq 60); do apt-get update && return 0; sleep 10; done; return 1; }",
        "apt_update",
        "apt-get install -y ca-certificates curl gnupg",
        "install -m 0755 -d /etc/apt/keyrings",
        'curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o "$tmp/docker.asc"',
        'actual="$(gpg --homedir "$tmp" --show-keys --with-colons "$tmp/docker.asc" | awk -F: \'$1 == "fpr" { print $10; exit }\')"',
        'if [ "$actual" != "$fingerprint" ]; then',
        '  echo "Docker\'s repository key has fingerprint ${actual:-none}, expected $fingerprint" >&2',
        "  exit 1",
        "fi",
        'install -m 0644 "$tmp/docker.asc" /etc/apt/keyrings/docker.asc',
        'echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${UBUNTU_CODENAME:-$VERSION_CODENAME} stable" > /etc/apt/sources.list.d/docker.list',
        "apt_update",
        "apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin",
        'usermod -aG docker "$user"',
        "systemctl enable --now docker",
        'echo "$user is in the docker group. Log out and back in before you run docker without sudo."',
      ].join("\n"),
    ]),
    hostInstallUser: "root",
    notInstallableReason: (bin: string): string =>
      `Docker Engine installs only on a host or a VM node. Run \`${bin} tool install docker-engine\` there. ` +
      "To use Docker inside the sandbox, set `access.dockerSocket` to true in agro.json on the host and recreate the sandbox. That mounts the host Docker socket, which is effectively host root.",
    hostOnly: true,
    uninstallArgv: null,
    docsPath: TOOLS_DOC,
  }),
  Object.freeze({
    id: "desktop",
    title: "XFCE desktop over XRDP",
    kind: "installable",
    binary: "xrdp",
    verifyArgv: Object.freeze([
      "bash",
      "-lc",
      'command -v xrdp >/dev/null && systemctl is-enabled --quiet xrdp && { systemctl is-enabled --quiet tailscaled || systemctl is-enabled --quiet agro-tailscaled; } && test -f /etc/systemd/system/xrdp.service.d/agro-tailscale-only.conf && grep -qx xfce4-session "$HOME/.xsession"',
    ]),
    hostInstallArgv: Object.freeze([
      "bash",
      "-lc",
      [
        "set -e",
        ". /etc/os-release",
        'if [ "${ID:-}" != ubuntu ]; then',
        '  echo "desktop installs Ubuntu packages; this host is ${ID:-unknown}" >&2',
        "  exit 1",
        "fi",
        'user="${SUDO_USER:-$(id -un)}"',
        'home="$(getent passwd "$user" | cut -d: -f6)"',
        'codename="${UBUNTU_CODENAME:-$VERSION_CODENAME}"',
        "export DEBIAN_FRONTEND=noninteractive",
        'tmp="$(mktemp -d)"',
        "trap 'rm -rf \"$tmp\"' EXIT",
        "printf 'DPkg::Lock::Timeout \"600\";\\n' > \"$tmp/apt.conf\"",
        'export APT_CONFIG="$tmp/apt.conf"',
        "apt_update() { for _ in $(seq 60); do apt-get update && return 0; sleep 10; done; return 1; }",
        "apt_update",
        "apt-get install -y ca-certificates curl gnupg nftables",
        "if ! systemctl cat tailscaled.service >/dev/null 2>&1 && ! systemctl cat agro-tailscaled.service >/dev/null 2>&1; then",
        "  fingerprint=2596A99EAAB33821893C0A79458CA832957F5868",
        '  curl -fsSL "https://pkgs.tailscale.com/stable/ubuntu/$codename.noarmor.gpg" -o "$tmp/tailscale.gpg"',
        '  actual="$(gpg --homedir "$tmp" --show-keys --with-colons "$tmp/tailscale.gpg" | awk -F: \'$1 == "fpr" { print $10; exit }\')"',
        '  if [ "$actual" != "$fingerprint" ]; then',
        '    echo "Tailscale\'s repository key has fingerprint ${actual:-none}, expected $fingerprint" >&2',
        "    exit 1",
        "  fi",
        '  install -m 0644 "$tmp/tailscale.gpg" /usr/share/keyrings/tailscale-archive-keyring.gpg',
        '  echo "deb [signed-by=/usr/share/keyrings/tailscale-archive-keyring.gpg] https://pkgs.tailscale.com/stable/ubuntu $codename main" > /etc/apt/sources.list.d/tailscale.list',
        "  apt_update",
        "  apt-get install -y tailscale",
        "fi",
        "systemctl cat agro-tailscaled.service >/dev/null 2>&1 || systemctl enable --now tailscaled",
        "install -d -m 0755 /etc/xrdp /etc/systemd/system/xrdp.service.d",
        "cat > /etc/xrdp/agro-tailscale-only.nft <<'EOF'",
        "table inet agro_xrdp",
        "delete table inet agro_xrdp",
        "table inet agro_xrdp {",
        "  chain input {",
        "    type filter hook input priority filter; policy accept;",
        '    iifname { "lo", "tailscale0" } accept',
        "    tcp dport 3389 reject with tcp reset",
        "  }",
        "}",
        "EOF",
        "nft -f /etc/xrdp/agro-tailscale-only.nft",
        "printf '[Service]\\nExecStartPre=%s -f /etc/xrdp/agro-tailscale-only.nft\\n' \"$(command -v nft)\" > /etc/systemd/system/xrdp.service.d/agro-tailscale-only.conf",
        "systemctl daemon-reload",
        "apt-get install -y xfce4 xfce4-goodies xrdp xorgxrdp",
        "printf '%s\\n' xfce4-session > \"$home/.xsession\"",
        'chown "$user:$(id -gn "$user")" "$home/.xsession"',
        "adduser xrdp ssl-cert",
        "systemctl daemon-reload",
        "systemctl enable xrdp",
        "systemctl restart xrdp",
        "systemctl is-active --quiet xrdp",
        'echo "The desktop is installed. Two steps remain:"',
        'echo "  sudo tailscale up"',
        'echo "  sudo passwd $user"',
      ].join("\n"),
    ]),
    hostInstallUser: "root",
    notInstallableReason: (bin: string): string =>
      `The desktop installs only on a host or a VM node. Run \`${bin} tool install desktop\` there. ` +
      "It installs Tailscale and serves XFCE over XRDP on TCP 3389 through Tailscale only.",
    hostOnly: true,
    uninstallArgv: null,
    docsPath: TOOLS_DOC,
  }),
  Object.freeze({
    id: "aws",
    title: "AWS CLI v2",
    kind: "installable",
    binary: "aws",
    verifyArgv: commandCheck("aws"),
    versionArgv: Object.freeze(["aws", "--version"]),
    installArgv: Object.freeze([
      "bash",
      "-lc",
      [
        "set -e",
        "version=2.40.1",
        'case "$(dpkg --print-architecture)" in',
        "  amd64) arch=x86_64; sha=fddb097a8ea197dc9beed9e4426ef99aded612a52df64581e079b6e8817e1d24 ;;",
        "  arm64) arch=aarch64; sha=ce999da382eac247be6bd000af1ee16f23a2d25e5906e7fd9a83e54c1ecf37c1 ;;",
        '  *) echo "no pinned AWS CLI build for $(dpkg --print-architecture)" >&2; exit 1 ;;',
        "esac",
        'prefix="${NPM_USER_PREFIX:-$HOME/.local}"',
        'case "$prefix" in *[[:space:]]*) echo "AWS CLI requires a prefix without whitespace" >&2; exit 1 ;; esac',
        'command -v unzip >/dev/null || { echo "AWS CLI requires unzip" >&2; exit 1; }',
        'tmp="$(mktemp -d)"',
        "trap 'rm -rf \"$tmp\"' EXIT",
        'curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-$arch-$version.zip" -o "$tmp/aws.zip"',
        'echo "$sha  $tmp/aws.zip" | sha256sum -c -',
        'unzip -q "$tmp/aws.zip" -d "$tmp"',
        'rm -rf "$prefix/lib/aws-cli/v2/$version"',
        '"$tmp/aws/install" --install-dir "$prefix/lib/aws-cli" --bin-dir "$prefix/bin" --update',
        'actual="$("$prefix/bin/aws" --version)"',
        'case "$actual" in "aws-cli/$version "*) ;; *) echo "AWS CLI does not report version $version" >&2; exit 1 ;; esac',
      ].join("\n"),
    ]),
    installUser: "sandbox",
    uninstallArgv: Object.freeze([
      "rm",
      "-rf",
      `${HARNESS_PREFIX_TOKEN}/bin/aws`,
      `${HARNESS_PREFIX_TOKEN}/bin/aws_completer`,
      `${HARNESS_PREFIX_TOKEN}/lib/aws-cli`,
    ]),
    docsPath: TOOLS_DOC,
  }),
  Object.freeze({
    id: "gws",
    title: "Google Workspace CLI",
    kind: "installable",
    binary: "gws",
    verifyArgv: commandCheck("gws"),
    versionArgv: Object.freeze(["gws", "--version"]),
    installArgv: Object.freeze([
      "bash",
      "-lc",
      [
        "set -e",
        "version=0.22.5",
        'case "$(dpkg --print-architecture)" in',
        "  amd64) arch=x86_64; sha=de78ecdbd2f1a84cca0063a7ecbc440240fc14b6ebccbb17f4646b792a8c5c1f ;;",
        "  arm64) arch=aarch64; sha=94490295d9580e1e88574e715a0a162991747d12d62f8c7b8dcc8268b6c1cea0 ;;",
        '  *) echo "no pinned Google Workspace CLI build for $(dpkg --print-architecture)" >&2; exit 1 ;;',
        "esac",
        'prefix="${NPM_USER_PREFIX:-$HOME/.local}"',
        'tmp="$(mktemp -d)"',
        "trap 'rm -rf \"$tmp\"' EXIT",
        'curl -fsSL "https://github.com/googleworkspace/cli/releases/download/v$version/google-workspace-cli-$arch-unknown-linux-gnu.tar.gz" -o "$tmp/gws.tar.gz"',
        'echo "$sha  $tmp/gws.tar.gz" | sha256sum -c -',
        'tar -xzf "$tmp/gws.tar.gz" -C "$tmp"',
        'install -d "$prefix/bin"',
        'install -m 0755 "$tmp/gws" "$prefix/bin/gws"',
        'actual="$("$prefix/bin/gws" --version)"',
        'test "${actual%%$\'\\n\'*}" = "gws $version"',
      ].join("\n"),
    ]),
    installUser: "sandbox",
    uninstallArgv: Object.freeze(["rm", "-rf", `${HARNESS_PREFIX_TOKEN}/bin/gws`]),
    docsPath: TOOLS_DOC,
  }),
]);

export function findTool(id: string): ToolEntry | undefined {
  return TOOL_CATALOG.find((t) => t.id === id);
}

export function toolIds(): string[] {
  return TOOL_CATALOG.map((t) => t.id);
}

export function installableToolIds(): string[] {
  return TOOL_CATALOG.filter((t) => t.installArgv !== undefined).map((t) => t.id);
}

export function hostOnlyToolIds(): string[] {
  return TOOL_CATALOG.filter((t) => t.hostOnly === true).map((t) => t.id);
}

export function resolveToolUninstallArgv(entry: ToolEntry, prefix: string): string[] | null {
  const argv = entry.uninstallArgv;
  return argv === null
    ? null
    : argv.map((part) => part.split(HARNESS_PREFIX_TOKEN).join(prefix));
}

export function resolveToolInstallArgv(entry: ToolEntry, host: boolean): string[] | undefined {
  const argv = host ? (entry.hostInstallArgv ?? entry.installArgv) : entry.installArgv;
  return argv === undefined ? undefined : [...argv];
}
