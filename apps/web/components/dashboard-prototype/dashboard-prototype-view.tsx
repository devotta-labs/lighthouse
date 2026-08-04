"use client";

import { useSearchParams } from "next/navigation";

import {
  applyStateOverride,
  type DashboardData,
  type JiraMeta,
  parsePrototypeState,
} from "@/components/dashboard-prototype/dashboard-data";
import {
  PrototypeSwitcher,
  parseVariant,
} from "@/components/dashboard-prototype/prototype-switcher";
import { VariantA } from "@/components/dashboard-prototype/variant-a";
import { VariantB } from "@/components/dashboard-prototype/variant-b";
import { VariantC } from "@/components/dashboard-prototype/variant-c";

export function DashboardPrototypeView({
  data,
  jiraMeta,
}: {
  data: DashboardData;
  jiraMeta: JiraMeta | undefined;
}) {
  const searchParams = useSearchParams();
  const variant = parseVariant(searchParams.get("variant"));
  const state = parsePrototypeState(searchParams.get("state"));
  const shaped = applyStateOverride(data, state);

  return (
    <div className="h-full min-h-0">
      {variant === "a" && <VariantA data={shaped} jiraMeta={jiraMeta} />}
      {variant === "b" && <VariantB data={shaped} jiraMeta={jiraMeta} />}
      {variant === "c" && <VariantC data={shaped} jiraMeta={jiraMeta} />}
      <PrototypeSwitcher />
    </div>
  );
}
