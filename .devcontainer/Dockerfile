ARG AGRO_NODE_USER=mifune

FROM node:24.22.1-trixie-slim@sha256:43b9ba1142b8dcf33fa8f922ca1be85714adc444e0586c7cf7726daaeabc1bea AS mifunetu
ARG AGRO_NODE_USER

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

ENV PNPM_HOME="/home/${AGRO_NODE_USER}/.local/share/pnpm"
ENV NPM_USER_PREFIX="/home/${AGRO_NODE_USER}/.local"
ENV PATH="$NPM_USER_PREFIX/bin:$PNPM_HOME:$PATH"
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate

SHELL ["/bin/bash", "-c"]

ENV NPM_CONFIG_PREFIX="$NPM_USER_PREFIX"
ENV NPM_CONFIG_CACHE="$NPM_USER_PREFIX/share/npm-cache"
ENV NPM_CONFIG_UPDATE_NOTIFIER=false

RUN userdel -r node 2>/dev/null || true \
 && useradd -m -u 1000 -s /bin/zsh "${AGRO_NODE_USER}" \
 && ln -s "/home/${AGRO_NODE_USER}" /home/sandbox \
 && echo "${AGRO_NODE_USER} ALL=(ALL) ALL" > "/etc/sudoers.d/${AGRO_NODE_USER}" \
 && chmod 0440 "/etc/sudoers.d/${AGRO_NODE_USER}" \
 && groupadd -f docker && usermod -aG docker "${AGRO_NODE_USER}" \
 && install -d -o "${AGRO_NODE_USER}" -g "${AGRO_NODE_USER}" "/home/${AGRO_NODE_USER}/.cache" "/home/${AGRO_NODE_USER}/.cache/node" \
 && cp -a /root/.cache/node/corepack "/home/${AGRO_NODE_USER}/.cache/node/corepack" \
 && chown -R "${AGRO_NODE_USER}:${AGRO_NODE_USER}" "/home/${AGRO_NODE_USER}/.cache/node" \
 && install -o "${AGRO_NODE_USER}" -g "${AGRO_NODE_USER}" -m 0644 /dev/null "/home/${AGRO_NODE_USER}/.zshrc"

ENV SHELL=/bin/zsh

ENV UV_TOOL_DIR=/home/${AGRO_NODE_USER}/.local/share/uv/tools
ENV UV_TOOL_BIN_DIR=/home/${AGRO_NODE_USER}/.local/bin
ENV UV_PYTHON_INSTALL_DIR=/home/${AGRO_NODE_USER}/.local/share/uv/python
ENV UV_PYTHON_BIN_DIR=/home/${AGRO_NODE_USER}/.local/bin
ENV UV_CACHE_DIR=/home/${AGRO_NODE_USER}/.cache/uv

RUN printf '%s\n' \
      "if [ \"\$(id -un)\" = ${AGRO_NODE_USER} ]; then" \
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
LABEL agro.node.user="${AGRO_NODE_USER}"

USER ${AGRO_NODE_USER}
WORKDIR /home/${AGRO_NODE_USER}
ENTRYPOINT []
CMD ["/bin/bash", "-l"]

FROM mifunetu AS base
# hadolint ignore=DL3002
USER root
WORKDIR /
ARG AGRO_NODE_USER

ENV AGRO_PROJECT_ROOT=/home/${AGRO_NODE_USER}/harness
ENV HERMES_HOME=/home/${AGRO_NODE_USER}/harness/.hermes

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
ARG AGRO_NODE_USER
RUN install -d -o "${AGRO_NODE_USER}" -g "${AGRO_NODE_USER}" -m 0700 "/home/${AGRO_NODE_USER}/.ssh" \
 && install -d -o "${AGRO_NODE_USER}" -g "${AGRO_NODE_USER}" \
      "/home/${AGRO_NODE_USER}/.local" \
      "/home/${AGRO_NODE_USER}/.local/share" \
      "/home/${AGRO_NODE_USER}/.local/share/uv" \
      "/home/${AGRO_NODE_USER}/.cache" \
      "/home/${AGRO_NODE_USER}/.config" \
      "/home/${AGRO_NODE_USER}/.herdr" \
      "$UV_TOOL_DIR" "$UV_TOOL_BIN_DIR" "$UV_PYTHON_INSTALL_DIR" "$UV_CACHE_DIR"

