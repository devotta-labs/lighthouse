"use client"

import { motion } from "motion/react"

import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"

const EASE = [0.22, 1, 0.36, 1] as const

export function StepItem({
  delay = 0,
  className,
  children,
}: {
  delay?: number
  className?: string
  children: React.ReactNode
}) {
  return (
    <motion.div
      className={className}
      variants={{
        initial: { opacity: 0, y: 10 },
        animate: {
          opacity: 1,
          y: 0,
          transition: { delay, duration: 0.4, ease: EASE },
        },
      }}
    >
      {children}
    </motion.div>
  )
}

export function StepHeader({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <StepItem>
        <h1 className="text-2xl font-semibold tracking-tight text-balance">
          {title}
        </h1>
      </StepItem>
      <StepItem delay={0.05}>
        <p className="text-sm text-balance text-muted-foreground">
          {description}
        </p>
      </StepItem>
    </div>
  )
}

export function StepFooter({
  onBack,
  continueLabel = "Continue",
  continueDisabled,
  submits,
  onContinue,
  className,
}: {
  onBack?: () => void
  continueLabel?: string
  continueDisabled?: boolean
  submits?: boolean
  onContinue?: () => void
  className?: string
}) {
  return (
    <StepItem
      delay={0.15}
      className={cn("flex items-center justify-between gap-3", className)}
    >
      {onBack ? (
        <Button type="button" variant="ghost" onClick={onBack}>
          Back
        </Button>
      ) : (
        <span />
      )}
      <Button
        type={submits ? "submit" : "button"}
        onClick={onContinue}
        disabled={continueDisabled}
      >
        {continueLabel}
      </Button>
    </StepItem>
  )
}
