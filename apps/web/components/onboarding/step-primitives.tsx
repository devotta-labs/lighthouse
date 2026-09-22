"use client";

import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { m } from "motion/react";

const EASE = [0.22, 1, 0.36, 1] as const;

export const StepItem = ({
  delay = 0,
  className,
  children,
}: {
  delay?: number;
  className?: string;
  children: React.ReactNode;
}) => (
  <m.div
    className={className}
    variants={{
      animate: {
        opacity: 1,
        transition: { delay, duration: 0.4, ease: EASE },
        y: 0,
      },
      initial: { opacity: 0, y: 10 },
    }}
  >
    {children}
  </m.div>
);

export const StepHeader = ({
  title,
  description,
}: {
  title: string;
  description: string;
}) => (
  <div className="flex flex-col items-center gap-2 text-center">
    <StepItem>
      <h1 className="text-2xl font-semibold tracking-tight text-balance">
        {title}
      </h1>
    </StepItem>
    <StepItem delay={0.05}>
      <p className="text-muted-foreground text-sm text-balance">
        {description}
      </p>
    </StepItem>
  </div>
);

export const StepFooter = ({
  onBack,
  continueLabel = "Continue",
  continueDisabled,
  submits,
  onContinue,
  className,
}: {
  onBack?: () => void;
  continueLabel?: string;
  continueDisabled?: boolean;
  submits?: boolean;
  onContinue?: () => void;
  className?: string;
}) => (
  <StepItem
    className={cn("flex items-center justify-between gap-3", className)}
    delay={0.15}
  >
    {onBack ? (
      <Button onClick={onBack} type="button" variant="ghost">
        Back
      </Button>
    ) : (
      <span />
    )}
    <Button
      disabled={continueDisabled}
      onClick={onContinue}
      type={submits ? "submit" : "button"}
    >
      {continueLabel}
    </Button>
  </StepItem>
);
