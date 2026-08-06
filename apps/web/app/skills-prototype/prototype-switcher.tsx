"use client";

import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { VARIANTS, type VariantKey } from "./variants";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable
  );
}

export function PrototypeSwitcher({ current }: { current: VariantKey }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const index = VARIANTS.findIndex((variant) => variant.key === current);
  const label = VARIANTS[index]?.label ?? "";

  function go(offset: number) {
    const next = VARIANTS[(index + offset + VARIANTS.length) % VARIANTS.length];
    if (!next) {
      return;
    }
    const params = new URLSearchParams(searchParams.toString());
    params.set("variant", next.key);
    router.replace(`?${params.toString()}`);
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (isTypingTarget(event.target)) {
        return;
      }
      if (event.key === "ArrowLeft") {
        go(-1);
      }
      if (event.key === "ArrowRight") {
        go(1);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (process.env.NODE_ENV === "production") {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full border border-amber-400 bg-zinc-900 px-2 py-1 text-white shadow-lg">
      <button
        aria-label="Previous variant"
        className="flex size-7 items-center justify-center rounded-full hover:bg-zinc-700"
        onClick={() => go(-1)}
        type="button"
      >
        <CaretLeftIcon />
      </button>
      <span className="px-2 font-mono text-xs">
        PROTOTYPE · {current.toUpperCase()} — {label}
      </span>
      <button
        aria-label="Next variant"
        className="flex size-7 items-center justify-center rounded-full hover:bg-zinc-700"
        onClick={() => go(1)}
        type="button"
      >
        <CaretRightIcon />
      </button>
    </div>
  );
}
