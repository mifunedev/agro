import { motion } from "motion/react"
import { isLinkLit, labelOpacity, linkOpacity, OPACITY } from "../lib/focus"
import type { Rect } from "../lib/heroLayout"
import { BIRTH, DURATION_S, EASE, transition } from "../lib/motion"
import { linkColor, linkLabelColor } from "../lib/palette"
import type { StageLink as StageLinkData } from "../lib/stage"
import { ease, exit, highlight, play, type StageMotion } from "./stageMotion"

export function StageLink({ link, d, m }: { link: StageLinkData; d: string; m: StageMotion }) {
  const { focus, animate, births, paused, compact, emphasis } = m
  const lit = isLinkLit(link.id, focus)
  const born = births && focus?.step === link.step
  const packets = animate && emphasis.packets === link.id
  const drawDelay = born ? BIRTH.trace.start : 0
  const highlightDelay = born ? BIRTH.highlight.start : 0
  const color = linkColor[link.kind]
  const width = compact ? 1.25 : 1.5
  const glow = OPACITY[compact ? "compact" : "full"].link.glow
  const common = { d, fill: "none", strokeLinecap: "round" as const }

  return (
    <motion.g exit={exit}>
      <motion.path
        {...common}
        stroke={color}
        strokeWidth={compact ? 5 : 7}
        filter="url(#weave-glow)"
        initial={born ? { opacity: 0 } : false}
        animate={{ opacity: lit ? glow : 0 }}
        transition={highlight(animate, highlightDelay)}
      />
      <motion.path
        {...common}
        pathLength={100}
        stroke={color}
        strokeWidth={width}
        strokeDasharray="100 100"
        className={born ? "weave-draw" : undefined}
        style={play(paused, drawDelay)}
        initial={false}
        animate={{ opacity: linkOpacity(link.id, focus, compact) }}
        transition={ease(animate)}
      />
      {born ? (
        <g className="weave-appear" style={play(paused, drawDelay)}>
          <path {...common} pathLength={100} stroke={color} strokeWidth={compact ? 4 : 5} strokeDasharray="14 200" filter="url(#weave-glow)" className="weave-comet-tail" style={play(paused, drawDelay)} />
          <path {...common} pathLength={100} stroke="#fafafa" strokeWidth={compact ? 2 : 2.5} strokeDasharray="3 200" className="weave-comet-core" style={play(paused, drawDelay)} />
        </g>
      ) : null}
      {packets ? (
        <g className="weave-appear" style={play(paused, highlightDelay)}>
          <path {...common} pathLength={100} stroke={color} strokeWidth={compact ? 6 : 9} strokeDasharray="0 20" filter="url(#weave-glow)" className="weave-packets" style={play(paused)} />
          <path {...common} pathLength={100} stroke="#fafafa" strokeWidth={compact ? 2.5 : 3.5} strokeDasharray="0 20" className="weave-packets" style={play(paused)} />
        </g>
      ) : null}
    </motion.g>
  )
}

export function StageLinkLabel({ link, at, m }: { link: StageLinkData; at: Rect; m: StageMotion }) {
  const { focus, animate, births, compact } = m
  const born = births && focus?.step === link.step
  return (
    <motion.span
      className="absolute flex items-center justify-center whitespace-nowrap rounded-full bg-background/90 font-mono text-[11px]"
      style={{ left: at.x, top: at.y, width: at.w, height: at.h }}
      initial={animate ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      exit={exit}
      transition={born ? transition(DURATION_S.label, EASE.enter, animate, BIRTH.link.start) : ease(animate)}
    >
      <motion.span
        style={{ color: linkLabelColor[link.kind] }}
        initial={false}
        animate={{ opacity: labelOpacity(link.id, focus, compact) }}
        transition={ease(animate)}
      >
        {link.label}
      </motion.span>
    </motion.span>
  )
}
