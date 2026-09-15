import Image from "next/image";
import { redirect } from "next/navigation";

import { AuthVisual } from "@/components/auth-visual";
import { LoginForm } from "@/components/login-form";
import { safeRedirectPath } from "@/lib/auth-redirect";
import { getCurrentUser } from "@/lib/current-user-server";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirectTo?: string | string[] }>;
}) {
  const { redirectTo } = await searchParams;
  const target =
    typeof redirectTo === "string"
      ? (safeRedirectPath(redirectTo) ?? "/triage")
      : "/triage";
  if (await getCurrentUser()) {
    redirect(target);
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
            Lighthouse
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-xs">
            <LoginForm redirectTo={target} />
          </div>
        </div>
      </div>
      <AuthVisual
        description="Sign in to pick up where you left off on your issues and investigations."
        headline="Welcome back."
        lightImage="/auth/lighthouse-harbor-day.png"
      />
    </main>
  );
}
