import { useLayoutEffect, useState, type CSSProperties, type ReactNode } from "react"
import { AnimatePresence, motion } from "motion/react"
import { consoleRegionLabel, stageNodes, type StageLinkKind, type StageNodeId } from "../data/heroTerminal"
import {
  deriveEmphasis,
  labelOpacity,
  linkOpacity,
  nodeOpacity,
  OPACITY,
  regionOpacity,
  type Emphasis,
  type FocusState,
} from "../lib/focus"
import { BIRTH, cssTransition, highlightStartS, DURATION_S, EASE, transition } from "../lib/motion"
import {
  CHIP_GAP,
  COLUMN_GAP,
  layoutHero,
  NODE_PAD_X,
  NODE_PAD_Y,
  pathOf,
  TEXT_COLUMN,
  type HeroContent,
  type HeroLayout,
  type Rect,
} from "../lib/heroLayout"
import type { StageLink, StageNode, StageState } from "../lib/stage"
import { cn } from "../lib/utils"

const accent: Record<StageNodeId, string> = {
  laptop: "#d4d4d8",
  brain: "#4ade80",
  hand: "#38bdf8",
  base: "#a1a1aa",
  consoleHand: "#a78bfa",
}

const linkColor: Record<StageLinkKind, string> = {
  socket: "#fbbf24",
  ssh: "#38bdf8",
  api: "#a78bfa",
}

const CONTENT_PARTS = ["text", "title", "subtitle", "card"] as const

const QUIET_DIM = 0.85

type Motion = {
  animate: boolean
  births: boolean
  paused: boolean
  compact: boolean
  focus: FocusState | null
  here: StageNodeId | null
  emphasis: Emphasis
}

const play = (paused: boolean, delayS = 0): CSSProperties => ({
  animationPlayState: paused ? "paused" : "running",
  animationDelay: delayS ? `${delayS}s` : undefined,
})

const ease = (animate: boolean) => transition(DURATION_S.focus, EASE.focus, animate)

const highlight = (animate: boolean, delay: number) => transition(DURATION_S.focus, EASE.focus, animate, delay)

const exit = { opacity: 0, transition: transition(DURATION_S.exit, EASE.focus) }

function useHeroMeasure(host: HTMLElement) {
  const [measure, setMeasure] = useState<{ width: number; height: number; content: HeroContent } | null>(null)

  useLayoutEffect(() => {
    const hero = host.parentElement
    if (!hero) return
    const parts = CONTENT_PARTS.map((part) => hero.querySelector<HTMLElement>(`[data-stage="${part}"]`))
    if (parts.some((el) => !el)) return
    const read = () => {
      const origin = hero.getBoundingClientRect()
      const rectOf = (el: HTMLElement): Rect => {
        const r = el.getBoundingClientRect()
        return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height }
      }
      const [text, title, subtitle, card] = parts.map((el) => rectOf(el!))
      setMeasure({ width: origin.width, height: origin.height, content: { text, title, subtitle, card } })
    }
    read()
    const observer = new ResizeObserver(read)
    observer.observe(hero)
    parts.forEach((el) => observer.observe(el!))
    return () => observer.disconnect()
  }, [host])

  return measure
}

function Chip({ children, strong }: { children: ReactNode; strong?: boolean }) {
  return (
    <span
      className={cn(
        "inline-block max-w-full whitespace-nowrap rounded-md px-1.5 py-px font-mono text-[11px] leading-[14px]",
        strong ? "bg-oh-solid font-bold text-black" : "border border-white/15 bg-white/[0.07] text-stage-label"
      )}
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
      <span className={cn("font-mono text-[11px] leading-3", tests.passed ? "text-oh-accent" : "text-stage-label")}>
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

function NodeView({ node, box, stage, m }: { node: StageNode; box: Rect; stage: StageState; m: Motion }) {
  const { id } = node
  const { focus, animate, births, paused, compact, emphasis } = m
  const lit = Boolean(focus?.nodes.includes(id))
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
      animate={{ opacity: nodeOpacity(id, focus, compact), scale: 1 }}
      exit={exit}
      transition={{
        opacity: born ? transition(DURATION_S.spawn, EASE.spawn, animate) : ease(animate),
        scale: transition(DURATION_S.spawn, EASE.spawn, animate),
      }}
    >
      {compact ? (
        <div
          className="relative h-full w-full rounded-full"
          style={{
            backgroundColor: accent[id],
            boxShadow: `0 0 ${lit ? 14 : 8}px ${accent[id]}${lit ? "" : "80"}`,
            transition: cssTransition("box-shadow"),
            transitionDelay: highlightDelay,
          }}
        >
          {rings}
        </div>
      ) : (
        <div
          className={cn("relative flex h-full rounded-[10px] border bg-background/90", id === "base" && "border-dashed")}
          style={{
            padding: `${NODE_PAD_Y}px ${NODE_PAD_X}px`,
            columnGap: COLUMN_GAP,
            borderColor: here ? "var(--color-oh-accent)" : lit ? accent[id] : `${accent[id]}55`,
            boxShadow: shadows.length ? shadows.join(", ") : undefined,
            transition: cssTransition("border-color", "box-shadow"),
            transitionDelay: highlightDelay,
          }}
        >
          <div className="flex shrink-0 flex-col justify-center" style={{ width: TEXT_COLUMN[id] }}>
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: accent[id], boxShadow: `0 0 6px ${accent[id]}` }} />
              <span className="font-montserrat text-sm font-bold leading-tight text-foreground">{stageNodes[id].name}</span>
            </div>
            <div className="mt-0.5 whitespace-nowrap font-mono text-[11px] leading-tight text-stage-label">{stageNodes[id].label}</div>
          </div>
          <div className="flex min-w-0 flex-1 flex-col items-start justify-center" style={{ rowGap: CHIP_GAP }}>
            {nodeChips(id, stage, animate)}
            {tests ? <TestBar tests={tests} paused={paused} /> : null}
          </div>
          {rings}
        </div>
      )}
    </motion.div>
  )
}

