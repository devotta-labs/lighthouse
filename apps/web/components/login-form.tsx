"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "@tanstack/react-form"
import { DEMO_USER } from "@workspace/backend/constants"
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

const loginSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
})
const defaultLoginValues: z.input<typeof loginSchema> = {
  email: DEMO_USER.email,
  password: DEMO_USER.password,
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
  return "Invalid value."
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
              ? "The email or password is incorrect."
              : result.error.status === 429
                ? "Too many sign-in attempts. Please try again later."
                : "Sign-in is currently unavailable. Please try again."
          )
          return
        }

        router.replace("/triage")
        router.refresh()
      } catch {
        setAuthError("Could not reach the sign-in service. Please try again.")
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
          <h1 className="text-2xl font-bold">Sign in to Software Factory</h1>
          <p className="text-sm text-balance text-muted-foreground">
            Use the seeded operator profile to access triage.
          </p>
        </div>
        <form.Field name="email">
          {(field) => {
            const isInvalid = !field.state.meta.isValid
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>Email</FieldLabel>
                <Input
                  id={field.name}
                  name={field.name}
                  type="email"
                  autoComplete="email"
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
                {isSubmitting ? "Signing in…" : "Sign in"}
              </Button>
            )}
          </form.Subscribe>
          <FieldDescription className="text-center">
            Registration is disabled. This profile is created by the Convex
            seed.
          </FieldDescription>
        </Field>
      </FieldGroup>
    </form>
  )
}
