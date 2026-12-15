import { describe, expect, it } from "vitest"
import { OPACITY } from "./focus"
import {
  accent,
  CHIP_FILL_ALPHA,
  contrast,
  fadedContrast,
  HERO_BACKGROUND,
  linkLabelColor,
  over,
  REGION_FILL_ALPHA,
  rgbOf,
  STAGE_BACKING,
  STAGE_TEXT,
} from "./palette"

const AA = 4.5
const dim = OPACITY.full.text.dim

describe("dimmed diagram text", () => {
  it("measures black on white at 21:1 and equal colors at 1:1", () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5)
    expect(contrast(HERO_BACKGROUND, HERO_BACKGROUND)).toBeCloseTo(1, 5)
  })

  const chipFill = over([255, 255, 255], STAGE_BACKING, CHIP_FILL_ALPHA)
  const regionFill = over(rgbOf(accent.consoleHand), STAGE_BACKING, REGION_FILL_ALPHA.rest)
  const cases: [string, string, ReturnType<typeof over>][] = [
    ["node name", STAGE_TEXT.name, STAGE_BACKING],
    ["node sublabel", STAGE_TEXT.label, STAGE_BACKING],
    ["chip text", STAGE_TEXT.label, chipFill],
    ["badge text", STAGE_TEXT.badgeText, rgbOf(STAGE_TEXT.badgeFill)],
    ["passed tests", STAGE_TEXT.passed, STAGE_BACKING],
    ["region title", STAGE_TEXT.region, regionFill],
    ...Object.entries(linkLabelColor).map(([kind, color]): [string, string, ReturnType<typeof over>] => [`${kind} label`, color, STAGE_BACKING]),
  ]

  for (const [name, fg, bg] of cases) {
    it(`keeps the ${name} at AA contrast while dimmed`, () => {
      expect(fadedContrast(fg, bg, dim)).toBeGreaterThanOrEqual(AA)
    })
  }
})
