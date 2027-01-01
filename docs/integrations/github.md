---
title: "GitHub"
---

# GitHub

This page is the command reference for GitHub access with `git` and the GitHub
CLI (`gh`). The onboarding order lives in
[Quickstart → Authenticate GitHub before any repository work](../quickstart.md#authenticate-github-before-any-repository-work).

Local sandbox use needs no GitHub account. A push, a new repository, and a pull
request need one. Provider authentication (Claude, Codex, Pi) signs in to the
model provider, not to GitHub, and grants no repository access.

| Computer | Use |
|---|---|
| A computer that Console connects to GitHub | [`agro access setup`](#a-computer-that-console-connects), without a GitHub token on the computer |
| Each other computer | [`gh auth login`](#one-time-login) |

## A computer that Console connects

On this computer, `git` and `gh` send their requests through the connection from
Console to the access service. The computer holds no GitHub token.

This way has two prerequisites:

- a Console that offers GitHub access for the computer
- an `agro` release with the verbs `agro access setup` and `agro access status`

If one of them is missing, use the [one-time login](#one-time-login).

**Warning:** Do not run `gh auth login` or `gh auth setup-git` on this computer.
These commands put a GitHub token back on the computer. Do not set `GH_TOKEN` or
`GITHUB_TOKEN` there.

On the computer, as the login user, run these commands in order:

```bash
agro access setup --account <account>   # set up git and gh for one GitHub account
agro access status                      # check the helper, the connection, git, and gh
```

`<account>` is the GitHub user or organization that owns the repositories. The
access is ready when `agro access status` exits `0`.

### What setup changes

- **`git`:** The command writes one include file in `${AGRO_HOME:-~/.agro}` and
  one `include.path` line in the global git configuration. For repositories of
  the account, `git` then uses the local proxy `127.0.0.1:17894`. Remote URLs
  that start with `https://github.com/<account>/`, `git@github.com:<account>/`,
  or `ssh://git@github.com/<account>/` work without a change. For `github.com`,
  the file also disables each git credential helper.
- **`gh`:** The command points `gh` to the local socket
  `${AGRO_HOME:-~/.agro}/run/access.sock`. If `http_unix_socket` of `gh` has
  another value, the command overwrites that value. The command stores the placeholder
  `agro-broker-placeholder` in the place of a token, because `gh` needs a value
  there. The placeholder is public text and gives no access. If the `gh`
  configuration has no `version`, the command adds `version: "1"`. An older `gh`
  then starts no account migration.

If `NO_PROXY` or `no_proxy` covers `github.com`, `git` skips the local proxy and
sends its requests to GitHub over plain HTTP. Setup refuses such a value, also
with `--clear-logins`, and changes nothing. If the variable gets such a value
after the setup, `agro access status` reports `git` as not set up. Remove
`github.com`, or the pattern that covers it, from the variable.

A second run with the same account changes nothing.

### Account and repositories

- Each computer has one account. If you run setup with another account, that
  account replaces the first account.
- The account in a remote URL must have the same spelling as in `--account`,
  with the same uppercase and lowercase letters. If the spelling differs, `git`
  goes directly to GitHub without a login.
- For a repository of another owner, `git` goes directly to GitHub. Public
  repositories of other owners therefore work in `git` without the access
  service.
- `gh` has one socket for all requests. Each `gh` request on this computer goes
  to the access service, also for a repository of another owner or for another
  GitHub host.

### Replace an existing login

If the computer has a GitHub login, `agro access setup` exits `1` and changes
nothing. The command names each place of a login and prints no token. Each of
these counts as a login:

- an entry for `github.com` in the hosts file of `gh`, also without a token
- a git credential helper that `git` uses for `github.com`, also a general helper
- a value in `GH_TOKEN` or `GITHUB_TOKEN`

1. If `GH_TOKEN` or `GITHUB_TOKEN` has a value, remove the variable from its
   source. Then start a new shell. While one of the variables has a value, setup
   always refuses, also with `--clear-logins`.
2. Run `agro access setup --account <account> --clear-logins`. The command does
   the setup and removes the `gh` login. The command also removes the credential
   helpers for `github.com` and `gist.github.com` from the global git
   configuration. Each other helper stays for other hosts, but `git` does not use
   that helper for `github.com`. The output names each helper that stays.
3. Revoke the old token at GitHub. The removal from the computer does not revoke
   the token. For a browser login of `gh`, revoke **GitHub CLI** in
   [Applications](https://github.com/settings/applications). For a personal
   access token, delete the token in
   [Personal access tokens](https://github.com/settings/tokens).

   `agro access setup` does not check or remove an SSH key. An SSH key at GitHub
   stays valid until you delete the key in
   [SSH and GPG keys](https://github.com/settings/keys). Setup also does not look
   for a credential in `.netrc`, in `http.extraHeader`, or in the git
   configuration of one repository.

### Remove the setup

Run `agro access setup --remove`. The command removes the git include file, its
`include.path` line, the `gh` socket setting, and the placeholder. The command
does not restore an old login or an old `http_unix_socket` value. To use a token again, do the
[one-time login](#one-time-login) after the removal.

### Limits

- Content that a person or an agent copied stays copied after the access ends.
- Root on the computer can use the access of the computer.
- CI runs the code that an agent pushes. Review the workflows and the secrets of
  a repository before you give a computer access to push.
- A container on the computer gets no access, because the endpoints accept only
  the login user. Do not mount `${AGRO_HOME:-~/.agro}/run/access.sock` in a
  container, and do not give the host network to a container that you do not trust. A container process with the
  user ID of the login user can then use the access.

The endpoints, the flags, and the exit codes are in
[GitHub access through Console](../lifecycle-commands.md#github-access-through-console-agro-access).

## One-time login

Use this login on each computer that Console does not connect to GitHub. Inside
the sandbox, in a Herdr pane, run these commands in order:

```bash
gh auth login       # authenticate the intended GitHub account
gh auth setup-git   # register gh as Git's credential helper
gh auth status      # confirm the account and its access
```

![A Herdr pane runs gh auth status before any login.](../img/github-auth-status.png)
Callouts: 1 is the command. 2 is no signed-in account.

`gh auth login` runs a browser or device OAuth flow and saves the token in
`~/.config/gh/`. `gh auth setup-git` makes `gh` the Git credential helper, so
`git` uses the stored token without a prompt. `gh auth status` prints the host,
the account, the protocol, and the token scopes. Before you give the workspace
to an agent, confirm that the account is the intended account.

Do the first login yourself. An agent cannot complete an interactive OAuth flow,
and an agent cannot verify which account you intend.

## SSH authentication

An SSH remote (`git@github.com:...`) pushes with a key that lives in the
`/home/mifune` mount. The key survives a container restart. Get a key that
GitHub trusts in one of two ways.

**A. Interactive: pick SSH during `gh auth login`.**

```bash
gh auth login
# ? What account do you want to log into?   GitHub.com
# ? What is your preferred protocol for Git operations?   SSH
# ? Generate a new SSH key to add to your GitHub account?   Yes
#   (accept the path, empty passphrase, give it a title)
# ? How would you like to authenticate?   Paste an authentication token
```

Paste a classic personal access token with the `repo`, `read:org`, and
`admin:public_key` scopes. Add `workflow` if you run `gh repo create`. Then `gh`
uploads the new public key for you.

**B. Automatic: `GH_TOKEN` at container start.** If the sandbox starts with
`GH_TOKEN` set, the entrypoint creates an ed25519 key pair at
`~/.ssh/id_ed25519`. The entrypoint uploads the public key to GitHub with the
title `agro-<sandbox-name>`. The upload needs the `admin:public_key` scope.
Without that scope, the entrypoint creates the key but skips the upload, and
HTTPS with the credential helper still works. The entrypoint skips a key that
GitHub already holds.

Verify the key:

```bash
gh ssh-key list
ssh -T git@github.com    # "Hi <user>! You've successfully authenticated…"
```

## Recovery and repair

On a computer that Console connects:

| Symptom | Command | Notes |
|---|---|---|
| `git` or `gh` reports status 503 | `agro access status` | Console has no connection to the computer, or too many requests are open. If the status shows no connection, connect the computer in Console. |
| `agro access setup` exits `1` and names a login | `agro access setup --account <account> --clear-logins` | Revoke the old token at GitHub. See [Replace an existing login](#replace-an-existing-login). |
| `git` asks for a user name or a password | `git remote -v` | The account in the URL has a different spelling than in `--account`, or another owner has the repository. Correct the URL with `git remote set-url`. |
| A person or an agent ran `gh auth login` | `agro access setup --account <account> --clear-logins` | The login put a token back. Revoke the token at GitHub. |
| Wrong account in `agro access status` | `agro access setup --account <account>` | The new account replaces the old account. |

On each other computer:

| Symptom | Command | Notes |
|---|---|---|
| Unknown GitHub account | `gh auth status` | Run `gh auth status` before a push and after a token change. |
| Wrong GitHub account | `gh auth logout --hostname github.com`, then `gh auth login` | Log out first. A second login does not replace the first login. |
| `git push` prompts for a password | `gh auth setup-git` | `~/.gitconfig` has no `gh` credential helper. |
| `Permission denied (publickey)` | `gh ssh-key list`, then `ssh -T git@github.com` | The account lacks the key, or the remote uses SSH and only HTTPS works. |
| `gh repo create` refuses | `gh auth refresh -s repo,workflow` | The token lacks a scope. The SSH key upload needs `admin:public_key`. |
| Login and keys gone after `agro node destroy` | `gh auth login` | `agro node destroy` deletes a home volume. Use `agro node pause <name>` to keep the volume. For a home in a host folder, create the node again with `--volume <folder>`. |

## Credential persistence

The `gh` token lives in `~/.config/gh/`, inside the `/home/mifune` mount. The
token survives `agro node pause <name>` and `agro node recreate <name>`. `agro node destroy <name>`
deletes a home volume with the token and the keys. After that deletion, run
`gh auth login` again. The command keeps
[the host folder of a docker node](../lifecycle-commands.md#the-home-of-a-docker-node).
For a registry sandbox, `storage.homePath` in `agro.json` keeps the home on a
host path, and `agro node destroy` leaves a host path in place.