function LinkView({ link, d, m }: { link: StageLink; d: string; m: Motion }) {
  const { focus, animate, births, paused, compact, emphasis } = m
  const lit = Boolean(focus?.links.includes(link.id))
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
      <motion.path {...common} stroke={color} strokeWidth={compact ? 5 : 7} filter="url(#weave-glow)" initial={born ? { opacity: 0 } : false} animate={{ opacity: lit ? glow : 0 }} transition={highlight(animate, highlightDelay)} />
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
      {animate ? (
        <motion.path
          {...common}
          stroke="#fafafa"
          strokeWidth={width}
          strokeDasharray="2 12"
          className="weave-drift"
          style={play(paused)}
          initial={born ? { opacity: 0 } : false}
          animate={{ opacity: !focus ? 0.16 : lit ? 0.3 : 0 }}
          transition={highlight(animate, highlightDelay)}
        />
      ) : null}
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

function StageLayer({ layout, stage, m }: { layout: HeroLayout; stage: StageState; m: Motion }) {
  const { focus, animate, compact } = m
  return (
    <>
      <AnimatePresence initial={false}>
        {stage.consoleRegion && layout.region ? (
          <motion.div
            key="region"
            className="absolute rounded-[14px] border border-dashed"
            style={{
              left: layout.region.x,
              top: layout.region.y,
              width: layout.region.w,
              height: layout.region.h,
              borderColor: focus?.region ? "#a78bfa" : "#a78bfa59",
              backgroundColor: focus?.region ? "#a78bfa14" : "#a78bfa0a",
              transition: cssTransition("border-color", "background-color"),
            }}
            initial={animate ? { opacity: 0, scale: 0.96 } : false}
            animate={{ opacity: regionOpacity(focus, compact), scale: 1 }}
            exit={exit}
            transition={{ opacity: ease(animate), scale: transition(DURATION_S.spawn, EASE.spawn, animate) }}
          >
            <span className="absolute left-2 top-[3px] font-mono text-[11px] leading-4 text-[#c4b5fd]">{consoleRegionLabel}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <svg className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <filter id="weave-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
          <filter id="weave-feather" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
          <mask id="weave-quiet" maskUnits="userSpaceOnUse" x="-50%" y="-50%" width="200%" height="200%">
            <rect x="-50%" y="-50%" width="200%" height="200%" fill="white" />
            <rect x={layout.quiet.x} y={layout.quiet.y} width={layout.quiet.w} height={layout.quiet.h} rx={16} fill="black" fillOpacity={QUIET_DIM} filter="url(#weave-feather)" />
          </mask>
        </defs>
        <g mask="url(#weave-quiet)">
          <AnimatePresence initial={false}>
            {stage.links.map((link) => (
              <LinkView key={link.id} link={link} d={pathOf(layout.links[link.kind])} m={m} />
            ))}
          </AnimatePresence>
        </g>
      </svg>

      <AnimatePresence initial={false}>
        {stage.links.map((link) => {
          const at = layout.linkLabels[link.kind]
          if (!at) return null
          const born = m.births && focus?.step === link.step
          return (
            <motion.span
              key={`label-${link.id}`}
              className="absolute flex items-center justify-center whitespace-nowrap rounded-full bg-background/90 font-mono text-[11px]"
              style={{ left: at.x, top: at.y, width: at.w, height: at.h, color: linkColor[link.kind] }}
              initial={animate ? { opacity: 0 } : false}
              animate={{ opacity: labelOpacity(link.id, focus, compact) }}
              exit={exit}
              transition={born ? transition(DURATION_S.label, EASE.enter, animate, BIRTH.link.start) : ease(animate)}
            >
              {link.label}
            </motion.span>
          )
        })}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {stage.nodes.map((node) => (
          <NodeView key={node.id} node={node} box={layout.nodes[node.id]} stage={stage} m={m} />
        ))}
      </AnimatePresence>
    </>
  )
}

export function HeroStage({
  host,
  stage,
  focus,
  here,
  animate,
  births,
  paused,
}: {
  host: HTMLElement
  stage: StageState
  focus: FocusState | null
  here: StageNodeId | null
  animate: boolean
  births: boolean
  paused: boolean
}) {
  const measure = useHeroMeasure(host)
  const layout = measure ? layoutHero(measure, measure.content) : null
  if (!layout) return null
  const emphasis = deriveEmphasis(focus, stage)
  return <StageLayer layout={layout} stage={stage} m={{ focus, here, animate, births, paused, compact: layout.compact, emphasis }} />
}
