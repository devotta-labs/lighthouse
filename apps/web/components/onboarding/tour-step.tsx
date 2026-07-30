"use client"

import {
  ChecksIcon,
  MagnifyingGlassIcon,
  TrayArrowDownIcon,
} from "@phosphor-icons/react"

import { StepFooter, StepHeader, StepItem } from "./step-primitives"

const moments = [
  {
    icon: TrayArrowDownIcon,
    title: "Bring in an issue",
    description: "Pick anything your team is tracking and add it to the board.",
  },
  {
    icon: MagnifyingGlassIcon,
    title: "Let Factory investigate",
    description:
      "Factory digs in, tries to reproduce it, and gathers the evidence.",
  },
  {
    icon: ChecksIcon,
    title: "Review and decide",
    description: "See what was found, then choose what happens next.",
  },
] as const

export function TourStep({
  onBack,
  onContinue,
}: {
  onBack: () => void
  onContinue: () => void
}) {
  return (
    <div className="flex flex-col gap-8">
      <StepHeader
        title="Here’s how it works"
        description="Three steps from problem to answer."
      />
      <div className="flex flex-col gap-3">
        {moments.map((moment, index) => (
          <StepItem key={moment.title} delay={0.1 + index * 0.06}>
            <div className="flex items-start gap-3 border border-border p-3.5">
              <div className="flex size-8 shrink-0 items-center justify-center bg-muted text-foreground">
                <moment.icon className="size-4" />
              </div>
              <div className="flex flex-col gap-0.5">
                <div className="text-sm font-medium">{moment.title}</div>
                <div className="text-sm text-muted-foreground">
                  {moment.description}
                </div>
              </div>
            </div>
          </StepItem>
        ))}
      </div>
      <StepFooter onBack={onBack} onContinue={onContinue} />
    </div>
  )
}
