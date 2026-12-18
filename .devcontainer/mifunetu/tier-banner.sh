# shellcheck shell=sh
mifunetu_tier_banner() (
  root=${MIFUNETU_ROOT:-}
  [ -e "$root/etc/agro/sandbox" ] && return 0
  name=${SANDBOX_NAME:-}
  if [ -z "$name" ] && [ -r "$root/etc/hostname" ]; then
    read -r name < "$root/etc/hostname"
  fi

  if [ -n "${SANDBOX_VOLUME:-}" ]; then
    volume="$SANDBOX_VOLUME → /home/sandbox (persists across recreate)"
  else
    volume="unknown → /home/sandbox"
  fi

  workspace=false
  for marker in "$HOME"/.agro/workspaces/*/.git; do
    [ -e "$marker" ] && workspace=true
  done
  harness=false
  for marker in "$HOME"/.local/share/agro/harnesses/*.installed; do
    [ -e "$marker" ] && harness=true
  done

  if ! command -v agro >/dev/null 2>&1; then
    profile=base
    if command -v node >/dev/null 2>&1; then
      next="npm i -g @mifune/agro"
    else
      next="curl -fsSL https://mifune.dev/install.sh | sh"
    fi
  elif [ -e "$root/var/run/docker.sock" ]; then
    profile=brain
    next="agro node create --provider docker --name <hand>"
  elif [ -e "$root/etc/ssh/sshd_config.d/agro.conf" ] && [ "${SANDBOX_NETWORK:-}" = agro-hands ]; then
    profile=hand
    next="agro node recreate $name --docker-socket (on the brain)"
  else
    profile=base
    next="agro node create --provider docker --name <name> (on the brain)"
  fi

  if [ "$profile" != base ]; then
    if [ "$harness" = false ]; then next="agro harness install <harness>"; fi
    if [ "$workspace" = false ]; then next="agro workspace create"; fi
  fi

  printf 'name: %s\nprofile: %s\nvolume: %s\nnext: %s\n' "$name" "$profile" "$volume" "$next"
)

case $- in
  *i*) mifunetu_tier_banner ;;
esac
unset -f mifunetu_tier_banner
