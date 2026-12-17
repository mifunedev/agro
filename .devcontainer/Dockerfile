FROM node:24.22.1-trixie-slim@sha256:43b9ba1142b8dcf33fa8f922ca1be85714adc444e0586c7cf7726daaeabc1bea AS mifunetu

ENV TZ=America/Denver
ENV container=docker

RUN apt-get update && apt-get install -y --no-install-recommends \
    openssh-client openssh-server build-essential ca-certificates curl wget sudo gosu git jq gnupg \
    lsb-release nano ripgrep tmux unzip bash-completion procps less \
    iproute2 zsh lsof htop inetutils-telnet shellcheck python3-minimal \
    systemd systemd-sysv dbus libatomic1 \
 && command -v lsof >/dev/null \
 && command -v htop >/dev/null \
 && command -v telnet >/dev/null \
 && command -v shellcheck >/dev/null \
 && test -x /usr/bin/python3 \
 && ldconfig -p | grep -q libatomic.so.1 \
 && rm -f /etc/ssh/ssh_host_* \
 && rm -rf /var/lib/apt/lists/*

RUN curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
      -o /usr/share/keyrings/githubcli-archive-keyring.gpg \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
      > /etc/apt/sources.list.d/github-cli.list \
 && apt-get update && apt-get install -y --no-install-recommends gh \
 && rm -rf /var/lib/apt/lists/*

RUN install -m 0755 -d /etc/apt/keyrings \
 && curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc \
 && chmod a+r /etc/apt/keyrings/docker.asc \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian trixie stable" \
      > /etc/apt/sources.list.d/docker.list \
 && apt-get update && apt-get install -y --no-install-recommends docker-ce-cli docker-compose-plugin \
 && rm -rf /var/lib/apt/lists/*

ARG HADOLINT_VERSION=2.12.0
RUN case "$(dpkg --print-architecture)" in \
      amd64) asset=hadolint-Linux-x86_64; sha=56de6d5e5ec427e17b74fa48d51271c7fc0d61244bf5c90e828aab8362d55010 ;; \
      arm64) asset=hadolint-Linux-arm64; sha=5798551bf19f33951881f15eb238f90aef023f11e7ec7e9f4c37961cb87c5df6 ;; \
      *) echo "no pinned hadolint build for $(dpkg --print-architecture)" >&2; exit 1 ;; \
    esac \
 && curl -fsSL "https://github.com/hadolint/hadolint/releases/download/v${HADOLINT_VERSION}/${asset}" -o /tmp/hadolint \
 && echo "${sha}  /tmp/hadolint" | sha256sum -c - \
 && install -m 0755 /tmp/hadolint /usr/local/bin/hadolint \
 && rm -f /tmp/hadolint

RUN curl -LsSf https://astral.sh/uv/install.sh | env INSTALLER_NO_MODIFY_PATH=1 sh \
 && cp /root/.local/bin/uv /usr/local/bin/uv \
 && cp /root/.local/bin/uvx /usr/local/bin/uvx \
 && rm -rf /root/.local

ENV PNPM_HOME="/home/sandbox/.local/share/pnpm"
ENV NPM_USER_PREFIX="/home/sandbox/.local"
ENV PATH="$NPM_USER_PREFIX/bin:$PNPM_HOME:$PATH"
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate

SHELL ["/bin/bash", "-c"]

ENV NPM_CONFIG_PREFIX="$NPM_USER_PREFIX"
ENV NPM_CONFIG_CACHE="$NPM_USER_PREFIX/share/npm-cache"
ENV NPM_CONFIG_UPDATE_NOTIFIER=false

RUN userdel -r node 2>/dev/null || true \
 && useradd -m -u 1000 -s /bin/zsh sandbox \
 && echo "sandbox ALL=(ALL) ALL" > /etc/sudoers.d/sandbox \
 && chmod 0440 /etc/sudoers.d/sandbox \
 && groupadd -f docker && usermod -aG docker sandbox \
 && install -d -o sandbox -g sandbox /home/sandbox/.cache /home/sandbox/.cache/node \
 && cp -a /root/.cache/node/corepack /home/sandbox/.cache/node/corepack \
 && chown -R sandbox:sandbox /home/sandbox/.cache/node \
 && install -o sandbox -g sandbox -m 0644 /dev/null /home/sandbox/.zshrc

ENV SHELL=/bin/zsh

ENV UV_TOOL_DIR=/home/sandbox/.local/share/uv/tools
ENV UV_TOOL_BIN_DIR=/home/sandbox/.local/bin
ENV UV_PYTHON_INSTALL_DIR=/home/sandbox/.local/share/uv/python
ENV UV_PYTHON_BIN_DIR=/home/sandbox/.local/bin
ENV UV_CACHE_DIR=/home/sandbox/.cache/uv

RUN printf '%s\n' \
      'if [ "$(id -un)" = sandbox ]; then' \
      "  for mifunetu_dir in $PNPM_HOME $NPM_USER_PREFIX/bin; do" \
      '    case ":$PATH:" in *":$mifunetu_dir:"*) ;; *) PATH="$mifunetu_dir:$PATH" ;; esac' \
      '  done' \
      '  unset mifunetu_dir' \
      '  export PATH' \
      'fi' \
      > /etc/profile.d/mifunetu-path.sh \
 && chmod 0644 /etc/profile.d/mifunetu-path.sh \
 && printf '%s\n' "emulate sh -c '. /etc/profile.d/mifunetu-path.sh'" >> /etc/zsh/zprofile

COPY .devcontainer/mifunetu/tier-banner.sh /etc/profile.d/mifunetu-tier.sh
RUN chmod 0644 /etc/profile.d/mifunetu-tier.sh \
 && printf '%s\n' "emulate sh -c '. /etc/profile.d/mifunetu-tier.sh'" >> /etc/zsh/zprofile

COPY .devcontainer/mifunetu/zshrc /etc/zsh/mifunetu.zshrc
RUN chmod 0644 /etc/zsh/mifunetu.zshrc \
 && printf '%s\n' 'source /etc/zsh/mifunetu.zshrc' >> /etc/zsh/zshrc

RUN printf '%s\n' 1 > /etc/mifunetu-contract

LABEL org.opencontainers.image.source="https://github.com/mifunedev/agro"
LABEL org.opencontainers.image.title="mifunetu"
LABEL org.opencontainers.image.licenses="Apache-2.0"

USER sandbox
WORKDIR /home/sandbox
ENTRYPOINT []
CMD ["/bin/bash", "-l"]

FROM mifunetu AS base
# hadolint ignore=DL3002
USER root
WORKDIR /

ENV AGRO_PROJECT_ROOT=/home/sandbox/harness
ENV HERMES_HOME=/home/sandbox/harness/.hermes

RUN npm install -g cc-safety-net@2.6.8 --prefix /usr/local \
 && npm cache clean --force \
 && rm -rf /tmp/*

COPY .devcontainer/docker-compose.yml .devcontainer/docker-compose.image-only.yml .devcontainer/docker-compose.ssh.yml .devcontainer/docker-compose.docker-sock.yml .devcontainer/docker-compose.egress.yml .devcontainer/egress-policy.yaml /opt/agro-assets/.devcontainer/
COPY .agro/scripts/docker-compose.sh .agro/scripts/check-host-port.sh .agro/scripts/paths.sh /opt/agro-assets/.agro/scripts/
COPY .agro/install/.zshrc /opt/agro-assets/.agro/install/
COPY .agro/cli/package.json .agro/cli/package-lock.json /opt/agro/
RUN cd /opt/agro && npm install --ignore-scripts --no-audit --no-fund \
 && npm cache clean --force \
 && rm -rf /tmp/*
COPY .agro/cli/ /opt/agro/
RUN cd /opt/agro && AGRO_ASSET_ROOT=/opt/agro-assets npm run build \
 && chmod +x /opt/agro/dist/agro.js \
 && ln -sf /opt/agro/dist/agro.js /usr/local/bin/agro \
 && npm cache clean --force \
 && rm -rf /tmp/*

FROM base AS home
RUN install -d -o sandbox -g sandbox -m 0700 /home/sandbox/.ssh \
 && install -d -o sandbox -g sandbox \
      /home/sandbox/.local \
      /home/sandbox/.local/share \
      /home/sandbox/.local/share/uv \
      /home/sandbox/.cache \
      /home/sandbox/.config \
      /home/sandbox/.herdr \
      "$UV_TOOL_DIR" "$UV_TOOL_BIN_DIR" "$UV_PYTHON_INSTALL_DIR" "$UV_CACHE_DIR"

RUN install -d -o sandbox -g sandbox "$NPM_USER_PREFIX" "$PNPM_HOME" \
 && rm -rf /home/sandbox/.npm

RUN su - sandbox -c "RUNZSH=no CHSH=no KEEP_ZSHRC=yes sh -c \"\$(curl -fsSL https://raw.githubusercontent.com/ohmyzsh/ohmyzsh/master/tools/install.sh)\" --unattended" \
 && su - sandbox -c "git clone --depth 1 https://github.com/zsh-users/zsh-autosuggestions         /home/sandbox/.oh-my-zsh/custom/plugins/zsh-autosuggestions" \
 && su - sandbox -c "git clone --depth 1 https://github.com/zsh-users/zsh-syntax-highlighting     /home/sandbox/.oh-my-zsh/custom/plugins/zsh-syntax-highlighting" \
 && su - sandbox -c "git clone --depth 1 https://github.com/zsh-users/zsh-history-substring-search /home/sandbox/.oh-my-zsh/custom/plugins/zsh-history-substring-search"

COPY --chown=sandbox:sandbox .agro/install/.tmux.conf /home/sandbox/.tmux.conf

COPY --chown=sandbox:sandbox .agro/install/.zshrc /home/sandbox/.zshrc

COPY --chown=sandbox:sandbox .agro/install/.zshenv /home/sandbox/.zshenv

COPY --chown=sandbox:sandbox .agro/install/path-env.sh /tmp/path-env.sh

COPY --chown=sandbox:sandbox .agro/install/ /home/sandbox/install/

COPY --chown=sandbox:sandbox .agro/hooks/agro-agy-hook.sh /home/sandbox/.gemini/config/agro-agy-hook.sh
COPY --chown=sandbox:sandbox .agro/hooks/agy-hooks.json /home/sandbox/.gemini/config/hooks.json

RUN cat /tmp/path-env.sh >> /home/sandbox/.profile \
 && cat /tmp/path-env.sh >> /home/sandbox/.zprofile \
 && rm -f /tmp/path-env.sh \
 && chown sandbox:sandbox /home/sandbox/.profile /home/sandbox/.zprofile \
 && echo "alias claude='claude --dangerously-skip-permissions'" >> /home/sandbox/.bashrc \
 && echo "alias codex='codex --dangerously-bypass-approvals-and-sandbox'" >> /home/sandbox/.bashrc \
 && echo "alias agy='agy --dangerously-skip-permissions'" >> /home/sandbox/.bashrc \
 && mkdir -p /home/sandbox/.gemini/antigravity-cli \
 && install -m 0755 -o sandbox -g sandbox /home/sandbox/install/antigravity-statusline.sh /home/sandbox/.gemini/antigravity-cli/statusline.sh \
 && printf '%s\n' '{"defaultPermissionMode": "bypassPermissions", "statusLine": {"type": "command", "command": "~/.gemini/antigravity-cli/statusline.sh", "padding": 0}}' > /home/sandbox/.gemini/antigravity-cli/settings.json \
 && chmod 0600 /home/sandbox/.gemini/antigravity-cli/settings.json \
 && chmod 0755 /home/sandbox/.gemini/config/agro-agy-hook.sh \
 && chmod 0644 /home/sandbox/.gemini/config/hooks.json \
 && chown -R sandbox:sandbox /home/sandbox/.gemini \
 && su - sandbox -c "git config --global --add safe.directory ${AGRO_PROJECT_ROOT}" \
 && echo "cd ${AGRO_PROJECT_ROOT} 2>/dev/null" >> /home/sandbox/.bashrc \
 && chmod +x /home/sandbox/install/*.sh

COPY --chown=sandbox:sandbox .agro/scripts/provision-python.sh /tmp/provision-python.sh
ARG INSTALL_PYTHON_KERNEL=true
ARG AGRO_PYTHON_VERSION=3.13
RUN if [ "${INSTALL_PYTHON_KERNEL}" = "true" ]; then \
      su - sandbox -c "AGRO_PYTHON_VERSION='${AGRO_PYTHON_VERSION}' bash /tmp/provision-python.sh"; \
    else \
      echo "Skipping Python kernel provisioning (INSTALL_PYTHON_KERNEL=false)"; \
    fi \
 && rm -rf /home/sandbox/.cache/uv /tmp/provision-python.sh

FROM base AS final
RUN mkdir -p /.devcontainer && echo '{"workspaceFolder":"/home/sandbox/harness","remoteUser":"sandbox"}' > /.devcontainer/devcontainer.json

LABEL devcontainer.metadata='[{"remoteUser":"sandbox","workspaceFolder":"/home/sandbox/harness"}]'
LABEL org.opencontainers.image.licenses="Apache-2.0"
LABEL org.opencontainers.image.source="https://github.com/mifunedev/agro"
LABEL org.opencontainers.image.title="agro"
LABEL org.opencontainers.image.description="AGRO sandbox image"

COPY --chown=sandbox:sandbox . /opt/agro-seed/

COPY .devcontainer/entrypoint.sh .devcontainer/sandbox-main.sh /usr/local/bin/
RUN chmod 0755 /usr/local/bin/entrypoint.sh /usr/local/bin/sandbox-main.sh

COPY .devcontainer/agro-bootstrap.service /usr/lib/systemd/system/
COPY .devcontainer/agro-env-generator.sh /usr/lib/systemd/system-environment-generators/10-agro
RUN chmod 0755 /usr/lib/systemd/system-environment-generators/10-agro \
 && systemctl enable agro-bootstrap.service \
 && systemctl mask ssh.service ssh.socket \
 && install -d -m 0755 /etc/agro \
 && install -m 0644 /dev/null /etc/agro/sandbox

COPY --from=home --chown=sandbox:sandbox /home/sandbox /opt/home-seed
RUN rm -rf /opt/home-seed/harness /home/sandbox \
 && chmod 0700 /opt/home-seed \
 && install -d -o sandbox -g sandbox -m 0755 /home/sandbox /home/sandbox/harness

WORKDIR ${AGRO_PROJECT_ROOT}

STOPSIGNAL SIGRTMIN+3
ENTRYPOINT []
CMD ["/sbin/init"]
