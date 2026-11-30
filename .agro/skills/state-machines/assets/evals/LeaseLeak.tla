---- MODULE LeaseLeak ----
EXTENDS Naturals

CONSTANTS Workers, ReaperOn

VARIABLES lease, container, up

vars == <<lease, container, up>>

Init ==
  /\ lease = "none"
  /\ container = "stopped"
  /\ up = [w \in Workers |-> TRUE]

Acquire(w) ==
  /\ up[w] /\ lease = "none"
  /\ lease' = w /\ container' = "running"
  /\ UNCHANGED up

Release(w) ==
  /\ up[w] /\ lease = w
  /\ lease' = "none" /\ container' = "stopped"
  /\ UNCHANGED up

Crash(w) ==
  /\ up[w] /\ lease = w
  /\ up' = [up EXCEPT ![w] = FALSE]
  /\ UNCHANGED <<lease, container>>

Reap ==
  /\ ReaperOn /\ lease # "none" /\ ~up[lease]
  /\ lease' = "none" /\ container' = "stopped"
  /\ UNCHANGED up

Next == Reap \/ \E w \in Workers : Acquire(w) \/ Release(w) \/ Crash(w)

Spec == Init /\ [][Next]_vars /\ WF_vars(Reap) /\ \A w \in Workers : WF_vars(Release(w))

TypeOK ==
  /\ lease \in Workers \cup {"none"}
  /\ container \in {"stopped", "running"}
  /\ up \in [Workers -> BOOLEAN]

ContainerOwned == container = "running" => lease # "none"
EventuallyStopped == container = "running" ~> container = "stopped"
NeverRunning == container = "stopped"
RunningOnly == container = "running"
====
