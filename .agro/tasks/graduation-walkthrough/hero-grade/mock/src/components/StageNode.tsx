import type { ReactNode } from "react"
import { motion } from "motion/react"
import { stageNodes, type StageNodeId } from "../data/heroTerminal"
import { isLit, nodeOpacity, nodeTextOpacity } from "../lib/focus"
import { CHIP_GAP, COLUMN_GAP, NODE_PAD_X, NODE_PAD_Y, TEXT_COLUMN, type Rect } from "../lib/heroLayout"
import { cssTransition, DURATION_S, EASE, highlightStartS, transition } from "../lib/motion"
import { accent, CHIP_FILL_ALPHA, STAGE_TEXT } from "../lib/palette"
import type { StageNode as StageNodeData, StageState } from "../lib/stage"
import { cn } from "../lib/utils"
import { ease, exit, play, type StageMotion } from "./stageMotion"

function Chip({ children, strong }: { children: ReactNode; strong?: boolean }) {
  return (
    <span
      className={cn(
        "inline-block max-w-full whitespace-nowrap rounded-md px-1.5 py-px font-mono text-[11px] leading-[14px]",
        strong ? "font-bold" : "border border-white/15"
      )}
      style={
        strong
          ? { backgroundColor: STAGE_TEXT.badgeFill, color: STAGE_TEXT.badgeText }
          : { backgroundColor: `rgba(255, 255, 255, ${CHIP_FILL_ALPHA})`, color: STAGE_TEXT.label }
      }
    >
      {children}
    </span>
  )
}

function TestBar({ tests, paused }: { tests: NonNullable<StageState["tests"]>; paused: boolean }) {
  return (
    <div className="flex items-center gap-1.5 self-stretch">
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
        <div
          className={cn("h-full rounded-full bg-oh-accent", !tests.passed && "stage-bar")}
          style={tests.passed ? undefined : { animationDuration: `${Math.round(tests.runMs)}ms`, ...play(paused) }}
        />
      </div>
      <span className="font-mono text-[11px] leading-3" style={{ color: tests.passed ? STAGE_TEXT.passed : STAGE_TEXT.label }}>
        {tests.passed ? `${tests.total}/${tests.total} ✔` : "…"}
      </span>
    </div>
  )
}

function nodeChips(id: StageNodeId, stage: StageState, animate: boolean) {
  const texts: { key: string; text: string; strong?: boolean }[] = []
  const badge = stage.badges[id]
  if (badge) texts.push({ key: "badge", text: badge, strong: true })
  for (const text of stage.chips[id] ?? []) texts.push({ key: text, text })
  const caption = stage.captions[id]
  if (caption) texts.push({ key: "caption", text: caption })
  const repo = stage.repos[id]
  if (repo) texts.push({ key: "repo", text: repo })
  return texts.slice(0, 2).map(({ key, text, strong }) => (
    <motion.span
      key={key}
      initial={animate ? { opacity: 0, x: -6 } : false}
      animate={{ opacity: 1, x: 0 }}
      transition={transition(DURATION_S.chip, EASE.enter, animate, DURATION_S.chipDelay)}
    >
      <Chip strong={strong}>{text}</Chip>
    </motion.span>
  ))
}

function Ring({ id, compact, className, paused }: { id: StageNodeId; compact: boolean; className: string; paused: boolean }) {
  return (
    <span
      className={cn("pointer-events-none absolute border-2", compact ? "-inset-[6px] rounded-full" : "-inset-[4px] rounded-[13px]", className)}
      style={{ borderColor: accent[id], ...play(paused) }}
    />
  )
}

export function StageNode({ node, box, stage, m }: { node: StageNodeData; box: Rect; stage: StageState; m: StageMotion }) {
  const { id } = node
  const { focus, animate, births, paused, compact, emphasis } = m
  const lit = isLit(id, focus)
  const calm = Boolean(focus?.calm)
  const born = births && focus?.step === node.step
  const here = m.here === id
  const traced = stage.links.some((link) => link.to === id && link.step === node.step)
  const highlightDelay = born ? `${highlightStartS(traced)}s` : undefined
  const tests = stage.tests?.node === id ? stage.tests : null
  const rings = animate ? (
    <>
      {born ? <Ring id={id} compact={compact} className="weave-ripple" paused={paused} /> : null}
      {lit && emphasis.ring === "breathe" ? <Ring id={id} compact={compact} className="weave-breathe" paused={paused} /> : null}
      {lit && emphasis.ring === "flash" ? <Ring key={focus?.flashKey} id={id} compact={compact} className="weave-flash" paused={paused} /> : null}
    </>
  ) : null
  const shadows = [
    here ? "0 0 0 3px rgba(74,222,128,0.18)" : null,
    lit ? `0 0 0 1px ${accent[id]}55, 0 0 30px -6px ${accent[id]}` : null,
  ].filter(Boolean)

  return (
    <motion.div
      className="absolute"
      style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
      initial={animate ? { opacity: 0, scale: 0.9 } : false}
      animate={{ opacity: 1, scale: 1 }}
      exit={exit}
      transition={transition(DURATION_S.spawn, EASE.spawn, animate)}
    >
      {compact ? (
        <motion.div
          className="relative h-full w-full rounded-full"
          style={{
            backgroundColor: accent[id],
            boxShadow: `0 0 ${lit ? 14 : 8}px ${accent[id]}${lit ? "" : "80"}`,
            transition: cssTransition("box-shadow"),
            transitionDelay: highlightDelay,
          }}
          initial={false}
          animate={{ opacity: nodeOpacity(id, focus, true) }}
          transition={ease(animate)}
        >
          {rings}
        </motion.div>
      ) : (
        <div className="relative flex h-full rounded-[10px] bg-background/90" style={{ padding: `${NODE_PAD_Y}px ${NODE_PAD_X}px` }}>
          <motion.div
            className={cn("pointer-events-none absolute inset-0 rounded-[10px] border", id === "base" && "border-dashed")}
            style={{
              borderColor: here ? "var(--color-oh-accent)" : lit || calm ? accent[id] : `${accent[id]}55`,
              boxShadow: shadows.length ? shadows.join(", ") : undefined,
              transition: cssTransition("border-color", "box-shadow"),
              transitionDelay: highlightDelay,
            }}
            initial={false}
            animate={{ opacity: nodeOpacity(id, focus) }}
            transition={ease(animate)}
          />
          <motion.div
            className="relative flex min-w-0 flex-1"
            style={{ columnGap: COLUMN_GAP }}
            initial={false}
            animate={{ opacity: nodeTextOpacity(id, focus) }}
            transition={ease(animate)}
          >
            <div className="flex shrink-0 flex-col justify-center" style={{ width: TEXT_COLUMN[id] }}>
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: accent[id], boxShadow: `0 0 6px ${accent[id]}` }} />
                <span className="font-montserrat text-sm font-bold leading-tight" style={{ color: STAGE_TEXT.name }}>
                  {stageNodes[id].name}
                </span>
              </div>
              <div className="mt-0.5 whitespace-nowrap font-mono text-[11px] leading-tight" style={{ color: STAGE_TEXT.label }}>
                {stageNodes[id].label}
              </div>
            </div>
            <div className="flex min-w-0 flex-1 flex-col items-start justify-center" style={{ rowGap: CHIP_GAP }}>
              {nodeChips(id, stage, animate)}
              {tests ? <TestBar tests={tests} paused={paused} /> : null}
            </div>
          </motion.div>
          {rings}
        </div>
      )}
    </motion.div>
  )
}
