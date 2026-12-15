import type { StageLinkKind, StageNodeId } from "../data/heroTerminal"
import type { StageState } from "./stage"

export type Rect = { x: number; y: number; w: number; h: number }

export type Point = { x: number; y: number }

export type Cubic = { from: Point; c1: Point; c2: Point; to: Point }

export type HeroSize = { width: number; height: number }

export type HeroContent = { text: Rect; title: Rect; subtitle: Rect; card: Rect }

export type HeroLayout = {
  compact: boolean
  nodes: Record<StageNodeId, Rect>
  region: Rect | null
  regionTitle: Rect | null
  linkLabels: Partial<Record<StageLinkKind, Rect>>
  links: Record<StageLinkKind, Cubic[]>
}

export const CHAR_11 = 6.7
export const NODE_PAD_X = 10
export const NODE_PAD_Y = 5
export const NODE_BORDER = 1
export const CHIP_H = 18
export const CHIP_GAP = 4
export const COLUMN_GAP = 10
export const DOT = 8

const EDGE = 8
const GAP = 14
const REGION_PAD = 8
const REGION_TITLE_H = 22
const LABEL_H = 16
const STACK_GAP = 8
export const FULL_MIN_WIDTH = 1024

export const TEXT_COLUMN: Record<StageNodeId, number> = { laptop: 72, brain: 96, hand: 96, base: 96, consoleHand: 104 }

const CHIP_COLUMN: Record<StageNodeId, number> = { laptop: 40, brain: 72, hand: 128, base: 140, consoleHand: 134 }

export const NODE_W = Object.fromEntries(
  (Object.keys(TEXT_COLUMN) as StageNodeId[]).map((id) => [
    id,
    2 * (NODE_PAD_X + NODE_BORDER) + TEXT_COLUMN[id] + COLUMN_GAP + CHIP_COLUMN[id],
  ])
) as Record<StageNodeId, number>

export const NODE_H = 2 * (NODE_PAD_Y + NODE_BORDER) + 2 * CHIP_H + CHIP_GAP

export const LINK_TEXT: Record<StageLinkKind, string> = { socket: "docker.sock", ssh: "ssh", api: "api" }

const right = (r: Rect) => r.x + r.w
const bottom = (r: Rect) => r.y + r.h
const mid = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })
const centerX = (r: Rect) => r.x + r.w / 2

const labelAt = (text: string, center: Point): Rect => {
  const w = text.length * CHAR_11 + 10
  return { x: center.x - w / 2, y: center.y - LABEL_H / 2, w, h: LABEL_H }
}

