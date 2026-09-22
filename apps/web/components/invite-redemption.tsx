"use client";

import { CheckCircleIcon, CircleNotchIcon } from "@phosphor-icons/react";
import { revalidateLogic, useStore } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import Link from "next/link";
import type { FormEvent } from "react";
import { useState } from "react";
import { z } from "zod";

import { useAppForm } from "@/components/app-form";
import { useTicker } from "@/components/dashboard-atoms";
import { authClient } from "@/lib/auth-client";
import { useTRPC } from "@/lib/trpc/client";

const dayMs = 24 * 60 * 60 * 1000;

const redemptionSchema = z
  .object({
    confirmPassword: z.string(),
    name: z.string().trim().min(1, "Enter your name."),
    password: z
      .string()
      .min(8, "Choose a password with at least 8 characters."),
  })
  .refine(({ confirmPassword, password }) => confirmPassword === password, {
    message: "Passwords must match.",
    path: ["confirmPassword"],
  });

const defaultRedemptionValues: z.input<typeof redemptionSchema> = {
  confirmPassword: "",
  name: "",
  password: "",
};

interface ValidInvite {
  email: string;
  expiresAt: number;
  state: "valid";
}

const formSubmissionErrorSchema = z.string();

const formErrorMessage = (cause: unknown): string | undefined => {
  const parsed = formSubmissionErrorSchema.safeParse(cause);

  return parsed.success ? parsed.data : undefined;
};

const InvalidInvite = ({ state }: { state: "consumed" | "expired" }) => (
  <div className="flex flex-col gap-2 text-center">
    <h1 className="text-2xl font-bold">
      {state === "expired" ? "Link expired" : "Link already used"}
    </h1>
    <p className="text-muted-foreground text-sm text-balance">
      {state === "expired"
        ? "Invite links are valid for 7 days. Ask an admin to send you a new one."
        : "Invite links only work once. If this wasn’t you, ask an admin to send a new one."}
    </p>
  </div>
);

const AccountCreationPending = () => (
  <output
    aria-live="polite"
    className="flex flex-col items-center gap-4 text-center"
  >
    <CircleNotchIcon aria-hidden className="size-9 motion-safe:animate-spin" />
    <div>
      <h1 className="text-2xl font-bold">Creating your account</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        This may take a moment.
      </p>
    </div>
  </output>
);

const AccountCreated = ({ requiresSignIn }: { requiresSignIn: boolean }) => (
  <div className="flex flex-col items-center gap-4 text-center">
    <CheckCircleIcon className="text-primary size-10" weight="fill" />
    <div>
      <h1 className="text-2xl font-bold">Account created</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        {requiresSignIn
          ? "We couldn’t sign you in automatically. Sign in to continue."
          : "You’re all set."}
      </p>
    </div>
    <Button
      className="w-full"
      nativeButton={false}
      render={<Link href={requiresSignIn ? "/login" : "/"} />}
    >
      {requiresSignIn ? "Sign in" : "Continue"}
    </Button>
  </div>
);

