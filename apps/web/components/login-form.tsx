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
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { cn } from "@workspace/ui/lib/utils"

const loginSchema = z.object({
  email: z.email("Check the email address and try again."),
  password: z.string().min(1, "Enter your password to continue."),
})
const defaultLoginValues: z.input<typeof loginSchema> = {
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

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<"form">) {
  const router = useRouter()
  const [authError, setAuthError] = useState<string>()
  const form = useForm({
    defaultValues: defaultLoginValues,
    validators: {
      onSubmit: loginSchema,
    },
    onSubmit: async ({ value }) => {
      setAuthError(undefined)

      try {
        const result = await authClient.signIn.email({
          email: value.email,
          password: value.password,
          rememberMe: true,
        })

        if (result.error) {
          setAuthError(
            result.error.status === 401
              ? "That email or password doesn’t look right."
              : result.error.status === 429
                ? "Too many attempts. Wait a moment and try again."
                : "We couldn’t sign you in. Please try again."
          )
          return
        }

        router.replace("/triage")
        router.refresh()
      } catch {
        setAuthError(
          "We couldn’t sign you in. Check your connection and try again."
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
          <h1 className="text-2xl font-bold">Welcome back</h1>
          <p className="text-sm text-balance text-muted-foreground">
            Sign in to start triaging DHIS2 issues.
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
                  autoComplete="current-password"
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
        {authError && <FieldError>{authError}</FieldError>}
        <Field>
          <form.Subscribe
            selector={(state) => [state.canSubmit, state.isSubmitting]}
          >
            {([canSubmit, isSubmitting]) => (
              <Button type="submit" disabled={!canSubmit || isSubmitting}>
                {isSubmitting ? "Signing in…" : "Continue"}
              </Button>
            )}
          </form.Subscribe>
        </Field>
        <p className="text-center text-sm text-muted-foreground">
          New here?{" "}
          <Link
            href="/register"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </p>
      </FieldGroup>
    </form>
  )
}
