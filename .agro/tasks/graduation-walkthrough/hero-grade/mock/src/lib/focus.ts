import { sessionSteps, shellNodes, type SessionStep, type Shell, type StageLinkId, type StageNodeId } from "../data/heroTerminal"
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
}

export const OPACITY = {
  full: { node: { rest: 0.85, dim: 0.5, focus: 1 }, link: { rest: 0.4, dim: 0.18, focus: 0.95, glow: 0.4 }, label: { rest: 0.85, dim: 0.5, focus: 1 } },
  compact: { node: { rest: 0.75, dim: 0.45, focus: 1 }, link: { rest: 0.32, dim: 0.14, focus: 0.85, glow: 0.35 }, label: { rest: 0, dim: 0, focus: 0 } },
}

export type Emphasis = {
  birthStep: number | null
  packets: StageLinkId | null
  ring: "breathe" | "flash" | null
}

export function deriveEmphasis(focus: FocusState | null, stage: StageState): Emphasis {
  if (!focus) return { birthStep: null, packets: null, ring: null }
  const birth = stage.nodes.some((node) => node.step === focus.step)
  const packets = focus.packets && stage.links.some((link) => link.id === focus.packets) ? focus.packets : null
  const ring = birth || packets ? null : focus.running ? "breathe" : focus.flashKey != null ? "flash" : null
  return { birthStep: birth ? focus.step : null, packets, ring }
}

type Level = { rest: number; dim: number; focus: number }

const level = (o: Level, focus: FocusState | null, inFocus: boolean) => (!focus ? o.rest : inFocus ? o.focus : o.dim)

export const nodeOpacity = (id: StageNodeId, focus: FocusState | null, compact = false) =>
  level(OPACITY[compact ? "compact" : "full"].node, focus, Boolean(focus?.nodes.includes(id)))

export const linkOpacity = (id: StageLinkId, focus: FocusState | null, compact = false) =>
  level(OPACITY[compact ? "compact" : "full"].link, focus, Boolean(focus?.links.includes(id)))

export const labelOpacity = (id: StageLinkId, focus: FocusState | null, compact = false) =>
  level(OPACITY[compact ? "compact" : "full"].label, focus, Boolean(focus?.links.includes(id)))

export const regionOpacity = (focus: FocusState | null, compact = false) =>
  level(OPACITY[compact ? "compact" : "full"].node, focus, Boolean(focus?.region))

const union = <T,>(a: T[], b: T[]) => [...a, ...b.filter((item) => !a.includes(item))]

export const hereOf = (shell: Shell): StageNodeId | null => shellNodes[shell.host] ?? null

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
    if (line.focus) {
      nodes = union(nodes, line.focus.nodes)
      links = union(links, line.focus.links)
      region ||= line.focus.region ?? false
    }
  }
  if (nodes.length === 0 && !region) return null
  return { step, nodes, links, region, packets: focus.packets ?? null, running, flashKey }
}
