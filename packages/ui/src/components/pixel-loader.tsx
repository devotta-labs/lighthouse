"use client";

import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useState } from "react";

const CHEVRON_DELAYS = Array.from({ length: 9 }, (_, index) => {
  const row = Math.floor(index / 3);
  const column = index % 3;

  return (column + Math.abs(row - 1)) * 140;
});

const formatElapsed = (deciseconds: number) => {
  const totalSeconds = deciseconds / 10;

  if (totalSeconds < 60) {
    return `${totalSeconds.toFixed(1)}s`;
  }

  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);

  return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
};

const ElapsedTimer = ({ startedAt }: { startedAt?: number | null }) => {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = Date.now();

    const timer = setInterval(
      () =>
        setElapsed(
          Math.max(0, Math.round((Date.now() - (startedAt ?? start)) / 100))
        ),
      100
    );

    return () => clearInterval(timer);
  }, [startedAt]);

  return <>{formatElapsed(elapsed)}</>;
};

const PixelLoader = ({
  label = "Working",
  startedAt,
  className,
}: {
  label?: string;
  startedAt?: number | null;
  className?: string;
}) => (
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
          className="pixel-loader__pixel bg-foreground size-[4px] rounded-[1px]"
          key={index}
          // SAFETY: React CSSProperties accepts custom CSS variables at runtime.
          style={
            {
              "--pixel-delay": `${delay}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
    <span className="pixel-loader__label max-w-[min(70vw,32rem)] min-w-0 truncate bg-clip-text text-[13px] font-medium text-transparent">
      {label}
    </span>
    <span className="text-muted-foreground shrink-0 font-mono text-[12px] tabular-nums">
      <ElapsedTimer key={`${label}:${startedAt ?? ""}`} startedAt={startedAt} />
    </span>
  </span>
);

export { PixelLoader };
