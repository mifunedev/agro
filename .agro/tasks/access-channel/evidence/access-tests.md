# Evidence, US-003 and US-004

## Two real Hands

The test ran on 2026-12-31 on two temporary Console Hands with AGRO `f1e446c56`, Console `7cbb34fdf` and a fake provider. Both Hands are destroyed. The scrubbed record holds both connection identities, the successful reads and the denials: `.agro/tasks/access-channel/evidence/two-hand-test.md` on the branch of mifunedev/agro-console#1135.

- `agro access issue 42` printed the issue and exited 0 on each Hand, through the connection of that Hand.
- Issue 7 was denied: exit 3. A Hand without a current assignment: exit 4. The other Hand continued to read.
- A swapped ID, a stale assignment, a wrong key and a replayed channel were refused with zero provider calls.
- A program on one Hand that claimed to be the other got no answer, and the stream closed.
- The access key opened only `127.0.0.1:17893`. Shell, command, sftp, remote forward and each other port that the test tried were refused.

Limits: the connector reached port 22 through an SSH forward over the operator's normal access. The advisor installed the key by hand. The test set the paused state in the test database. The client could not create a tunnel device.

## Owner of the connection, after the review

The helper checks the owner of each connection since `8aa958917`, after the two-Hand test. This check ran in a temporary container on the development Hand with a real `sshd` (OpenSSH 10.3p1) and the built CLI. It did not run on a Console Hand.

```text
== forward as agroaccess
agro access listen: listening on 127.0.0.1:17893 and /home/helper/.agro/run/access.sock
agro access listen: connector connected
agro access listen: connector disconnected
== forward as other
agro access listen: connection refused
== root direct
agro access listen: connection refused
```
