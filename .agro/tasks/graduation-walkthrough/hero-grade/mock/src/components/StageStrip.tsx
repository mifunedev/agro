import { Fragment } from "react"
import type { StageNodeId } from "../data/heroTerminal"
import { isLit, isPreviewed, nodeOpacity, nodeTextOpacity, type FocusState } from "../lib/focus"
import { cssTransition } from "../lib/motion"
import { accent, STAGE_TEXT } from "../lib/palette"
import type { StageState } from "../lib/stage"
import { cn } from "../lib/utils"
import { play } from "./stageMotion"

export const STRIP_NAME: Record<StageNodeId, string> = {
  laptop: "laptop",
  brain: "brain",
  hand: "hand",
  base: "base",
  consoleHand: "console",
}

export function StageStrip({
  stage,
  focus,
  here,
  animate,
  paused,
  className,
}: {
  stage: StageState
  focus: FocusState | null
  here: StageNodeId | null
  animate: boolean
  paused: boolean
  className?: string
}) {
  const motionStyle = animate ? play(paused) : undefined
  return (
    <div
      aria-hidden="true"
      data-strip
      className={cn("mb-3 flex h-6 items-center justify-center gap-1 font-mono text-[11px] leading-none lg:justify-start", className)}
    >
      {stage.nodes.map(({ id }, i) => {
        const lit = isLit(id, focus)
        const previewed = isPreviewed(id, focus)
        return (
          <Fragment key={id}>
            {i > 0 ? (
              <span
                className={cn("h-px w-2 shrink-0 sm:w-5", animate && "weave-fade")}
                style={{ backgroundColor: STAGE_TEXT.label, opacity: 0.35, ...motionStyle }}
              />
            ) : null}
            <span
              data-lit={lit || undefined}
              className={cn(
                "inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-1.5",
                animate && "weave-spawn"
              )}
              style={{
                borderColor: lit ? accent[id] : previewed ? `${accent[id]}8c` : "rgba(255,255,255,0.1)",
                backgroundColor: lit ? `${accent[id]}26` : "transparent",
                boxShadow: lit ? `0 0 14px -4px ${accent[id]}` : undefined,
                transition: cssTransition("border-color", "background-color", "box-shadow"),
                ...motionStyle,
              }}
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{
                  backgroundColor: accent[id],
                  opacity: nodeOpacity(id, focus),
                  boxShadow: here === id ? "0 0 0 2px #09090b, 0 0 0 3.5px var(--color-oh-accent)" : undefined,
                }}
              />
              <span style={{ color: lit ? STAGE_TEXT.name : STAGE_TEXT.label, opacity: nodeTextOpacity(id, focus) }}>{STRIP_NAME[id]}</span>
            </span>
          </Fragment>
        )
      })}
    </div>
  )
}
