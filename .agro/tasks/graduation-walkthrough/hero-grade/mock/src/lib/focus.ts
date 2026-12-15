import {
  sessionSteps,
  shellNodes,
  type Focus,
  type SceneEvent,
  type SessionStep,
  type Shell,
  type StageLinkId,
  type StageNodeId,
} from "../data/heroTerminal"
import type { SessionView } from "./sessionTimeline"
import type { StageState } from "./stage"

export type FocusState = {
  step: number
  nodes: StageNodeId[]
  links: StageLinkId[]
  region: boolean
  packets: StageLinkId | null
  running: boolean
  flashKey: number | null
  calm: boolean
}

export const OPACITY = {
  full: {
    node: { rest: 0.85, dim: 0.5, focus: 1 },
    link: { rest: 0.4, dim: 0.18, focus: 0.95, glow: 0.4 },
    text: { rest: 0.9, dim: 0.75, focus: 1 },
  },
  compact: {
    node: { rest: 0.75, dim: 0.45, focus: 1 },
    link: { rest: 0.32, dim: 0.14, focus: 0.85, glow: 0.35 },
    text: { rest: 0, dim: 0, focus: 0 },
  },
}

export type Emphasis = {
  birthStep: number | null
  packets: StageLinkId | null
  ring: "breathe" | "flash" | null
}

export function deriveEmphasis(focus: FocusState | null, stage: StageState): Emphasis {
  if (!focus || focus.calm) return { birthStep: null, packets: null, ring: null }
  const birth = stage.nodes.some((node) => node.step === focus.step)
  const packets = focus.packets && stage.links.some((link) => link.id === focus.packets) ? focus.packets : null
  const ring = birth || packets ? null : focus.running ? "breathe" : focus.flashKey != null ? "flash" : null
  return { birthStep: birth ? focus.step : null, packets, ring }
}

type Level = { rest: number; dim: number; focus: number }

const level = (o: Level, focus: FocusState | null, inFocus: boolean) =>
  !focus || focus.calm ? o.rest : inFocus ? o.focus : o.dim

const mode = (compact: boolean) => OPACITY[compact ? "compact" : "full"]

export const isLit = (id: StageNodeId, focus: FocusState | null) => Boolean(focus && !focus.calm && focus.nodes.includes(id))

export const isLinkLit = (id: StageLinkId, focus: FocusState | null) => Boolean(focus && !focus.calm && focus.links.includes(id))

export const nodeOpacity = (id: StageNodeId, focus: FocusState | null, compact = false) =>
  level(mode(compact).node, focus, isLit(id, focus))

export const nodeTextOpacity = (id: StageNodeId, focus: FocusState | null, compact = false) =>
  level(mode(compact).text, focus, isLit(id, focus))

export const linkOpacity = (id: StageLinkId, focus: FocusState | null, compact = false) =>
  level(mode(compact).link, focus, isLinkLit(id, focus))

export const labelOpacity = (id: StageLinkId, focus: FocusState | null, compact = false) =>
  level(mode(compact).text, focus, isLinkLit(id, focus))

export const regionOpacity = (focus: FocusState | null, compact = false) =>
  level(mode(compact).node, focus, Boolean(focus?.region))

export const regionTextOpacity = (focus: FocusState | null, compact = false) =>
  level(mode(compact).text, focus, Boolean(focus?.region))

const union = <T,>(a: T[], b: T[]) => [...a, ...b.filter((item) => !a.includes(item))]

export const hereOf = (shell: Shell): StageNodeId | null => shellNodes[shell.host] ?? null

export function createdFocus(scene: SceneEvent[] = []): Required<Omit<Focus, "packets">> | null {
  const nodes = scene.flatMap((event) => ("add" in event ? [event.add] : []))
  if (nodes.length === 0) return null
  return {
    nodes,
    links: scene.flatMap((event) => ("link" in event ? [event.link] : [])),
    region: scene.some((event) => "region" in event),
  }
}

const calmAt = (step: number): FocusState => ({
  step,
  nodes: [],
  links: [],
  region: false,
  packets: null,
  running: false,
  flashKey: null,
  calm: true,
})

export function deriveFocus(
  { entries, draft, shell }: Pick<SessionView, "entries" | "draft" | "shell">,
  steps: SessionStep[] = sessionSteps
): FocusState | null {
  if (draft) return null
  let step = -1
  let start = 0
  entries.forEach((entry, i) => {
    if (entry.kind === "prompt") {
      step++
      start = i
    }
  })
  if (step < 0) return null
  if (steps[step].settle && draft === "") return calmAt(step)

  const prompt = entries[start]
  const switched = prompt.kind === "prompt" && prompt.shell.host !== shell.host
  const focus = (switched && steps[step].shellFocus) || steps[step].focus
  let nodes = [...focus.nodes]
  let links = [...focus.links]
  let region = focus.region ?? false
  let running = false
  let flashKey: number | null = null
  for (let i = start + 1; i < entries.length; i++) {
    const entry = entries[i]
    if (entry.kind !== "output") continue
    if (entry.spinning) {
      running = true
      continue
    }
    const { line } = entry
    if (line.spinnerMs || line.scene || line.focus) flashKey = i
    const created = createdFocus(line.scene)
    if (created) ({ nodes, links, region } = created)
    if (line.focus) {
      nodes = union(nodes, line.focus.nodes)
      links = union(links, line.focus.links)
      region ||= line.focus.region ?? false
    }
  }
  if (nodes.length === 0 && !region) return null
  return { step, nodes, links, region, packets: focus.packets ?? null, running, flashKey, calm: false }
}
