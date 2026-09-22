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

const registerSchema = z.object({
  email: z.email("Check the email address and try again."),
  password: z.string().min(8, "Choose a password with at least 8 characters."),
});

const defaultRegisterValues: z.input<typeof registerSchema> = {
  email: "",
  password: "",
};

export const RegisterForm = ({
  className,
  ...props
}: React.ComponentProps<"form">) => {
  const router = useRouter();

  const form = useAppForm({
    defaultValues: defaultRegisterValues,
    onSubmit: async ({ formApi, value }) => {
      let signUpResult: Awaited<ReturnType<typeof authClient.signUp.email>>;

      try {
        signUpResult = await authClient.signUp.email({
          email: value.email,
          // Better Auth requires a name; onboarding collects the real value.
          name: "",
          password: value.password,
        });
      } catch (caughtError) {
        const message =
          "We couldn’t create your account. Check your connection and try again.";

        formApi.setErrorMap({
          onSubmit: { fields: {}, form: message },
        });
        throw new Error(message, { cause: caughtError });
      }

      if (signUpResult.error) {
        const message = (() => {
          if (signUpResult.error.status === 422) {
            return "Looks like you already have an account. Sign in instead." as const;
          }

          if (signUpResult.error.status === 429) {
            return "Too many attempts. Wait a moment and try again." as const;
          }

          return "We couldn’t create your account. Please try again." as const;
        })();

        formApi.setErrorMap({
          onSubmit: { fields: {}, form: message },
        });
        throw new Error(message);
      }

      try {
        const signInResult = await authClient.signIn.email({
          email: value.email,
          password: value.password,
          rememberMe: true,
        });

        if (signInResult.error) {
          router.replace("/login");

          return;
        }
      } catch {
        router.replace("/login");

        return;
      }

      router.replace("/onboarding");
      router.refresh();
    },
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: registerSchema,
    },
  });

  const handleRegisterSubmit = async (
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
      onSubmit={handleRegisterSubmit}
    >
      <form.AppForm>
        <FieldGroup>
          <div className="flex flex-col items-center gap-1 text-center">
            <h1 className="text-2xl font-bold">Create your account</h1>
            <p className="text-muted-foreground text-sm text-balance">
              A couple of details and you’re in.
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
                autoComplete="new-password"
                description="At least 8 characters."
                label="Password"
                type="password"
              />
            )}
          </form.AppField>
          <form.SubmitError />
          <Field>
            <form.SubmitButton
              label="Create account"
              submittingLabel="Setting things up…"
            />
          </Field>
          <p className="text-muted-foreground text-center text-sm">
            Already have an account?{" "}
            <Link
              className="text-foreground font-medium underline-offset-4 hover:underline"
              href="/login"
            >
              Sign in
            </Link>
          </p>
        </FieldGroup>
      </form.AppForm>
    </form>
  );
};
