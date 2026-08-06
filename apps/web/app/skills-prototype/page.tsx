import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { PrototypeSwitcher } from "./prototype-switcher";
import { VariantA } from "./variant-a";
import { VariantB } from "./variant-b";
import { VariantC } from "./variant-c";
import { resolveVariant } from "./variants";

export default async function SkillsPrototypePage({
  searchParams,
}: {
  searchParams: Promise<{ variant?: string }>;
}) {
  const { variant: rawVariant } = await searchParams;
  const variant = resolveVariant(rawVariant);
  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Lighthouse" },
        { label: "Skills (prototype)" },
      ]}
    >
      <div className="h-full min-h-0 overflow-y-auto">
        {variant === "a" && <VariantA />}
        {variant === "b" && <VariantB />}
        {variant === "c" && <VariantC />}
      </div>
      <Suspense>
        <PrototypeSwitcher current={variant} />
      </Suspense>
    </AppShell>
  );
}
