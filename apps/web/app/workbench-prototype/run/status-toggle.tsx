"use client";

import { cn } from "@workspace/ui/lib/utils";
import { useRouter, useSearchParams } from "next/navigation";
import type { RunStatus } from "../fixture";
import { RUN_STATUSES } from "./variants";

export function StatusToggle({ status }: { status: RunStatus }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const pick = (next: RunStatus) => {
    const params = new URLSearchParams(searchParams);
    params.set("status", next);
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  return (
    <div className="flex items-center gap-0.5 rounded-full bg-foreground/80 p-0.5 shadow">
      {RUN_STATUSES.map((candidate) => (
        <button
          className={cn(
            "rounded-full px-2.5 py-0.5 font-medium text-[11px] transition-colors",
            candidate === status
              ? "bg-background text-foreground"
              : "text-background/70 hover:text-background"
          )}
          key={candidate}
          onClick={() => pick(candidate)}
          type="button"
        >
          {candidate}
        </button>
      ))}
    </div>
  );
}
