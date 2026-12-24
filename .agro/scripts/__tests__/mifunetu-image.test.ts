import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const dockerfile = readFileSync(path.join(repoRoot, ".devcontainer/Dockerfile"), "utf8");
const tierBanner = readFileSync(path.join(repoRoot, ".devcontainer/mifunetu/tier-banner.sh"), "utf8");
const systemZshrcPath = path.join(repoRoot, ".devcontainer/mifunetu/zshrc");
const systemZshrc = existsSync(systemZshrcPath) ? readFileSync(systemZshrcPath, "utf8") : "";
const agroZshrc = readFileSync(path.join(repoRoot, ".agro/install/.zshrc"), "utf8");

function stage(name: string): string[] {
  const lines = dockerfile.split("\n");
  const start = lines.findIndex((line) => new RegExp(`^FROM \\S+ AS ${name}$`).test(line));
  expect(start).toBeGreaterThanOrEqual(0);
  const next = lines.findIndex((line, index) => index > start && /^FROM\s/.test(line));
  return lines.slice(start, next === -1 ? lines.length : next);
}

function instructions(lines: string[]): string[] {
  return lines.filter((line) => line.trim() !== "" && !/^\s/.test(line) && !line.startsWith("#"));
}

const mifunetu = stage("mifunetu");
const mifunetuText = mifunetu.join("\n");
const base = stage("base");
const baseText = base.join("\n");

