"use client";

import { CheckCircleIcon, CircleNotchIcon } from "@phosphor-icons/react";
import { useForm, useStore } from "@tanstack/react-form";
import { api } from "@workspace/backend/convex/_generated/api";
import { Button } from "@workspace/ui/components/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import { useAction, useQuery } from "convex/react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { z } from "zod";

import { authClient } from "@/lib/auth-client";

const dayMs = 24 * 60 * 60 * 1000;
const passwordDescriptionId = "password-description";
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

function formErrorMessage(error: unknown): string | undefined {
  if (typeof error === "string") {
    return error;
  }
}

function InvalidInvite({ state }: { state: "consumed" | "expired" }) {
  return (
    <div className="flex flex-col gap-2 text-center">
      <h1 className="font-bold text-2xl">
        {state === "expired" ? "Link expired" : "Link already used"}
      </h1>
      <p className="text-balance text-muted-foreground text-sm">
        {state === "expired"
          ? "Invite links are valid for 7 days. Ask an admin to send you a new one."
          : "Invite links only work once. If this wasn’t you, ask an admin to send a new one."}
      </p>
    </div>
  );
}

function AccountCreationPending() {
  return (
    <div
      aria-live="polite"
      className="flex flex-col items-center gap-4 text-center"
      role="status"
    >
      <CircleNotchIcon
        aria-hidden
        className="size-9 motion-safe:animate-spin"
      />
      <div>
        <h1 className="font-bold text-2xl">Creating your account</h1>
        <p className="mt-1 text-muted-foreground text-sm">
          This may take a moment.
        </p>
      </div>
    </div>
  );
}

function AccountCreated({ requiresSignIn }: { requiresSignIn: boolean }) {
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <CheckCircleIcon className="size-10 text-primary" weight="fill" />
      <div>
        <h1 className="font-bold text-2xl">Account created</h1>
        <p className="mt-1 text-muted-foreground text-sm">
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
}

export function InviteRedemption({ token }: { token: string }) {
  const inviteStatus = useQuery(api.invites.status, { token });
  const redeem = useAction(api.invites.redeem);
  const [overrideState, setOverrideState] = useState<"consumed">();
  const [requiresSignIn, setRequiresSignIn] = useState(false);
  const [submittedInvite, setSubmittedInvite] = useState<ValidInvite>();
  const form = useForm({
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
        const result = await redeem({
          name: value.name.trim(),
          password: value.password,
          token,
        });
        const signInResult = await authClient.signIn.email({
          email: result.email,
          password: value.password,
          rememberMe: true,
        });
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
    validators: {
      onChange: redemptionSchema,
      onMount: redemptionSchema,
      onSubmit: redemptionSchema,
    },
  });
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
  const isSubmitSuccessful = useStore(
    form.store,
    (state) => state.isSubmitSuccessful
  );
  const submitError = useStore(form.store, (state) =>
    formErrorMessage(state.errorMap.onSubmit)
  );

  async function handleRedemptionSubmit(
    event: FormEvent<HTMLFormElement>
  ): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    try {
      await form.handleSubmit();
    } catch {
      // The submit handler has already stored or rendered the failure state.
    }
  }

  if (isSubmitSuccessful) {
    return <AccountCreated requiresSignIn={requiresSignIn} />;
  }
  if (isSubmitting) {
    return <AccountCreationPending />;
  }
  if (inviteStatus === undefined) {
    return (
      <p className="text-center text-muted-foreground text-sm">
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

  const activeInvite =
    inviteStatus.state === "valid" ? inviteStatus : submittedInvite;
  if (!activeInvite) {
    return <InvalidInvite state="consumed" />;
  }

  const expiresInDays = Math.max(
    1,
    Math.ceil((activeInvite.expiresAt - Date.now()) / dayMs)
  );
  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={handleRedemptionSubmit}
    >
      <div className="flex flex-col items-center gap-1 text-center">
        <h1 className="font-bold text-2xl">Create your account</h1>
        <p className="text-balance text-muted-foreground text-sm">
          You’ve been invited as <strong>{activeInvite.email}</strong>.
        </p>
      </div>
      <div className="flex flex-col gap-4">
        <form.Field name="name">
          {(field) => {
            const isInvalid =
              field.state.meta.isTouched && !field.state.meta.isValid;
            const errorId = `${field.name}-error`;
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>Name</FieldLabel>
                <Input
                  aria-describedby={isInvalid ? errorId : undefined}
                  aria-invalid={isInvalid}
                  autoComplete="name"
                  autoFocus
                  id={field.name}
                  name={field.name}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  required
                  type="text"
                  value={field.state.value}
                />
                {isInvalid && (
                  <FieldError errors={field.state.meta.errors} id={errorId} />
                )}
              </Field>
            );
          }}
        </form.Field>
        <form.Field name="password">
          {(field) => {
            const isInvalid =
              field.state.meta.isTouched && !field.state.meta.isValid;
            const errorId = `${field.name}-error`;
            const describedBy = isInvalid
              ? `${passwordDescriptionId} ${errorId}`
              : passwordDescriptionId;
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>Password</FieldLabel>
                <Input
                  aria-describedby={describedBy}
                  aria-invalid={isInvalid}
                  autoComplete="new-password"
                  id={field.name}
                  name={field.name}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  required
                  spellCheck={false}
                  type="password"
                  value={field.state.value}
                />
                {isInvalid && (
                  <FieldError errors={field.state.meta.errors} id={errorId} />
                )}
              </Field>
            );
          }}
        </form.Field>
        <form.Field name="confirmPassword">
          {(field) => {
            const isInvalid =
              field.state.meta.isTouched && !field.state.meta.isValid;
            const errorId = `${field.name}-error`;
            const describedBy = isInvalid
              ? `${passwordDescriptionId} ${errorId}`
              : passwordDescriptionId;
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>Confirm password</FieldLabel>
                <Input
                  aria-describedby={describedBy}
                  aria-invalid={isInvalid}
                  autoComplete="new-password"
                  id={field.name}
                  name={field.name}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  required
                  spellCheck={false}
                  type="password"
                  value={field.state.value}
                />
                {isInvalid && (
                  <FieldError errors={field.state.meta.errors} id={errorId} />
                )}
                <FieldDescription id={passwordDescriptionId}>
                  At least 8 characters.
                </FieldDescription>
              </Field>
            );
          }}
        </form.Field>
      </div>
      {submitError && <FieldError>{submitError}</FieldError>}
      <form.Subscribe
        selector={(state) => [state.isFieldsValid, state.isSubmitting]}
      >
        {([isFieldsValid, isFormSubmitting]) => (
          <Button
            disabled={
              !isFieldsValid ||
              isFormSubmitting ||
              isRestoringInvite ||
              inviteStatus.state !== "valid"
            }
            type="submit"
          >
            {isRestoringInvite ? "Preparing retry…" : "Create account"}
          </Button>
        )}
      </form.Subscribe>
      <p className="text-center text-muted-foreground text-xs">
        Expires in {expiresInDays} {expiresInDays === 1 ? "day" : "days"}
      </p>
    </form>
  );
}
