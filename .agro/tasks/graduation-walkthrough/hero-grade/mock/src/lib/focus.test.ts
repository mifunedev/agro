import { describe, expect, it } from "vitest"
import { sessionSteps, type StageLinkId, type StageNodeId } from "../data/heroTerminal"
import {
  createdFocus,
  deriveFocus,
  hereOf,
  isLit,
  labelOpacity,
  linkOpacity,
  nodeOpacity,
  nodeTextOpacity,
  OPACITY,
  regionOpacity,
  type FocusState,
} from "./focus"
import { buildTimeline, type Frame } from "./sessionTimeline"
import { deriveStage } from "./stage"

const timeline = buildTimeline()
const finalStage = deriveStage(timeline.frames[timeline.frames.length - 1].view.entries)
const ALL_NODES: StageNodeId[] = ["laptop", "brain", "hand", "base", "consoleHand"]
const ALL_LINKS: StageLinkId[] = ["laptop→brain", "brain→hand", "brain→consoleHand"]

type Expected = { nodes: StageNodeId[]; links: StageLinkId[]; region: boolean; packets: StageLinkId | null } | "calm"

const FOCUS_MAP: Expected[] = [
  { nodes: ["laptop"], links: [], region: false, packets: null },
  { nodes: ["brain"], links: ["laptop→brain"], region: false, packets: null },
  { nodes: ["brain"], links: ["laptop→brain"], region: false, packets: "laptop→brain" },
  { nodes: ["hand"], links: ["brain→hand"], region: false, packets: null },
  { nodes: ["brain", "hand"], links: ["brain→hand"], region: false, packets: "brain→hand" },
  { nodes: ["base"], links: [], region: false, packets: null },
  { nodes: ["brain"], links: [], region: false, packets: null },
  { nodes: ["consoleHand"], links: ["brain→consoleHand"], region: true, packets: "brain→consoleHand" },
  "calm",
]

const prompts = (frame: Frame) => frame.view.entries.filter((entry) => entry.kind === "prompt").length
const focusOf = (frame: Frame) => deriveFocus(frame.view)
const shape = (focus: FocusState | null) =>
  focus && (focus.calm ? "calm" : { nodes: focus.nodes, links: focus.links, region: focus.region, packets: focus.packets })
