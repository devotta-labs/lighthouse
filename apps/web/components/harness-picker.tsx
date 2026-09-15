"use client";

import { CheckIcon } from "@phosphor-icons/react";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import { cn } from "@workspace/ui/lib/utils";

import { HARNESS_LABELS, HarnessIcon } from "@/components/harness-icon";

export type HarnessAvailability = Partial<
  Record<ExecutionHarnessProvider, boolean>
>;

export const HARNESS_OPTIONS: ExecutionHarnessProvider[] = [
  "codex",
  "claude-code",
];

export const firstAvailableHarness = (
  availability: HarnessAvailability
): ExecutionHarnessProvider =>
  HARNESS_OPTIONS.find((option) => availability[option]) ?? "claude-code";

export function HarnessPicker({
  disabled = false,
  harnessAvailability,
  onChange,
  value,
}: {
  disabled?: boolean;
  harnessAvailability: HarnessAvailability;
  onChange: (harness: ExecutionHarnessProvider) => void;
  value: ExecutionHarnessProvider;
}) {
  return (
    <div className="space-y-2">
      {HARNESS_OPTIONS.map((option) => {
        const isSelected = value === option;
        const isUnavailable = !harnessAvailability[option];
        return (
          <button
            aria-pressed={isSelected}
            className={cn(
              "flex w-full items-center gap-2 rounded-none border px-3 py-2.5 text-left text-sm transition-colors",
              isSelected ? "border-primary bg-primary/5" : "hover:bg-muted/40",
              isUnavailable && "opacity-50"
            )}
            disabled={isUnavailable || disabled}
            key={option}
            onClick={() => onChange(option)}
            type="button"
          >
            <HarnessIcon className="size-4 shrink-0" provider={option} />
            {HARNESS_LABELS[option]}
            {isUnavailable && (
              <span className="ml-auto text-muted-foreground text-xs">
                Unavailable
              </span>
            )}
            {isSelected && !isUnavailable && (
              <CheckIcon className="ml-auto size-4 text-primary" />
            )}
          </button>
        );
      })}
    </div>
  );
}
