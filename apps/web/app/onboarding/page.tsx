import { redirect } from "next/navigation";

import { LoginRedirect } from "@/components/login-redirect";
import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";
import { onboardingCompleted } from "@/lib/onboarding-server";

export default async function OnboardingPage() {
  const completed = await onboardingCompleted();
  if (completed === null) {
    return <LoginRedirect />;
  }
  if (completed) {
    redirect("/triage");
  }

  return <OnboardingFlow />;
}
