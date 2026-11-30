---- MODULE KillSweep ----
EXTENDS Naturals

CONSTANTS N, Sweep

Runs == 1..N

VARIABLES proc, res

vars == <<proc, res>>

Init ==
  /\ proc = [i \in Runs |-> "idle"]
  /\ res = [i \in Runs |-> "none"]

Start(i) ==
  /\ proc[i] = "idle"
  /\ proc' = [proc EXCEPT ![i] = "holding"]
  /\ res' = [res EXCEPT ![i] = "held"]

Finish(i) ==
  /\ proc[i] = "holding"
  /\ proc' = [proc EXCEPT ![i] = "done"]
  /\ res' = [res EXCEPT ![i] = "none"]

Signal(i) ==
  /\ proc[i] = "holding"
  /\ proc' = [proc EXCEPT ![i] = "exiting"]
  /\ UNCHANGED res

Cleanup(i) ==
  /\ proc[i] = "exiting"
  /\ proc' = [proc EXCEPT ![i] = "done"]
  /\ res' = [res EXCEPT ![i] = "none"]

Kill(i) ==
  /\ proc[i] \in {"holding", "exiting"}
  /\ proc' = [proc EXCEPT ![i] = "killed"]
  /\ UNCHANGED res

SweepStep(i) ==
  /\ Sweep /\ proc[i] = "killed" /\ res[i] = "held"
  /\ res' = [res EXCEPT ![i] = "none"]
  /\ UNCHANGED proc

Next == \E i \in Runs : Start(i) \/ Finish(i) \/ Signal(i) \/ Cleanup(i) \/ Kill(i) \/ SweepStep(i)

Spec == Init /\ [][Next]_vars /\ \A i \in Runs : WF_vars(Finish(i)) /\ WF_vars(Cleanup(i)) /\ WF_vars(SweepStep(i))

TypeOK ==
  /\ proc \in [Runs -> {"idle", "holding", "exiting", "done", "killed"}]
  /\ res \in [Runs -> {"none", "held"}]

HeldHasOwner == \A i \in Runs : res[i] = "held" => proc[i] \in {"holding", "exiting", "killed"}
EventuallyReleased == \A i \in Runs : res[i] = "held" ~> res[i] = "none"
LiveOwnerHolds == \A i \in Runs : proc[i] \in {"holding", "exiting"} => res[i] = "held"
NeverSwept == ~\E i \in Runs : proc[i] = "killed" /\ res[i] = "none"
====
