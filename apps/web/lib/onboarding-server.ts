import "server-only";

import { getCurrentUser } from "@/lib/current-user-server";

export async function onboardingCompleted(): Promise<boolean | null> {
  return (await getCurrentUser())?.onboardingCompleted ?? null;
}
