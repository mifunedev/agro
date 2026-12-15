import { frameAt, type Frame, type Timeline } from "./sessionTimeline"

const TICK_MS = 16

export class SessionPlayer {
  private t = 0
  private paused = false
  private last = 0
  private timer: ReturnType<typeof setInterval> | null = null
  private frame: Frame
  private listeners = new Set<() => void>()

  constructor(
    readonly timeline: Timeline,
    private readonly now: () => number = () => Date.now()
  ) {
    this.frame = frameAt(timeline, 0)
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  readonly getSnapshot = () => this.frame

  get time() {
    return this.t
  }

  get isPaused() {
    return this.paused
  }

  start() {
    if (this.timer !== null) return
    this.last = this.now()
    this.timer = setInterval(() => this.tick(), TICK_MS)
  }

  stop() {
    if (this.timer === null) return
    clearInterval(this.timer)
    this.timer = null
  }

  setPaused(paused: boolean) {
    this.paused = paused
  }

  seek(t: number) {
    const remainder = t % this.timeline.total
    this.t = remainder < 0 ? remainder + this.timeline.total : remainder
    this.publish()
  }

  jumpToStep(index: number) {
    this.seek(this.timeline.stepStarts[Math.min(index, this.timeline.stepStarts.length - 1)])
  }

  private tick() {
    const now = this.now()
    const elapsed = now - this.last
    this.last = now
    if (this.paused) return
    this.t = (this.t + elapsed) % this.timeline.total
    this.publish()
  }

  private publish() {
    const next = frameAt(this.timeline, this.t)
    if (next === this.frame) return
    this.frame = next
    for (const listener of this.listeners) listener()
  }
}
