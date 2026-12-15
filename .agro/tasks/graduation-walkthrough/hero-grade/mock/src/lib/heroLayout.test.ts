import { describe, expect, it } from "vitest"
import { consoleRegionLabel, type StageNodeId } from "../data/heroTerminal"
import {
  CARD_CLEARANCE,
  clearance,
  elbow,
  HEADLINE_CLEARANCE,
  LABEL_H,
  layoutHero,
  NODE_W,
  sample,
  type HeroContent,
  type Point,
  type Rect,
} from "./heroLayout"
import { chipRects, nodeTextRects, regionTitleRect } from "./heroLayout.testkit"
import { buildTimeline } from "./sessionTimeline"
import { deriveStage } from "./stage"

const SIDE_PADDING = 16
const PAD_TOP = 96
const PAD_BOTTOM = 80
const CONTAINER_MAX = 1280
const COLUMN_GAP = 72
const TITLE_GAP = 24
const BELOW_SUBTITLE = 254
const CARD_H = 483
const TALL_HEIGHT = 960
const TALL_EXTRA = 224

function desktopHero(width: number, viewportHeight: number) {
  const container = Math.min(width - 2 * SIDE_PADDING, CONTAINER_MAX)
  const x0 = (width - container) / 2
  const textW = (container - COLUMN_GAP) * 0.45
  const titleH = textW < 440 ? 240 : 180
  const subtitleH = textW < 470 ? 168 : 140
  const textH = titleH + TITLE_GAP + subtitleH + BELOW_SUBTITLE
  const cardH = CARD_H + (viewportHeight >= TALL_HEIGHT ? TALL_EXTRA : 0)
  const height = Math.max(viewportHeight, Math.max(textH, cardH) + PAD_TOP + PAD_BOTTOM)
  const top = PAD_TOP + (height - PAD_TOP - PAD_BOTTOM - textH) / 2
  const content: HeroContent = {
    text: { x: x0, y: top, w: textW, h: textH },
    title: { x: x0, y: top, w: textW, h: titleH },
    card: { x: x0 + textW + COLUMN_GAP, y: top + (textH - cardH) / 2, w: (container - COLUMN_GAP) * 0.55, h: cardH },
  }
  return { hero: { width, height }, content }
}

const DESKTOP = [
  [1280, 800],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [1366, 657],
  [1536, 730],
  [1280, 650],
  [1440, 760],
  [1920, 960],
  [1024, 700],
  [1100, 700],
  [1164, 700],
] as const

const ORDER: StageNodeId[] = ["laptop", "brain", "hand", "base", "consoleHand"]

const timeline = buildTimeline()
const finalStage = deriveStage(timeline.frames[timeline.frames.length - 1].view.entries)

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const inside = (r: Rect, w: number, h: number) => r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h
const contains = (outer: Rect, inner: Rect) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h
const within = (p: Point, r: Rect) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h
const centerX = (r: Rect) => r.x + r.w / 2