describe("mifunetu image stage", () => {
  it("is the first stage, built from the pinned Node 24 Trixie slim image", () => {
    const firstFrom = dockerfile.split("\n").find((line) => /^FROM\s/.test(line));
    expect(firstFrom).toBe(
      "FROM node:24.22.1-trixie-slim@sha256:43b9ba1142b8dcf33fa8f922ca1be85714adc444e0586c7cf7726daaeabc1bea AS mifunetu",
    );
  });

  it.each([
    ["the apt tool set", "apt-get install -y --no-install-recommends \\"],
    ["gh", "install -y --no-install-recommends gh"],
    ["the docker CLI and compose plugin", "docker-ce-cli docker-compose-plugin"],
    ["hadolint 2.12.0", "ARG HADOLINT_VERSION=2.12.0"],
    ["uv", "https://astral.sh/uv/install.sh"],
    ["pnpm 10.33.0", "corepack prepare pnpm@10.33.0 --activate"],
    ["the timezone", "ENV TZ=America/Denver"],
    ["PNPM_HOME", 'ENV PNPM_HOME="/home/${AGRO_NODE_USER}/.local/share/pnpm"'],
    ["NPM_USER_PREFIX", 'ENV NPM_USER_PREFIX="/home/${AGRO_NODE_USER}/.local"'],
    ["PATH", 'ENV PATH="$NPM_USER_PREFIX/bin:$PNPM_HOME:$PATH"'],
    ["COREPACK_ENABLE_DOWNLOAD_PROMPT", "ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0"],
    ["the root corepack cache copied to the node user", 'cp -a /root/.cache/node/corepack "/home/${AGRO_NODE_USER}/.cache/node/corepack"'],
    ["node user ownership of its corepack cache", 'chown -R "${AGRO_NODE_USER}:${AGRO_NODE_USER}" "/home/${AGRO_NODE_USER}/.cache/node"'],
    ["the license label", 'LABEL org.opencontainers.image.licenses="Apache-2.0"'],
    ["NPM_CONFIG_PREFIX", 'ENV NPM_CONFIG_PREFIX="$NPM_USER_PREFIX"'],
    ["NPM_CONFIG_CACHE inside the npm prefix", 'ENV NPM_CONFIG_CACHE="$NPM_USER_PREFIX/share/npm-cache"'],
    ["NPM_CONFIG_UPDATE_NOTIFIER", "ENV NPM_CONFIG_UPDATE_NOTIFIER=false"],
    ["UV_TOOL_DIR", "ENV UV_TOOL_DIR=/home/${AGRO_NODE_USER}/.local/share/uv/tools"],
    ["UV_TOOL_BIN_DIR", "ENV UV_TOOL_BIN_DIR=/home/${AGRO_NODE_USER}/.local/bin"],
    ["UV_PYTHON_INSTALL_DIR", "ENV UV_PYTHON_INSTALL_DIR=/home/${AGRO_NODE_USER}/.local/share/uv/python"],
    ["UV_PYTHON_BIN_DIR", "ENV UV_PYTHON_BIN_DIR=/home/${AGRO_NODE_USER}/.local/bin"],
    ["UV_CACHE_DIR", "ENV UV_CACHE_DIR=/home/${AGRO_NODE_USER}/.cache/uv"],
    ["the bash shell", 'SHELL ["/bin/bash", "-c"]'],
    ["removal of the node user", "userdel -r node"],
    ["the node user with uid 1000, home /home/<user>, and zsh", 'useradd -m -u 1000 -s /bin/zsh "${AGRO_NODE_USER}"'],
    ["the /home/sandbox compatibility symlink", 'ln -s "/home/${AGRO_NODE_USER}" /home/sandbox'],
    ["the node user sudoers file", '"/etc/sudoers.d/${AGRO_NODE_USER}"'],
    ["docker group membership", 'usermod -aG docker "${AGRO_NODE_USER}"'],
    ["an empty node-user-owned .zshrc", 'install -o "${AGRO_NODE_USER}" -g "${AGRO_NODE_USER}" -m 0644 /dev/null "/home/${AGRO_NODE_USER}/.zshrc"'],
    ["the node user label", 'LABEL agro.node.user="${AGRO_NODE_USER}"'],
    ["the zsh login PATH fragment", `printf '%s\\n' "emulate sh -c '. /etc/profile.d/mifunetu-path.sh'" >> /etc/zsh/zprofile`],
    ["the tier banner", "COPY .devcontainer/mifunetu/tier-banner.sh /etc/profile.d/mifunetu-tier.sh"],
    ["the tier banner mode", "chmod 0644 /etc/profile.d/mifunetu-tier.sh"],
    ["the zsh login tier banner", `printf '%s\\n' "emulate sh -c '. /etc/profile.d/mifunetu-tier.sh'" >> /etc/zsh/zprofile`],
    ["the source label", 'LABEL org.opencontainers.image.source="https://github.com/mifunedev/agro"'],
    ["the title label", 'LABEL org.opencontainers.image.title="mifunetu"'],
  ])("holds %s", (_, text) => {
    expect(mifunetuText).toContain(text);
  });

  it("writes the integer baselayer contract to /etc/mifunetu-contract", () => {
    const writes = mifunetu.filter((line) => line.includes("/etc/mifunetu-contract"));
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatch(/^RUN printf '%s\\n' [1-9][0-9]* > \/etc\/mifunetu-contract$/);
  });

  it("sets the container marker before the first apt-get install", () => {
    const marker = mifunetu.indexOf("ENV container=docker");
    const firstInstall = mifunetu.findIndex((line) => line.includes("apt-get install"));
    expect(marker).toBeGreaterThan(0);
    expect(firstInstall).toBeGreaterThan(marker);
    expect(dockerfile.match(/^ENV container=docker$/gm)).toHaveLength(1);
  });

  it.each(["/opt/agro", "agro-assets", "cc-safety-net", "AGRO_", "HERMES_HOME"])(
    "contains no agro string %s",
    (text) => {
      expect(mifunetuText.replaceAll("AGRO_NODE_USER", "")).not.toContain(text);
      expect(tierBanner).not.toContain(text);
      expect(systemZshrc).not.toContain(text);
    },
  );

  it("sets SHELL to the login shell of the node user after it creates the user", () => {
    const useradd = mifunetu.findIndex((line) => line.includes('useradd -m -u 1000 -s /bin/zsh "${AGRO_NODE_USER}"'));
    expect(useradd).toBeGreaterThan(0);
    expect(mifunetu.indexOf("ENV SHELL=/bin/zsh")).toBeGreaterThan(useradd);
    expect(dockerfile.match(/^ENV SHELL=/gm)).toHaveLength(1);
  });

  it("names agro in any letter case only in the source label, the node user label, and the node user argument", () => {
    expect(mifunetu.map((line) => line.replaceAll("AGRO_NODE_USER", "")).filter((line) => /agro/i.test(line))).toEqual([
      'LABEL org.opencontainers.image.source="https://github.com/mifunedev/agro"',
      'LABEL agro.node.user="${}"',
    ]);
  });

  it("defines the node user once, as mifune, before the first stage", () => {
    const lines = dockerfile.split("\n");
    const firstFrom = lines.findIndex((line) => /^FROM\s/.test(line));
    expect(lines.slice(0, firstFrom).filter((line) => line.trim() !== "")).toEqual(["ARG AGRO_NODE_USER=mifune"]);
    expect(dockerfile.match(/AGRO_NODE_USER=/g)).toEqual(["AGRO_NODE_USER="]);
    expect(dockerfile.split("\n").filter((line) => /\bmifune\b/.test(line))).toEqual(["ARG AGRO_NODE_USER=mifune"]);
  });

  it.each(["mifunetu", "base", "home", "final"])("redeclares the node user argument in the %s stage before its first use", (name) => {
    const lines = stage(name);
    const declared = lines.indexOf("ARG AGRO_NODE_USER");
    const firstUse = lines.findIndex((line) => line.includes("${AGRO_NODE_USER}"));
    expect(declared).toBeGreaterThan(0);
    expect(firstUse).toBeGreaterThan(declared);
  });

  it("creates no account named sandbox and keeps /home/sandbox only as a symlink", () => {
    expect(dockerfile).not.toMatch(/\b(useradd|adduser|groupadd|usermod)\b[^\n]*\bsandbox\b/);
    expect(dockerfile).not.toMatch(/\bsandbox:sandbox\b|-o sandbox\b|su - sandbox\b|^USER sandbox$|gosu sandbox\b/m);
    expect(dockerfile.match(/\/home\/sandbox\b/g)).toEqual(["/home/sandbox"]);
    expect(mifunetuText).toContain('ln -s "/home/${AGRO_NODE_USER}" /home/sandbox');
  });

  it("creates the symlink in the layer that creates the user", () => {
    const layer = mifunetuText.slice(mifunetuText.indexOf("RUN userdel -r node"));
    const end = layer.indexOf("\n\n");
    const run = layer.slice(0, end);
    expect(run.indexOf("ln -s")).toBeGreaterThan(run.indexOf("useradd"));
  });

  it("sources the tier banner after the PATH fragment in zsh login shells", () => {
    const pathLine = mifunetuText.indexOf(`/etc/profile.d/mifunetu-path.sh'" >> /etc/zsh/zprofile`);
    const tierLine = mifunetuText.indexOf(`/etc/profile.d/mifunetu-tier.sh'" >> /etc/zsh/zprofile`);
    expect(pathLine).toBeGreaterThan(0);
    expect(tierLine).toBeGreaterThan(pathLine);
  });

  it("removes the build-time SSH host keys in the layer that installs openssh-server", () => {
    const starts = mifunetu.flatMap((line, index) => (line.trim() !== "" && !/^\s/.test(line) ? [index] : []));
    const layers = starts.map((start, index) => mifunetu.slice(start, starts[index + 1]).join("\n"));
    const sshLayer = layers.filter((text) => text.includes("openssh-server"));
    expect(sshLayer).toHaveLength(1);
    expect(sshLayer[0]).toContain(" && rm -f /etc/ssh/ssh_host_* \\");
    expect(sshLayer[0].indexOf("rm -f /etc/ssh/ssh_host_*")).toBeGreaterThan(sshLayer[0].indexOf("apt-get install"));
  });

  it("keeps three apt layers with one apt-get update each", () => {
    const starts = mifunetu.flatMap((line, index) => (line.trim() !== "" && !/^\s/.test(line) ? [index] : []));
    const aptRuns = starts
      .map((start, index) => mifunetu.slice(start, starts[index + 1]).join("\n"))
      .filter((text) => text.startsWith("RUN ") && text.includes("apt-get"));
    expect(aptRuns).toHaveLength(3);
    for (const text of aptRuns) {
      expect(text.match(/apt-get update/g)).toHaveLength(1);
    }
  });

  it("installs no second JavaScript runtime", () => {
    expect(dockerfile).not.toMatch(/\bb[u]n\b/i);
  });

  it("ends as the node user in the home directory with no entrypoint and a login shell as the default command", () => {
    expect(instructions(mifunetu).slice(-4)).toEqual([
      "USER ${AGRO_NODE_USER}",
      "WORKDIR /home/${AGRO_NODE_USER}",
      "ENTRYPOINT []",
      'CMD ["/bin/bash", "-l"]',
    ]);
    expect(mifunetu.filter((line) => /^(CMD|ENTRYPOINT)\b/.test(line))).toEqual([
      "ENTRYPOINT []",
      'CMD ["/bin/bash", "-l"]',
    ]);
  });

  it("adds the node user bin directories to PATH only for login shells of the node user through /etc/profile.d", () => {
    expect(mifunetuText).toContain("> /etc/profile.d/mifunetu-path.sh");
    expect(mifunetuText).toContain(`"if [ \\"\\$(id -un)\\" = \${AGRO_NODE_USER} ]; then"`);
    expect(mifunetuText).not.toContain(`'if [ "$(id -u)" = 1000 ]; then'`);
    expect(mifunetuText).toContain('"  for mifunetu_dir in $PNPM_HOME $NPM_USER_PREFIX/bin; do"');
    expect(mifunetuText).toContain(`'    case ":$PATH:" in *":$mifunetu_dir:"*) ;; *) PATH="$mifunetu_dir:$PATH" ;; esac'`);
    expect(mifunetuText).toContain("'  export PATH'");
    expect(mifunetuText).toContain("'fi'");
    expect(mifunetuText).toContain("chmod 0644 /etc/profile.d/mifunetu-path.sh");
    const fragment = mifunetuText.slice(
      mifunetuText.indexOf("RUN printf '%s\\n'"),
      mifunetuText.indexOf("> /etc/profile.d/mifunetu-path.sh"),
    );
    expect(fragment).not.toContain("/home/sandbox");
  });

  it("sets no shared COREPACK_HOME and fetches pnpm only once", () => {
    expect(dockerfile).not.toContain("COREPACK_HOME");
    expect(dockerfile.match(/corepack prepare/g)).toEqual(["corepack prepare"]);
  });

  it("keeps the root corepack cache, so root also resolves the pin without a download", () => {
    expect(dockerfile).not.toMatch(/\b(mv|rm -rf?)\s+\/root\/\.cache\/node\/corepack\b/);
  });

  it("gives uid 1000 no path under /usr/local", () => {
    expect(dockerfile).not.toMatch(/chown\b[^\n]*\b(1000|sandbox|AGRO_NODE_USER)\b[^\n]*\/usr\/local/);
    expect(dockerfile).not.toMatch(/chown\b[^\n]*\b(1000|sandbox|AGRO_NODE_USER)\b[^\n]*\$COREPACK/);
  });

  it("keeps the literal corepack pnpm pin as the only pin in the Dockerfile", () => {
    expect(dockerfile.match(/corepack prepare pnpm@/g)).toEqual(["corepack prepare pnpm@"]);
    expect(dockerfile.match(/pnpm@\d+\.\d+\.\d+/g)).toEqual(["pnpm@10.33.0"]);
  });
});

