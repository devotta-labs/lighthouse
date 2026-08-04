"use client";

import { CheckCircleIcon, CircleNotchIcon } from "@phosphor-icons/react";
import { useForm } from "@tanstack/react-form";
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
import { useState } from "react";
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
type SubmissionState =
  | "completed"
  | "creating"
  | "failed"
  | "idle"
  | "sign-in-required";
interface ValidInvite {
  email: string;
  expiresAt: number;
  state: "valid";
}

function validationMessage(error: unknown): string {
  if (typeof error === "string") {
    return error;
  }
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }
  return "Check this field and try again.";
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
  const [submissionState, setSubmissionState] =
    useState<SubmissionState>("idle");
  const [submittedInvite, setSubmittedInvite] = useState<ValidInvite>();
  const [error, setError] = useState<string>();
  const form = useForm({
    defaultValues: defaultRedemptionValues,
    onSubmit: async ({ value }) => {
      setError(undefined);
      if (inviteStatus?.state !== "valid") {
        if (inviteStatus?.state === "consumed") {
          setOverrideState("consumed");
        } else {
          setError(
            "This invite is no longer available. Refresh and try again."
          );
        }
        return;
      }

      setSubmittedInvite(inviteStatus);
      setSubmissionState("creating");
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
          setSubmissionState("sign-in-required");
          return;
        }
        setSubmissionState("completed");
      } catch (caughtError) {
        const message = caughtError instanceof Error ? caughtError.message : "";
        if (message.toLowerCase().includes("already used")) {
          setSubmittedInvite(undefined);
          setSubmissionState("idle");
          setOverrideState("consumed");
        } else {
          setSubmissionState("failed");
          setError("We couldn’t create your account. Please try again.");
        }
      }
    },
    validators: {
      onChange: redemptionSchema,
      onMount: redemptionSchema,
      onSubmit: redemptionSchema,
    },
  });

  if (
    submissionState === "completed" ||
    submissionState === "sign-in-required"
  ) {
    return (
      <AccountCreated requiresSignIn={submissionState === "sign-in-required"} />
    );
  }
  if (submissionState === "creating") {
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
    submissionState === "failed" && inviteStatus.state === "consumed";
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
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void form.handleSubmit();
      }}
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
                  <FieldError id={errorId}>
                    {field.state.meta.errors.map(validationMessage).join(", ")}
                  </FieldError>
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
                  <FieldError id={errorId}>
                    {field.state.meta.errors.map(validationMessage).join(", ")}
                  </FieldError>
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
                  <FieldError id={errorId}>
                    {field.state.meta.errors.map(validationMessage).join(", ")}
                  </FieldError>
                )}
                <FieldDescription id={passwordDescriptionId}>
                  At least 8 characters.
                </FieldDescription>
              </Field>
            );
          }}
        </form.Field>
      </div>
      {error && <FieldError>{error}</FieldError>}
      <form.Subscribe
        selector={(state) => [state.canSubmit, state.isSubmitting]}
      >
        {([canSubmit, isSubmitting]) => (
          <Button
            disabled={
              !canSubmit ||
              isSubmitting ||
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
