export const PLACEHOLDER_OUTPUT = true

export type ChapterId = "brain" | "hand" | "base" | "console" | "fleet"

export type Shell = { user: string; host: string; cwd: string }

export type StageNodeId = "laptop" | "brain" | "hand" | "base" | "consoleHand"

export type StageLinkId = `${StageNodeId}→${StageNodeId}`

export type StageLinkKind = "socket" | "ssh" | "api"

export type SceneEvent =
  | { add: StageNodeId; from?: StageNodeId }
  | { badge: StageNodeId; text: string }
  | { chip: StageNodeId; text: string }
  | { caption: StageNodeId; text: string }
  | { link: StageLinkId; kind: StageLinkKind; label: string }
  | { repo: StageNodeId; text: string }
  | { tests: StageNodeId; total: number }
  | { region: "console" }

export type Focus = { nodes: StageNodeId[]; links: StageLinkId[]; region?: boolean; packets?: StageLinkId }

export type OutputStyle = "plain" | "ok" | "dim" | "tableHead" | "tableRow"

export type OutputLine = {
  text: string
  style?: OutputStyle
  spinnerMs?: number
  took?: string
  scene?: SceneEvent[]
  focus?: Focus
  afterMs?: number
}

export type SessionStep = {
  chapter: ChapterId
  cmd: string
  output: OutputLine[]
  focus: Focus
  enterShell?: Shell
  shellFocus?: Focus
  holdMs: number
}

export const chapters: { id: ChapterId; label: string }[] = [
  { id: "brain", label: "Brain" },
  { id: "hand", label: "Hand" },
  { id: "base", label: "Base" },
  { id: "console", label: "Console" },
  { id: "fleet", label: "Fleet" },
]

export const stageNodes: Record<StageNodeId, { name: string; label: string }> = {
  laptop: { name: "laptop", label: "you@laptop" },
  brain: { name: "brain", label: "agro-sbx-brain" },
  hand: { name: "hand", label: "agro-sbx-hand" },
  base: { name: "base", label: "agro-sbx-base" },
  consoleHand: { name: "console", label: "agro-sbx-hand-2" },
}

export const consoleRegionLabel = "agro-console"

export const laptopShell: Shell = { user: "you", host: "laptop", cwd: "~" }

const brainShell: Shell = { user: "sandbox", host: "agro-sbx-brain", cwd: "~/harness" }

export const shellNodes: Record<string, StageNodeId> = { [laptopShell.host]: "laptop", [brainShell.host]: "brain" }

const ok = (text: string, spinnerMs: number, took: string, scene?: SceneEvent[]): OutputLine => ({
  text,
  style: "ok",
  spinnerMs,
  took,
  scene,
})

const dim = (text: string, scene?: SceneEvent[]): OutputLine => ({ text, style: "dim", scene })

const row = (text: string, focus: Focus): OutputLine => ({ text, style: "tableRow", focus, afterMs: 550 })

export const sessionSteps: SessionStep[] = [
  {
    chapter: "brain",
    cmd: "npm install -g @mifune/agro",
    output: [
      ok("Installed @mifune/agro", 1400, "2.1s", [{ add: "laptop" }, { badge: "laptop", text: "agro" }]),
    ],
    focus: { nodes: ["laptop"], links: [] },
    holdMs: 700,
  },
  {
    chapter: "brain",
    cmd: "agro sbx create agro-sbx-brain --profile brain",
    output: [
      ok("Docker socket mounted", 500, "0.4s", [
        { add: "brain", from: "laptop" },
        { link: "laptop→brain", kind: "socket", label: "docker.sock" },
      ]),
      ok("Workspace created: agro-sbx-brain", 800, "1.2s", [{ chip: "brain", text: "workspace" }]),
      ok("claude installed", 1200, "3.8s", [{ chip: "brain", text: "claude" }]),
      dim("  size n4 (default)"),
    ],
    focus: { nodes: ["laptop"], links: ["laptop→brain"] },
    holdMs: 500,
  },
  {
    chapter: "brain",
    cmd: "agro sbx shell agro-sbx-brain",
    output: [dim("Attached to agro-sbx-brain · Herdr session ready")],
    focus: { nodes: ["laptop"], links: ["laptop→brain"] },
    enterShell: brainShell,
    shellFocus: { nodes: ["brain"], links: ["laptop→brain"], packets: "laptop→brain" },
    holdMs: 1500,
  },
  {
    chapter: "hand",
    cmd: "agro sbx create agro-sbx-hand --project mifunedev/website",
    output: [
      ok("Cloned mifunedev/website", 900, "1.6s", [
        { add: "hand", from: "brain" },
        { link: "brain→hand", kind: "ssh", label: "ssh" },
        { repo: "hand", text: "mifunedev/website" },
      ]),
      ok("Hand agro-sbx-hand running", 900, "2.3s"),
      dim("  profile hand · size n4 (defaults)"),
    ],
    focus: { nodes: ["brain", "hand"], links: ["brain→hand"] },
    holdMs: 1500,
  },
  {
    chapter: "hand",
    cmd: "agro sbx exec agro-sbx-hand -- pnpm test",
    output: [ok("18 test files passed", 1600, "6.2s", [{ tests: "hand", total: 18 }])],
    focus: { nodes: ["brain", "hand"], links: ["brain→hand"], packets: "brain→hand" },
    holdMs: 700,
  },
  {
    chapter: "base",
    cmd: "agro sbx create agro-sbx-base --profile base",
    output: [
      ok("Sandbox agro-sbx-base running", 700, "0.9s", [{ add: "base" }, { caption: "base", text: "no agro · no socket" }]),
      dim("  no agro, no Docker socket"),
      dim("  size n4 (default)"),
    ],
    focus: { nodes: ["base"], links: [] },
    holdMs: 700,
  },
  {
    chapter: "console",
    cmd: "agro auth login",
    output: [ok("Signed in to agro-console", 700, "0.8s", [{ region: "console" }])],
    focus: { nodes: ["brain"], links: [], region: true },
    holdMs: 400,
  },
  {
    chapter: "console",
    cmd: "agro sbx create agro-sbx-hand-2 --provider console --spec n4 --operator",
    output: [
      ok("Node agro-sbx-hand-2 running", 1600, "14.2s", [
        { add: "consoleHand", from: "brain" },
        { link: "brain→consoleHand", kind: "api", label: "api" },
      ]),
      dim("  n4 · 2 vCPU · 4 GB", [{ chip: "consoleHand", text: "n4 · 2 vCPU · 4 GB" }]),
      dim("  profile hand (default)"),
    ],
    focus: { nodes: ["brain", "consoleHand"], links: ["brain→consoleHand"], region: true, packets: "brain→consoleHand" },
    holdMs: 2800,
  },
  {
    chapter: "fleet",
    cmd: "agro sbx list",
    output: [
      { text: "NAME             PROVIDER  PROFILE  SIZE  STATUS", style: "tableHead" },
      row("agro-sbx-brain   docker    brain    n4    running", { nodes: ["brain"], links: ["laptop→brain"] }),
      row("agro-sbx-hand    docker    hand     n4    running", { nodes: ["hand"], links: ["brain→hand"] }),
      row("agro-sbx-hand-2  console   hand     n4    running", { nodes: ["consoleHand"], links: ["brain→consoleHand"], region: true }),
      row("agro-sbx-base    docker    base     n4    running", { nodes: ["base"], links: [] }),
    ],
    focus: { nodes: [], links: [] },
    holdMs: 0,
  },
]

export const SESSION_END_HOLD_MS = 4000