describe("mifunetu system zsh default", () => {
  it("ships the default as a file in the mifunetu directory", () => {
    expect(existsSync(systemZshrcPath)).toBe(true);
    expect(systemZshrc.trim()).not.toBe("");
  });

  it("contains no agro string in any letter case", () => {
    expect(systemZshrc).not.toMatch(/agro/i);
  });

  it("is copied into /etc/zsh and sourced from the end of the Debian /etc/zsh/zshrc", () => {
    expect(mifunetuText).toContain("COPY .devcontainer/mifunetu/zshrc /etc/zsh/mifunetu.zshrc");
    expect(mifunetuText).toContain("chmod 0644 /etc/zsh/mifunetu.zshrc");
    expect(mifunetuText).toContain(`printf '%s\\n' 'source /etc/zsh/mifunetu.zshrc' >> /etc/zsh/zshrc`);
    expect(mifunetuText).not.toMatch(/[^>]>\s*\/etc\/zsh\/zshrc\b/);
    expect(mifunetuText).not.toMatch(/^COPY \S+ \/etc\/zsh\/zshrc$/m);
  });

  it("is not sourced from a startup file that zsh reads after the user ~/.zshrc or in non-interactive shells", () => {
    expect(mifunetuText).not.toMatch(/mifunetu\.zshrc[^\n]*>>\s*\/etc\/zsh\/(zlogin|zshenv|zprofile)/);
  });

  it("reuses the vcs_info setup, PROMPT, RPROMPT, history, and key map of the agro .zshrc verbatim", () => {
    const agroLines = agroZshrc.split("\n");
    const reused = agroLines.slice(agroLines.indexOf("autoload -Uz vcs_info"), agroLines.indexOf("bindkey -e") + 1).join("\n");
    expect(reused).toContain("PROMPT='%B%F{green}%n@%m%f%b:%B%F{blue}%~%f%b$ '");
    expect(reused).toContain("RPROMPT='${_sandbox_prompt}${vcs_info_msg_0_}'");
    expect(systemZshrc).toContain(reused);
  });

  it("puts the user, the node name, the path, and the git branch in a colored prompt", () => {
    expect(systemZshrc).toContain("setopt PROMPT_SUBST");
    expect(systemZshrc).toMatch(/^PROMPT='[^'\n]*%F\{[a-z]+\}%n@%m%f[^'\n]*%F\{[a-z]+\}%~%f[^'\n]*'$/m);
    expect(systemZshrc).toContain("zstyle ':vcs_info:git:*' formats       '(%F{yellow}%b%f %F{244}@%i%f)'");
    expect(systemZshrc).toContain("precmd() { vcs_info }");
  });

  it("runs compinit without an interactive prompt", () => {
    expect(systemZshrc.split("\n")[0]).toBe("autoload -Uz compinit && compinit -i");
    expect(systemZshrc.match(/\bcompinit\b(?!\s+-i)/g)).toEqual(["compinit"]);
  });

  it("colors ls and grep through dircolors", () => {
    expect(systemZshrc).toContain('eval "$(dircolors -b)"');
    expect(systemZshrc).toContain("alias ls='ls --color=auto'");
    expect(systemZshrc).toContain("alias grep='grep --color=auto'");
  });

  const localeOkLine = "_locale_ok() { [[ -z $(LC_ALL=$1 locale 2>&1 >/dev/null) ]] }";
  const langLine = "[[ -n $LANG ]] && _locale_ok $LANG || export LANG=C.UTF-8";
  const lcAllLine = "[[ -z $LC_ALL ]] || _locale_ok $LC_ALL || export LC_ALL=C.UTF-8";
  const zshrcLines = () => systemZshrc.split("\n");

  it("defines _locale_ok as a locale check that prints no error for a supported name", () => {
    expect(zshrcLines()).toContain(localeOkLine);
  });

  it("replaces an empty or unsupported LANG with C.UTF-8", () => {
    expect(zshrcLines()).toContain(langLine);
  });

  it("replaces an unsupported LC_ALL with C.UTF-8 and keeps an empty LC_ALL empty", () => {
    expect(zshrcLines()).toContain(lcAllLine);
  });

  it("removes _locale_ok after the LC_ALL line", () => {
    const lines = zshrcLines();
    expect(lines.indexOf("unfunction _locale_ok")).toBeGreaterThan(lines.indexOf(lcAllLine));
    expect(lines.indexOf(lcAllLine)).toBeGreaterThan(-1);
  });

  const lcCategories = [
    "LC_CTYPE",
    "LC_NUMERIC",
    "LC_TIME",
    "LC_COLLATE",
    "LC_MONETARY",
    "LC_MESSAGES",
    "LC_PAPER",
    "LC_NAME",
    "LC_ADDRESS",
    "LC_TELEPHONE",
    "LC_MEASUREMENT",
    "LC_IDENTIFICATION",
  ];
  const lcLoopLine = `for _lc in ${lcCategories.join(" ")}; do`;
  const lcBodyLine = "  [[ -z ${(P)_lc} ]] || _locale_ok ${(P)_lc} || unset $_lc";

  it("loops over exactly the twelve LC_* categories and not LC_ALL", () => {
    const loopLine = zshrcLines().find((line) => line.startsWith("for _lc in "));
    expect(loopLine).toBe(lcLoopLine);
    const names = loopLine!.replace(/^for _lc in /, "").replace(/; do$/, "").split(" ");
    expect(names).toEqual(lcCategories);
    expect(names).not.toContain("LC_ALL");
  });

  it("unsets an unsupported LC_* value, keeps an empty one, and then unsets _lc", () => {
    const lines = zshrcLines();
    const loopIndex = lines.indexOf(lcLoopLine);
    expect(loopIndex).toBeGreaterThan(-1);
    expect(lines[loopIndex + 1]).toBe(lcBodyLine);
    expect(lines[loopIndex + 2]).toBe("done");
    expect(lines[loopIndex + 3]).toBe("unset _lc");
  });

  it("checks the LC_* categories after the LC_ALL line and before _locale_ok is removed", () => {
    const lines = zshrcLines();
    const loopIndex = lines.indexOf(lcLoopLine);
    expect(lines.indexOf(lcAllLine)).toBeGreaterThan(-1);
    expect(loopIndex).toBeGreaterThan(lines.indexOf(lcAllLine));
    expect(lines.indexOf("unfunction _locale_ok")).toBeGreaterThan(lines.indexOf("unset _lc"));
    expect(lines.indexOf("unset _lc")).toBeGreaterThan(loopIndex);
  });

  it("sets the locale before TERM", () => {
    const lines = zshrcLines();
    const termIndex = lines.indexOf("[[ -n $TERM && $TERM != xterm ]] || export TERM=xterm-256color");
    expect(termIndex).toBeGreaterThan(-1);
    for (const line of [localeOkLine, langLine, lcAllLine, lcLoopLine, lcBodyLine, "unset _lc", "unfunction _locale_ok"]) {
      expect(lines.indexOf(line)).toBeGreaterThan(-1);
      expect(lines.indexOf(line)).toBeLessThan(termIndex);
    }
  });

  it("checks the locale only at shell start and not from precmd or the prompt", () => {
    const lines = zshrcLines();
    const precmdLines = lines.filter((line) => line.includes("precmd"));
    expect(precmdLines).toEqual(["precmd() { vcs_info }"]);
    for (const line of precmdLines) expect(line).not.toContain("locale");
    const promptLines = lines.filter((line) => /^R?PROMPT=/.test(line));
    expect(promptLines.length).toBeGreaterThan(0);
    for (const line of promptLines) expect(line).not.toContain("locale");
  });

  it("sets TERM to xterm-256color when TERM is empty or xterm", () => {
    expect(systemZshrc).toContain("[[ -n $TERM && $TERM != xterm ]] || export TERM=xterm-256color");
    expect(systemZshrc).not.toContain("[[ -n $TERM ]] || export TERM=xterm-256color");
  });

  it("sets COLORTERM only when it is unset", () => {
    expect(systemZshrc).toContain("[[ -n $COLORTERM ]] || export COLORTERM=truecolor");
  });

  it("exports no unconditional locale or terminal value and sets LC_ALL only in the guarded LC_ALL line", () => {
    expect(systemZshrc).not.toMatch(/^export (LANG|LC_ALL|TERM|COLORTERM)=/m);
    expect(systemZshrc.match(/export LC_ALL=\S*/g)).toEqual(["export LC_ALL=C.UTF-8"]);
    expect(zshrcLines().filter((line) => line.includes("export LC_ALL="))).toEqual([lcAllLine]);
  });

  it.each([
    ["the coding-harness aliases", /^alias (claude|codex|agy)=/m],
    ["the harness directory change", /^cd /m],
    ["a banner source", /banner/],
    ["the Herdr clipboard switch", /PI_CLIPBOARD_OSC52/],
  ])("does not copy %s from the agro .zshrc", (_, pattern) => {
    expect(systemZshrc).not.toMatch(pattern);
  });

  it("leaves the agro .zshrc banner in place, and the home stage still installs that .zshrc as the user ~/.zshrc", () => {
    expect(agroZshrc).toContain('source "${AGRO_PROJECT_ROOT:-$HOME/harness}/.agro/install/banner.sh" 2>/dev/null');
    expect(stage("home").join("\n")).toContain(
      "COPY --chown=${AGRO_NODE_USER}:${AGRO_NODE_USER} .agro/install/.zshrc /home/${AGRO_NODE_USER}/.zshrc",
    );
  });
});

