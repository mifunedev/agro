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
  preview: boolean
}

type Level = { rest: number; dim: number; preview: number; focus: number }

export const OPACITY = {
  node: { rest: 0.8, dim: 0.35, preview: 0.8, focus: 1 },
  link: { rest: 0.4, dim: 0.12, preview: 0.6, focus: 0.95 },
  text: { rest: 0.9, dim: 0.7, preview: 0.9, focus: 1 },
} satisfies Record<string, Level>

export const LINK_GLOW = 0.4

export type Emphasis = {
  birthStep: number | null
  packets: StageLinkId | null
  ring: "breathe" | "flash" | null
}

const active = (focus: FocusState | null): focus is FocusState => Boolean(focus && !focus.calm)

export function deriveEmphasis(focus: FocusState | null, stage: StageState): Emphasis {
  if (!active(focus) || focus.preview) return { birthStep: null, packets: null, ring: null }
  const birth = stage.nodes.some((node) => node.step === focus.step)
  const packets = focus.packets && stage.links.some((link) => link.id === focus.packets) ? focus.packets : null
  const ring = birth || packets ? null : focus.running ? "breathe" : focus.flashKey != null ? "flash" : null
  return { birthStep: birth ? focus.step : null, packets, ring }
}

const level = (o: Level, focus: FocusState | null, inFocus: boolean) =>
  !active(focus) ? o.rest : !inFocus ? o.dim : focus.preview ? o.preview : o.focus

const touches = (focus: FocusState | null, id: StageNodeId) => active(focus) && focus.nodes.includes(id)

const touchesLink = (focus: FocusState | null, id: StageLinkId) => active(focus) && focus.links.includes(id)

export const isLit = (id: StageNodeId, focus: FocusState | null) => touches(focus, id) && !focus!.preview

export const isPreviewed = (id: StageNodeId, focus: FocusState | null) => touches(focus, id) && focus!.preview

export const isLinkLit = (id: StageLinkId, focus: FocusState | null) => touchesLink(focus, id) && !focus!.preview

export const isRegionLit = (focus: FocusState | null) => active(focus) && focus.region && !focus.preview

export const nodeOpacity = (id: StageNodeId, focus: FocusState | null) => level(OPACITY.node, focus, touches(focus, id))

export const nodeTextOpacity = (id: StageNodeId, focus: FocusState | null) => level(OPACITY.text, focus, touches(focus, id))

export const linkOpacity = (id: StageLinkId, focus: FocusState | null) => level(OPACITY.link, focus, touchesLink(focus, id))

export const labelOpacity = (id: StageLinkId, focus: FocusState | null) => level(OPACITY.text, focus, touchesLink(focus, id))

export const regionOpacity = (focus: FocusState | null) => level(OPACITY.node, focus, Boolean(focus?.region))

export const regionTextOpacity = (focus: FocusState | null) => level(OPACITY.text, focus, Boolean(focus?.region))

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

const quiet = (step: number) => ({ step, packets: null, running: false, flashKey: null })

const calmAt = (step: number): FocusState => ({ ...quiet(step), nodes: [], links: [], region: false, calm: true, preview: false })

export function previewOf(step: SessionStep): Required<Omit<Focus, "packets">> {
  const parts = [step.focus, ...step.output.flatMap((line) => [line.focus, createdFocus(line.scene)])].filter(
    (part): part is Focus => Boolean(part)
  )
  return {
    nodes: parts.reduce<StageNodeId[]>((all, part) => union(all, part.nodes), []),
    links: parts.reduce<StageLinkId[]>((all, part) => union(all, part.links), []),
    region: parts.some((part) => part.region),
  }
}

export function deriveFocus(
  { entries, draft, shell, stepIndex }: Pick<SessionView, "entries" | "draft" | "shell" | "stepIndex">,
  steps: SessionStep[] = sessionSteps
): FocusState | null {
  if (draft) {
    const preview = previewOf(steps[stepIndex])
    if (preview.nodes.length === 0) return null
    return { ...quiet(stepIndex), ...preview, calm: false, preview: true }
  }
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
  return { step, nodes, links, region, packets: focus.packets ?? null, running, flashKey, calm: false, preview: false }
}
