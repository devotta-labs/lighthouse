"use client"

import { useState } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { useConvexMutation } from "@convex-dev/react-query"
import { useMutation } from "@tanstack/react-query"
import { api } from "@workspace/backend/convex/_generated/api"
import { AnimatePresence, motion } from "motion/react"

import { authClient } from "@/lib/auth-client"
import { FieldError } from "@workspace/ui/components/field"
import { cn } from "@workspace/ui/lib/utils"

import { AppearanceStep } from "./appearance-step"
import { FinishStep } from "./finish-step"
import { NameStep } from "./name-step"
import { TourStep } from "./tour-step"

const steps = ["name", "appearance", "tour", "finish"] as const
type Step = (typeof steps)[number]

const EASE = [0.22, 1, 0.36, 1] as const

const stepVariants = {
  initial: (direction: number) => ({
    opacity: 0,
    x: direction * 40,
    filter: "blur(4px)",
  }),
  animate: {
    opacity: 1,
    x: 0,
    filter: "blur(0px)",
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction * -40,
    filter: "blur(4px)",
  }),
}

export function OnboardingFlow() {
  const router = useRouter()
  const { data: session, isPending: sessionPending } = authClient.useSession()
  const [stepIndex, setStepIndex] = useState(0)
  const [direction, setDirection] = useState(1)
  const [name, setName] = useState<string>()
  const [savingName, setSavingName] = useState(false)
  const [error, setError] = useState<string>()

  const complete = useMutation({
    mutationFn: useConvexMutation(api.onboarding.complete),
  })

  if (sessionPending || !session) {
    return null
  }

  const step: Step = steps[stepIndex] ?? "name"
  const displayName = name ?? session.user.name ?? ""

  function goTo(nextIndex: number) {
    setError(undefined)
    setDirection(nextIndex > stepIndex ? 1 : -1)
    setStepIndex(Math.min(Math.max(nextIndex, 0), steps.length - 1))
  }

  async function handleNameContinue(value: string) {
    setName(value)
    if (value !== session?.user.name) {
      setSavingName(true)
      try {
        const result = await authClient.updateUser({ name: value })
        if (result.error) {
          setError("We couldn’t save your name. Please try again.")
          return
        }
      } catch {
        setError(
          "We couldn’t save your name. Check your connection and try again."
        )
        return
      } finally {
        setSavingName(false)
      }
    }
    goTo(stepIndex + 1)
  }

  async function handleFinish() {
    setError(undefined)
    try {
      await complete.mutateAsync({})
    } catch {
      setError("We couldn’t finish setting up your board. Please try again.")
      return
    }
    router.replace("/triage")
    router.refresh()
  }

  return (
    <main className="flex min-h-svh flex-col gap-4 p-6 md:p-10">
      <div className="flex justify-center md:justify-start">
        <div className="flex items-center gap-2.5 font-medium">
          <Image
            src="/dhis2-logo.svg"
            alt=""
            width={200}
            height={182}
            className="h-auto w-7"
            priority
          />
          Factory
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center py-10">
        <div className="w-full max-w-sm">
          <div className="mb-12 flex items-center justify-center gap-1.5">
            {steps.map((label, index) => (
              <motion.div
                key={label}
                className={cn(
                  "h-1.5 rounded-full",
                  index <= stepIndex ? "bg-foreground" : "bg-border"
                )}
                animate={{ width: index === stepIndex ? 20 : 6 }}
                transition={{ duration: 0.35, ease: EASE }}
              />
            ))}
          </div>
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={step}
              custom={direction}
              variants={stepVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.35, ease: EASE }}
            >
              {step === "name" && (
                <NameStep
                  initialName={displayName}
                  saving={savingName}
                  onContinue={handleNameContinue}
                />
              )}
              {step === "appearance" && (
                <AppearanceStep
                  onBack={() => goTo(stepIndex - 1)}
                  onContinue={() => goTo(stepIndex + 1)}
                />
              )}
              {step === "tour" && (
                <TourStep
                  onBack={() => goTo(stepIndex - 1)}
                  onContinue={() => goTo(stepIndex + 1)}
                />
              )}
              {step === "finish" && (
                <FinishStep
                  firstName={displayName.split(" ")[0]}
                  finishing={complete.isPending}
                  onFinish={handleFinish}
                />
              )}
            </motion.div>
          </AnimatePresence>
          {error && (
            <FieldError className="mt-6 justify-center text-center">
              {error}
            </FieldError>
          )}
        </div>
      </div>
    </main>
  )
}
