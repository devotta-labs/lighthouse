"use client"

import { useEffect, useState } from "react"

import { cn } from "@workspace/ui/lib/utils"

const CHEVRON_DELAYS = Array.from({ length: 9 }, (_, index) => {
  const row = Math.floor(index / 3)
  const column = index % 3
  return (column + Math.abs(row - 1)) * 140
})

function formatElapsed(deciseconds: number) {
  const totalSeconds = deciseconds / 10
  if (totalSeconds < 60) return `${totalSeconds.toFixed(1)}s`
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = Math.floor(totalSeconds % 60)
  return `${minutes}m ${String(seconds).padStart(2, "0")}s`
}

function ElapsedTimer({ startedAt }: { startedAt?: number | null }) {
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    const start = Date.now()
    const timer = setInterval(
      () =>
        setElapsed(
          Math.max(0, Math.round((Date.now() - (startedAt ?? start)) / 100))
        ),
      100
    )
    return () => clearInterval(timer)
  }, [startedAt])

  return <>{formatElapsed(elapsed)}</>
}

function PixelLoader({
  label = "Working",
  startedAt,
  className,
}: {
  label?: string
  startedAt?: number | null
  className?: string
}) {
  return (
    <span
      className={cn(
        "flex w-fit max-w-full min-w-0 items-center gap-2.5",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="grid shrink-0 grid-cols-[repeat(3,4px)] gap-[1.5px]"
      >
        {CHEVRON_DELAYS.map((delay, index) => (
          <span
            key={index}
            className="pixel-loader__pixel size-[4px] rounded-[1px] bg-foreground"
            style={{
              opacity: 0.15,
              animation: `pixel-on 1000ms ease-in-out ${delay}ms infinite`,
            }}
          />
        ))}
      </span>
      <span
        className="pixel-loader__label max-w-[min(70vw,32rem)] min-w-0 truncate bg-clip-text text-[13px] font-medium text-transparent"
        style={{
          backgroundImage:
            "linear-gradient(90deg, var(--muted-foreground) 35%, var(--foreground) 50%, var(--muted-foreground) 65%)",
          backgroundSize: "200% 100%",
        }}
      >
        {label}
      </span>
      <span className="shrink-0 font-mono text-[12px] text-muted-foreground tabular-nums">
        <ElapsedTimer
          key={`${label}:${startedAt ?? ""}`}
          startedAt={startedAt}
        />
      </span>
    </span>
  )
}

export { PixelLoader }
