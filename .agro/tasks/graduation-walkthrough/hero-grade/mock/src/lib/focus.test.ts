import { describe, expect, it } from "vitest"
import { sessionSteps, type StageLinkId, type StageNodeId } from "../data/heroTerminal"
import { deriveFocus, hereOf, linkOpacity, nodeOpacity, OPACITY, regionOpacity, type FocusState } from "./focus"
import { buildTimeline, type Frame } from "./sessionTimeline"
import { deriveStage } from "./stage"

const timeline = buildTimeline()
const finalStage = deriveStage(timeline.frames[timeline.frames.length - 1].view.entries)
const ALL_NODES: StageNodeId[] = ["laptop", "brain", "hand", "base", "consoleHand"]
const ALL_LINKS: StageLinkId[] = ["laptop→brain", "brain→hand", "brain→consoleHand"]

type Expected = { nodes: StageNodeId[]; links: StageLinkId[]; region: boolean; packets: StageLinkId | null }

const FOCUS_MAP: Expected[] = [
  { nodes: ["laptop"], links: [], region: false, packets: null },
  { nodes: ["laptop"], links: ["laptop→brain"], region: false, packets: null },
  { nodes: ["brain"], links: ["laptop→brain"], region: false, packets: "laptop→brain" },
  { nodes: ["brain", "hand"], links: ["brain→hand"], region: false, packets: null },
  { nodes: ["brain", "hand"], links: ["brain→hand"], region: false, packets: "brain→hand" },
  { nodes: ["base"], links: [], region: false, packets: null },
  { nodes: ["brain"], links: [], region: true, packets: null },
  { nodes: ["brain", "consoleHand"], links: ["brain→consoleHand"], region: true, packets: "brain→consoleHand" },
  {
    nodes: ["brain", "hand", "consoleHand", "base"],
    links: ["laptop→brain", "brain→hand", "brain→consoleHand"],
    region: true,
    packets: null,
  },
]

const prompts = (frame: Frame) => frame.view.entries.filter((entry) => entry.kind === "prompt").length
const focusOf = (frame: Frame) => deriveFocus(frame.view)
const shape = (focus: FocusState | null) =>
  focus && { nodes: focus.nodes, links: focus.links, region: focus.region, packets: focus.packets }

function framesOfStep(step: number) {
  return timeline.frames.filter((frame) => frame.view.stepIndex === step && prompts(frame) === step + 1)
}

