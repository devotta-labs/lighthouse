import { api } from "@workspace/backend/convex/_generated/api";
import { fetchQuery } from "convex/nextjs";

import { getToken } from "@/lib/auth-server";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL ?? "http://127.0.0.1:3210";

export async function onboardingCompleted(): Promise<boolean | null> {
  const token = await getToken();
  if (!token) {
    return null;
  }

  const status = await fetchQuery(
    api.onboarding.status,
    {},
    { token, url: convexUrl }
  );
  if (status === null) {
    return null;
  }
  return status.completed;
}
