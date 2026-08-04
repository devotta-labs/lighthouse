"use client";

import {
  ChecksIcon,
  MagnifyingGlassIcon,
  TrayArrowDownIcon,
} from "@phosphor-icons/react";

import { StepFooter, StepHeader, StepItem } from "./step-primitives";

const moments = [
  {
    description: "Pick anything your team is tracking and add it to the board.",
    icon: TrayArrowDownIcon,
    title: "Bring in an issue",
  },
  {
    description:
      "Lighthouse digs in, tries to reproduce it, and gathers the evidence.",
    icon: MagnifyingGlassIcon,
    title: "Let Lighthouse investigate",
  },
  {
    description: "See what was found, then choose what happens next.",
    icon: ChecksIcon,
    title: "Review and decide",
  },
] as const;

export function TourStep({
  onBack,
  onContinue,
}: {
  onBack: () => void;
  onContinue: () => void;
}) {
  return (
    <div className="flex flex-col gap-8">
      <StepHeader
        description="Three steps from problem to answer."
        title="Here’s how it works"
      />
      <div className="flex flex-col gap-3">
        {moments.map((moment, index) => (
          <StepItem delay={0.1 + index * 0.06} key={moment.title}>
            <div className="flex items-start gap-3 border border-border p-3.5">
              <div className="flex size-8 shrink-0 items-center justify-center bg-muted text-foreground">
                <moment.icon className="size-4" />
              </div>
              <div className="flex flex-col gap-0.5">
                <div className="font-medium text-sm">{moment.title}</div>
                <div className="text-muted-foreground text-sm">
                  {moment.description}
                </div>
              </div>
            </div>
          </StepItem>
        ))}
      </div>
      <StepFooter onBack={onBack} onContinue={onContinue} />
    </div>
  );
}
