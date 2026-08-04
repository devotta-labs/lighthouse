"use client";

import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect } from "react";

import {
  PROTOTYPE_STATES,
  parsePrototypeState,
} from "@/components/dashboard-prototype/dashboard-data";

export const VARIANTS = [
  { key: "a", name: "Command deck" },
  { key: "b", name: "Split pane" },
  { key: "c", name: "Ops ledger" },
] as const;

export type VariantKey = (typeof VARIANTS)[number]["key"];

export function parseVariant(value: string | null): VariantKey {
  return VARIANTS.find((variant) => variant.key === value)?.key ?? "a";
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target.isContentEditable
  );
}

export function PrototypeSwitcher() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const variant = parseVariant(searchParams.get("variant"));
  const state = parsePrototypeState(searchParams.get("state"));
  const index = VARIANTS.findIndex((entry) => entry.key === variant);

  const setParam = useCallback(
    (key: "variant" | "state", value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set(key, value);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const cycleVariant = useCallback(
    (direction: number) => {
      const next =
        VARIANTS[(index + direction + VARIANTS.length) % VARIANTS.length];
      setParam("variant", next?.key ?? "a");
    },
    [index, setParam]
  );

  const cycleState = useCallback(() => {
    const stateIndex = PROTOTYPE_STATES.indexOf(state);
    const next = PROTOTYPE_STATES[(stateIndex + 1) % PROTOTYPE_STATES.length];
    setParam("state", next ?? "real");
  }, [state, setParam]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) {
        return;
      }
      if (event.key === "ArrowLeft") {
        cycleVariant(-1);
      }
      if (event.key === "ArrowRight") {
        cycleVariant(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cycleVariant]);

  if (process.env.NODE_ENV === "production") {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-foreground py-1 pr-1 pl-2 text-background shadow-lg">
      <span className="px-1 font-mono text-[10px] uppercase tracking-wide opacity-60">
        proto
      </span>
      <button
        aria-label="Previous variant"
        className="flex size-6 items-center justify-center rounded-full transition-colors hover:bg-background/20"
        onClick={() => cycleVariant(-1)}
        type="button"
      >
        <CaretLeftIcon className="size-3.5" />
      </button>
      <span className="min-w-36 text-center font-medium text-xs">
        {variant.toUpperCase()} — {VARIANTS[index]?.name}
      </span>
      <button
        aria-label="Next variant"
        className="flex size-6 items-center justify-center rounded-full transition-colors hover:bg-background/20"
        onClick={() => cycleVariant(1)}
        type="button"
      >
        <CaretRightIcon className="size-3.5" />
      </button>
      <button
        className="rounded-full bg-background/15 px-2.5 py-1 font-mono text-[10px] transition-colors hover:bg-background/25"
        onClick={cycleState}
        type="button"
      >
        state: {state}
      </button>
    </div>
  );
}
