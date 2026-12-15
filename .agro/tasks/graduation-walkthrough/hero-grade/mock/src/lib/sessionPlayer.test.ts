import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { chapters, sandboxName, sessionSteps, stageNodes, type ChapterId } from "../data/heroTerminal"
import { SessionPlayer } from "./sessionPlayer"
import { activeChapter, buildTimeline, firstStepOf, SESSION_SPEED, type Frame } from "./sessionTimeline"
import { deriveStage } from "./stage"

const ALL_NODES = ["laptop", "brain", "hand", "base", "consoleHand"]

describe("console node and fleet table", () => {
  const fleet = sessionSteps.find((step) => step.cmd === "agro sbx list")!

  it("names the console node agro-sbx-hand-2 in the command, its output, and the stage", () => {
    const create = sessionSteps.find((step) => step.cmd.includes("--provider console"))!
    expect(create.cmd).toBe("agro sbx create agro-sbx-hand-2 --provider console --profile hand --spec n4 --operator")
    expect(create.output[0].text).toBe("Node agro-sbx-hand-2 running")
    expect(stageNodes.consoleHand).toEqual({ name: "hand-2", label: "agro-sbx-hand-2" })
    expect(create.output[0].scene).toContainEqual({ chip: "consoleHand", text: "console" })
  })

  it("names every sandbox agro-sbx-<profile>[-<n>] and matches the fleet table to the stage labels", () => {
    expect(sandboxName("brain")).toBe("agro-sbx-brain")
    expect(sandboxName("hand", 2)).toBe("agro-sbx-hand-2")
    const tableNames = fleet.output.slice(1).map((line) => line.text.split(/\s+/)[0])
    const stageLabels = (["brain", "hand", "consoleHand", "base"] as const).map((id) => stageNodes[id].label)
    expect(tableNames).toEqual(stageLabels)
  })

  it("passes --profile to every create and prints a size default only where --spec is absent", () => {
    for (const step of sessionSteps.filter((step) => step.cmd.startsWith("agro sbx create"))) {
      expect(step.cmd, step.cmd).toMatch(/--profile \w+/)
      const texts = step.output.map((line) => line.text.trim())
      expect(texts.some((text) => text.includes("profile")), step.cmd).toBe(false)
      expect(texts.includes("size n4 (default)"), step.cmd).toBe(!step.cmd.includes("--spec"))
    }
  })

  it("lists four running n4 sandboxes in row order with aligned columns", () => {
    const [head, ...rows] = fleet.output.map((line) => line.text)
    expect(rows.map((row) => row.split(/\s+/))).toEqual([
      ["agro-sbx-brain", "docker", "brain", "n4", "running"],
      ["agro-sbx-hand", "docker", "hand", "n4", "running"],
      ["agro-sbx-hand-2", "console", "hand", "n4", "running"],
      ["agro-sbx-base", "docker", "base", "n4", "running"],
    ])
    for (const column of ["PROVIDER", "PROFILE", "SIZE", "STATUS"]) {
      const at = head.indexOf(column)
      for (const row of rows) expect(row[at - 1], `${column} in ${row}`).toBe(" ")
      for (const row of rows) expect(row[at], `${column} in ${row}`).not.toBe(" ")
    }
  })
})

function record(player: SessionPlayer) {
  const seen: Frame[] = [player.getSnapshot()]
  player.subscribe(() => seen.push(player.getSnapshot()))
  return seen
}

function restartIndexes(seen: Frame[]) {
  return seen.flatMap((frame, i) =>
    i > 0 && frame.view.entries.length === 0 && seen[i - 1].view.entries.length > 0 ? [i] : []
  )
}

function spinnerLines() {
  return sessionSteps.flatMap((step) => step.output.filter((line) => line.spinnerMs))
}