export const InviteRedemption = ({ token }: { token: string }) => {
  const now = useTicker(true);
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const { data: inviteStatus } = useQuery(
    trpc.invites.status.queryOptions({ token })
  );

  const redeem = useMutation(trpc.invites.redeem.mutationOptions());
  const [overrideState, setOverrideState] = useState<"consumed">();
  const [requiresSignIn, setRequiresSignIn] = useState(false);
  const [submittedInvite, setSubmittedInvite] = useState<ValidInvite>();

  const form = useAppForm({
    defaultValues: defaultRedemptionValues,
    onSubmit: async ({ formApi, value }) => {
      setRequiresSignIn(false);

      if (inviteStatus?.state !== "valid") {
        if (inviteStatus?.state === "consumed") {
          setOverrideState("consumed");
          throw new Error("Invite already used");
        }

        const message =
          "This invite is no longer available. Refresh and try again.";

        formApi.setErrorMap({
          onSubmit: { fields: {}, form: message },
        });
        throw new Error(message);
      }

      setSubmittedInvite(inviteStatus);

      try {
        const result = await redeem.mutateAsync({
          name: value.name.trim(),
          password: value.password,
          token,
        });

        const signInResult = await authClient.signIn.email({
          email: result.email,
          password: value.password,
          rememberMe: true,
        });

        await queryClient.invalidateQueries();

        if (signInResult.error) {
          setRequiresSignIn(true);
        }
      } catch (caughtError) {
        const submissionError =
          caughtError instanceof Error
            ? caughtError
            : new Error("Couldn’t create your account.");

        if (submissionError.message.toLowerCase().includes("already used")) {
          setSubmittedInvite(undefined);
          setOverrideState("consumed");
          throw submissionError;
        }

        formApi.setErrorMap({
          onSubmit: {
            fields: {},
            form: "We couldn’t create your account. Please try again.",
          },
        });
        throw submissionError;
      }
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: redemptionSchema },
  });

  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

  const isSubmitSuccessful = useStore(
    form.store,
    (state) => state.isSubmitSuccessful
  );

  const submitError = useStore(form.store, (state) =>
    formErrorMessage(state.errorMap.onSubmit)
  );

  const handleRedemptionSubmit = async (
    event: FormEvent<HTMLFormElement>
  ): Promise<void> => {
    event.preventDefault();
    event.stopPropagation();

    try {
      await form.handleSubmit();
    } catch {
      // The submit handler has already stored or rendered the failure state.
    }
  };

  if (isSubmitSuccessful) {
    return <AccountCreated requiresSignIn={requiresSignIn} />;
  }

  if (isSubmitting) {
    return <AccountCreationPending />;
  }

  if (inviteStatus === undefined) {
    return (
      <p className="text-muted-foreground text-center text-sm">
        Checking invite…
      </p>
    );
  }

  if (overrideState === "consumed") {
    return <InvalidInvite state="consumed" />;
  }

  if (inviteStatus.state === "expired") {
    return <InvalidInvite state={inviteStatus.state} />;
  }

  const isRestoringInvite =
    submitError !== undefined && inviteStatus.state === "consumed";

  if (inviteStatus.state === "consumed" && !isRestoringInvite) {
    return <InvalidInvite state={inviteStatus.state} />;
  }

  const activeInvite: ValidInvite | undefined =
    inviteStatus.state === "valid" ? inviteStatus : submittedInvite;

  if (!activeInvite) {
    return <InvalidInvite state="consumed" />;
  }

  const expiresInDays = Math.max(
    1,
    Math.ceil((activeInvite.expiresAt - now) / dayMs)
  );

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={handleRedemptionSubmit}
    >
      <form.AppForm>
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-2xl font-bold">Create your account</h1>
          <p className="text-muted-foreground text-sm text-balance">
            You’ve been invited as <strong>{activeInvite.email}</strong>.
          </p>
        </div>
        <div className="flex flex-col gap-4">
          <form.AppField name="name">
            {(field) => (
              <field.TextField
                autoComplete="name"
                autoFocus
                label="Name"
                required
                type="text"
              />
            )}
          </form.AppField>
          <form.AppField name="password">
            {(field) => (
              <field.TextField
                autoComplete="new-password"
                description="At least 8 characters."
                label="Password"
                required
                spellCheck={false}
                type="password"
              />
            )}
          </form.AppField>
          <form.AppField name="confirmPassword">
            {(field) => (
              <field.TextField
                autoComplete="new-password"
                label="Confirm password"
                required
                spellCheck={false}
                type="password"
              />
            )}
          </form.AppField>
        </div>
        <form.SubmitError />
        <form.SubmitButton
          disabled={isRestoringInvite || inviteStatus.state !== "valid"}
          label={isRestoringInvite ? "Preparing retry…" : "Create account"}
          submittingLabel="Creating account…"
        />
        <p className="text-muted-foreground text-center text-xs">
          Expires in {expiresInDays} {expiresInDays === 1 ? "day" : "days"}
        </p>
      </form.AppForm>
    </form>
  );
};
