import Image from "next/image";
import { redirect } from "next/navigation";

import { RegisterForm } from "@/components/register-form";
import { isAuthenticated } from "@/lib/auth-server";

export default async function RegisterPage() {
  if (await isAuthenticated()) {
    redirect("/triage");
  }

  return (
    <main className="grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="flex justify-center md:justify-start">
          <div className="flex items-center gap-2.5 font-medium">
            <Image
              alt=""
              className="h-auto w-7"
              height={182}
              priority
              src="/dhis2-logo.svg"
              width={200}
            />
            Factory
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-xs">
            <RegisterForm />
          </div>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-primary lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,color-mix(in_oklab,var(--color-primary-foreground)_18%,transparent),transparent_42%),linear-gradient(145deg,color-mix(in_oklab,var(--color-primary)_82%,black),var(--color-primary))]" />
        <div className="relative flex h-full flex-col justify-end p-12 text-primary-foreground">
          <p className="max-w-md text-balance font-semibold text-3xl tracking-tight">
            Your first issue is minutes away.
          </p>
          <p className="mt-3 max-w-md text-primary-foreground/70 text-sm">
            Create an account and let Factory start investigating for you.
          </p>
        </div>
      </div>
    </main>
  );
}
