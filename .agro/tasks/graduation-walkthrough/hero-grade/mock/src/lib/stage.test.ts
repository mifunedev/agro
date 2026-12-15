import { describe, expect, it } from "vitest"
import { sessionSteps, type OutputLine, type StageLinkId } from "../data/heroTerminal"
import { deriveEmphasis, type FocusState } from "./focus"
import { BIRTH, birthSchedule, DURATION_S, highlightStartS, PHASE_S } from "./motion"
import { SessionPlayer } from "./sessionPlayer"
import { buildTimeline, type SessionEntry } from "./sessionTimeline"
import { deriveStage } from "./stage"

const prompt = (text: string): SessionEntry => ({
  kind: "prompt",
  shell: { user: "you", host: "laptop", cwd: "~" },
  text,
  chapter: "brain",
})

const output = (line: OutputLine, spinning = false): SessionEntry => ({ kind: "output", line, spinning })

const focusAt = (step: number, extra: Partial<FocusState> = {}): FocusState => ({
  step,
  nodes: [],
  links: [],
  region: false,
  packets: null,
  running: false,
  flashKey: null,
  calm: false,
  preview: false,
  ...extra,
})

describe("deriveStage", () => {
  it("returns an empty stage before any output", () => {
    expect(deriveStage([])).toEqual({
      nodes: [],
      badges: {},
      chips: {},
      captions: {},
      repos: {},
      links: [],
      consoleRegion: false,
      tests: null,
    })
  })

  it("applies scene events only when their line resolves, stamped with the step index", () => {
    const line: OutputLine = {
      text: "Docker socket mounted",
      style: "ok",
      spinnerMs: 500,
      scene: [{ add: "brain", from: "laptop" }, { link: "laptop→brain", kind: "socket", label: "docker.sock" }],
    }
    expect(deriveStage([prompt("a"), prompt("b"), output(line, true)]).nodes).toEqual([])
    const resolved = deriveStage([prompt("a"), prompt("b"), output(line)])
    expect(resolved.nodes).toEqual([{ id: "brain", from: "laptop", step: 1 }])
    expect(resolved.links).toEqual([{ id: "laptop→brain", from: "laptop", to: "brain", kind: "socket", label: "docker.sock", step: 1 }])
  })

  it("starts the test bar under the spinner and marks it passed on resolve", () => {
    const line: OutputLine = { text: "18 test files passed", style: "ok", spinnerMs: 1600, scene: [{ tests: "hand", total: 18 }] }
    expect(deriveStage([prompt("t"), output(line, true)]).tests).toEqual({ node: "hand", total: 18, runMs: 1600, passed: false })
    expect(deriveStage([prompt("t"), output(line)]).tests).toEqual({ node: "hand", total: 18, runMs: 1600, passed: true })
  })

  it("accumulates chips and keeps the caption, repo, and badge", () => {
    const stage = deriveStage([
      prompt("x"),
      output({ text: "", scene: [{ chip: "brain", text: "workspace" }, { badge: "laptop", text: "agro" }] }),
      output({ text: "", scene: [{ chip: "brain", text: "claude" }, { repo: "hand", text: "mifunedev/website" }] }),
      output({ text: "", scene: [{ caption: "base", text: "no agro · no socket" }, { region: "console" }] }),
    ])
    expect(stage.chips.brain).toEqual(["workspace", "claude"])
    expect(stage.badges.laptop).toBe("agro")
    expect(stage.repos.hand).toBe("mifunedev/website")
    expect(stage.captions.base).toBe("no agro · no socket")
    expect(stage.consoleRegion).toBe(true)
  })

  it("builds the full fleet from the session data", () => {
    const timeline = buildTimeline()
    const stage = deriveStage(timeline.frames.at(-1)!.view.entries)
    expect(stage.nodes.map((node) => node.id)).toEqual(["laptop", "brain", "hand", "base", "consoleHand"])
    expect(stage.links.map((link) => link.id)).toEqual(["laptop→brain", "brain→hand", "brain→consoleHand"])
  })
})

