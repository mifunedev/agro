import { motion } from "motion/react"
import { consoleRegionLabel } from "../data/heroTerminal"
import { regionOpacity, regionTextOpacity } from "../lib/focus"
import type { Rect } from "../lib/heroLayout"
import { cssTransition, DURATION_S, EASE, transition } from "../lib/motion"
import { accent, REGION_FILL_ALPHA, STAGE_TEXT } from "../lib/palette"
import { ease, exit, type StageMotion } from "./stageMotion"

const hexAlpha = (alpha: number) =>
  Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0")

export function StageRegion({ box, m }: { box: Rect; m: StageMotion }) {
  const { focus, animate, compact } = m
  const color = accent.consoleHand
  const lit = Boolean(focus?.region) && !focus?.calm
  return (
    <motion.div
      className="absolute"
      style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
      initial={animate ? { opacity: 0, scale: 0.96 } : false}
      animate={{ opacity: 1, scale: 1 }}
      exit={exit}
      transition={transition(DURATION_S.spawn, EASE.spawn, animate)}
    >
      <motion.div
        className="absolute inset-0 rounded-[14px] border border-dashed"
        style={{
          borderColor: lit ? color : `${color}59`,
          backgroundColor: `${color}${hexAlpha(lit ? REGION_FILL_ALPHA.lit : REGION_FILL_ALPHA.rest)}`,
          transition: cssTransition("border-color", "background-color"),
        }}
        initial={false}
        animate={{ opacity: regionOpacity(focus, compact) }}
        transition={ease(animate)}
      />
      <motion.span
        className="absolute left-2 top-[3px] font-mono text-[11px] leading-4"
        style={{ color: STAGE_TEXT.region }}
        initial={false}
        animate={{ opacity: regionTextOpacity(focus, compact) }}
        transition={ease(animate)}
      >
        {consoleRegionLabel}
      </motion.span>
    </motion.div>
  )
}