describe("layoutHero", () => {
  it("uses a final stage with every node, link, and the console region", () => {
    expect(finalStage.nodes).toHaveLength(5)
    expect(finalStage.links).toHaveLength(3)
    expect(finalStage.consoleRegion).toBe(true)
  })

  for (const [width, viewportHeight] of DESKTOP) {
    describe(`at a ${width}x${viewportHeight} viewport`, () => {
      const { hero, content } = desktopHero(width, viewportHeight)
      const layout = layoutHero(hero, content)!

      it("produces the full layout", () => {
        expect(layout).not.toBeNull()
      })

      it("keeps every node, the region, and every label inside the hero", () => {
        const rects: [string, Rect][] = [
          ...ORDER.map((id): [string, Rect] => [`node ${id}`, layout.nodes[id]]),
          ["region", layout.region],
          ["region title", regionTitleRect(layout, consoleRegionLabel)],
          ...Object.entries(layout.linkLabels).map(([kind, r]): [string, Rect] => [`label ${kind}`, r]),
        ]
        for (const [name, r] of rects) expect(inside(r, hero.width, hero.height), `${name} inside`).toBe(true)
      })

      it("keeps every node and the console region at least 24px from the terminal card and the chapter row", () => {
        expect(CARD_CLEARANCE).toBeGreaterThanOrEqual(24)
        for (const id of ORDER) expect(clearance(layout.nodes[id], content.card), id).toBeGreaterThanOrEqual(CARD_CLEARANCE)
        expect(clearance(layout.region, content.card)).toBeGreaterThanOrEqual(CARD_CLEARANCE)
      })

      it("keeps node labels, chips, link labels, and the region off the text block and the card", () => {
        const labels: Rect[] = [
          ...nodeTextRects(layout),
          ...chipRects(layout, finalStage),
          ...Object.values(layout.linkLabels),
          layout.region,
          regionTitleRect(layout, consoleRegionLabel),
        ]
        for (const [i, r] of labels.entries()) {
          expect(overlaps(r, content.text), `label ${i} vs text`).toBe(false)
          expect(overlaps(r, content.card), `label ${i} vs card`).toBe(false)
        }
      })

      it("keeps every chip inside its node", () => {
        const boxes = Object.values(layout.nodes)
        for (const chip of chipRects(layout, finalStage)) expect(boxes.some((box) => contains(box, chip))).toBe(true)
      })

      it("keeps nodes apart and link labels off every node and each other", () => {
        for (let i = 0; i < ORDER.length; i++) {
          for (let j = i + 1; j < ORDER.length; j++) {
            expect(overlaps(layout.nodes[ORDER[i]], layout.nodes[ORDER[j]]), `${ORDER[i]} vs ${ORDER[j]}`).toBe(false)
          }
        }
        const labels = Object.entries(layout.linkLabels)
        for (const [kind, label] of labels) {
          for (const id of ORDER) expect(overlaps(label, layout.nodes[id]), `${kind} vs ${id}`).toBe(false)
          for (const [other, rect] of labels) if (other !== kind) expect(overlaps(label, rect), `${kind} vs ${other}`).toBe(false)
        }
      })

      it("reads left to right: laptop, brain, hand, base, console", () => {
        for (let i = 1; i < ORDER.length; i++) {
          expect(centerX(layout.nodes[ORDER[i]])).toBeGreaterThan(centerX(layout.nodes[ORDER[i - 1]]))
        }
      })

      it("routes every link around the headline, the subtitle, the CTAs, and the card", () => {
        for (const [kind, cubics] of Object.entries(layout.links)) {
          for (const p of sample(cubics)) {
            expect(within(p, content.text), `${kind} vs text`).toBe(false)
            expect(within(p, content.card), `${kind} vs card`).toBe(false)
          }
        }
      })

      it("threads the socket and ssh links through the gap between the text and the card in separate lanes", () => {
        const gap = { x: content.text.x + content.text.w, y: 0, w: content.card.x - content.text.x - content.text.w, h: hero.height }
        const aboveBrain = layout.nodes.brain.y - 20
        const lane = (kind: "socket" | "ssh") =>
          sample(layout.links[kind], 24)
            .filter((p) => within(p, gap) && p.y < aboveBrain)
            .map((p) => p.x)
        expect(lane("socket").length).toBeGreaterThan(0)
        expect(lane("ssh").length).toBeGreaterThan(0)
        expect(Math.min(...lane("ssh")) - Math.max(...lane("socket"))).toBeGreaterThanOrEqual(12)
        expect(layout.linkLabels.ssh.x - Math.max(...lane("socket")), "ssh label clears the socket lane").toBeGreaterThanOrEqual(8)
      })

      it("draws the ssh link without a hook: it only moves right and up from the brain to the hand", () => {
        const points = sample(layout.links.ssh)
        for (let i = 1; i < points.length; i++) {
          expect(points[i].x).toBeGreaterThanOrEqual(points[i - 1].x - 1e-6)
          expect(points[i].y).toBeLessThanOrEqual(points[i - 1].y + 1e-6)
        }
      })

      it("keeps the laptop node at least 24px above the headline", () => {
        expect(content.title.y - (layout.nodes.laptop.y + layout.nodes.laptop.h)).toBeGreaterThanOrEqual(HEADLINE_CLEARANCE)
        expect(HEADLINE_CLEARANCE).toBeGreaterThanOrEqual(24)
      })

      it("keeps every link path inside the hero", () => {
        for (const cubics of Object.values(layout.links)) {
          for (const p of sample(cubics)) expect(p.x >= 0 && p.x <= hero.width && p.y >= 0 && p.y <= hero.height).toBe(true)
        }
      })
    })
  }

  it("draws no background diagram below 1024 wide, where the step strip takes over", () => {
    const { hero, content } = desktopHero(1440, 900)
    expect(layoutHero({ ...hero, width: 1023 }, content)).toBeNull()
    expect(layoutHero(hero, content)).not.toBeNull()
  })

  it("sizes link label pills for 12px text", () => {
    expect(LABEL_H).toBeGreaterThanOrEqual(18)
  })

  it("rounds elbow corners and keeps the end points", () => {
    const path = elbow([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: -100 },
    ])
    expect(path[0].from).toEqual({ x: 0, y: 0 })
    expect(path.at(-1)!.to).toEqual({ x: 100, y: -100 })
    for (const p of sample(path)) expect(Math.hypot(p.x - 100, p.y)).toBeGreaterThan(4)
  })

  it("stacks base above hand when the card is too narrow to hold both side by side", () => {
    const { hero, content } = desktopHero(1024, 700)
    expect(content.card.w).toBeLessThan(NODE_W.hand + NODE_W.base + 68)
    const { hand, base } = layoutHero(hero, content)!.nodes
    expect(base.y + base.h).toBeLessThan(hand.y)
    expect(centerX(base)).toBeGreaterThan(centerX(hand))
  })

  it("keeps hand and base side by side when the card is wide enough", () => {
    const { hero, content } = desktopHero(1440, 900)
    const { hand, base } = layoutHero(hero, content)!.nodes
    expect(base.y).toBe(hand.y)
  })
})
