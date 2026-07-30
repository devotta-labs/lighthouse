"use client"

import { CheckIcon } from "@phosphor-icons/react"
import { motion } from "motion/react"

import { Button } from "@workspace/ui/components/button"

import { StepHeader, StepItem } from "./step-primitives"

export function FinishStep({
  firstName,
  finishing,
  onFinish,
}: {
  firstName?: string
  finishing: boolean
  onFinish: () => void
}) {
  return (
    <div className="flex flex-col items-center gap-8">
      <motion.div
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 18 }}
        className="flex size-12 items-center justify-center rounded-full bg-foreground text-background"
      >
        <CheckIcon weight="bold" className="size-5" />
      </motion.div>
      <StepHeader
        title={firstName ? `You’re all set, ${firstName}` : "You’re all set"}
        description="Your board is ready. Bring in your first issue whenever you like."
      />
      <StepItem delay={0.15} className="w-full">
        <Button
          type="button"
          size="lg"
          className="w-full"
          onClick={onFinish}
          disabled={finishing}
        >
          {finishing ? "Opening your board…" : "Open my board"}
        </Button>
      </StepItem>
    </div>
  )
}
