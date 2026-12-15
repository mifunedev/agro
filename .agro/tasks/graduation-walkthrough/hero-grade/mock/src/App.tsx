import { useState } from "react"
import { useReducedMotion } from "motion/react"
import { TerminalSession } from "./components/TerminalSession"
import { PLACEHOLDER_OUTPUT, sessionSteps } from "./data/heroTerminal"
import { COPY_FEEDBACK_MS, motionCssVars } from "./lib/motion"
import { cn } from "./lib/utils"

const INSTALL_COMMAND = "npm install -g @mifune/agro"

function devFrozenStep(): number | null {
  if (!import.meta.env.DEV) return null
  const raw = new URLSearchParams(window.location.search).get("step")
  if (raw === null || !/^\d+$/.test(raw)) return null
  return Math.min(Number(raw), sessionSteps.length)
}

const frozenStep = devFrozenStep()

function CopyIcon({ copied }: { copied: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      {copied ? (
        <path d="M20 6 9 17l-5-5" />
      ) : (
        <>
          <rect x="9" y="9" width="13" height="13" rx="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </>
      )}
    </svg>
  )
}

function InstallCommand() {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_COMMAND)
      setCopied(true)
      setTimeout(() => setCopied(false), COPY_FEEDBACK_MS)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="flex w-full min-w-0 max-w-xl items-center gap-3 rounded-xl border border-green-500/40 bg-card/90 py-2 pl-4 pr-2 text-left shadow-lg">
      <span aria-hidden="true" className="shrink-0 font-mono text-sm text-oh-accent">
        $
      </span>
      <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono text-sm text-foreground sm:text-base">
        {INSTALL_COMMAND}
      </code>
      <button
        type="button"
        onClick={copy}
        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-muted-foreground transition-colors hover:border-green-500/50 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-oh-focus"
      >
        <span className={copied ? "text-oh-accent" : undefined}>
          <CopyIcon copied={copied} />
        </span>
        <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
        <span className="sr-only sm:hidden">{copied ? "Copied install command" : "Copy install command"}</span>
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? "Install command copied to clipboard" : ""}
      </span>
    </div>
  )
}

function Footnote({ className }: { className: string }) {
  return (
    <p className={cn("font-mono text-xs leading-relaxed text-muted-foreground sm:text-sm", className)}>
      Open source (Apache-2.0) · works with any coding agent
    </p>
  )
}

export default function App() {
  const reduceMotion = useReducedMotion() ?? false
  const [stageHost, setStageHost] = useState<HTMLElement | null>(null)

  return (
    <main style={motionCssVars} className="relative flex min-h-svh min-w-0 flex-col overflow-x-clip px-4 pb-12 pt-14 sm:pt-16 lg:pb-20 lg:pt-24 short:pb-12 short:pt-20">
      {PLACEHOLDER_OUTPUT ? (
        <span className="absolute left-1/2 top-4 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-amber-300">
          Mock — placeholder output
        </span>
      ) : null}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_90%_60%_at_50%_0%,transparent_65%,var(--color-background)_100%),linear-gradient(to_right,#80808024_1px,transparent_1px),linear-gradient(to_bottom,#80808024_1px,transparent_1px)] bg-size-[100%_100%,24px_24px,24px_24px]" />
      <div className="absolute left-1/2 top-1/4 h-112 w-[min(50rem,100%)] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(closest-side,rgba(34,197,94,0.16),rgba(16,185,129,0.07)_55%,transparent)]" />
      <div ref={setStageHost} className="pointer-events-none absolute inset-0" aria-hidden="true" />

      <div className="relative mx-auto my-auto grid w-full min-w-0 max-w-7xl items-center gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-18">
        <div className="weave-halo min-w-0 text-center lg:text-left" data-stage="text">
          <h1 data-stage="title" className="mb-3 text-balance text-4xl font-bold leading-[1.06] tracking-tight sm:mb-4 sm:text-5xl sm:leading-none lg:mb-6 lg:text-6xl lg:leading-none short:mb-4 short:text-5xl">
            From one laptop to a fleet of agents.
          </h1>
          <p className="mx-auto mb-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg lg:mx-0 lg:mb-8 lg:text-xl lg:leading-7 short:mb-5 short:text-lg short:leading-relaxed">
            One command per intent. Start a brain for your coding agent, give each repository an isolated hand, and
            move work to a console node when your laptop is not enough. Every workspace keeps working after you
            disconnect.
          </p>
          <p className="mb-2 font-mono text-xs uppercase tracking-wider text-muted-foreground">Install AGRO in one line</p>
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:flex-col lg:items-start lg:gap-4 short:gap-3">
            <InstallCommand />
            <a
              href="/docs/agro"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-border bg-background/60 px-5 py-2.5 text-base font-medium text-foreground transition-colors hover:border-green-500/50 hover:bg-green-500/5 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-oh-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background lg:px-7 lg:py-3 short:py-2.5"
            >
              Read the docs
              <span aria-hidden="true">→</span>
            </a>
          </div>
          <Footnote className="mt-6 hidden lg:block short:mt-4" />
        </div>
        <TerminalSession reduceMotion={reduceMotion} frozenStep={frozenStep} stageHost={stageHost} />
        <Footnote className="text-center lg:hidden" />
      </div>
    </main>
  )
}
