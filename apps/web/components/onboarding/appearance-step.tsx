"use client";

import { cn } from "@workspace/ui/lib/utils";
import { useTheme } from "next-themes";

import { StepFooter, StepHeader, StepItem } from "./step-primitives";

const options = [
  { hint: "Bright and focused", label: "Light", value: "light" },
  { hint: "Easy on the eyes", label: "Dark", value: "dark" },
  { hint: "Match your device", label: "Auto", value: "system" },
] as const;

function PreviewPanel({ tone }: { tone: "light" | "dark" }) {
  return (
    <div
      className={cn(
        "flex h-full w-full flex-col gap-1.5 p-3",
        tone === "light" ? "bg-white" : "bg-neutral-900"
      )}
    >
      <div
        className={cn(
          "h-1.5 w-9 rounded-full",
          tone === "light" ? "bg-neutral-300" : "bg-neutral-600"
        )}
      />
      <div
        className={cn(
          "h-1.5 w-12 rounded-full",
          tone === "light" ? "bg-neutral-200" : "bg-neutral-700"
        )}
      />
      <div
        className={cn(
          "h-1.5 w-7 rounded-full",
          tone === "light" ? "bg-neutral-200" : "bg-neutral-700"
        )}
      />
    </div>
  );
}

function ThemePreview({ value }: { value: (typeof options)[number]["value"] }) {
  if (value === "system") {
    return (
      <div className="grid h-full grid-cols-2">
        <PreviewPanel tone="light" />
        <PreviewPanel tone="dark" />
      </div>
    );
  }
  return <PreviewPanel tone={value} />;
}

export function AppearanceStep({
  onBack,
  onContinue,
}: {
  onBack: () => void;
  onContinue: () => void;
}) {
  const { theme, setTheme } = useTheme();

  return (
    <div className="flex flex-col gap-8">
      <StepHeader
        description="Pick how things look. You can switch anytime."
        title="Make it yours"
      />
      <StepItem delay={0.1}>
        <div className="grid grid-cols-3 gap-3">
          {options.map((option) => {
            const selected = theme === option.value;
            return (
              <button
                aria-pressed={selected}
                className={cn(
                  "flex flex-col gap-2 border p-1.5 text-left outline-none transition-colors focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50",
                  selected
                    ? "border-foreground"
                    : "border-border hover:border-muted-foreground/40"
                )}
                key={option.value}
                onClick={() => setTheme(option.value)}
                type="button"
              >
                <div className="h-16 overflow-hidden border border-border">
                  <ThemePreview value={option.value} />
                </div>
                <div className="px-1 pb-1">
                  <div className="font-medium text-xs">{option.label}</div>
                  <div className="text-muted-foreground text-xs">
                    {option.hint}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </StepItem>
      <StepFooter onBack={onBack} onContinue={onContinue} />
    </div>
  );
}