const resolved = (frame: Frame, text: string) =>
  frame.view.entries.some((entry) => entry.kind === "output" && !entry.spinning && entry.line.text === text)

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

  it("moves the focus to each created element, with its new edge and region, from the frame its line resolves", () => {
    const creators = sessionSteps.flatMap((step, index) => step.output.flatMap((line) => (createdFocus(line.scene) ? [{ index, line }] : [])))
    expect(creators.map(({ line }) => createdFocus(line.scene)!.nodes)).toEqual([["laptop"], ["brain"], ["hand"], ["base"], ["consoleHand"]])
    for (const { index, line } of creators) {
      const frames = framesOfStep(index).filter((frame) => !frame.view.draft)
      const born = frames.findIndex((frame) => resolved(frame, line.text))
      const created = createdFocus(line.scene)!
      expect(born, line.text).toBeGreaterThan(0)
      const focus = focusOf(frames[born])!
      expect(focus.nodes, line.text).toEqual(created.nodes)
      expect(focus.links, line.text).toEqual(created.links)
      expect(focus.region, line.text).toBe(created.region)
      expect(focusOf(frames[born - 1])?.nodes, line.text).toEqual(sessionSteps[index].focus.nodes)
    }
  })

  it("lights the brain at create brain while the here ring stays on the laptop until the prompt becomes agro-sbx-brain", () => {
    const upToShell = timeline.frames.filter((frame) => frame.view.stepIndex <= 2 && prompts(frame) >= 2 && !frame.view.draft)
    const mounted = upToShell.findIndex((frame) => resolved(frame, "Docker socket mounted"))
    const switchAt = upToShell.findIndex((frame) => frame.view.shell.host === "agro-sbx-brain")
    expect(mounted).toBeGreaterThan(0)
    expect(switchAt).toBeGreaterThan(mounted)
    for (const frame of upToShell.slice(0, mounted)) expect(focusOf(frame)?.nodes).toEqual(["laptop"])
    for (const frame of upToShell.slice(mounted)) expect(focusOf(frame)?.nodes).toEqual(["brain"])
    for (const frame of upToShell.slice(0, switchAt)) {
      expect(hereOf(frame.view.shell)).toBe("laptop")
      expect(focusOf(frame)?.packets ?? null).toBeNull()
    }
    const switched = upToShell[switchAt]
    expect(switched.view.stepIndex).toBe(2)
    expect(hereOf(switched.view.shell)).toBe("brain")
    expect(shape(focusOf(switched))).toEqual({ nodes: ["brain"], links: ["laptop→brain"], region: false, packets: "laptop→brain" })
    for (const frame of timeline.frames.filter((frame) => frame.view.stepIndex > 2)) expect(hereOf(frame.view.shell)).toBe("brain")
  })

  it("keeps the auth beat on the brain and lets the console region appear only with the console node", () => {
    const auth = sessionSteps.findIndex((step) => step.cmd === "agro auth login")
    for (const frame of framesOfStep(auth)) {
      const focus = focusOf(frame)
      expect(focus?.region ?? false).toBe(false)
      expect(deriveStage(frame.view.entries).consoleRegion).toBe(false)
      if (focus) expect(focus.nodes).toEqual(["brain"])
    }
    for (const frame of timeline.frames) {
      const stage = deriveStage(frame.view.entries)
      expect(stage.consoleRegion).toBe(stage.nodes.some((node) => node.id === "consoleHand"))
    }
  })

  it("returns to resting while the next command is typed and before the first command", () => {
    expect(focusOf(timeline.frames[0])).toBeNull()
    for (const frame of timeline.frames) if (frame.view.draft) expect(focusOf(frame)).toBeNull()
  })

  it("sweeps the fleet in row order, lighting each node with its edge", () => {
    const listing = framesOfStep(sessionSteps.length - 1).filter((frame) => frame.view.draft === null)
    const sweep = listing.map((frame) => focusOf(frame)).filter((focus, i, all) => JSON.stringify(shape(focus)) !== JSON.stringify(shape(all[i - 1] ?? null)))
    const lit = sweep.filter((focus): focus is FocusState => Boolean(focus))
    expect(lit.map((focus) => focus.nodes.at(-1))).toEqual(["brain", "hand", "consoleHand", "base"])
    expect(lit.map((focus) => focus.links)).toEqual([
      ["laptop→brain"],
      ["laptop→brain", "brain→hand"],
      ["laptop→brain", "brain→hand", "brain→consoleHand"],
      ["laptop→brain", "brain→hand", "brain→consoleHand"],
    ])
  })

  it("settles the fleet after the last row: every node, edge, and label at one even resting level, nothing lit", () => {
    const fleet = framesOfStep(sessionSteps.length - 1)
    const lastRow = fleet.findIndex((frame) => resolved(frame, sessionSteps.at(-1)!.output.at(-1)!.text))
    const settle = fleet.findIndex((frame) => focusOf(frame)?.calm)
    expect(lastRow).toBeGreaterThan(0)
    expect(settle).toBeGreaterThan(lastRow)
    expect(fleet[settle].view.draft).toBe("")
    for (const frame of fleet.slice(settle)) {
      const focus = focusOf(frame)!
      expect(focus.calm).toBe(true)
      for (const id of ALL_NODES) {
        expect(isLit(id, focus), id).toBe(false)
        expect(nodeOpacity(id, focus), id).toBe(OPACITY.full.node.rest)
        expect(nodeTextOpacity(id, focus), id).toBe(OPACITY.full.text.rest)
      }
      for (const id of ALL_LINKS) {
        expect(linkOpacity(id, focus), id).toBe(OPACITY.full.link.rest)
        expect(labelOpacity(id, focus), id).toBe(OPACITY.full.text.rest)
      }
      expect(regionOpacity(focus)).toBe(OPACITY.full.node.rest)
    }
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
    if (expected === "calm") return
    it(`lights the focus set and dims everything else at step ${step}`, () => {
      const focus = focusOf(framesOfStep(step).at(-1)!)
      for (const { id } of finalStage.nodes) {
        const lit = expected.nodes.includes(id)
        expect(nodeOpacity(id, focus), id).toBe(lit ? OPACITY.full.node.focus : OPACITY.full.node.dim)
        expect(nodeTextOpacity(id, focus), id).toBe(lit ? OPACITY.full.text.focus : OPACITY.full.text.dim)
        expect(nodeOpacity(id, focus, true), id).toBe(lit ? OPACITY.compact.node.focus : OPACITY.compact.node.dim)
      }
      for (const { id } of finalStage.links) {
        expect(linkOpacity(id, focus), id).toBe(expected.links.includes(id) ? OPACITY.full.link.focus : OPACITY.full.link.dim)
      }
      expect(regionOpacity(focus)).toBe(expected.region ? OPACITY.full.node.focus : OPACITY.full.node.dim)
    })
  })

  it("dims below resting and lights above it, and keeps dimmed text brighter than dimmed shapes", () => {
    for (const mode of [OPACITY.full, OPACITY.compact]) {
      expect(mode.node.dim).toBeLessThan(mode.node.rest)
      expect(mode.link.dim).toBeLessThan(mode.link.rest)
      expect(mode.node.focus).toBeGreaterThan(mode.node.rest)
      expect(mode.link.focus).toBeGreaterThan(mode.link.rest)
    }
    expect(OPACITY.full.text.dim).toBeGreaterThan(OPACITY.full.node.dim)
    expect(OPACITY.compact.link.rest).toBeGreaterThanOrEqual(0.3)
    expect(OPACITY.compact.node.rest).toBeGreaterThanOrEqual(0.55)
  })
})
