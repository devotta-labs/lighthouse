"use client"

import { useTheme } from "next-themes"

import { cn } from "@workspace/ui/lib/utils"

import { StepFooter, StepHeader, StepItem } from "./step-primitives"

const options = [
  { value: "light", label: "Light", hint: "Bright and focused" },
  { value: "dark", label: "Dark", hint: "Easy on the eyes" },
  { value: "system", label: "Auto", hint: "Match your device" },
] as const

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
  )
}

function ThemePreview({ value }: { value: (typeof options)[number]["value"] }) {
  if (value === "system") {
    return (
      <div className="grid h-full grid-cols-2">
        <PreviewPanel tone="light" />
        <PreviewPanel tone="dark" />
      </div>
    )
  }
  return <PreviewPanel tone={value} />
}

export function AppearanceStep({
  onBack,
  onContinue,
}: {
  onBack: () => void
  onContinue: () => void
}) {
  const { theme, setTheme } = useTheme()

  return (
    <div className="flex flex-col gap-8">
      <StepHeader
        title="Make it yours"
        description="Pick how things look. You can switch anytime."
      />
      <StepItem delay={0.1}>
        <div className="grid grid-cols-3 gap-3">
          {options.map((option) => {
            const selected = theme === option.value
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                onClick={() => setTheme(option.value)}
                className={cn(
                  "flex flex-col gap-2 border p-1.5 text-left transition-colors outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50",
                  selected
                    ? "border-foreground"
                    : "border-border hover:border-muted-foreground/40"
                )}
              >
                <div className="h-16 overflow-hidden border border-border">
                  <ThemePreview value={option.value} />
                </div>
                <div className="px-1 pb-1">
                  <div className="text-xs font-medium">{option.label}</div>
                  <div className="text-xs text-muted-foreground">
                    {option.hint}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </StepItem>
      <StepFooter onBack={onBack} onContinue={onContinue} />
    </div>
  )
}