export function weave(points: Point[], startDir: Point, endDir: Point): Cubic[] {
  const n = points.length
  const at = (i: number): Point =>
    i < 0 ? { x: points[0].x - startDir.x, y: points[0].y - startDir.y }
    : i >= n ? { x: points[n - 1].x + endDir.x, y: points[n - 1].y + endDir.y }
    : points[i]
  const cubics: Cubic[] = []
  for (let i = 0; i < n - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    cubics.push({
      from: p1,
      c1: { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      c2: { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
      to: p2,
    })
  }
  return cubics
}

export const pathOf = (cubics: Cubic[]) =>
  cubics
    .map((c, i) => `${i === 0 ? `M ${c.from.x} ${c.from.y} ` : ""}C ${c.c1.x} ${c.c1.y} ${c.c2.x} ${c.c2.y} ${c.to.x} ${c.to.y}`)
    .join(" ")

export function sample(cubics: Cubic[], perCubic = 12): Point[] {
  const points: Point[] = [cubics[0].from]
  for (const { from, c1, c2, to } of cubics) {
    for (let k = 1; k <= perCubic; k++) {
      const t = k / perCubic
      const u = 1 - t
      const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
      points.push({ x: a * from.x + b * c1.x + c * c2.x + d * to.x, y: a * from.y + b * c1.y + c * c2.y + d * to.y })
    }
  }
  return points
}

const fits = (r: Rect, hero: HeroSize) =>
  r.x >= EDGE && r.y >= EDGE && right(r) <= hero.width - EDGE && bottom(r) <= hero.height - EDGE

export function layoutHero(hero: HeroSize, content: HeroContent): HeroLayout | null {
  return (hero.width >= FULL_MIN_WIDTH ? layoutFull(hero, content) : null) ?? layoutCompact(hero, content)
}

export function layoutFull(hero: HeroSize, { text, title, subtitle, card }: HeroContent): HeroLayout | null {
  if (card.x <= right(text)) return null
  const node = (id: StageNodeId, x: number, y: number): Rect => ({ x, y, w: NODE_W[id], h: NODE_H })
  const gutter = (right(text) + card.x) / 2

  const laptop = node("laptop", text.x, text.y - GAP - NODE_H)
  const brain = node("brain", right(text) - NODE_W.brain, bottom(text) + GAP)
  const hand = node("hand", card.x + 20, card.y - GAP - NODE_H)
  const baseX = right(card) - 20 - NODE_W.base
  const sideBySide = right(hand) + 2 * GAP <= baseX
  const base = node("base", baseX, sideBySide ? hand.y : hand.y - STACK_GAP - NODE_H)
  const region: Rect = {
    x: right(card) - NODE_W.consoleHand - 2 * REGION_PAD,
    y: bottom(card) + GAP,
    w: NODE_W.consoleHand + 2 * REGION_PAD,
    h: REGION_TITLE_H + NODE_H + REGION_PAD,
  }
  const consoleHand = node("consoleHand", region.x + REGION_PAD, region.y + REGION_TITLE_H)

  const nodes = { laptop, brain, hand, base, consoleHand }
  if (![...Object.values(nodes), region].every((r) => fits(r, hero))) return null
  if (right(brain) + 2 * GAP > region.x || centerX(base) >= centerX(region)) return null

  const socketStart = { x: right(laptop), y: mid(laptop).y }
  const socket = weave(
    [
      socketStart,
      { x: text.x + text.w * 0.9, y: title.y + title.h * 0.5 },
      { x: text.x + text.w * 0.42, y: subtitle.y + subtitle.h * 0.45 },
      { x: mid(brain).x, y: brain.y },
    ],
    { x: 140, y: 30 },
    { x: 0, y: 200 }
  )

  const ssh = weave(
    [
      { x: right(brain), y: mid(brain).y },
      { x: gutter, y: bottom(card) - 60 },
      { x: gutter, y: card.y + 60 },
      { x: hand.x, y: mid(hand).y },
    ],
    { x: 60, y: 0 },
    { x: 60, y: 0 }
  )

  const apiStart = { x: right(brain), y: mid(brain).y + 10 }
  const apiEnd = { x: region.x, y: mid(consoleHand).y }
  const api = weave([apiStart, apiEnd], { x: 240, y: 60 }, { x: 240, y: -60 })

  return {
    compact: false,
    nodes,
    region,
    regionTitle: { x: region.x + REGION_PAD, y: region.y + 3, w: 12 * CHAR_11 + 4, h: LABEL_H },
    linkLabels: {
      socket: labelAt(LINK_TEXT.socket, { x: socketStart.x + 58, y: socketStart.y - 14 }),
      ssh: labelAt(LINK_TEXT.ssh, { x: gutter, y: mid(card).y }),
      api: labelAt(LINK_TEXT.api, sample(api, 2)[1]),
    },
    links: { socket, ssh, api },
  }
}

export function layoutCompact(hero: HeroSize, { text, title, subtitle }: HeroContent): HeroLayout | null {
  const dot = (p: Point): Rect => ({ x: p.x - DOT / 2, y: p.y - DOT / 2, w: DOT, h: DOT })
  const seam = (bottom(title) + subtitle.y) / 2
  const inset = EDGE + DOT / 2 + 2
  const left = Math.max(inset, text.x - 2)
  const far = Math.min(hero.width - inset, right(text) + 12)
  const nodes = {
    laptop: dot({ x: left, y: title.y - 20 }),
    brain: dot({ x: far, y: seam }),
    hand: dot({ x: left, y: bottom(subtitle) + 18 }),
    base: dot({ x: far, y: title.y - 40 }),
    consoleHand: dot({ x: far, y: bottom(subtitle) + 34 }),
  }
  if (!Object.values(nodes).every((r) => fits(r, hero))) return null
  const c = (id: StageNodeId) => mid(nodes[id])
  const sweep = (far - left) * 0.45
  return {
    compact: true,
    nodes,
    region: null,
    regionTitle: null,
    linkLabels: {},
    links: {
      socket: weave([c("laptop"), c("brain")], { x: sweep, y: 0 }, { x: sweep, y: 0 }),
      ssh: weave([c("brain"), c("hand")], { x: -sweep, y: 0 }, { x: -sweep, y: 0 }),
      api: weave([c("brain"), c("consoleHand")], { x: -40, y: 60 }, { x: 40, y: 60 }),
    },
  }
}

export function chipRects(layout: HeroLayout, stage: StageState): Rect[] {
  if (layout.compact) return []
  const rects: Rect[] = []
  for (const { id } of stage.nodes) {
    const box = layout.nodes[id]
    const texts = [stage.badges[id], ...(stage.chips[id] ?? []), stage.captions[id], stage.repos[id]]
      .filter((text): text is string => Boolean(text))
      .slice(0, 2)
    texts.forEach((text, i) => {
      rects.push({
        x: box.x + NODE_BORDER + NODE_PAD_X + TEXT_COLUMN[id] + COLUMN_GAP,
        y: box.y + NODE_BORDER + NODE_PAD_Y + i * (CHIP_H + CHIP_GAP),
        w: text.length * CHAR_11 + 12,
        h: CHIP_H,
      })
    })
  }
  return rects
}

export function nodeTextRects(layout: HeroLayout): Rect[] {
  if (layout.compact) return []
  return (Object.keys(layout.nodes) as StageNodeId[]).map((id) => {
    const box = layout.nodes[id]
    return { x: box.x + NODE_BORDER + NODE_PAD_X, y: box.y + NODE_BORDER + NODE_PAD_Y, w: TEXT_COLUMN[id], h: 2 * CHIP_H + CHIP_GAP }
  })
}
