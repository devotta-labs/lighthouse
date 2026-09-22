import Image from "next/image";
import { redirect } from "next/navigation";

import { AuthVisual } from "@/components/auth-visual";
import { RegisterForm } from "@/components/register-form";
import { getCurrentUser } from "@/lib/current-user-server";

const RegisterPage = async () => {
  if (await getCurrentUser()) {
    redirect("/triage");
  }

  return (
    <main className="grid min-h-svh lg:grid-cols-2">
      <AuthVisual
        description="Set up an account to start triaging and investigating DHIS2 issues."
        headline="Create your account."
        lightImage="/auth/lighthouse-cliffs-day.png"
      />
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
            <RegisterForm />
          </div>
        </div>
      </div>
    </main>
  );
};

export default RegisterPage;
