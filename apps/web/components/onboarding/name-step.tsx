"use client"

import { useState } from "react"

import { Input } from "@workspace/ui/components/input"

import { StepFooter, StepHeader, StepItem } from "./step-primitives"

export function NameStep({
  initialName,
  saving,
  onContinue,
}: {
  initialName: string
  saving: boolean
  onContinue: (name: string) => void
}) {
  const [name, setName] = useState(initialName)
  const trimmed = name.trim()

  return (
    <form
      className="flex flex-col gap-8"
      onSubmit={(event) => {
        event.preventDefault()
        if (trimmed) onContinue(trimmed)
      }}
    >
      <StepHeader
        title="What should we call you?"
        description="Your name shows up next to everything you do here."
      />
      <StepItem delay={0.1}>
        <Input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Your name"
          autoComplete="name"
          className="h-10 text-center text-sm md:text-sm"
        />
      </StepItem>
      <StepFooter
        submits
        continueDisabled={!trimmed || saving}
        continueLabel={saving ? "Saving…" : "Continue"}
      />
    </form>
  )
}
