import { describe, expect, it } from "vitest"
import { consoleRegionLabel, type StageNodeId } from "../data/heroTerminal"
import { HEADLINE_CLEARANCE, layoutFull, layoutHero, NODE_W, sample, type HeroContent, type Point, type Rect } from "./heroLayout"
import { chipRects, nodeTextRects, regionTitleRect } from "./heroLayout.testkit"
import { buildTimeline } from "./sessionTimeline"
import { deriveStage } from "./stage"

const SIDE_PADDING = 16
const PAD_TOP = 96
const PAD_BOTTOM = 80
const CONTAINER_MAX = 1280
const COLUMN_GAP = 56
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
    subtitle: { x: x0, y: top + titleH + TITLE_GAP, w: textW, h: subtitleH },
    card: { x: x0 + textW + COLUMN_GAP, y: top + (textH - cardH) / 2, w: (container - COLUMN_GAP) * 0.55, h: cardH },
  }
  return { hero: { width, height }, content }
}

const MOBILE: { hero: { width: number; height: number }; content: HeroContent } = {
  hero: { width: 390, height: 1178 },
  content: {
    text: { x: 16, y: 80, w: 358, h: 523 },
    title: { x: 16, y: 80, w: 358, h: 76 },
    subtitle: { x: 16, y: 180, w: 358, h: 176 },
    card: { x: 16, y: 651, w: 358, h: 463 },
  },
}

const SINGLE_COLUMN_1000: { hero: { width: number; height: number }; content: HeroContent } = {
  hero: { width: 1000, height: 1095 },
  content: {
    text: { x: 16, y: 112, w: 968, h: 420 },
    title: { x: 16, y: 112, w: 968, h: 48 },
    subtitle: { x: 164, y: 184, w: 672, h: 117 },
    card: { x: 16, y: 580, w: 968, h: 451 },
  },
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
        expect(layout.compact).toBe(false)
      })

      it("keeps every node, the region, and every label inside the hero", () => {
        const rects: [string, Rect][] = [
          ...ORDER.map((id): [string, Rect] => [`node ${id}`, layout.nodes[id]]),
          ["region", layout.region!],
          ["region title", regionTitleRect(layout, consoleRegionLabel)!],
          ...Object.entries(layout.linkLabels).map(([kind, r]): [string, Rect] => [`label ${kind}`, r]),
        ]
        for (const [name, r] of rects) expect(inside(r, hero.width, hero.height), `${name} inside`).toBe(true)
      })

      it("keeps node labels, chips, link labels, and the region off the text block and the card", () => {
        const labels: Rect[] = [
          ...nodeTextRects(layout),
          ...chipRects(layout, finalStage),
          ...Object.values(layout.linkLabels),
          layout.region!,
          regionTitleRect(layout, consoleRegionLabel)!,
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

      it("keeps nodes apart and link labels off every node", () => {
        for (let i = 0; i < ORDER.length; i++) {
          for (let j = i + 1; j < ORDER.length; j++) {
            expect(overlaps(layout.nodes[ORDER[i]], layout.nodes[ORDER[j]]), `${ORDER[i]} vs ${ORDER[j]}`).toBe(false)
          }
        }
        for (const [kind, label] of Object.entries(layout.linkLabels)) {
          for (const id of ORDER) expect(overlaps(label, layout.nodes[id]), `${kind} vs ${id}`).toBe(false)
        }
      })

      it("reads left to right: laptop, brain, hand, base, console", () => {
        for (let i = 1; i < ORDER.length; i++) {
          expect(centerX(layout.nodes[ORDER[i]])).toBeGreaterThan(centerX(layout.nodes[ORDER[i - 1]]))
        }
      })

      it("weaves the socket link behind the headline and the subtitle", () => {
        const points = sample(layout.links.socket)
        expect(points.some((p) => within(p, content.title))).toBe(true)
        expect(points.some((p) => within(p, content.subtitle))).toBe(true)
      })

      it("threads the ssh link through the gap between the text and the card", () => {
        const gap = { x: content.text.x + content.text.w, y: content.card.y, w: content.card.x - content.text.x - content.text.w, h: content.card.h }
        expect(sample(layout.links.ssh).some((p) => within(p, gap))).toBe(true)
      })

      it("quiets the links under the headline, the subtitle, and the CTAs, and stops before the brain node", () => {
        expect(contains(layout.quiet, content.text)).toBe(true)
        expect(layout.quiet.y + layout.quiet.h).toBeLessThanOrEqual(layout.nodes.brain.y)
        expect(layout.quiet.y).toBeGreaterThan(layout.nodes.laptop.y + layout.nodes.laptop.h)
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

  describe("compact weave", () => {
    for (const [name, { hero, content }] of [
      ["390x844", MOBILE],
      ["1000x700", SINGLE_COLUMN_1000],
    ] as const) {
      it(`uses label-free dots at ${name}, inside the hero, apart, and off the headline and subtitle`, () => {
        const layout = layoutHero(hero, content)!
        expect(layout.compact).toBe(true)
        expect(layout.region).toBeNull()
        expect(layout.linkLabels).toEqual({})
        expect(chipRects(layout, finalStage)).toEqual([])
        expect(contains(layout.quiet, content.subtitle)).toBe(true)
        expect(contains(layout.quiet, content.title)).toBe(true)
        for (const id of ORDER) {
          const dot = layout.nodes[id]
          expect(inside(dot, hero.width, hero.height), `${id} inside`).toBe(true)
          expect(overlaps(dot, content.title), `${id} vs title`).toBe(false)
          expect(overlaps(dot, content.subtitle), `${id} vs subtitle`).toBe(false)
          for (const other of ORDER) if (other !== id) expect(overlaps(dot, layout.nodes[other])).toBe(false)
        }
      })
    }

  })

  it("falls back to the compact weave only below 1024 wide", () => {
    const { hero, content } = desktopHero(1440, 900)
    expect(layoutHero({ ...hero, width: 1023 }, content)!.compact).toBe(true)
    expect(layoutHero(hero, content)!.compact).toBe(false)
  })

  it("stacks base above hand when the card is too narrow to hold both side by side", () => {
    const { hero, content } = desktopHero(1024, 700)
    expect(content.card.w).toBeLessThan(NODE_W.hand + NODE_W.base + 68)
    const { hand, base } = layoutFull(hero, content)!.nodes
    expect(base.y + base.h).toBeLessThan(hand.y)
    expect(centerX(base)).toBeGreaterThan(centerX(hand))
  })

  it("keeps hand and base side by side when the card is wide enough", () => {
    const { hero, content } = desktopHero(1440, 900)
    const { hand, base } = layoutFull(hero, content)!.nodes
    expect(base.y).toBe(hand.y)
  })
})
