import Image from "next/image";
import { redirect } from "next/navigation";

import { AuthVisual } from "@/components/auth-visual";
import { LoginForm } from "@/components/login-form";
import { isAuthenticated } from "@/lib/auth-server";

export default async function LoginPage() {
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
            <LoginForm />
          </div>
        </div>
      </div>
      <AuthVisual
        description="Investigate, reproduce, and resolve issues together in one place."
        headline="Turn DHIS2 issues into answers."
        lightImage="/auth/lighthouse-harbor-day.png"
      />
    </main>
  );
}
