"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useForm } from "@tanstack/react-form"
import { z } from "zod"

import { authClient } from "@/lib/auth-client"
import { Button } from "@workspace/ui/components/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { cn } from "@workspace/ui/lib/utils"

const registerSchema = z.object({
  email: z.email("Check the email address and try again."),
  password: z.string().min(8, "Choose a password with at least 8 characters."),
})
const defaultRegisterValues: z.input<typeof registerSchema> = {
  email: "",
  password: "",
}

function validationMessage(error: unknown) {
  if (typeof error === "string") return error
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message
  }
  return "Check this field and try again."
}

function nameFromEmail(email: string) {
  const localPart = email.split("@")[0] ?? ""
  const cleaned = localPart.replace(/[._-]+/g, " ").trim()
  if (!cleaned) return email
  return cleaned
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}

export function RegisterForm({
  className,
  ...props
}: React.ComponentProps<"form">) {
  const router = useRouter()
  const [authError, setAuthError] = useState<string>()
  const form = useForm({
    defaultValues: defaultRegisterValues,
    validators: {
      onSubmit: registerSchema,
    },
    onSubmit: async ({ value }) => {
      setAuthError(undefined)

      try {
        const signUpResult = await authClient.signUp.email({
          email: value.email,
          password: value.password,
          name: nameFromEmail(value.email),
        })

        if (signUpResult.error) {
          setAuthError(
            signUpResult.error.status === 422
              ? "Looks like you already have an account. Sign in instead."
              : signUpResult.error.status === 429
                ? "Too many attempts. Wait a moment and try again."
                : "We couldn’t create your account. Please try again."
          )
          return
        }

        const signInResult = await authClient.signIn.email({
          email: value.email,
          password: value.password,
          rememberMe: true,
        })

        if (signInResult.error) {
          router.replace("/login")
          return
        }

        router.replace("/onboarding")
        router.refresh()
      } catch {
        setAuthError(
          "We couldn’t create your account. Check your connection and try again."
        )
      }
    },
  })

  return (
    <form
      {...props}
      className={cn("flex flex-col gap-6", className)}
      onSubmit={(event) => {
        event.preventDefault()
        event.stopPropagation()
        void form.handleSubmit()
      }}
      noValidate
    >
      <FieldGroup>
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-2xl font-bold">Create your account</h1>
          <p className="text-sm text-balance text-muted-foreground">
            A couple of details and you’re in.
          </p>
        </div>
        <form.Field name="email">
          {(field) => {
            const isInvalid = !field.state.meta.isValid
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>Email address</FieldLabel>
                <Input
                  id={field.name}
                  name={field.name}
                  type="email"
                  autoComplete="email"
                  placeholder="name@dhis2.org"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  aria-invalid={isInvalid}
                />
                {isInvalid && (
                  <FieldError>
                    {field.state.meta.errors.map(validationMessage).join(", ")}
                  </FieldError>
                )}
              </Field>
            )
          }}
        </form.Field>
        <form.Field name="password">
          {(field) => {
            const isInvalid = !field.state.meta.isValid
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>Password</FieldLabel>
                <Input
                  id={field.name}
                  name={field.name}
                  type="password"
                  autoComplete="new-password"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  aria-invalid={isInvalid}
                />
                {isInvalid ? (
                  <FieldError>
                    {field.state.meta.errors.map(validationMessage).join(", ")}
                  </FieldError>
                ) : (
                  <FieldDescription>At least 8 characters.</FieldDescription>
                )}
              </Field>
            )
          }}
        </form.Field>
        {authError && <FieldError>{authError}</FieldError>}
        <Field>
          <form.Subscribe
            selector={(state) => [state.canSubmit, state.isSubmitting]}
          >
            {([canSubmit, isSubmitting]) => (
              <Button type="submit" disabled={!canSubmit || isSubmitting}>
                {isSubmitting ? "Setting things up…" : "Create account"}
              </Button>
            )}
          </form.Subscribe>
        </Field>
        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </FieldGroup>
    </form>
  )
}
