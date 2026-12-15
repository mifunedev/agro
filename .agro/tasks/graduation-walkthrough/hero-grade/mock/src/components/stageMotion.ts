import type { CSSProperties } from "react"
import type { StageNodeId } from "../data/heroTerminal"
import type { Emphasis, FocusState } from "../lib/focus"
import { DURATION_S, EASE, transition } from "../lib/motion"

export type StageMotion = {
  animate: boolean
  births: boolean
  paused: boolean
  compact: boolean
  focus: FocusState | null
  here: StageNodeId | null
  emphasis: Emphasis
}

export const play = (paused: boolean, delayS = 0): CSSProperties => ({
  animationPlayState: paused ? "paused" : "running",
  animationDelay: delayS ? `${delayS}s` : undefined,
})

export const ease = (animate: boolean) => transition(DURATION_S.focus, EASE.focus, animate)

export const highlight = (animate: boolean, delay: number) => transition(DURATION_S.focus, EASE.focus, animate, delay)

export const exit = { opacity: 0, transition: transition(DURATION_S.exit, EASE.focus) }
