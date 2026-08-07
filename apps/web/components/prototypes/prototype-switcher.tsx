"use client";

import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

const isTypingTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable);

export interface PrototypeVariant {
  key: string;
  name: string;
}

export function PrototypeSwitcher({
  variants,
  current,
  children,
}: {
  variants: PrototypeVariant[];
  current: string;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const active = variants.find((variant) => variant.key === current);

  const cycle = (direction: 1 | -1) => {
    const index = variants.findIndex((variant) => variant.key === current);
    const next =
      variants[(index + direction + variants.length) % variants.length];
    if (!next) {
      return;
    }
    const params = new URLSearchParams(searchParams);
    params.set("variant", next.key);
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) {
        return;
      }
      if (event.key === "ArrowLeft") {
        cycle(-1);
      }
      if (event.key === "ArrowRight") {
        cycle(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (process.env.NODE_ENV === "production") {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
      {children}
      <div className="flex items-center gap-1 rounded-full bg-foreground px-1.5 py-1 text-background shadow-lg">
        <button
          aria-label="Previous variant"
          className="flex size-6 items-center justify-center rounded-full transition-colors hover:bg-background/15"
          onClick={() => cycle(-1)}
          type="button"
        >
          <CaretLeftIcon className="size-3.5" weight="bold" />
        </button>
        <span className="min-w-44 select-none text-center font-medium text-xs">
          {active ? `${active.key.toUpperCase()} — ${active.name}` : current}
        </span>
        <button
          aria-label="Next variant"
          className="flex size-6 items-center justify-center rounded-full transition-colors hover:bg-background/15"
          onClick={() => cycle(1)}
          type="button"
        >
          <CaretRightIcon className="size-3.5" weight="bold" />
        </button>
      </div>
    </div>
  );
}