function assertCompleteRun(run: Frame[]) {
  sessionSteps.forEach((step, i) => {
    const drafts = new Set(run.filter((f) => f.view.stepIndex === i).map((f) => f.view.draft))
    for (let k = 1; k <= step.cmd.length; k++) expect(drafts).toContain(step.cmd.slice(0, k))
  })
  const last = run[run.length - 1].view
  for (const line of spinnerLines()) {
    expect(run.some((f) => f.view.entries.some((e) => e.kind === "output" && e.line === line && e.spinning))).toBe(true)
    expect(last.entries.some((e) => e.kind === "output" && e.line === line && !e.spinning)).toBe(true)
  }
  const firstSeen = ALL_NODES.map((id) =>
    run.findIndex((f) => deriveStage(f.view.entries).nodes.some((node) => node.id === id))
  )
  expect(firstSeen.every((index) => index > 0)).toBe(true)
  expect([...firstSeen].sort((a, b) => a - b)).toEqual(firstSeen)
}

describe("SessionPlayer", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("plays every frame, types every command, resolves every spinner, and loops twice", () => {
    const timeline = buildTimeline()
    const player = new SessionPlayer(timeline)
    const seen = record(player)
    player.start()
    vi.advanceTimersByTime(timeline.total * 2 + 500)

    const restarts = restartIndexes(seen)
    expect(restarts).toHaveLength(2)
    expect(seen.slice(0, restarts[0])).toEqual(timeline.frames)
    for (const r of restarts) {
      expect(seen[r]).toBe(timeline.frames[0])
      expect(seen[r].view.stepIndex).toBe(0)
      expect(seen[r].view.draft).toBe("")
    }
    assertCompleteRun(seen.slice(0, restarts[0]))
    assertCompleteRun(seen.slice(restarts[0], restarts[1]))
    expect(deriveStage(seen[restarts[0] - 1].view.entries).nodes.map((n) => n.id)).toEqual(ALL_NODES)
    expect(deriveStage(seen[restarts[0]].view.entries).nodes).toEqual([])
    console.info(`full loop: ${(timeline.total / 1000).toFixed(1)} s, ${timeline.frames.length} frames`)
  })

  it("scales every duration by SESSION_SPEED", () => {
    const base = buildTimeline({ speed: 1 })
    const timeline = buildTimeline()
    expect(timeline.frames).toHaveLength(base.frames.length)
    expect(timeline.total).toBeCloseTo(base.total / SESSION_SPEED, 6)
    timeline.frames.forEach((frame, i) => {
      expect(frame.end - frame.start).toBeCloseTo((base.frames[i].end - base.frames[i].start) / SESSION_SPEED, 6)
    })
  })

  it("keeps advancing and looping under reduced motion, with whole-line commands and the same pacing", () => {
    const timeline = buildTimeline({ reducedMotion: true })
    expect(timeline.total).toBeCloseTo(buildTimeline().total, 6)
    const player = new SessionPlayer(timeline)
    const seen = record(player)
    player.start()
    vi.advanceTimersByTime(timeline.total * 2 + 500)

    const restarts = restartIndexes(seen)
    expect(restarts).toHaveLength(2)
    sessionSteps.forEach((step, i) => {
      const drafts = new Set(seen.filter((f) => f.view.stepIndex === i && f.view.draft !== null).map((f) => f.view.draft))
      expect([...drafts].every((d) => d === "" || d === step.cmd)).toBe(true)
      expect(drafts).toContain(step.cmd)
    })
    const end = seen[restarts[0] - 1].view
    expect(deriveStage(end.entries).nodes.map((n) => n.id)).toEqual(ALL_NODES)
  })

  it("continues to the end and loops after a chapter jump mid-session", () => {
    const timeline = buildTimeline()
    const player = new SessionPlayer(timeline)
    const seen = record(player)
    player.start()
    vi.advanceTimersByTime(5000)

    const target = firstStepOf("console")
    player.jumpToStep(target)
    const jumped = player.getSnapshot().view
    expect(jumped.stepIndex).toBe(target)
    expect(jumped.draft).toBe("")
    expect(jumped.entries.filter((e) => e.kind === "prompt")).toHaveLength(target)

    const fromJump = seen.length - 1
    vi.advanceTimersByTime(timeline.total - timeline.stepStarts[target] + 2000)
    const after = seen.slice(fromJump)
    const restart = restartIndexes(after)[0]
    expect(restart).toBeGreaterThan(0)
    expect(after[restart - 1].view.entries.filter((e) => e.kind === "prompt")).toHaveLength(sessionSteps.length)
    expect(after[restart].view.stepIndex).toBe(0)
    expect(after.slice(restart).some((f) => f.view.stepIndex === 0 && (f.view.draft ?? "").length > 0)).toBe(true)
  })

  for (const speed of [1, 1.1, 1.21, 1.331, 1.5]) {
    it(`lands on each chapter's first step after a jump at speed ${speed}`, () => {
      const player = new SessionPlayer(buildTimeline({ speed }))
      for (const chapter of chapters) {
        const target = firstStepOf(chapter.id)
        player.jumpToStep(target)
        const view = player.getSnapshot().view
        expect(view.stepIndex, chapter.id).toBe(target)
        expect(sessionSteps[view.stepIndex].chapter).toBe(chapter.id)
        expect(view.draft).toBe("")
        expect(view.entries.filter((e) => e.kind === "prompt")).toHaveLength(target)
      }
    })
  }

  const CHAPTER_COMMANDS: Record<Exclude<ChapterId, "install">, string> = {
    brain: "agro sbx create agro-sbx-brain --profile brain --harness claude",
    hand: "agro sbx create agro-sbx-hand --profile hand --project mifunedev/website",
    base: "agro sbx create agro-sbx-base --profile base",
    console: "agro auth login",
    fleet: "agro sbx list",
  }

  it("plays the install as a prelude before the Brain chapter, with no chapter button active", () => {
    const view = new SessionPlayer(buildTimeline()).getSnapshot().view
    expect(sessionSteps[view.stepIndex].cmd).toBe("npm install -g @mifune/agro")
    expect(chapters.some((chapter) => chapter.id === activeChapter(view))).toBe(false)
    expect(firstStepOf("brain")).toBe(1)
  })

  for (const chapter of chapters) {
    it(`types the ${chapter.label} chapter's own first command after its button jump, with ${chapter.label} active`, () => {
      const player = new SessionPlayer(buildTimeline())
      const seen = record(player)
      player.start()
      vi.advanceTimersByTime(3000)
      player.jumpToStep(firstStepOf(chapter.id))
      const fromJump = seen.length - 1
      expect(activeChapter(player.getSnapshot().view)).toBe(chapter.id)
      vi.advanceTimersByTime(1200)
      const typing = seen.slice(fromJump).find((frame) => frame.view.draft)!
      expect(CHAPTER_COMMANDS[chapter.id].startsWith(typing.view.draft!)).toBe(true)
      expect(sessionSteps[typing.view.stepIndex].cmd).toBe(CHAPTER_COMMANDS[chapter.id])
      expect(activeChapter(typing.view)).toBe(chapter.id)
    })
  }

  it("stops time while paused and continues on resume", () => {
    const timeline = buildTimeline()
    const player = new SessionPlayer(timeline)
    player.start()
    vi.advanceTimersByTime(3000)

    const t0 = player.time
    const frame0 = player.getSnapshot()
    player.setPaused(true)
    vi.advanceTimersByTime(10000)
    expect(player.time).toBe(t0)
    expect(player.getSnapshot()).toBe(frame0)

    player.setPaused(false)
    vi.advanceTimersByTime(1000)
    expect(player.time).toBeGreaterThanOrEqual(t0 + 984)
    expect(player.time).toBeLessThanOrEqual(t0 + 1016)
  })

  it("freezes at any step through jumpToStep, including the final state", () => {
    const timeline = buildTimeline()
    const player = new SessionPlayer(timeline)
    player.setPaused(true)
    player.jumpToStep(sessionSteps.length)
    player.start()
    vi.advanceTimersByTime(10000)
    const view = player.getSnapshot().view
    expect(view.entries.filter((e) => e.kind === "prompt")).toHaveLength(sessionSteps.length)
    expect(deriveStage(view.entries).nodes.map((n) => n.id)).toEqual(ALL_NODES)
  })
})
