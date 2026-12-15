import type { StageLinkId, StageLinkKind, StageNodeId } from "../data/heroTerminal"
import type { SessionEntry } from "./sessionTimeline"

export type StageLink = { id: StageLinkId; from: StageNodeId; to: StageNodeId; kind: StageLinkKind; label: string; step: number }

export type StageNode = { id: StageNodeId; from?: StageNodeId; step: number }

export type StageTests = { node: StageNodeId; total: number; runMs: number; passed: boolean }

export type StageState = {
  nodes: StageNode[]
  badges: Partial<Record<StageNodeId, string>>
  chips: Partial<Record<StageNodeId, string[]>>
  captions: Partial<Record<StageNodeId, string>>
  repos: Partial<Record<StageNodeId, string>>
  links: StageLink[]
  here: StageNodeId | null
  consoleRegion: boolean
  tests: StageTests | null
}

export function deriveStage(entries: SessionEntry[]): StageState {
  const stage: StageState = {
    nodes: [],
    badges: {},
    chips: {},
    captions: {},
    repos: {},
    links: [],
    here: null,
    consoleRegion: false,
    tests: null,
  }

  let step = -1
  for (const entry of entries) {
    if (entry.kind === "prompt") {
      step++
      continue
    }
    if (!entry.line.scene) continue
    if (entry.spinning) {
      for (const event of entry.line.scene) {
        if ("tests" in event) stage.tests = { node: event.tests, total: event.total, runMs: entry.line.spinnerMs ?? 0, passed: false }
      }
      continue
    }
    for (const event of entry.line.scene) {
      if ("add" in event) stage.nodes.push({ id: event.add, from: event.from, step })
      else if ("badge" in event) stage.badges[event.badge] = event.text
      else if ("chip" in event) stage.chips[event.chip] = [...(stage.chips[event.chip] ?? []), event.text]
      else if ("caption" in event) stage.captions[event.caption] = event.text
      else if ("repo" in event) stage.repos[event.repo] = event.text
      else if ("here" in event) stage.here = event.here
      else if ("region" in event) stage.consoleRegion = true
      else if ("tests" in event)
        stage.tests = { node: event.tests, total: event.total, runMs: entry.line.spinnerMs ?? 0, passed: true }
      else {
        const [from, to] = event.link.split("→") as [StageNodeId, StageNodeId]
        stage.links.push({ id: event.link, from, to, kind: event.kind, label: event.label, step })
      }
    }
  }

  return stage
}
