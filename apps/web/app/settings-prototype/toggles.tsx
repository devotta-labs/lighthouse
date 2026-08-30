"use client";

import { useRouter, useSearchParams } from "next/navigation";

export function EmptyToggle({ empty }: { empty: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const toggle = () => {
    const params = new URLSearchParams(searchParams);
    if (empty) {
      params.delete("empty");
    } else {
      params.set("empty", "1");
    }
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  return (
    <button
      className="rounded-full bg-foreground/80 px-3 py-1 font-medium text-[11px] text-background shadow hover:bg-foreground"
      onClick={toggle}
      type="button"
    >
      {empty ? "Showing empty state — show databases" : "Show empty state"}
    </button>
  );
}