describe("deriveFocus", () => {
  it("maps every step to its focus set once its output has printed", () => {
    expect(FOCUS_MAP).toHaveLength(sessionSteps.length)
    FOCUS_MAP.forEach((expected, step) => {
      const settled = framesOfStep(step).at(-1)!
      expect(shape(focusOf(settled)), `step ${step}: ${sessionSteps[step].cmd}`).toEqual(expected)
    })
  })

  it("starts the focus when Enter is pressed, before any output resolves, and marks it running under a spinner", () => {
    sessionSteps.forEach((_, step) => {
      const [afterEnter] = framesOfStep(step).filter((frame) => frame.view.draft === null)
      const focus = focusOf(afterEnter)
      if (step === sessionSteps.length - 1) {
        expect(focus).toBeNull()
        return
      }
      expect(focus?.nodes, `step ${step}`).toEqual(sessionSteps[step].focus.nodes)
      expect(focus?.running, `step ${step}`).toBe(Boolean(sessionSteps[step].output[0].spinnerMs))
    })
  })

  it("keeps the focus and the here ring on the laptop until the prompt host becomes agro-sbx-brain, then moves both to the brain", () => {
    const upToShell = timeline.frames.filter((frame) => frame.view.stepIndex <= 2 && prompts(frame) >= 1 && !frame.view.draft)
    const switchAt = upToShell.findIndex((frame) => frame.view.shell.host === "agro-sbx-brain")
    expect(switchAt).toBeGreaterThan(0)
    const before = upToShell.slice(0, switchAt)
    const after = upToShell.slice(switchAt)
    expect(before.some((frame) => frame.view.entries.some((entry) => entry.kind === "output" && !entry.spinning && entry.line.text === "Docker socket mounted"))).toBe(true)
    for (const frame of before) {
      expect(hereOf(frame.view.shell)).toBe("laptop")
      expect(focusOf(frame)?.nodes).toEqual(["laptop"])
    }
    const switched = after[0]
    expect(switched.view.stepIndex).toBe(2)
    expect(shape(focusOf(switched))).toEqual({ nodes: ["brain"], links: ["laptop→brain"], region: false, packets: "laptop→brain" })
    for (const frame of after) {
      expect(hereOf(frame.view.shell)).toBe("brain")
      expect(focusOf(frame)?.nodes).toEqual(["brain"])
    }
    for (const frame of timeline.frames.filter((frame) => frame.view.stepIndex > 2)) expect(hereOf(frame.view.shell)).toBe("brain")
  })

  it("returns to resting while the next command is typed and before the first command", () => {
    expect(focusOf(timeline.frames[0])).toBeNull()
    for (const frame of timeline.frames) if (frame.view.draft) expect(focusOf(frame)).toBeNull()
  })

  it("sweeps the fleet in row order, lighting each node with its edge", () => {
    const listing = framesOfStep(sessionSteps.length - 1).filter((frame) => frame.view.draft === null)
    const sweep = listing.map((frame) => shape(focusOf(frame))).filter((focus, i, all) => JSON.stringify(focus) !== JSON.stringify(all[i - 1]))
    expect(sweep.filter(Boolean).map((focus) => focus!.nodes.at(-1))).toEqual(["brain", "hand", "consoleHand", "base"])
    expect(sweep.filter(Boolean).map((focus) => focus!.links)).toEqual([
      ["laptop→brain"],
      ["laptop→brain", "brain→hand"],
      ["laptop→brain", "brain→hand", "brain→consoleHand"],
      ["laptop→brain", "brain→hand", "brain→consoleHand"],
    ])
  })

  it("flashes on each resolved line with a new key", () => {
    const keys = framesOfStep(1).map((frame) => focusOf(frame)?.flashKey ?? null)
    expect(new Set(keys.filter((key) => key !== null)).size).toBe(3)
  })
})

describe("focus opacity", () => {
  it("rests every node and edge when nothing is in focus", () => {
    for (const id of ALL_NODES) expect(nodeOpacity(id, null)).toBe(OPACITY.full.node.rest)
    for (const id of ALL_LINKS) expect(linkOpacity(id, null)).toBe(OPACITY.full.link.rest)
  })

  FOCUS_MAP.forEach((expected, step) => {
    it(`lights the focus set and dims everything else at step ${step}`, () => {
      const focus = focusOf(framesOfStep(step).at(-1)!)
      for (const { id } of finalStage.nodes) {
        expect(nodeOpacity(id, focus), id).toBe(expected.nodes.includes(id) ? OPACITY.full.node.focus : OPACITY.full.node.dim)
        expect(nodeOpacity(id, focus, true), id).toBe(expected.nodes.includes(id) ? OPACITY.compact.node.focus : OPACITY.compact.node.dim)
      }
      for (const { id } of finalStage.links) {
        expect(linkOpacity(id, focus), id).toBe(expected.links.includes(id) ? OPACITY.full.link.focus : OPACITY.full.link.dim)
      }
      expect(regionOpacity(focus)).toBe(expected.region ? OPACITY.full.node.focus : OPACITY.full.node.dim)
    })
  })

  it("dims below resting and lights above it", () => {
    for (const mode of [OPACITY.full, OPACITY.compact]) {
      expect(mode.node.dim).toBeLessThan(mode.node.rest)
      expect(mode.link.dim).toBeLessThan(mode.link.rest)
      expect(mode.node.focus).toBeGreaterThan(mode.node.rest)
      expect(mode.link.focus).toBeGreaterThan(mode.link.rest)
    }
    expect(OPACITY.compact.link.rest).toBeGreaterThanOrEqual(0.3)
    expect(OPACITY.compact.node.rest).toBeGreaterThanOrEqual(0.55)
  })
})
