"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FieldError } from "@workspace/ui/components/field";
import { cn } from "@workspace/ui/lib/utils";
import { AnimatePresence, m } from "motion/react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";
import { useTRPC } from "@/lib/trpc/client";

import { AppearanceStep } from "./appearance-step";
import { FinishStep } from "./finish-step";
import { NameStep } from "./name-step";
import { TourStep } from "./tour-step";

const steps = ["name", "appearance", "tour", "finish"] as const;

type Step = (typeof steps)[number];

const EASE = [0.22, 1, 0.36, 1] as const;

const stepVariants = {
  animate: {
    filter: "blur(0px)",
    opacity: 1,
    x: 0,
  },
  exit: (direction: number) => ({
    filter: "blur(4px)",
    opacity: 0,
    x: direction * -40,
  }),
  initial: (direction: number) => ({
    filter: "blur(4px)",
    opacity: 0,
    x: direction * 40,
  }),
};

export const OnboardingFlow = () => {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [name, setName] = useState<string>();
  const [savingName, setSavingName] = useState(false);
  const [error, setError] = useState<string>();

  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const complete = useMutation(trpc.onboarding.complete.mutationOptions());

  if (sessionPending || !session) {
    return null;
  }

  const step: Step = steps[stepIndex] ?? "name";
  const displayName = name ?? "";

  const goTo = (nextIndex: number) => {
    setError(undefined);
    setDirection(nextIndex > stepIndex ? 1 : -1);
    setStepIndex(Math.min(Math.max(nextIndex, 0), steps.length - 1));
  };

  const handleNameContinue = async (value: string) => {
    setName(value);

    if (value !== session?.user.name) {
      setSavingName(true);

      try {
        const result = await authClient.updateUser({ name: value });

        if (result.error) {
          setError("We couldn’t save your name. Please try again.");

          return;
        }

        await queryClient.invalidateQueries();
      } catch {
        setError(
          "We couldn’t save your name. Check your connection and try again."
        );

        return;
      } finally {
        setSavingName(false);
      }
    }

    goTo(stepIndex + 1);
  };

  const handleFinish = async () => {
    setError(undefined);

    try {
      await complete.mutateAsync();
    } catch {
      setError("We couldn’t finish setting up your board. Please try again.");

      return;
    }

    router.replace("/triage");
    router.refresh();
  };

  return (
    <main className="flex min-h-svh flex-col gap-4 p-6 md:p-10">
      <div className="flex justify-center md:justify-start">
        <div className="flex items-center gap-2.5 font-medium">
          <Image
            alt=""
            className="h-auto w-7"
            height={182}
            priority
            src="/dhis2-logo.svg"
            width={200}
          />
          Lighthouse
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center py-10">
        <div className="w-full max-w-sm">
          <div className="mb-12 flex items-center justify-center gap-1.5">
            {steps.map((label, index) => (
              <m.div
                layout
                className={cn(
                  "h-1.5 rounded-full",
                  index === stepIndex ? "w-5" : "w-1.5",
                  index <= stepIndex ? "bg-foreground" : "bg-border"
                )}
                key={label}
                transition={{ duration: 0.35, ease: EASE }}
              />
            ))}
          </div>
          <AnimatePresence custom={direction} mode="wait">
            <m.div
              animate="animate"
              custom={direction}
              exit="exit"
              initial="initial"
              key={step}
              transition={{ duration: 0.35, ease: EASE }}
              variants={stepVariants}
            >
              {step === "name" && (
                <NameStep
                  initialName={session.user.name ?? ""}
                  onContinue={handleNameContinue}
                  saving={savingName}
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
                  finishing={complete.isPending}
                  firstName={displayName.split(" ")[0]}
                  onFinish={handleFinish}
                />
              )}
            </m.div>
          </AnimatePresence>
          {error && (
            <FieldError className="mt-6 justify-center text-center">
              {error}
            </FieldError>
          )}
        </div>
      </div>
    </main>
  );
};
