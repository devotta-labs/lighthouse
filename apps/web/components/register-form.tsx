"use client";

import { useForm } from "@tanstack/react-form";
import { Button } from "@workspace/ui/components/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import { cn } from "@workspace/ui/lib/utils";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { authClient } from "@/lib/auth-client";

const registerSchema = z.object({
  email: z.email("Check the email address and try again."),
  password: z.string().min(8, "Choose a password with at least 8 characters."),
});
const defaultRegisterValues: z.input<typeof registerSchema> = {
  email: "",
  password: "",
};

function validationMessage(error: unknown) {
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

export function RegisterForm({
  className,
  ...props
}: React.ComponentProps<"form">) {
  const router = useRouter();
  const [authError, setAuthError] = useState<string>();
  const form = useForm({
    defaultValues: defaultRegisterValues,
    onSubmit: async ({ value }) => {
      setAuthError(undefined);

      try {
        const signUpResult = await authClient.signUp.email({
          email: value.email,
          // Better Auth requires a name; onboarding collects the real value.
          name: "",
          password: value.password,
        });

        if (signUpResult.error) {
          setAuthError(
            signUpResult.error.status === 422
              ? "Looks like you already have an account. Sign in instead."
              : signUpResult.error.status === 429
                ? "Too many attempts. Wait a moment and try again."
                : "We couldn’t create your account. Please try again."
          );
          return;
        }

        const signInResult = await authClient.signIn.email({
          email: value.email,
          password: value.password,
          rememberMe: true,
        });

        if (signInResult.error) {
          router.replace("/login");
          return;
        }

        router.replace("/onboarding");
        router.refresh();
      } catch {
        setAuthError(
          "We couldn’t create your account. Check your connection and try again."
        );
      }
    },
    validators: {
      onSubmit: registerSchema,
    },
  });

  return (
    <form
      {...props}
      className={cn("flex flex-col gap-6", className)}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="font-bold text-2xl">Create your account</h1>
          <p className="text-balance text-muted-foreground text-sm">
            A couple of details and you’re in.
          </p>
        </div>
        <form.Field name="email">
          {(field) => {
            const isInvalid = !field.state.meta.isValid;
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>Email address</FieldLabel>
                <Input
                  aria-invalid={isInvalid}
                  autoComplete="email"
                  id={field.name}
                  name={field.name}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="name@dhis2.org"
                  type="email"
                  value={field.state.value}
                />
                {isInvalid && (
                  <FieldError>
                    {field.state.meta.errors.map(validationMessage).join(", ")}
                  </FieldError>
                )}
              </Field>
            );
          }}
        </form.Field>
        <form.Field name="password">
          {(field) => {
            const isInvalid = !field.state.meta.isValid;
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>Password</FieldLabel>
                <Input
                  aria-invalid={isInvalid}
                  autoComplete="new-password"
                  id={field.name}
                  name={field.name}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  type="password"
                  value={field.state.value}
                />
                {isInvalid ? (
                  <FieldError>
                    {field.state.meta.errors.map(validationMessage).join(", ")}
                  </FieldError>
                ) : (
                  <FieldDescription>At least 8 characters.</FieldDescription>
                )}
              </Field>
            );
          }}
        </form.Field>
        {authError && <FieldError>{authError}</FieldError>}
        <Field>
          <form.Subscribe
            selector={(state) => [state.canSubmit, state.isSubmitting]}
          >
            {([canSubmit, isSubmitting]) => (
              <Button disabled={!canSubmit || isSubmitting} type="submit">
                {isSubmitting ? "Setting things up…" : "Create account"}
              </Button>
            )}
          </form.Subscribe>
        </Field>
        <p className="text-center text-muted-foreground text-sm">
          Already have an account?{" "}
          <Link
            className="font-medium text-foreground underline-offset-4 hover:underline"
            href="/login"
          >
            Sign in
          </Link>
        </p>
      </FieldGroup>
    </form>
  );
}
