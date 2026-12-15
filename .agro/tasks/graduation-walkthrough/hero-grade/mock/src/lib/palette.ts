import type { StageLinkKind, StageNodeId } from "../data/heroTerminal"

export type Rgb = [number, number, number]

export const accent: Record<StageNodeId, string> = {
  laptop: "#d4d4d8",
  brain: "#4ade80",
  hand: "#38bdf8",
  base: "#a1a1aa",
  consoleHand: "#a78bfa",
}

export const linkColor: Record<StageLinkKind, string> = {
  socket: "#fbbf24",
  ssh: "#38bdf8",
  api: "#a78bfa",
}

export const linkLabelColor: Record<StageLinkKind, string> = {
  socket: "#fcd34d",
  ssh: "#7dd3fc",
  api: "#c4b5fd",
}

export const STAGE_TEXT = {
  name: "#fafafa",
  label: "#c4c4ca",
  region: "#c4b5fd",
  badgeText: "#000000",
  badgeFill: "#22c55e",
  passed: "#4ade80",
}

export const HERO_BACKGROUND: Rgb = [9, 9, 11]

export const STAGE_BACKING: Rgb = [11, 13, 14]

export const CHIP_FILL_ALPHA = 0.07

export const REGION_FILL_ALPHA = { lit: 0.08, rest: 0.04 }

export const rgbOf = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb

export const over = (fg: Rgb, bg: Rgb, alpha: number): Rgb => fg.map((v, i) => bg[i] + alpha * (v - bg[i])) as Rgb

const channel = (v: number) => {
  const s = v / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

export const luminance = ([r, g, b]: Rgb) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)

export function contrast(a: Rgb, b: Rgb) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

export function fadedContrast(fg: string, bg: Rgb, alpha: number, base: Rgb = STAGE_BACKING) {
  return contrast(over(rgbOf(fg), base, alpha), over(bg, base, alpha))
}