describe("base stage on mifunetu", () => {
  it("starts from mifunetu and switches back to root under a scoped DL3002 directive", () => {
    expect(instructions(base).slice(0, 2)).toEqual(["FROM mifunetu AS base", "USER root"]);
    expect(base.slice(0, 3)).toEqual(["FROM mifunetu AS base", "# hadolint ignore=DL3002", "USER root"]);
    expect(dockerfile.match(/hadolint ignore=DL3002/g)).toHaveLength(1);
  });

  it("does not ignore DL3002 for the whole Dockerfile", () => {
    expect(readFileSync(path.join(repoRoot, ".hadolint.yaml"), "utf8")).not.toContain("DL3002");
  });

  it("does not set the container marker, which it inherits from mifunetu", () => {
    expect(baseText).not.toContain("container=docker");
  });

  it.each([
    "ENV AGRO_PROJECT_ROOT=",
    "ENV HERMES_HOME=",
    "npm install -g cc-safety-net@2.6.8 --prefix /usr/local",
    "/opt/agro-assets/",
    "COPY .agro/cli/ /opt/agro/",
    "npm run build",
    "ln -sf /opt/agro/dist/agro.js /usr/local/bin/agro",
  ])("holds the agro addition %s", (text) => {
    expect(baseText).toContain(text);
  });

  it.each([
    "apt-get",
    "HADOLINT_VERSION",
    "astral.sh",
    "corepack prepare",
    "useradd",
    "ENV TZ=",
    "ENV PNPM_HOME",
    "ENV NPM_CONFIG_PREFIX",
    "ENV UV_",
    "SHELL ",
  ])("does not repeat the general layer %s", (text) => {
    expect(baseText).not.toContain(text);
  });

  it("installs the agro CLI dependencies before it copies the CLI source", () => {
    const steps = [
      "COPY .agro/cli/package.json .agro/cli/package-lock.json /opt/agro/",
      "npm install --ignore-scripts --no-audit --no-fund",
      "COPY .agro/cli/ /opt/agro/",
      "npm run build",
    ];
    const positions = steps.map((step) => baseText.indexOf(step));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });
});

