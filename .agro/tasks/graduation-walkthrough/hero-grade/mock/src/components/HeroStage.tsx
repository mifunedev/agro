import { useLayoutEffect, useState, type CSSProperties, type ReactNode } from "react"
import { AnimatePresence, motion } from "motion/react"
import { consoleRegionLabel, stageNodes, type StageLinkKind, type StageNodeId } from "../data/heroTerminal"
import {
  FOCUS_EASE_S,
  labelOpacity,
  linkOpacity,
  nodeOpacity,
  OPACITY,
  regionOpacity,
  type FocusState,
} from "../lib/focus"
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

type Motion = { animate: boolean; paused: boolean; compact: boolean; focus: FocusState | null }

const play = (paused: boolean): CSSProperties => ({ animationPlayState: paused ? "paused" : "running" })

const ease = (animate: boolean) => ({ duration: animate ? FOCUS_EASE_S : 0, ease: "easeInOut" as const })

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
        strong ? "bg-oh-solid font-bold text-black" : "border border-white/10 bg-white/5 text-muted-foreground"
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
      <span className={cn("font-mono text-[11px] leading-3", tests.passed ? "text-oh-accent" : "text-muted-foreground")}>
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
      transition={{ duration: 0.35, ease: "easeOut", delay: 0.12 }}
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
  const { focus, animate, paused, compact } = m
  const lit = Boolean(focus?.nodes.includes(id))
  const born = animate && focus?.step === node.step
  const here = stage.here === id
  const tests = stage.tests?.node === id ? stage.tests : null
  const rings = animate ? (
    <>
      {born ? <Ring id={id} compact={compact} className="weave-ripple" paused={paused} /> : null}
      {lit && focus?.running ? <Ring id={id} compact={compact} className="weave-breathe" paused={paused} /> : null}
      {lit && focus?.flashKey != null ? <Ring key={focus.flashKey} id={id} compact={compact} className="weave-flash" paused={paused} /> : null}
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
      initial={born ? { opacity: 0, scale: 0.9 } : false}
      animate={{ opacity: nodeOpacity(id, focus, compact), scale: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.3 } }}
      transition={{ opacity: ease(animate), scale: { duration: 0.5, ease: [0.2, 0.8, 0.2, 1] } }}
    >
      {compact ? (
        <div
          className="relative h-full w-full rounded-full"
          style={{ backgroundColor: accent[id], boxShadow: `0 0 ${lit ? 14 : 8}px ${accent[id]}${lit ? "" : "80"}` }}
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
            transition: `border-color ${FOCUS_EASE_S}s ease-in-out, box-shadow ${FOCUS_EASE_S}s ease-in-out`,
          }}
        >
          <div className="flex shrink-0 flex-col justify-center" style={{ width: TEXT_COLUMN[id] }}>
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: accent[id], boxShadow: `0 0 6px ${accent[id]}` }} />
              <span className="font-montserrat text-sm font-bold leading-tight text-foreground">{stageNodes[id].name}</span>
            </div>
            <div className="mt-0.5 whitespace-nowrap font-mono text-[11px] leading-tight text-muted-foreground">{stageNodes[id].label}</div>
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
  const { focus, animate, paused, compact } = m
  const lit = Boolean(focus?.links.includes(link.id))
  const born = animate && focus?.step === link.step
  const packets = animate && focus?.packets === link.id
  const color = linkColor[link.kind]
  const width = compact ? 1.25 : 1.5
  const glow = OPACITY[compact ? "compact" : "full"].link.glow
  const common = { d, fill: "none", strokeLinecap: "round" as const }

  return (
    <motion.g exit={{ opacity: 0, transition: { duration: 0.3 } }}>
      <motion.path {...common} stroke={color} strokeWidth={compact ? 5 : 7} filter="url(#weave-glow)" initial={false} animate={{ opacity: lit ? glow : 0 }} transition={ease(animate)} />
      <motion.path
        {...common}
        pathLength={100}
        stroke={color}
        strokeWidth={width}
        strokeDasharray="100 100"
        className={born ? "weave-draw" : undefined}
        style={play(paused)}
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
          initial={false}
          animate={{ opacity: !focus ? 0.16 : lit ? 0.3 : 0 }}
          transition={ease(animate)}
        />
      ) : null}
      {born ? (
        <>
          <path {...common} pathLength={100} stroke={color} strokeWidth={compact ? 4 : 5} strokeDasharray="14 200" filter="url(#weave-glow)" className="weave-comet-tail" style={play(paused)} />
          <path {...common} pathLength={100} stroke="#fafafa" strokeWidth={compact ? 2 : 2.5} strokeDasharray="3 200" className="weave-comet-core" style={play(paused)} />
        </>
      ) : null}
      {packets ? (
        <>
          <path {...common} pathLength={100} stroke={color} strokeWidth={compact ? 6 : 9} strokeDasharray="0 20" filter="url(#weave-glow)" className="weave-packets" style={play(paused)} />
          <path {...common} pathLength={100} stroke="#fafafa" strokeWidth={compact ? 2.5 : 3.5} strokeDasharray="0 20" className="weave-packets" style={play(paused)} />
        </>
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
              transition: `border-color ${FOCUS_EASE_S}s ease-in-out, background-color ${FOCUS_EASE_S}s ease-in-out`,
            }}
            initial={animate ? { opacity: 0, scale: 0.96 } : false}
            animate={{ opacity: regionOpacity(focus, compact), scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ opacity: ease(animate), scale: { duration: 0.5 } }}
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
        </defs>
        <AnimatePresence initial={false}>
          {stage.links.map((link) => (
            <LinkView key={link.id} link={link} d={pathOf(layout.links[link.kind])} m={m} />
          ))}
        </AnimatePresence>
      </svg>

      <AnimatePresence initial={false}>
        {stage.links.map((link) => {
          const at = layout.linkLabels[link.kind]
          if (!at) return null
          return (
            <motion.span
              key={`label-${link.id}`}
              className="absolute flex items-center justify-center whitespace-nowrap rounded-full bg-background/90 font-mono text-[11px]"
              style={{ left: at.x, top: at.y, width: at.w, height: at.h, color: linkColor[link.kind] }}
              initial={animate ? { opacity: 0 } : false}
              animate={{ opacity: labelOpacity(link.id, focus, compact) }}
              exit={{ opacity: 0 }}
              transition={ease(animate)}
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
  animate,
  paused,
}: {
  host: HTMLElement
  stage: StageState
  focus: FocusState | null
  animate: boolean
  paused: boolean
}) {
  const measure = useHeroMeasure(host)
  const layout = measure ? layoutHero(measure, measure.content) : null
  if (!layout) return null
  return <StageLayer layout={layout} stage={stage} m={{ focus, animate, paused, compact: layout.compact }} />
}
