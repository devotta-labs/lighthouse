"use client";

import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { motion } from "motion/react";

const EASE = [0.22, 1, 0.36, 1] as const;

export function StepItem({
  delay = 0,
  className,
  children,
}: {
  delay?: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div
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
    </motion.div>
  );
}

export function StepHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <StepItem>
        <h1 className="text-balance font-semibold text-2xl tracking-tight">
          {title}
        </h1>
      </StepItem>
      <StepItem delay={0.05}>
        <p className="text-balance text-muted-foreground text-sm">
          {description}
        </p>
      </StepItem>
    </div>
  );
}

export function StepFooter({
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
}) {
  return (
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
}
