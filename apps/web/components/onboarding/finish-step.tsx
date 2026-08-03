"use client";

import { CheckIcon } from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import { motion } from "motion/react";

import { StepHeader, StepItem } from "./step-primitives";

export function FinishStep({
  firstName,
  finishing,
  onFinish,
}: {
  firstName?: string;
  finishing: boolean;
  onFinish: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-8">
      <motion.div
        animate={{ opacity: 1, scale: 1 }}
        className="flex size-12 items-center justify-center rounded-full bg-foreground text-background"
        initial={{ opacity: 0, scale: 0.5 }}
        transition={{ damping: 18, stiffness: 260, type: "spring" }}
      >
        <CheckIcon className="size-5" weight="bold" />
      </motion.div>
      <StepHeader
        description="Your board is ready. Bring in your first issue whenever you like."
        title={firstName ? `You’re all set, ${firstName}` : "You’re all set"}
      />
      <StepItem className="w-full" delay={0.15}>
        <Button
          className="w-full"
          disabled={finishing}
          onClick={onFinish}
          size="lg"
          type="button"
        >
          {finishing ? "Opening your board…" : "Open my board"}
        </Button>
      </StepItem>
    </div>
  );
}
