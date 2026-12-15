import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { chapters, type OutputLine, type Shell } from "../data/heroTerminal"
import { SPINNER_FRAME_MS } from "../lib/motion"
import type { SessionEntry } from "../lib/sessionTimeline"
import { useTerminalSession } from "../lib/useTerminalSession"
import { deriveStage } from "../lib/stage"
import { deriveFocus, hereOf } from "../lib/focus"
import { HeroStage } from "./HeroStage"
import { StageStrip } from "./StageStrip"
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

function Words({ text }: { text: string }) {
  return text.split(" ").map((word, i) => (
    <Fragment key={i}>
      {i > 0 ? " " : null}
      <span className="whitespace-nowrap">{word}</span>
    </Fragment>
  ))
}

function CommandLine({ shell, children }: { shell: Shell; children: ReactNode }) {
  return (
    <div className="pl-[4ch] -indent-[4ch]">
      <span className="whitespace-nowrap">
        <Prompt shell={shell} />
      </span>
      {children}
    </div>
  )
}

function Output({ line, spinning, frame }: { line: OutputLine; spinning: boolean; frame: number }) {
  if (line.style === "ok") {
    return (
      <div className="text-muted-foreground">
        <span className="text-oh-accent">{spinning ? SPINNER[frame % SPINNER.length] : "✔"}</span> {line.text}
        {spinning ? "…" : line.took ? <span className="text-faint-foreground"> ({line.took})</span> : null}
      </div>
    )
  }
  if (line.style === "tableRow") {
    const status = line.text.match(/(\S+)$/)?.[1] ?? ""
    return (
      <div className="text-muted-foreground">
        {line.text.slice(0, line.text.length - status.length)}
        <span className="text-oh-accent">{status}</span>
      </div>
    )
  }
  return <div className={line.style === "tableHead" ? "text-faint-foreground" : "text-muted-foreground"}>{line.text}</div>
}

