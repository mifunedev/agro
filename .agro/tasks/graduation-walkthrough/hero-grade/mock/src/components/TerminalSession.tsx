import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { chapters, type OutputLine, type OutputStyle, type Shell } from "../data/heroTerminal"
import { buildTimeline, type SessionEntry } from "../lib/sessionTimeline"
import { useTerminalSession } from "../lib/useTerminalSession"
import { deriveStage } from "../lib/stage"
import { deriveFocus } from "../lib/focus"
import { HeroStage } from "./HeroStage"
import { cn } from "../lib/utils"

const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"]

function Prompt({ shell }: { shell: Shell }) {
  return (
    <>
      <span className="text-oh-accent">
        {shell.user}@{shell.host}
      </span>
      <span className="text-muted-foreground">:</span>
      <span className="text-sky-400">{shell.cwd}</span>
      <span className="text-muted-foreground">$ </span>
    </>
  )
}

function Caret({ blink }: { blink: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn("ml-px inline-block h-[1.1em] w-[0.6em] translate-y-[0.2em] bg-oh-accent/85", blink && "caret-blink")}
    />
  )
}

const OUTPUT_TONE: Record<OutputStyle, string> = {
  plain: "text-muted-foreground",
  ok: "text-muted-foreground",
  dim: "text-muted-foreground",
  tableRow: "text-muted-foreground",
  tableHead: "text-muted-foreground/60",
}

function Output({ line, spinning, frame }: { line: OutputLine; spinning: boolean; frame: number }) {
  const tone = OUTPUT_TONE[line.style ?? "plain"]
  if (line.style === "ok") {
    return (
      <div className={tone}>
        <span className="text-oh-accent">{spinning ? SPINNER[frame % SPINNER.length] : "✔"}</span> {line.text}
        {spinning ? "…" : line.took ? <span className="text-muted-foreground/60"> ({line.took})</span> : null}
      </div>
    )
  }
  if (line.style === "tableRow") {
    const status = line.text.match(/(\S+)$/)?.[1] ?? ""
    return (
      <div className={tone}>
        {line.text.slice(0, line.text.length - status.length)}
        <span className="text-oh-accent">{status}</span>
      </div>
    )
  }
  return <div className={tone}>{line.text}</div>
}

function Entry({ entry, frame }: { entry: SessionEntry; frame: number }) {
  if (entry.kind === "prompt") {
    return (
      <div data-chapter={entry.chapter}>
        <Prompt shell={entry.shell} />
        <span className="text-foreground">{entry.text}</span>
      </div>
    )
  }
  return <Output line={entry.line} spinning={entry.spinning} frame={frame} />
}

const finalStage = deriveStage(buildTimeline().frames.at(-1)?.view.entries ?? [])

export function TerminalSession({
  reduceMotion,
  frozenStep,
  stageHost,
}: {
  reduceMotion: boolean
  frozenStep: number | null
  stageHost: HTMLElement | null
}) {
  const [userPaused, setUserPaused] = useState(frozenStep !== null)
  const [hovered, setHovered] = useState(false)
  const [keyboardFocused, setKeyboardFocused] = useState(false)
  const paused = userPaused || hovered || keyboardFocused
  const { view, jumpTo, chapter } = useTerminalSession({ reducedMotion: reduceMotion, paused, frozenStep })
  const stage = useMemo(() => deriveStage(view.entries), [view.entries])
  const focus = useMemo(() => deriveFocus(view.entries, view.draft), [view.entries, view.draft])
  const [frame, setFrame] = useState(0)
  const scrollRef = useRef<HTMLDivElement>(null)
  const spinning = view.entries.some((entry) => entry.kind === "output" && entry.spinning)

  useEffect(() => {
    if (!spinning || paused || reduceMotion) return
    const timer = setInterval(() => setFrame((f) => f + 1), 80)
    return () => clearInterval(timer)
  }, [spinning, paused, reduceMotion])

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [view])

  const title = `${view.shell.user}@${view.shell.host}: ${view.shell.cwd} — zsh`

  return (
    <div className="relative min-w-0" data-stage="card">
      <div
        className="pointer-events-none absolute -inset-6 bg-[radial-gradient(closest-side,rgba(34,197,94,0.2),rgba(16,185,129,0.1)_60%,transparent)]"
        aria-hidden="true"
      />
      <div className="relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card/95 shadow-[0_28px_80px_-30px_rgba(0,0,0,0.72)]">
        <div className="order-0 flex min-h-11 min-w-0 items-center gap-2 border-b border-border py-1.5 pl-4 pr-2">
          <span className="h-3 w-3 shrink-0 rounded-full bg-red-500/80" />
          <span className="h-3 w-3 shrink-0 rounded-full bg-yellow-500/80" />
          <span className="h-3 w-3 shrink-0 rounded-full bg-green-500/80" />
          <span className="ml-2 min-w-0 flex-1 truncate text-center font-mono text-[11px] text-muted-foreground sm:text-xs">
            {title}
          </span>
          <button
            type="button"
            onClick={() => setUserPaused((value) => !value)}
            aria-label={userPaused ? "Play session" : "Pause session"}
            className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-md border border-border px-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:border-green-500/50 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-oh-focus"
          >
            <span aria-hidden="true" className="text-oh-accent">
              {userPaused ? "▶" : "❚❚"}
            </span>
            {userPaused ? "Play" : paused ? "Held" : "Pause"}
          </button>
        </div>
        <div
          ref={scrollRef}
          role="region"
          aria-label="agro CLI session"
          aria-live="off"
          tabIndex={0}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onFocus={(event) => setKeyboardFocused(event.currentTarget.matches(":focus-visible"))}
          onBlur={() => setKeyboardFocused(false)}
          className="terminal-scroll order-2 h-[20rem] lg:h-[24rem] overflow-y-auto px-4 py-4 terminal-text font-mono leading-[1.6] text-foreground focus-visible:outline-2 focus-visible:outline-oh-focus sm:h-[22rem] sm:px-5"
        >
          <div className="whitespace-pre-wrap break-words">
            {view.entries.map((entry, i) => (
              <Entry key={i} entry={entry} frame={frame} />
            ))}
            {view.draft !== null ? (
              <div>
                <Prompt shell={view.shell} />
                <span>{view.draft}</span>
                <Caret blink={!reduceMotion && !paused} />
              </div>
            ) : null}
          </div>
        </div>
      </div>
      {stageHost
        ? createPortal(
            <HeroStage
              host={stageHost}
              stage={reduceMotion ? finalStage : stage}
              focus={focus}
              animate={!reduceMotion}
              paused={paused}
            />,
            stageHost
          )
        : null}
      <nav aria-label="Session chapters" className="relative mt-4 flex flex-wrap justify-center gap-2 lg:justify-start">
        {chapters.map((c, i) => {
          const active = c.id === chapter
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              onClick={() => jumpTo(c.id)}
              className={cn(
                "inline-flex min-h-9 items-center gap-2 rounded-full border px-3 font-mono text-xs transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-oh-focus disabled:cursor-default",
                active
                  ? "border-green-500/60 bg-green-500/10 text-foreground"
                  : "border-border text-muted-foreground hover:border-green-500/40 hover:text-foreground"
              )}
            >
              <span className={active ? "text-oh-accent" : "text-muted-foreground/70"}>{String(i + 1).padStart(2, "0")}</span>
              {c.label}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
