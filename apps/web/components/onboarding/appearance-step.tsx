"use client";

import { cn } from "@workspace/ui/lib/utils";
import { useTheme } from "next-themes";

import { StepFooter, StepHeader, StepItem } from "./step-primitives";

const options = [
  { hint: "Bright and focused", label: "Light", value: "light" },
  { hint: "Easy on the eyes", label: "Dark", value: "dark" },
  { hint: "Match your device", label: "Auto", value: "system" },
] as const;

const PreviewPanel = ({ tone }: { tone: "light" | "dark" }) => (
  <div
    className={cn(
      "flex h-full w-full flex-col gap-1.5 p-3",
      tone === "light" ? "bg-white" : "bg-media"
    )}
  >
    <div
      className={cn(
        "h-1.5 w-9 rounded-full",
        tone === "light" ? "bg-black/20" : "bg-white/30"
      )}
    />
    <div
      className={cn(
        "h-1.5 w-12 rounded-full",
        tone === "light" ? "bg-black/10" : "bg-white/20"
      )}
    />
    <div
      className={cn(
        "h-1.5 w-7 rounded-full",
        tone === "light" ? "bg-black/10" : "bg-white/20"
      )}
    />
  </div>
);

const ThemePreview = ({
  value,
}: {
  value: (typeof options)[number]["value"];
}) => {
  if (value === "system") {
    return (
      <div className="grid h-full grid-cols-2">
        <PreviewPanel tone="light" />
        <PreviewPanel tone="dark" />
      </div>
    );
  }

  return <PreviewPanel tone={value} />;
};

export const AppearanceStep = ({
  onBack,
  onContinue,
}: {
  onBack: () => void;
  onContinue: () => void;
}) => {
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
                  "focus-visible:border-ring focus-visible:ring-ring/50 flex flex-col gap-2 border p-1.5 text-left transition-colors outline-none focus-visible:ring-1",
                  selected
                    ? "border-foreground"
                    : "border-border hover:border-muted-foreground/40"
                )}
                key={option.value}
                onClick={() => setTheme(option.value)}
                type="button"
              >
                <div className="border-border h-16 overflow-hidden border">
                  <ThemePreview value={option.value} />
                </div>
                <div className="px-1 pb-1">
                  <div className="text-xs font-medium">{option.label}</div>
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
};
