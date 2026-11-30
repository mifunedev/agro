# Findings: <promise> in <repo> at <commit>

## Header

Scope and promise (H1: reviewed | UNREVIEWED): <one sentence>
Vocabulary map (H2: reviewed | UNREVIEWED): `${RUN}/inventory.md`
Spec: `${RUN}/spec/<Thing>.tla` · cfgs: `<Thing>.cfg`, `<Thing>Broken.cfg`, `<Thing>Reach.cfg`
Checks: <cfg, bounds, exit, distinct, depth per run; see `${RUN}/checks.jsonl`>
Pass gates: distinct > 0 <yes|no> · witness exit <n> · mutation exit <n> · bound+1 rerun <counts>
Conform: <trace sources, independent yes|no, flags and their justification, exits> | model-only
Findings by label: CONFIRMED n · PLAUSIBLE n · MODEL-ARTIFACT n · LOG-ARTIFACT n · INTENT-UNCLEAR n · NO-VERDICT n · PASS-BOUNDED n
everystate: 0.4.2

## Findings

### F1: <promise broken, in the code's words>

- Label: <label> · Evidence level: L0|L1|L2|L3 · Confidence: high|med|low (<why>)
- Verdict: code-wrong | model-wrong | log-wrong | intent-unclear | no-verdict
- Spec and cfg: <path> at <commit> · Bounds: <CONST=…> · Fairness: <WF/SF list>
- Command and exit: `check.sh -config <cfg> <spec>` -> <exit> (distinct=…, depth=…)
- Story, each step mapped to code:
  1. <Action>: <file:line>, guard <expr>, atomic: <tx | lock | none>
- Reachability argument: <…>
- Repro: <`${RUN}/proposed/<file>` | recorded trace>; conform: `<command>` -> <exit> at line <n>
- Flags: <-hidden N | -stutter | none>, justified by: <logger fact>
- Assumptions and omissions: <…>
- Below-model risks: <per-path failure modes that the model abstracts away, for the reviewer to check in code> | none
- H3 ruling: <who ruled and what | awaiting H3> · Next action: <…>

## Not covered

<What a pass at these bounds does not mean: states, failures, and code paths outside the model.>

## Retro

- Discovery: <did the top-ranked candidate hold the finding? rank of each confirmed finding>
- Modeling: <false positives and false passes hit, and which checklist item caught them>
- Pattern candidate: <id and promise | none> (needs L3 and a human ruling to enter patterns.md)
- Eval candidate: <synthetic fixture idea | none>
- Skill gap: <one line | none>
