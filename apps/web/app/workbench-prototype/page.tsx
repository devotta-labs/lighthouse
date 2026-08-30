import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { EmptyToggle } from "./empty-toggle";
import { RUNS } from "./fixture";
import { PrototypeSwitcher } from "./prototype-switcher";
import { VariantA } from "./variant-a";
import { VariantB } from "./variant-b";
import { VariantC } from "./variant-c";
import { resolveVariant, VARIANTS } from "./variants";

export default async function WorkbenchPrototypePage({
  searchParams,
}: {
  searchParams: Promise<{ variant?: string; empty?: string }>;
}) {
  const { variant: rawVariant, empty } = await searchParams;
  const variant = resolveVariant(rawVariant);
  const runs = empty === "1" ? [] : RUNS;

  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Lighthouse" },
        { label: "Workbench (prototype)" },
      ]}
      flush={variant === "c"}
    >
      {variant === "a" && <VariantA runs={runs} />}
      {variant === "b" && <VariantB runs={runs} />}
      {variant === "c" && <VariantC runs={runs} />}
      <Suspense>
        <PrototypeSwitcher current={variant} variants={[...VARIANTS]}>
          <EmptyToggle empty={runs.length === 0} />
        </PrototypeSwitcher>
      </Suspense>
    </AppShell>
  );
}
