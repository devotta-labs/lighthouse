"use client"

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { DEMO_USER } from "@workspace/backend/constants"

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

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<"form">) {
  const router = useRouter()
  const [email, setEmail] = useState<string>(DEMO_USER.email)
  const [password, setPassword] = useState<string>(DEMO_USER.password)
  const [error, setError] = useState<string>()
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(undefined)
    setIsSubmitting(true)

    try {
      const result = await authClient.signIn.email({
        email,
        password,
        rememberMe: true,
      })

      if (result.error) {
        setError(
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
      setError("Could not reach the sign-in service. Please try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form
      className={cn("flex flex-col gap-6", className)}
      onSubmit={handleSubmit}
      {...props}
    >
      <FieldGroup>
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-2xl font-bold">Sign in to Software Factory</h1>
          <p className="text-sm text-balance text-muted-foreground">
            Use the seeded operator profile to access triage.
          </p>
        </div>
        <Field data-invalid={Boolean(error)}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={Boolean(error)}
            required
          />
        </Field>
        <Field data-invalid={Boolean(error)}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={Boolean(error)}
            required
          />
          {error && <FieldError>{error}</FieldError>}
        </Field>
        <Field>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Signing in…" : "Sign in"}
          </Button>
          <FieldDescription className="text-center">
            Registration is disabled. This profile is created by the Convex
            seed.
          </FieldDescription>
        </Field>
      </FieldGroup>
    </form>
  )
}
