import Image from "next/image"
import { redirect } from "next/navigation"

import { LoginForm } from "@/components/login-form"
import { isAuthenticated } from "@/lib/auth-server"

export default async function LoginPage() {
  if (await isAuthenticated()) {
    redirect("/triage")
  }

  return (
    <main className="grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="flex justify-center md:justify-start">
          <div className="flex items-center gap-2.5 font-medium">
            <Image
              src="/dhis2-logo.svg"
              alt=""
              width={200}
              height={182}
              className="h-auto w-7"
              priority
            />
            DHIS2 Software Factory
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-xs">
            <LoginForm />
          </div>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-primary lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,color-mix(in_oklab,var(--color-primary-foreground)_18%,transparent),transparent_42%),linear-gradient(145deg,color-mix(in_oklab,var(--color-primary)_82%,black),var(--color-primary))]" />
        <div className="relative flex h-full flex-col justify-end p-12 text-primary-foreground">
          <p className="max-w-md text-3xl font-semibold tracking-tight text-balance">
            Authenticated issue triage, backed by Convex.
          </p>
          <p className="mt-3 max-w-md text-sm text-primary-foreground/70">
            Reproduce, inspect, and resolve DHIS2 issues from one protected
            workspace.
          </p>
        </div>
      </div>
    </main>
  )
}
