export const PLACEHOLDER_OUTPUT = true

export type ChapterId = "install" | "brain" | "hand" | "base" | "console" | "fleet"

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
  settle?: boolean
  holdMs: number
}

export type SandboxProfile = "brain" | "hand" | "base"

export const sandboxName = (profile: SandboxProfile, ordinal = 1) =>
  ordinal > 1 ? `agro-sbx-${profile}-${ordinal}` : `agro-sbx-${profile}`

const BRAIN = sandboxName("brain")
const HAND = sandboxName("hand")
const HAND_2 = sandboxName("hand", 2)
const BASE = sandboxName("base")

export const chapters: { id: Exclude<ChapterId, "install">; label: string }[] = [
  { id: "brain", label: "Brain" },
  { id: "hand", label: "Hand" },
  { id: "base", label: "Base" },
  { id: "console", label: "Console" },
  { id: "fleet", label: "Fleet" },
]

export const stageNodes: Record<StageNodeId, { name: string; label: string }> = {
  laptop: { name: "laptop", label: "you@laptop" },
  brain: { name: "brain", label: BRAIN },
  hand: { name: "hand", label: HAND },
  base: { name: "base", label: BASE },
  consoleHand: { name: "hand-2", label: HAND_2 },
}

export const consoleRegionLabel = "agro-console"

export const laptopShell: Shell = { user: "you", host: "laptop", cwd: "~" }

const brainShell: Shell = { user: "sandbox", host: BRAIN, cwd: "~/harness" }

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

const DEFAULT_SIZE = dim("  size n4 (default)")

export const sessionSteps: SessionStep[] = [
  {
    chapter: "install",
    cmd: "npm install -g @mifune/agro",
    output: [
      ok("Installed @mifune/agro", 1400, "2.1s", [{ add: "laptop" }, { badge: "laptop", text: "agro" }]),
    ],
    focus: { nodes: ["laptop"], links: [] },
    holdMs: 700,
  },
  {
    chapter: "brain",
    cmd: `agro sbx create ${BRAIN} --profile brain --harness claude`,
    output: [
      ok("Docker socket mounted", 500, "0.4s", [
        { add: "brain", from: "laptop" },
        { link: "laptop→brain", kind: "socket", label: "docker.sock" },
      ]),
      ok(`Workspace created: ${BRAIN}`, 800, "1.2s", [{ chip: "brain", text: "workspace" }]),
      ok("claude installed", 1200, "3.8s", [{ chip: "brain", text: "claude" }]),
      DEFAULT_SIZE,
    ],
    focus: { nodes: ["laptop"], links: [] },
    holdMs: 500,
  },
  {
    chapter: "brain",
    cmd: `agro sbx shell ${BRAIN}`,
    output: [dim(`Attached to ${BRAIN} · Herdr session ready`)],
    focus: { nodes: ["brain"], links: ["laptop→brain"] },
    enterShell: brainShell,
    shellFocus: { nodes: ["brain"], links: ["laptop→brain"], packets: "laptop→brain" },
    holdMs: 1500,
  },
  {
    chapter: "hand",
    cmd: `agro sbx create ${HAND} --profile hand --project mifunedev/website`,
    output: [
      ok("Cloned mifunedev/website", 900, "1.6s", [
        { add: "hand", from: "brain" },
        { link: "brain→hand", kind: "ssh", label: "ssh" },
        { repo: "hand", text: "mifunedev/website" },
      ]),
      ok(`Hand ${HAND} running`, 900, "2.3s"),
      DEFAULT_SIZE,
    ],
    focus: { nodes: ["brain"], links: [] },
    holdMs: 1500,
  },
  {
    chapter: "hand",
    cmd: `agro sbx exec ${HAND} -- pnpm test`,
    output: [ok("18 test files passed", 1600, "6.2s", [{ tests: "hand", total: 18 }])],
    focus: { nodes: ["brain", "hand"], links: ["brain→hand"], packets: "brain→hand" },
    holdMs: 700,
  },
  {
    chapter: "base",
    cmd: `agro sbx create ${BASE} --profile base`,
    output: [
      ok(`Sandbox ${BASE} running`, 700, "0.9s", [{ add: "base" }, { caption: "base", text: "no agro · no socket" }]),
      dim("  no agro, no Docker socket"),
      DEFAULT_SIZE,
    ],
    focus: { nodes: ["brain"], links: [] },
    holdMs: 700,
  },
  {
    chapter: "console",
    cmd: "agro auth login",
    output: [ok("Signed in to agro-console", 700, "0.8s")],
    focus: { nodes: ["brain"], links: [] },
    holdMs: 400,
  },
  {
    chapter: "console",
    cmd: `agro sbx create ${HAND_2} --provider console --profile hand --spec n4 --operator`,
    output: [
      ok(`Node ${HAND_2} running`, 1600, "14.2s", [
        { region: "console" },
        { add: "consoleHand", from: "brain" },
        { link: "brain→consoleHand", kind: "api", label: "api" },
        { chip: "consoleHand", text: "console" },
      ]),
      dim("  n4 · 2 vCPU · 4 GB", [{ chip: "consoleHand", text: "n4 · 2 vCPU · 4 GB" }]),
    ],
    focus: { nodes: ["brain"], links: [], packets: "brain→consoleHand" },
    holdMs: 2800,
  },
  {
    chapter: "fleet",
    cmd: "agro sbx list",
    output: [
      { text: "NAME             PROVIDER  PROFILE  SIZE  STATUS", style: "tableHead" },
      row(`${BRAIN}   docker    brain    n4    running`, { nodes: ["brain"], links: ["laptop→brain"] }),
      row(`${HAND}    docker    hand     n4    running`, { nodes: ["hand"], links: ["brain→hand"] }),
      row(`${HAND_2}  console   hand     n4    running`, { nodes: ["consoleHand"], links: ["brain→consoleHand"], region: true }),
      row(`${BASE}    docker    base     n4    running`, { nodes: ["base"], links: [] }),
    ],
    focus: { nodes: [], links: [] },
    settle: true,
    holdMs: 0,
  },
]

export const SESSION_END_HOLD_MS = 4000
