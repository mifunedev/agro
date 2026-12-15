import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react"
import { sessionSteps, type ChapterId } from "../data/heroTerminal"
import { SessionPlayer } from "./sessionPlayer"
import { buildTimeline, firstStepOf } from "./sessionTimeline"

export function useTerminalSession({
  reducedMotion,
  paused,
  frozenStep,
}: {
  reducedMotion: boolean
  paused: boolean
  frozenStep: number | null
}) {
  const player = useMemo(() => {
    const created = new SessionPlayer(buildTimeline({ reducedMotion }))
    if (frozenStep !== null) created.jumpToStep(frozenStep)
    return created
  }, [reducedMotion, frozenStep])

  useEffect(() => {
    player.start()
    return () => player.stop()
  }, [player])

  useEffect(() => {
    player.setPaused(paused)
  }, [player, paused])

  const frame = useSyncExternalStore(player.subscribe, player.getSnapshot)

  const jumpTo = useCallback((chapter: ChapterId) => player.jumpToStep(firstStepOf(chapter)), [player])

  return { view: frame.view, jumpTo, chapter: sessionSteps[frame.view.stepIndex].chapter }
}