describe("element appearance", () => {
  const creators = sessionSteps.flatMap((step) =>
    step.output.flatMap((line) => (line.scene ?? []).flatMap((event) => ("add" in event ? [{ id: event.add, line }] : [])))
  )

  for (const reducedMotion of [false, true]) {
    const timeline = buildTimeline({ reducedMotion })
    const label = reducedMotion ? "under reduced motion" : "with motion"

    it(`starts empty at t=0 and right after a loop reset ${label}`, () => {
      const empty = { nodes: [], links: [], consoleRegion: false }
      const pick = (entries: SessionEntry[]) => {
        const { nodes, links, consoleRegion } = deriveStage(entries)
        return { nodes, links, consoleRegion }
      }
      expect(pick(timeline.frames[0].view.entries)).toEqual(empty)
      const player = new SessionPlayer(timeline, () => 0)
      player.seek(timeline.total)
      expect(pick(player.getSnapshot().view.entries)).toEqual(empty)
    })

    it(`shows each node only from the frame where its creating line resolves ${label}`, () => {
      expect(creators.map((creator) => creator.id)).toEqual(["laptop", "brain", "hand", "base", "consoleHand"])
      for (const { id, line } of creators) {
        for (const frame of timeline.frames) {
          const created = frame.view.entries.some((entry) => entry.kind === "output" && entry.line === line && !entry.spinning)
          const present = deriveStage(frame.view.entries).nodes.some((node) => node.id === id)
          expect(present, `${id} at ${frame.start.toFixed(0)} ms`).toBe(created)
        }
      }
    })
  }

  it("leaves time for appear, trace, link, and highlight before the next command is typed", () => {
    const timeline = buildTimeline()
    for (const { id, line } of creators) {
      const born = timeline.frames.find((frame) =>
        frame.view.entries.some((entry) => entry.kind === "output" && entry.line === line && !entry.spinning)
      )!
      const traced = (line.scene ?? []).some((event) => "link" in event)
      const next = timeline.frames.find((frame) => frame.start > born.start && frame.view.draft)
      const until = next?.start ?? timeline.total
      expect(until - born.start, id).toBeGreaterThanOrEqual((highlightStartS(traced) + PHASE_S.highlight) * 1000)
    }
  })
})

describe("birthSchedule", () => {
  it("runs appear, trace, link, and highlight in strict sequence", () => {
    const schedule = birthSchedule()
    expect(schedule.appear.start).toBe(0)
    expect(schedule.trace.start).toBe(schedule.appear.end)
    expect(schedule.link.start).toBe(schedule.trace.end)
    expect(schedule.highlight.start).toBe(schedule.link.end)
    for (const phase of Object.values(schedule)) expect(phase.end).toBeGreaterThan(phase.start)
  })

  it("starts the edge trace only after the target node's appear phase ends", () => {
    expect(BIRTH.trace.start).toBeGreaterThanOrEqual(DURATION_S.spawn)
    expect(BIRTH.trace.start).toBeGreaterThanOrEqual(DURATION_S.ripple)
  })

  it("switches every phase instantly under reduced motion, in the same order", () => {
    const schedule = birthSchedule(false)
    for (const phase of Object.values(schedule)) expect(phase).toEqual({ start: 0, end: 0 })
  })
})

describe("deriveEmphasis", () => {
  const timeline = buildTimeline()
  const finalStage = deriveStage(timeline.frames.at(-1)!.view.entries)
  const packetSteps = sessionSteps.flatMap((step, i) => ((step.shellFocus ?? step.focus).packets ? [i] : []))

  it("is empty at rest", () => {
    expect(deriveEmphasis(null, finalStage)).toEqual({ birthStep: null, packets: null, ring: null })
  })

  it("lets a birth own the beat: no breathe or flash ring while a node spawns", () => {
    const emphasis = deriveEmphasis(focusAt(1, { running: true, flashKey: 3 }), finalStage)
    expect(emphasis).toEqual({ birthStep: 1, packets: null, ring: null })
  })

  it("keeps packets after a birth in the same step and drops every ring", () => {
    const packets: StageLinkId = "brain→consoleHand"
    expect(deriveEmphasis(focusAt(7, { packets, running: true }), finalStage)).toEqual({ birthStep: 7, packets, ring: null })
  })

  it("drops the breathe ring while packets run", () => {
    const packets: StageLinkId = "brain→hand"
    expect(deriveEmphasis(focusAt(4, { packets, running: true, flashKey: 9 }), finalStage)).toEqual({ birthStep: null, packets, ring: null })
  })

  it("shows packets only once their link exists", () => {
    const empty = deriveStage([])
    expect(deriveEmphasis(focusAt(7, { packets: "brain→consoleHand", running: true }), empty)).toEqual({
      birthStep: null,
      packets: null,
      ring: "breathe",
    })
  })

  it("breathes under a spinner and flashes on a resolved line otherwise", () => {
    expect(deriveEmphasis(focusAt(6, { running: true, flashKey: 2 }), finalStage).ring).toBe("breathe")
    expect(deriveEmphasis(focusAt(6, { flashKey: 2 }), finalStage).ring).toBe("flash")
    expect(deriveEmphasis(focusAt(6), finalStage).ring).toBeNull()
  })

  it("names packets on exactly the shell, test, and console steps", () => {
    expect(packetSteps).toEqual([2, 4, 7])
  })

  it("drops every effect once the fleet settles", () => {
    expect(deriveEmphasis(focusAt(8, { calm: true, flashKey: 4 }), finalStage)).toEqual({ birthStep: null, packets: null, ring: null })
  })
})