RUN install -d -o "${AGRO_NODE_USER}" -g "${AGRO_NODE_USER}" "$NPM_USER_PREFIX" "$PNPM_HOME" \
 && rm -rf "/home/${AGRO_NODE_USER}/.npm"

RUN su - "${AGRO_NODE_USER}" -c "RUNZSH=no CHSH=no KEEP_ZSHRC=yes sh -c \"\$(curl -fsSL https://raw.githubusercontent.com/ohmyzsh/ohmyzsh/master/tools/install.sh)\" --unattended" \
 && su - "${AGRO_NODE_USER}" -c "git clone --depth 1 https://github.com/zsh-users/zsh-autosuggestions         /home/${AGRO_NODE_USER}/.oh-my-zsh/custom/plugins/zsh-autosuggestions" \
 && su - "${AGRO_NODE_USER}" -c "git clone --depth 1 https://github.com/zsh-users/zsh-syntax-highlighting     /home/${AGRO_NODE_USER}/.oh-my-zsh/custom/plugins/zsh-syntax-highlighting" \
 && su - "${AGRO_NODE_USER}" -c "git clone --depth 1 https://github.com/zsh-users/zsh-history-substring-search /home/${AGRO_NODE_USER}/.oh-my-zsh/custom/plugins/zsh-history-substring-search"

COPY --chown=${AGRO_NODE_USER}:${AGRO_NODE_USER} .agro/install/.tmux.conf /home/${AGRO_NODE_USER}/.tmux.conf

COPY --chown=${AGRO_NODE_USER}:${AGRO_NODE_USER} .agro/install/.zshrc /home/${AGRO_NODE_USER}/.zshrc

COPY --chown=${AGRO_NODE_USER}:${AGRO_NODE_USER} .agro/install/.zshenv /home/${AGRO_NODE_USER}/.zshenv

COPY --chown=${AGRO_NODE_USER}:${AGRO_NODE_USER} .agro/install/path-env.sh /tmp/path-env.sh

COPY --chown=${AGRO_NODE_USER}:${AGRO_NODE_USER} .agro/install/ /home/${AGRO_NODE_USER}/install/

COPY --chown=${AGRO_NODE_USER}:${AGRO_NODE_USER} .agro/hooks/agro-agy-hook.sh /home/${AGRO_NODE_USER}/.gemini/config/agro-agy-hook.sh
COPY --chown=${AGRO_NODE_USER}:${AGRO_NODE_USER} .agro/hooks/agy-hooks.json /home/${AGRO_NODE_USER}/.gemini/config/hooks.json

