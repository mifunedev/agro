import type { StageLinkKind, StageNodeId } from "../data/heroTerminal"

export type Rect = { x: number; y: number; w: number; h: number }

export type Point = { x: number; y: number }

export type Cubic = { from: Point; c1: Point; c2: Point; to: Point }

export type HeroSize = { width: number; height: number }

export type HeroContent = { text: Rect; title: Rect; card: Rect }

export type HeroLayout = {
  nodes: Record<StageNodeId, Rect>
  region: Rect
  linkLabels: Record<StageLinkKind, Rect>
  links: Record<StageLinkKind, Cubic[]>
}

export const CHAR_11 = 6.7
export const CHAR_12 = 7.3
export const NODE_PAD_X = 10
export const NODE_PAD_Y = 5
export const NODE_BORDER = 1
export const CHIP_H = 18
export const CHIP_GAP = 4
export const COLUMN_GAP = 10

const EDGE = 8
const GAP = 14
export const CARD_CLEARANCE = 24
export const REGION_PAD = 8
export const REGION_TITLE_H = 22
export const LABEL_H = 20
const LABEL_PAD_X = 16
export const HEADLINE_CLEARANCE = 24
const STACK_GAP = 8
const CORNER = 16
const SOCKET_LANE = 16
const SSH_LANE = 24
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

export const labelAt = (text: string, center: Point): Rect => {
  const w = text.length * CHAR_12 + LABEL_PAD_X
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

const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

const toward = (from: Point, to: Point, distance: number): Point => {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  return length === 0 ? from : lerp(from, to, distance / length)
}

const line = (from: Point, to: Point): Cubic => ({ from, c1: lerp(from, to, 1 / 3), c2: lerp(from, to, 2 / 3), to })

export function elbow(points: Point[], radius = CORNER): Cubic[] {
  const cubics: Cubic[] = []
  let cursor = points[0]
  for (let i = 1; i < points.length - 1; i++) {
    const [prev, corner, next] = [points[i - 1], points[i], points[i + 1]]
    const r = Math.min(radius, Math.hypot(corner.x - prev.x, corner.y - prev.y) / 2, Math.hypot(next.x - corner.x, next.y - corner.y) / 2)
    const enter = toward(corner, prev, r)
    const leave = toward(corner, next, r)
    cubics.push(line(cursor, enter))
    cubics.push({ from: enter, c1: lerp(enter, corner, 0.55), c2: lerp(leave, corner, 0.55), to: leave })
    cursor = leave
  }
  cubics.push(line(cursor, points[points.length - 1]))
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

export function clearance(a: Rect, b: Rect) {
  const dx = Math.max(b.x - right(a), a.x - right(b), 0)
  const dy = Math.max(b.y - bottom(a), a.y - bottom(b), 0)
  return Math.hypot(dx, dy)
}

export function layoutHero(hero: HeroSize, { text, title, card }: HeroContent): HeroLayout | null {
  if (hero.width < FULL_MIN_WIDTH || card.x <= right(text)) return null
  const node = (id: StageNodeId, x: number, y: number): Rect => ({ x, y, w: NODE_W[id], h: NODE_H })

  const laptop = node("laptop", text.x, title.y - HEADLINE_CLEARANCE - NODE_H)
  const brain = node("brain", right(text) - NODE_W.brain, bottom(text) + GAP)
  const hand = node("hand", card.x + 20, card.y - CARD_CLEARANCE - NODE_H)
  const baseX = right(card) - 20 - NODE_W.base
  const sideBySide = right(hand) + 2 * GAP <= baseX
  const base = node("base", baseX, sideBySide ? hand.y : hand.y - STACK_GAP - NODE_H)
  const region: Rect = {
    x: right(card) - NODE_W.consoleHand - 2 * REGION_PAD,
    y: bottom(card) + CARD_CLEARANCE,
    w: NODE_W.consoleHand + 2 * REGION_PAD,
    h: REGION_TITLE_H + NODE_H + REGION_PAD,
  }
  const consoleHand = node("consoleHand", region.x + REGION_PAD, region.y + REGION_TITLE_H)

  const nodes = { laptop, brain, hand, base, consoleHand }
  if (![...Object.values(nodes), region].every((r) => fits(r, hero))) return null
  if (right(brain) + 2 * GAP > region.x || centerX(base) >= centerX(region)) return null

  const socketLane = right(text) + SOCKET_LANE
  const sshLane = card.x - SSH_LANE
  const socketIn = brain.y + 12
  const sshOut = mid(brain).y
  const apiOut = bottom(brain) - 12

  const socket = elbow([
    { x: right(laptop), y: mid(laptop).y },
    { x: socketLane, y: mid(laptop).y },
    { x: socketLane, y: socketIn },
    { x: right(brain), y: socketIn },
  ])

  const ssh = elbow([
    { x: right(brain), y: sshOut },
    { x: sshLane, y: sshOut },
    { x: sshLane, y: mid(hand).y },
    { x: hand.x, y: mid(hand).y },
  ])

  const api = weave(
    [
      { x: right(brain), y: apiOut },
      { x: region.x, y: mid(consoleHand).y },
    ],
    { x: 160, y: 120 },
    { x: 240, y: -40 }
  )

  return {
    nodes,
    region,
    linkLabels: {
      socket: labelAt(LINK_TEXT.socket, { x: (right(laptop) + socketLane) / 2, y: mid(laptop).y }),
      ssh: labelAt(LINK_TEXT.ssh, { x: sshLane, y: (sshOut + mid(hand).y) / 2 }),
      api: labelAt(LINK_TEXT.api, sample(api, 2)[1]),
    },
    links: { socket, ssh, api },
  }
}
