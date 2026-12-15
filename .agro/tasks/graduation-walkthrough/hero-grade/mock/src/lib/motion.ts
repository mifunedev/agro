import type { CSSProperties } from "react"

export type CubicBezier = [number, number, number, number]

export const EASE = {
  focus: [0.42, 0, 0.58, 1],
  enter: [0, 0, 0.58, 1],
  spawn: [0.2, 0.8, 0.2, 1],
  draw: [0.45, 0, 0.2, 1],
} satisfies Record<string, CubicBezier>

export const PHASE_S = {
  appear: 0.5,
  trace: 0.8,
  link: 0.32,
  highlight: 0.32,
}

export const DURATION_S = {
  focus: PHASE_S.highlight,
  exit: 0.3,
  spawn: PHASE_S.appear,
  chip: 0.35,
  chipDelay: 0.12,
  ripple: PHASE_S.appear,
  draw: PHASE_S.trace,
  label: PHASE_S.link,
  packets: 0.9,
  breathe: 1.4,
  flash: 0.8,
  caret: 1.05,
}

export const SPINNER_FRAME_MS = 80

export const COPY_FEEDBACK_MS = 2000

export type Phase = keyof typeof PHASE_S

export type BirthSchedule = Record<Phase, { start: number; end: number }>

export function birthSchedule(animate = true): BirthSchedule {
  let clock = 0
  const schedule = {} as BirthSchedule
  for (const phase of Object.keys(PHASE_S) as Phase[]) {
    const length = animate ? PHASE_S[phase] : 0
    schedule[phase] = { start: clock, end: clock + length }
    clock += length
  }
  return schedule
}

export const BIRTH = birthSchedule()

export const highlightStartS = (traced: boolean) => (traced ? BIRTH.highlight.start : BIRTH.appear.end)

const bezier = ([a, b, c, d]: CubicBezier) => `cubic-bezier(${a}, ${b}, ${c}, ${d})`

export const motionCssVars = {
  "--motion-focus": `${DURATION_S.focus}s`,
  "--motion-spawn": `${DURATION_S.spawn}s`,
  "--motion-chip": `${DURATION_S.chip}s`,
  "--motion-ripple": `${DURATION_S.ripple}s`,
  "--motion-draw": `${DURATION_S.draw}s`,
  "--motion-packets": `${DURATION_S.packets}s`,
  "--motion-breathe": `${DURATION_S.breathe}s`,
  "--motion-flash": `${DURATION_S.flash}s`,
  "--motion-caret": `${DURATION_S.caret}s`,
  "--ease-focus": bezier(EASE.focus),
  "--ease-enter": bezier(EASE.enter),
  "--ease-spawn": bezier(EASE.spawn),
  "--ease-draw": bezier(EASE.draw),
} as CSSProperties

export const transition = (seconds: number, ease: CubicBezier, animate = true, delay = 0) => ({
  duration: animate ? seconds : 0,
  ease,
  delay: animate ? delay : 0,
})

export const cssTransition = (...properties: string[]) =>
  properties.map((property) => `${property} var(--motion-focus) var(--ease-focus)`).join(", ")
