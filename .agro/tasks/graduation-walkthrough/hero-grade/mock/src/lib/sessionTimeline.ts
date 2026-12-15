import {
  laptopShell,
  SESSION_END_HOLD_MS,
  sessionSteps,
  type ChapterId,
  type OutputLine,
  type SessionStep,
  type Shell,
} from "../data/heroTerminal"

export type SessionEntry =
  | { kind: "prompt"; shell: Shell; text: string; chapter: ChapterId }
  | { kind: "output"; line: OutputLine; spinning: boolean }

export type SessionView = {
  entries: SessionEntry[]
  shell: Shell
  draft: string | null
  stepIndex: number
}

export type Frame = { start: number; end: number; view: SessionView }

export type Timeline = { frames: Frame[]; total: number; stepStarts: number[] }

export const SESSION_SPEED = 1.331
const THINK_MS = 450
const STREAM_LINE_MS = 90

function seededRandom(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function keystrokeMs(char: string, random: () => number) {
  const base = 32 + random() * 58
  if (char === " ") return base + 40 + random() * 60
  if (random() < 0.04) return base + 220
  return base
}

export function buildTimeline({
  reducedMotion = false,
  seed = 7,
  steps = sessionSteps,
  speed = SESSION_SPEED,
}: { reducedMotion?: boolean; seed?: number; steps?: SessionStep[]; speed?: number } = {}): Timeline {
  const random = seededRandom(seed)
  const frames: Frame[] = []
  const stepStarts: number[] = []
  const entries: SessionEntry[] = []
  let shell = laptopShell
  let clock = 0

  const emit = (rawDuration: number, draft: string | null, stepIndex: number) => {
    const duration = rawDuration / speed
    if (duration <= 0) return
    frames.push({ start: clock, end: clock + duration, view: { entries: [...entries], shell, draft, stepIndex } })
    clock += duration
  }

  steps.forEach((step, i) => {
    stepStarts.push(clock)
    emit(THINK_MS, "", i)
    const keys = [...step.cmd].map((char) => keystrokeMs(char, random))
    if (reducedMotion) {
      emit(keys.reduce((sum, ms) => sum + ms, 0), step.cmd, i)
    } else {
      keys.forEach((ms, k) => emit(ms, step.cmd.slice(0, k + 1), i))
    }
    emit(260 + random() * 280, step.cmd, i)
    entries.push({ kind: "prompt", shell, text: step.cmd, chapter: step.chapter })
    for (const line of step.output) {
      if (line.spinnerMs) {
        entries.push({ kind: "output", line, spinning: true })
        emit(line.spinnerMs, null, i)
        entries[entries.length - 1] = { kind: "output", line, spinning: false }
      } else {
        entries.push({ kind: "output", line, spinning: false })
      }
      emit(line.afterMs ?? STREAM_LINE_MS, null, i)
    }
    if (step.enterShell) shell = step.enterShell
    emit(step.holdMs, "", i)
  })
  stepStarts.push(clock)
  emit(SESSION_END_HOLD_MS, "", steps.length - 1)

  return { frames, total: clock, stepStarts }
}

export function frameAt(timeline: Timeline, t: number): Frame {
  const { frames } = timeline
  let lo = 0
  let hi = frames.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (frames[mid].start <= t) lo = mid
    else hi = mid - 1
  }
  return frames[lo]
}

export const activeChapter = (view: SessionView, steps: SessionStep[] = sessionSteps) => steps[view.stepIndex].chapter

export function firstStepOf(chapter: ChapterId, steps: SessionStep[] = sessionSteps) {
  return Math.max(0, steps.findIndex((step) => step.chapter === chapter))
}
