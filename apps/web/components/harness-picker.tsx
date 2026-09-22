"use client";

import { CheckIcon } from "@phosphor-icons/react";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import { cn } from "@workspace/ui/lib/utils";

import { HarnessIcon } from "@/components/harness-icon";
import { HARNESS_LABELS } from "@/components/harness-labels";

import type { HarnessAvailability } from "./harness-options";
import { HARNESS_OPTIONS } from "./harness-options";

export const HarnessPicker = ({
  disabled = false,
  harnessAvailability,
  onChange,
  value,
}: {
  disabled?: boolean;
  harnessAvailability: HarnessAvailability;
  onChange: (harness: ExecutionHarnessProvider) => void;
  value: ExecutionHarnessProvider;
}) => (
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
            <span className="text-muted-foreground ml-auto text-xs">
              Unavailable
            </span>
          )}
          {isSelected && !isUnavailable && (
            <CheckIcon className="text-primary ml-auto size-4" />
          )}
        </button>
      );
    })}
  </div>
);
