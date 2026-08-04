"use client";

import { Input } from "@workspace/ui/components/input";
import { useState } from "react";

import { StepFooter, StepHeader, StepItem } from "./step-primitives";

export function NameStep({
  initialName,
  saving,
  onContinue,
}: {
  initialName: string;
  saving: boolean;
  onContinue: (name: string) => void;
}) {
  const [name, setName] = useState(initialName);
  const trimmed = name.trim();

  return (
    <form
      className="flex flex-col gap-8"
      onSubmit={(event) => {
        event.preventDefault();
        if (trimmed) {
          onContinue(trimmed);
        }
      }}
    >
      <StepHeader
        description="Your name shows up next to everything you do here."
        title="What should we call you?"
      />
      <StepItem delay={0.1}>
        <Input
          autoComplete="name"
          autoFocus
          className="h-10 text-center text-sm md:text-sm"
          onChange={(event) => setName(event.target.value)}
          placeholder="Your name"
          value={name}
        />
      </StepItem>
      <StepFooter
        continueDisabled={!trimmed || saving}
        continueLabel={saving ? "Saving…" : "Continue"}
        submits
      />
    </form>
  );
}
