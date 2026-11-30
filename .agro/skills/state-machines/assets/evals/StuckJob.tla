---- MODULE StuckJob ----
EXTENDS Naturals

CONSTANTS MaxCrashes, ReclaimOn

VARIABLES node, job, owned, crashes

vars == <<node, job, owned, crashes>>

Init ==
  /\ node = "active"
  /\ job = "none"
  /\ owned = FALSE
  /\ crashes = 0

RequestDestroy ==
  /\ node = "active"
  /\ node' = "destroying" /\ job' = "queued"
  /\ UNCHANGED <<owned, crashes>>

Claim ==
  /\ job = "queued"
  /\ job' = "running" /\ owned' = TRUE
  /\ UNCHANGED <<node, crashes>>

Finish ==
  /\ job = "running" /\ owned
  /\ job' = "done" /\ node' = "destroyed" /\ owned' = FALSE
  /\ UNCHANGED crashes

Crash ==
  /\ job = "running" /\ owned /\ crashes < MaxCrashes
  /\ owned' = FALSE /\ crashes' = crashes + 1
  /\ UNCHANGED <<node, job>>

Reclaim ==
  /\ ReclaimOn /\ job = "running" /\ ~owned
  /\ job' = "queued"
  /\ UNCHANGED <<node, owned, crashes>>

Next == RequestDestroy \/ Claim \/ Finish \/ Crash \/ Reclaim

Spec == Init /\ [][Next]_vars /\ WF_vars(Claim) /\ WF_vars(Finish) /\ WF_vars(Reclaim)

TypeOK ==
  /\ node \in {"active", "destroying", "destroyed"}
  /\ job \in {"none", "queued", "running", "done"}
  /\ owned \in BOOLEAN
  /\ crashes \in 0..MaxCrashes

DestroyedHasNoJob == node = "destroyed" => job = "done"
EventuallyDestroyed == node = "destroying" ~> node = "destroyed"
NeverDestroyed == node # "destroyed"
====