function Entry({ entry, frame }: { entry: SessionEntry; frame: number }) {
  if (entry.kind === "prompt") {
    return (
      <div data-chapter={entry.chapter}>
        <CommandLine shell={entry.shell}>
          <span className="text-foreground">
            <Words text={entry.text} />
          </span>
        </CommandLine>
      </div>
    )
  }
  return <Output line={entry.line} spinning={entry.spinning} frame={frame} />
}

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
  const held = !userPaused && (hovered || keyboardFocused)
  const paused = userPaused || held
  const { view, jumpTo, chapter } = useTerminalSession({ reducedMotion: reduceMotion, paused, frozenStep })
  const stage = useMemo(() => deriveStage(view.entries), [view.entries])
  const focus = useMemo(() => deriveFocus(view), [view])
  const here = hereOf(view.shell)
  const [restored, setRestored] = useState(frozenStep !== null)
  const [frame, setFrame] = useState(0)
  const [diagram, setDiagram] = useState<boolean | null>(null)

  useEffect(() => {
    if (view.draft) setRestored(false)
  }, [view.draft])
  const scrollRef = useRef<HTMLDivElement>(null)
  const spinning = view.entries.some((entry) => entry.kind === "output" && entry.spinning)

  useEffect(() => {
    if (!spinning || paused || reduceMotion) return
    const timer = setInterval(() => setFrame((f) => f + 1), SPINNER_FRAME_MS)
    return () => clearInterval(timer)
  }, [spinning, paused, reduceMotion])

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [view])

  const title = `${view.shell.user}@${view.shell.host}: ${view.shell.cwd} — zsh`

  return (
    <div className="relative flex min-w-0 flex-col" data-stage="card">
      <div
        className="pointer-events-none absolute -inset-6 bg-[radial-gradient(closest-side,rgba(34,197,94,0.2),rgba(16,185,129,0.1)_60%,transparent)]"
        aria-hidden="true"
      />
      {diagram ? null : (
        <StageStrip
          stage={stage}
          focus={focus}
          here={here}
          animate={!reduceMotion && !restored}
          paused={paused}
          className={diagram === null ? "lg:hidden" : undefined}
        />
      )}
      <div
        className="relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card/95 shadow-[0_28px_80px_-30px_rgba(0,0,0,0.72)]"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={(event) => setKeyboardFocused((event.target as HTMLElement).matches(":focus-visible"))}
        onBlur={(event: FocusEvent<HTMLDivElement>) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocused(false)
        }}
      >
        <div className="flex min-h-11 min-w-0 items-center gap-2 border-b border-border py-1.5 pl-4 pr-2">
          <span className="h-3 w-3 shrink-0 rounded-full bg-red-500/80" />
          <span className="h-3 w-3 shrink-0 rounded-full bg-yellow-500/80" />
          <span className="h-3 w-3 shrink-0 rounded-full bg-green-500/80" />
          <span className="ml-2 min-w-0 flex-1 truncate text-center font-mono text-[11px] text-muted-foreground sm:text-xs">
            {title}
          </span>
          {held ? (
            <span aria-hidden="true" className="shrink-0 font-mono text-[11px] uppercase tracking-wider text-faint-foreground">
              held
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setUserPaused((value) => !value)
              setHovered(false)
              setKeyboardFocused(false)
            }}
            className={cn(
              "inline-flex min-h-8 min-w-[4.75rem] shrink-0 items-center justify-center gap-1.5 rounded-md border px-2 font-mono text-[11px] uppercase tracking-wider transition-colors hover:border-green-500/50 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-oh-focus",
              userPaused ? "border-green-500/60 bg-green-500/10 text-foreground" : "border-border text-muted-foreground"
            )}
          >
            <span aria-hidden="true" className="text-oh-accent">
              {userPaused ? "▶" : "❚❚"}
            </span>
            {userPaused ? "Play" : "Pause"}
            <span className="sr-only"> session</span>
          </button>
        </div>
        <div
          ref={scrollRef}
          role="region"
          aria-label="agro CLI session"
          aria-live="off"
          tabIndex={0}
          className="terminal-scroll h-[19rem] overflow-y-auto px-4 py-4 terminal-text font-mono leading-[1.6] text-foreground focus-visible:outline-2 focus-visible:outline-oh-focus sm:h-[22rem] sm:px-5 lg:h-[24rem] short:h-[18rem] tall:h-[38rem]"
        >
          <div className="whitespace-pre-wrap break-words">
            {view.entries.map((entry, i) => (
              <Entry key={i} entry={entry} frame={frame} />
            ))}
            {view.draft !== null ? (
              <CommandLine shell={view.shell}>
                <Words text={view.draft} />
                <Caret blink={!reduceMotion && !paused} />
              </CommandLine>
            ) : null}
          </div>
        </div>
      </div>
      {stageHost
        ? createPortal(
            <HeroStage
              host={stageHost}
              stage={stage}
              focus={focus}
              here={here}
              animate={!reduceMotion}
              births={!reduceMotion && !restored}
              paused={paused}
              onFit={setDiagram}
            />,
            stageHost
          )
        : null}
      <nav aria-label="Session chapters" className="relative order-first mb-3 flex flex-wrap justify-center gap-2 lg:order-none lg:mb-0 lg:mt-4 lg:justify-start">
        {chapters.map((c, i) => {
          const active = c.id === chapter
          return (
            <button
              key={c.id}
              type="button"
              aria-current={active ? "step" : undefined}
              onClick={() => {
                setRestored(true)
                jumpTo(c.id)
              }}
              className={cn(
                "inline-flex min-h-9 items-center gap-2 rounded-full border px-3 font-mono text-xs transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-oh-focus",
                active
                  ? "border-green-500/60 bg-green-500/10 text-foreground"
                  : "border-border text-muted-foreground hover:border-green-500/40 hover:text-foreground"
              )}
            >
              <span aria-hidden="true" className={cn("hidden sm:inline", active ? "text-oh-accent" : "text-faint-foreground")}>
                {String(i + 1).padStart(2, "0")}
              </span>
              {c.label}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
