import type { CSSProperties, ReactNode } from "react"
import { motion } from "motion/react"
import { stageNodes, type StageNodeId } from "../data/heroTerminal"
import { isLit, isPreviewed, nodeOpacity, nodeTextOpacity } from "../lib/focus"
import { CHIP_GAP, COLUMN_GAP, NODE_PAD_X, NODE_PAD_Y, TEXT_COLUMN, type Rect } from "../lib/heroLayout"
import { cssTransition, DURATION_S, highlightStartS } from "../lib/motion"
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

function TestBar({ tests, animate, paused }: { tests: NonNullable<StageState["tests"]>; animate: boolean; paused: boolean }) {
  const filling = !tests.passed && animate
  return (
    <div className="flex items-center gap-1.5 self-stretch">
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
        {tests.passed || filling ? (
          <div
            className={cn("h-full rounded-full bg-oh-accent", filling && "stage-bar")}
            style={filling ? { animationDuration: `${Math.round(tests.runMs)}ms`, ...play(paused) } : undefined}
          />
        ) : null}
      </div>
      <span className="font-mono text-[11px] leading-3" style={{ color: tests.passed ? STAGE_TEXT.passed : STAGE_TEXT.label }}>
        {tests.passed ? `${tests.total}/${tests.total} ✔` : "…"}
      </span>
    </div>
  )
}

function nodeChips(id: StageNodeId, stage: StageState, births: boolean, paused: boolean) {
  const texts: { key: string; text: string; strong?: boolean }[] = []
  const badge = stage.badges[id]
  if (badge) texts.push({ key: "badge", text: badge, strong: true })
  for (const text of stage.chips[id] ?? []) texts.push({ key: text, text })
  const caption = stage.captions[id]
  if (caption) texts.push({ key: "caption", text: caption })
  const repo = stage.repos[id]
  if (repo) texts.push({ key: "repo", text: repo })
  return texts.slice(0, 2).map(({ key, text, strong }) => (
    <span key={key} className={cn("block max-w-full", births && "weave-chip")} style={births ? play(paused, DURATION_S.chipDelay) : undefined}>
      <Chip strong={strong}>{text}</Chip>
    </span>
  ))
}

function Ring({ id, className, paused }: { id: StageNodeId; className: string; paused: boolean }) {
  return (
    <span
      className={cn("pointer-events-none absolute -inset-[4px] rounded-[13px] border-2", className)}
      style={{ borderColor: accent[id], ...play(paused) }}
    />
  )
}

export function StageNode({ node, box, stage, m }: { node: StageNodeData; box: Rect; stage: StageState; m: StageMotion }) {
  const { id } = node
  const { focus, animate, births, paused, emphasis } = m
  const lit = isLit(id, focus)
  const previewed = isPreviewed(id, focus)
  const calm = Boolean(focus?.calm)
  const born = births && focus?.step === node.step && !focus.preview
  const here = m.here === id
  const traced = stage.links.some((link) => link.to === id && link.step === node.step)
  const tests = stage.tests?.node === id ? stage.tests : null
  const dimBorder = `${accent[id]}55`
  const shadows = [
    here ? "0 0 0 3px rgba(74,222,128,0.18)" : null,
    lit ? `0 0 0 1px ${accent[id]}55, 0 0 30px -6px ${accent[id]}` : null,
  ].filter(Boolean)

  return (
    <motion.div
      className="absolute"
      style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
      initial={false}
      animate={{ opacity: 1 }}
      exit={exit}
    >
      <div
        className={cn("relative flex h-full rounded-[10px] bg-background/90", born && "weave-spawn")}
        style={{ padding: `${NODE_PAD_Y}px ${NODE_PAD_X}px`, ...(born ? play(paused) : null) }}
      >
        <motion.div
          className={cn("pointer-events-none absolute inset-0 rounded-[10px] border", id === "base" && "border-dashed", born && "weave-highlight")}
          style={
            {
              borderColor: here ? "var(--color-oh-accent)" : lit || calm || previewed ? accent[id] : dimBorder,
              boxShadow: shadows.length ? shadows.join(", ") : undefined,
              transition: cssTransition("border-color", "box-shadow"),
              "--from-border": dimBorder,
              ...(born ? play(paused, highlightStartS(traced)) : null),
            } as CSSProperties
          }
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
            {nodeChips(id, stage, births, paused)}
            {tests ? <TestBar tests={tests} animate={animate} paused={paused} /> : null}
          </div>
        </motion.div>
        {animate ? (
          <>
            {born ? <Ring id={id} className="weave-ripple" paused={paused} /> : null}
            {lit && emphasis.ring === "breathe" ? <Ring id={id} className="weave-breathe" paused={paused} /> : null}
            {lit && emphasis.ring === "flash" ? <Ring key={focus?.flashKey} id={id} className="weave-flash" paused={paused} /> : null}
          </>
        ) : null}
      </div>
    </motion.div>
  )
}
