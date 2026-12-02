# Release pre-flight and parity evidence

Branch `task/1706-release-v0-42-0` at `6d29d2e5`, sandbox, 2026-12-01.

```console
$ pnpm exec vitest run .agro/scripts/__tests__/version-parity-contract.test.ts
 Test Files  1 passed (1)
      Tests  5 passed (5)
exit=0
$ git fetch origin --tags && V=$(node -p "require('./package.json').version")
0.42.0
$ node -p "require('./.agro/cli/package.json').version"
0.42.0
$ git rev-parse -q --verify "refs/tags/v$V" || echo "v$V is not tagged"
v0.42.0 is not tagged
$ grep -n "^## \[$V\]" CHANGELOG.md
11:## [0.42.0] - 2026-12-01
$ git merge-base --is-ancestor origin/main HEAD && echo fast-forward
fast-forward
```