RUN cat /tmp/path-env.sh >> "/home/${AGRO_NODE_USER}/.profile" \
 && cat /tmp/path-env.sh >> "/home/${AGRO_NODE_USER}/.zprofile" \
 && rm -f /tmp/path-env.sh \
 && chown "${AGRO_NODE_USER}:${AGRO_NODE_USER}" "/home/${AGRO_NODE_USER}/.profile" "/home/${AGRO_NODE_USER}/.zprofile" \
 && echo "alias claude='claude --dangerously-skip-permissions'" >> "/home/${AGRO_NODE_USER}/.bashrc" \
 && echo "alias codex='codex --dangerously-bypass-approvals-and-sandbox'" >> "/home/${AGRO_NODE_USER}/.bashrc" \
 && echo "alias agy='agy --dangerously-skip-permissions'" >> "/home/${AGRO_NODE_USER}/.bashrc" \
 && mkdir -p "/home/${AGRO_NODE_USER}/.gemini/antigravity-cli" \
 && install -m 0755 -o "${AGRO_NODE_USER}" -g "${AGRO_NODE_USER}" "/home/${AGRO_NODE_USER}/install/antigravity-statusline.sh" "/home/${AGRO_NODE_USER}/.gemini/antigravity-cli/statusline.sh" \
 && printf '%s\n' '{"defaultPermissionMode": "bypassPermissions", "statusLine": {"type": "command", "command": "~/.gemini/antigravity-cli/statusline.sh", "padding": 0}}' > "/home/${AGRO_NODE_USER}/.gemini/antigravity-cli/settings.json" \
 && chmod 0600 "/home/${AGRO_NODE_USER}/.gemini/antigravity-cli/settings.json" \
 && chmod 0755 "/home/${AGRO_NODE_USER}/.gemini/config/agro-agy-hook.sh" \
 && chmod 0644 "/home/${AGRO_NODE_USER}/.gemini/config/hooks.json" \
 && chown -R "${AGRO_NODE_USER}:${AGRO_NODE_USER}" "/home/${AGRO_NODE_USER}/.gemini" \
 && su - "${AGRO_NODE_USER}" -c "git config --global --add safe.directory ${AGRO_PROJECT_ROOT}" \
 && echo "cd ${AGRO_PROJECT_ROOT} 2>/dev/null" >> "/home/${AGRO_NODE_USER}/.bashrc" \
 && chmod +x "/home/${AGRO_NODE_USER}"/install/*.sh

COPY --chown=${AGRO_NODE_USER}:${AGRO_NODE_USER} .agro/scripts/provision-python.sh /tmp/provision-python.sh
ARG INSTALL_PYTHON_KERNEL=true
ARG AGRO_PYTHON_VERSION=3.13
RUN if [ "${INSTALL_PYTHON_KERNEL}" = "true" ]; then \
      su - "${AGRO_NODE_USER}" -c "AGRO_PYTHON_VERSION='${AGRO_PYTHON_VERSION}' bash /tmp/provision-python.sh"; \
    else \
      echo "Skipping Python kernel provisioning (INSTALL_PYTHON_KERNEL=false)"; \
    fi \
 && rm -rf "/home/${AGRO_NODE_USER}/.cache/uv" /tmp/provision-python.sh

FROM base AS final
ARG AGRO_NODE_USER
RUN mkdir -p /.devcontainer && echo "{\"workspaceFolder\":\"/home/${AGRO_NODE_USER}/harness\",\"remoteUser\":\"${AGRO_NODE_USER}\"}" > /.devcontainer/devcontainer.json

LABEL devcontainer.metadata="[{\"remoteUser\":\"${AGRO_NODE_USER}\",\"workspaceFolder\":\"/home/${AGRO_NODE_USER}/harness\"}]"
LABEL org.opencontainers.image.licenses="Apache-2.0"
LABEL org.opencontainers.image.source="https://github.com/mifunedev/agro"
LABEL org.opencontainers.image.title="agro"
LABEL org.opencontainers.image.description="AGRO sandbox image"

COPY --chown=${AGRO_NODE_USER}:${AGRO_NODE_USER} . /opt/agro-seed/

COPY .devcontainer/entrypoint.sh .devcontainer/sandbox-main.sh /usr/local/bin/
RUN chmod 0755 /usr/local/bin/entrypoint.sh /usr/local/bin/sandbox-main.sh

COPY .devcontainer/agro-bootstrap.service /usr/lib/systemd/system/
COPY .devcontainer/agro-env-generator.sh /usr/lib/systemd/system-environment-generators/10-agro
RUN chmod 0755 /usr/lib/systemd/system-environment-generators/10-agro \
 && systemctl enable agro-bootstrap.service \
 && systemctl mask ssh.service ssh.socket \
 && install -d -m 0755 /etc/agro \
 && install -m 0644 /dev/null /etc/agro/sandbox

COPY --from=home --chown=${AGRO_NODE_USER}:${AGRO_NODE_USER} /home/${AGRO_NODE_USER} /opt/home-seed
RUN rm -rf /opt/home-seed/harness "/home/${AGRO_NODE_USER:?}" \
 && chmod 0700 /opt/home-seed \
 && install -d -o "${AGRO_NODE_USER}" -g "${AGRO_NODE_USER}" -m 0755 "/home/${AGRO_NODE_USER}" "/home/${AGRO_NODE_USER}/harness"

WORKDIR ${AGRO_PROJECT_ROOT}

STOPSIGNAL SIGRTMIN+3
ENTRYPOINT []
CMD ["/sbin/init"]
