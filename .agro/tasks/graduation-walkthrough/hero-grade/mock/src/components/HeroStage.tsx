import { useLayoutEffect, useState } from "react"
import { AnimatePresence } from "motion/react"
import type { StageNodeId } from "../data/heroTerminal"
import { deriveEmphasis, type FocusState } from "../lib/focus"
import { layoutHero, pathOf, type HeroContent, type HeroLayout, type Rect } from "../lib/heroLayout"
import type { StageState } from "../lib/stage"
import { StageLink, StageLinkLabel } from "./StageLink"
import { StageNode } from "./StageNode"
import { StageRegion } from "./StageRegion"
import type { StageMotion } from "./stageMotion"

const CONTENT_PARTS = ["text", "title", "card"] as const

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
      const [text, title, card] = parts.map((el) => rectOf(el!))
      setMeasure({ width: origin.width, height: origin.height, content: { text, title, card } })
    }
    read()
    const observer = new ResizeObserver(read)
    observer.observe(hero)
    parts.forEach((el) => observer.observe(el!))
    return () => observer.disconnect()
  }, [host])

  return measure
}

function StageLayer({ layout, stage, m }: { layout: HeroLayout; stage: StageState; m: StageMotion }) {
  return (
    <>
      <AnimatePresence initial={false}>
        {stage.consoleRegion ? <StageRegion key="region" box={layout.region} m={m} /> : null}
      </AnimatePresence>

      <svg className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <filter id="weave-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        <AnimatePresence initial={false}>
          {stage.links.map((link) => (
            <StageLink key={link.id} link={link} d={pathOf(layout.links[link.kind])} m={m} />
          ))}
        </AnimatePresence>
      </svg>

      <AnimatePresence initial={false}>
        {stage.links.map((link) => (
          <StageLinkLabel key={`label-${link.id}`} link={link} at={layout.linkLabels[link.kind]} m={m} />
        ))}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {stage.nodes.map((node) => (
          <StageNode key={node.id} node={node} box={layout.nodes[node.id]} stage={stage} m={m} />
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
  onFit,
}: {
  host: HTMLElement
  stage: StageState
  focus: FocusState | null
  here: StageNodeId | null
  animate: boolean
  births: boolean
  paused: boolean
  onFit: (fits: boolean) => void
}) {
  const measure = useHeroMeasure(host)
  const layout = measure ? layoutHero(measure, measure.content) : null
  const fits = layout !== null
  useLayoutEffect(() => {
    if (measure) onFit(fits)
  }, [measure, fits, onFit])
  if (!layout) return null
  const emphasis = deriveEmphasis(focus, stage)
  return <StageLayer layout={layout} stage={stage} m={{ focus, here, animate, births, paused, emphasis }} />
}
