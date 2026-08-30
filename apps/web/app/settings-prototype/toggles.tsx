"use client";

import { useRouter, useSearchParams } from "next/navigation";

const toggleClassName =
  "rounded-full bg-foreground/80 px-3 py-1 font-medium text-[11px] text-background shadow hover:bg-foreground";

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
    <button className={toggleClassName} onClick={toggle} type="button">
      {empty ? "Showing empty state — show databases" : "Show empty state"}
    </button>
  );
}

export function NavToggle({ nav }: { nav: "footer" | "sidebar" }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const toggle = () => {
    const params = new URLSearchParams(searchParams);
    if (nav === "footer") {
      params.delete("nav");
    } else {
      params.set("nav", "footer");
    }
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  return (
    <button className={toggleClassName} onClick={toggle} type="button">
      {nav === "sidebar"
        ? "Nav: sidebar Platform group — try user menu"
        : "Nav: user menu — try sidebar"}
    </button>
  );
}
