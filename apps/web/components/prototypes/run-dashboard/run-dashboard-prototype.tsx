"use client";

import { cn } from "@workspace/ui/lib/utils";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { useTicker } from "@/components/dashboard-atoms";
import {
  PrototypeSwitcher,
  type PrototypeVariant,
} from "@/components/prototypes/prototype-switcher";
import {
  buildScenario,
  SCENARIO_KEYS,
  SCENARIO_LABELS,
  type ScenarioKey,
} from "@/components/prototypes/run-dashboard/mock-run";
import { VariantMissionControl } from "@/components/prototypes/run-dashboard/variant-mission-control";
import { VariantReportTabs } from "@/components/prototypes/run-dashboard/variant-report-tabs";
import { VariantStageRail } from "@/components/prototypes/run-dashboard/variant-stage-rail";

const VARIANTS: PrototypeVariant[] = [
  { key: "a", name: "Mission control" },
  { key: "b", name: "Stage rail" },
  { key: "c", name: "Report" },
];

function ScenarioDock({
  current,
  onSelect,
}: {
  current: ScenarioKey;
  onSelect: (scenario: ScenarioKey) => void;
}) {
  return (
    <div className="flex items-center gap-1 rounded-full bg-foreground/90 px-2 py-1 text-background shadow-lg">
      {SCENARIO_KEYS.map((key) => (
        <button
          className={cn(
            "rounded-full px-2 py-0.5 font-medium text-[11px] transition-colors",
            key === current
              ? "bg-background text-foreground"
              : "hover:bg-background/15"
          )}
          key={key}
          onClick={() => onSelect(key)}
          type="button"
        >
          {SCENARIO_LABELS[key]}
        </button>
      ))}
    </div>
  );
}

export function RunDashboardPrototype({ jiraKey }: { jiraKey: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [anchor, setAnchor] = useState<number | null>(null);

  useEffect(() => {
    setAnchor(Date.now());
  }, []);

  const variantParam = searchParams.get("variant") ?? "a";
  const variant = VARIANTS.some((entry) => entry.key === variantParam)
    ? variantParam
    : "a";

  const scenarioParam = searchParams.get("scenario");
  const scenario: ScenarioKey = SCENARIO_KEYS.includes(
    scenarioParam as ScenarioKey
  )
    ? (scenarioParam as ScenarioKey)
    : "succeeded";

  const selectScenario = (next: ScenarioKey) => {
    const params = new URLSearchParams(searchParams);
    params.set("scenario", next);
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  const isLive =
    anchor !== null &&
    buildScenario(scenario, anchor).status !== "succeeded" &&
    buildScenario(scenario, anchor).status !== "failed";
  const now = useTicker(isLive);

  if (anchor === null) {
    return null;
  }

  const run = buildScenario(scenario, anchor);
  const tick =
    run.status === "running" || run.status === "queued" ? now : anchor;

  return (
    <div className="min-h-full" key={`${variant}-${scenario}`}>
      {variant === "a" && (
        <VariantMissionControl jiraKey={jiraKey} now={tick} run={run} />
      )}
      {variant === "b" && (
        <VariantStageRail jiraKey={jiraKey} now={tick} run={run} />
      )}
      {variant === "c" && (
        <VariantReportTabs jiraKey={jiraKey} now={tick} run={run} />
      )}
      <PrototypeSwitcher current={variant} variants={VARIANTS}>
        <ScenarioDock current={scenario} onSelect={selectScenario} />
      </PrototypeSwitcher>
    </div>
  );
}
