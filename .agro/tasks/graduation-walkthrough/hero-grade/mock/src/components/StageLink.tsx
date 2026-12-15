import { motion } from "motion/react"
import { isLinkLit, labelOpacity, LINK_GLOW, linkOpacity } from "../lib/focus"
import type { Rect } from "../lib/heroLayout"
import { BIRTH } from "../lib/motion"
import { linkColor, linkLabelColor } from "../lib/palette"
import type { StageLink as StageLinkData } from "../lib/stage"
import { cn } from "../lib/utils"
import { ease, exit, play, type StageMotion } from "./stageMotion"

export function StageLink({ link, d, m }: { link: StageLinkData; d: string; m: StageMotion }) {
  const { focus, animate, births, paused, emphasis } = m
  const lit = isLinkLit(link.id, focus)
  const born = animate && births && focus?.step === link.step && !focus.preview
  const packets = animate && emphasis.packets === link.id
  const color = linkColor[link.kind]
  const common = { d, fill: "none", strokeLinecap: "round" as const }

  return (
    <motion.g initial={false} animate={{ opacity: 1 }} exit={exit}>
      <motion.path
        {...common}
        stroke={color}
        strokeWidth={7}
        filter="url(#weave-glow)"
        className={born ? "weave-fade" : undefined}
        style={born ? play(paused, BIRTH.highlight.start) : undefined}
        initial={false}
        animate={{ opacity: lit ? LINK_GLOW : 0 }}
        transition={ease(animate)}
      />
      <motion.path
        {...common}
        pathLength={100}
        stroke={color}
        strokeWidth={1.5}
        strokeDasharray="100 100"
        className={born ? "weave-draw" : undefined}
        style={play(paused, born ? BIRTH.trace.start : 0)}
        initial={false}
        animate={{ opacity: linkOpacity(link.id, focus) }}
        transition={ease(animate)}
      />
      {born ? (
        <g className="weave-appear" style={play(paused, BIRTH.trace.start)}>
          <path {...common} pathLength={100} stroke={color} strokeWidth={5} strokeDasharray="14 200" filter="url(#weave-glow)" className="weave-comet-tail" style={play(paused, BIRTH.trace.start)} />
          <path {...common} pathLength={100} stroke="#fafafa" strokeWidth={2.5} strokeDasharray="3 200" className="weave-comet-core" style={play(paused, BIRTH.trace.start)} />
        </g>
      ) : null}
      {packets ? (
        <g className="weave-appear" style={play(paused, born ? BIRTH.highlight.start : 0)}>
          <path {...common} pathLength={100} stroke={color} strokeWidth={9} strokeDasharray="0 20" filter="url(#weave-glow)" className="weave-packets" style={play(paused)} />
          <path {...common} pathLength={100} stroke="#fafafa" strokeWidth={3.5} strokeDasharray="0 20" className="weave-packets" style={play(paused)} />
        </g>
      ) : null}
    </motion.g>
  )
}

export function StageLinkLabel({ link, at, m }: { link: StageLinkData; at: Rect; m: StageMotion }) {
  const { focus, animate, births, paused } = m
  const born = births && focus?.step === link.step && !focus.preview
  const color = linkLabelColor[link.kind]
  return (
    <motion.span className="absolute" style={{ left: at.x, top: at.y, width: at.w, height: at.h }} initial={false} animate={{ opacity: 1 }} exit={exit}>
      <span
        className={cn(
          "flex h-full w-full items-center justify-center whitespace-nowrap rounded-full border bg-background/95 font-mono text-xs leading-none",
          born && "weave-fade"
        )}
        style={{ borderColor: `${linkColor[link.kind]}59`, ...(born ? play(paused, BIRTH.link.start) : null) }}
      >
        <motion.span style={{ color }} initial={false} animate={{ opacity: labelOpacity(link.id, focus) }} transition={ease(animate)}>
          {link.label}
        </motion.span>
      </span>
    </motion.span>
  )
}
