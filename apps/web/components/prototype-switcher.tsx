"use client";

import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect } from "react";

export function PrototypeSwitcher({
  variants,
  current,
}: {
  variants: Array<{ key: string; name: string }>;
  current: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const cycle = useCallback(
    (offset: number) => {
      const index = variants.findIndex((v) => v.key === current);
      const next =
        variants[(index + offset + variants.length) % variants.length];
      if (!next) {
        return;
      }
      const params = new URLSearchParams(searchParams);
      params.set("variant", next.key);
      router.replace(`${pathname}?${params.toString()}`);
    },
    [variants, current, searchParams, router, pathname]
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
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
  }, [cycle]);

  if (process.env.NODE_ENV === "production") {
    return null;
  }

  const active = variants.find((v) => v.key === current) ?? variants[0];

  return (
    <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-foreground px-2 py-1.5 text-background shadow-lg">
      <button
        aria-label="Previous variant"
        className="flex size-6 items-center justify-center rounded-full transition-colors hover:bg-background/20"
        onClick={() => cycle(-1)}
        type="button"
      >
        <CaretLeftIcon className="size-4" />
      </button>
      <span className="min-w-44 text-center font-medium text-xs">
        {active ? `${active.key} — ${active.name}` : "Prototype"}
      </span>
      <button
        aria-label="Next variant"
        className="flex size-6 items-center justify-center rounded-full transition-colors hover:bg-background/20"
        onClick={() => cycle(1)}
        type="button"
      >
        <CaretRightIcon className="size-4" />
      </button>
    </div>
  );
}