describe("final stage", () => {
  const finalText = stage("final").join("\n").replaceAll("${AGRO_NODE_USER}", "mifune");

  it("keeps the systemd init command and an empty entrypoint", () => {
    const final = instructions(stage("final"));
    expect(final.slice(-2)).toEqual(["ENTRYPOINT []", 'CMD ["/sbin/init"]']);
  });

  it("names remoteUser mifune and workspaceFolder /home/mifune/harness in the devcontainer.metadata label", () => {
    const label = /^LABEL devcontainer\.metadata="((?:[^"\\]|\\.)*)"$/m.exec(finalText);
    expect(label).not.toBeNull();
    expect(JSON.parse(label![1].replaceAll('\\"', '"'))).toEqual([
      { remoteUser: "mifune", workspaceFolder: "/home/mifune/harness" },
    ]);
  });

  it("writes remoteUser mifune and workspaceFolder /home/mifune/harness to the image devcontainer.json", () => {
    expect(finalText).toContain(
      'echo "{\\"workspaceFolder\\":\\"/home/mifune/harness\\",\\"remoteUser\\":\\"mifune\\"}" > /.devcontainer/devcontainer.json',
    );
  });

  it("seeds the home of the node user", () => {
    expect(finalText).toContain("COPY --from=home --chown=mifune:mifune /home/mifune /opt/home-seed");
    expect(finalText).toContain('install -d -o "mifune" -g "mifune" -m 0755 "/home/mifune" "/home/mifune/harness"');
  });
});

describe("devcontainer.json", () => {
  it("names remoteUser mifune and workspaceFolder /home/mifune/harness", () => {
    const config = JSON.parse(readFileSync(path.join(repoRoot, ".devcontainer/devcontainer.json"), "utf8"));
    expect(config.remoteUser).toBe("mifune");
    expect(config.workspaceFolder).toBe("/home/mifune/harness");
  });
});

describe("docker build context", () => {
  it("excludes every nested node_modules directory", () => {
    const ignore = readFileSync(path.join(repoRoot, ".dockerignore"), "utf8").split("\n");
    expect(ignore).toContain("**/node_modules/");
  });
});
