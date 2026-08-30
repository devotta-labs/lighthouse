import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { PrototypeSwitcher } from "../prototype-switcher";
import { StatusToggle } from "./status-toggle";
import { VariantA } from "./variant-a";
import { VariantB } from "./variant-b";
import { VariantC } from "./variant-c";
import {
  RUN_PAGE_VARIANTS,
  resolveRunPageVariant,
  resolveRunStatus,
} from "./variants";

export default async function WorkbenchRunPrototypePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; variant?: string }>;
}) {
  const { variant: rawVariant, status: rawStatus } = await searchParams;
  const variant = resolveRunPageVariant(rawVariant);
  const status = resolveRunStatus(rawStatus);

  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Lighthouse" },
        { href: "/workbench-prototype?variant=c", label: "Workbench" },
        { label: "Run (prototype)" },
      ]}
      flush
    >
      {variant === "a" && <VariantA status={status} />}
      {variant === "b" && <VariantB status={status} />}
      {variant === "c" && <VariantC status={status} />}
      <Suspense>
        <PrototypeSwitcher current={variant} variants={[...RUN_PAGE_VARIANTS]}>
          <StatusToggle status={status} />
        </PrototypeSwitcher>
      </Suspense>
    </AppShell>
  );
}
