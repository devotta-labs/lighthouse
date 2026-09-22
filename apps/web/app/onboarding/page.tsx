import { redirect } from "next/navigation";

import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";
import { onboardingCompleted } from "@/lib/onboarding-server";

const OnboardingPage = async () => {
  const completed = await onboardingCompleted();

  if (completed === null) {
    redirect("/login");
  }

  if (completed) {
    redirect("/triage");
  }

  return <OnboardingFlow />;
};

export default OnboardingPage;
