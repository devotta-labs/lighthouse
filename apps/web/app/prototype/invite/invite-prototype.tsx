"use client";

import { cn } from "@workspace/ui/lib/utils";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { INVITE_STATES, type InviteState } from "./mock-invite";
import { VariantA } from "./variant-a";
import { VariantB } from "./variant-b";
import { VariantC } from "./variant-c";

export function InvitePrototype({
  variant,
  state,
}: {
  variant: string;
  state: InviteState;
}) {
  if (variant === "B") {
    return <VariantB state={state} />;
  }
  if (variant === "C") {
    return <VariantC state={state} />;
  }
  return <VariantA state={state} />;
}

export function InviteStateToggle({ current }: { current: InviteState }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  if (process.env.NODE_ENV === "production") {
    return null;
  }

  const setState = (state: InviteState) => {
    const params = new URLSearchParams(searchParams);
    params.set("state", state);
    router.replace(`${pathname}?${params.toString()}`);
  };

  return (
    <div className="fixed right-4 bottom-4 z-50 flex items-center gap-1 rounded-full bg-foreground px-2 py-1.5 text-background shadow-lg">
      <span className="px-1 text-[10px] text-background/60 uppercase">
        Link state
      </span>
      {INVITE_STATES.map((state) => (
        <button
          className={cn(
            "rounded-full px-2 py-0.5 text-xs transition-colors",
            state === current
              ? "bg-background text-foreground"
              : "hover:bg-background/20"
          )}
          key={state}
          onClick={() => setState(state)}
          type="button"
        >
          {state}
        </button>
      ))}
    </div>
  );
}
