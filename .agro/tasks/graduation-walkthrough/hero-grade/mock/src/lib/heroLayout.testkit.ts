import type { StageNodeId } from "../data/heroTerminal"
import {
  CHAR_11,
  CHIP_GAP,
  CHIP_H,
  COLUMN_GAP,
  LABEL_H,
  NODE_BORDER,
  NODE_PAD_X,
  NODE_PAD_Y,
  REGION_PAD,
  TEXT_COLUMN,
  type HeroLayout,
  type Rect,
} from "./heroLayout"
import type { StageState } from "./stage"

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

export function regionTitleRect(layout: HeroLayout, title: string): Rect | null {
  if (!layout.region) return null
  return { x: layout.region.x + REGION_PAD, y: layout.region.y + 3, w: title.length * CHAR_11 + 4, h: LABEL_H }
}
