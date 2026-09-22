import { getCurrentUser } from "@/lib/current-user-server";
import "server-only";

export const onboardingCompleted = async (): Promise<boolean | null> => {
  const user = await getCurrentUser();

  return user?.onboardingCompleted ?? null;
};
