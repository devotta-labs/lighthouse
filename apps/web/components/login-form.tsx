"use client";

import { revalidateLogic } from "@tanstack/react-form";
import { Field, FieldGroup } from "@workspace/ui/components/field";
import { cn } from "@workspace/ui/lib/utils";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { z } from "zod";

import { useAppForm } from "@/components/app-form";
import { authClient } from "@/lib/auth-client";

const loginSchema = z.object({
  email: z.email("Check the email address and try again."),
  password: z.string().min(1, "Enter your password to continue."),
});

const defaultLoginValues: z.input<typeof loginSchema> = {
  email: "",
  password: "",
};

export const LoginForm = ({
  className,
  ...props
}: React.ComponentProps<"form">) => {
  const router = useRouter();

  const form = useAppForm({
    defaultValues: defaultLoginValues,
    onSubmit: async ({ formApi, value }) => {
      let result: Awaited<ReturnType<typeof authClient.signIn.email>>;

      try {
        result = await authClient.signIn.email({
          email: value.email,
          password: value.password,
          rememberMe: true,
        });
      } catch (caughtError) {
        const message =
          "We couldn’t sign you in. Check your connection and try again.";

        formApi.setErrorMap({
          onSubmit: { fields: {}, form: message },
        });
        throw new Error(message, { cause: caughtError });
      }

      if (result.error) {
        const message = (() => {
          if (result.error.status === 401) {
            return "That email or password doesn’t look right." as const;
          }

          if (result.error.status === 429) {
            return "Too many attempts. Wait a moment and try again." as const;
          }

          return "We couldn’t sign you in. Please try again." as const;
        })();

        formApi.setErrorMap({
          onSubmit: { fields: {}, form: message },
        });
        throw new Error(message);
      }

      router.replace("/triage");
      router.refresh();
    },
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: loginSchema,
    },
  });

  const handleLoginSubmit = async (
    event: FormEvent<HTMLFormElement>
  ): Promise<void> => {
    event.preventDefault();
    event.stopPropagation();

    try {
      await form.handleSubmit();
    } catch {
      // The submit handler has already stored the failure in the form error map.
    }
  };

  return (
    <form
      {...props}
      className={cn("flex flex-col gap-6", className)}
      noValidate
      onSubmit={handleLoginSubmit}
    >
      <form.AppForm>
        <FieldGroup>
          <div className="flex flex-col items-center gap-1 text-center">
            <h1 className="text-2xl font-bold">Welcome back</h1>
            <p className="text-muted-foreground text-sm text-balance">
              Sign in to start triaging DHIS2 issues.
            </p>
          </div>
          <form.AppField name="email">
            {(field) => (
              <field.TextField
                autoComplete="email"
                label="Email address"
                placeholder="name@dhis2.org"
                type="email"
              />
            )}
          </form.AppField>
          <form.AppField name="password">
            {(field) => (
              <field.TextField
                autoComplete="current-password"
                label="Password"
                type="password"
              />
            )}
          </form.AppField>
          <form.SubmitError />
          <Field>
            <form.SubmitButton label="Continue" submittingLabel="Signing in…" />
          </Field>
          <p className="text-muted-foreground text-center text-sm">
            New here?{" "}
            <Link
              className="text-foreground font-medium underline-offset-4 hover:underline"
              href="/register"
            >
              Create an account
            </Link>
          </p>
        </FieldGroup>
      </form.AppForm>
    </form>
  );
};
