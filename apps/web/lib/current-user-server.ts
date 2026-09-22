import { api } from "@workspace/backend/convex/_generated/api";
import { preloadedQueryResult } from "convex/nextjs";
import { redirect } from "next/navigation";
import { cache } from "react";

import { getToken, preloadAuthQuery } from "@/lib/auth-server";
import "server-only";

// React cache is scoped to a server render, never shared between users.
export const preloadCurrentUser = cache(() =>
  preloadAuthQuery(api.users.currentUser, {})
);

export const getCurrentUser = cache(async () => {
  if (!(await getToken())) {
    return null;
  }

  return preloadedQueryResult(await preloadCurrentUser());
});

export const requireCurrentUser = async ({ admin = false } = {}) => {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/login");
  }

  if (!currentUser.onboardingCompleted) {
    redirect("/onboarding");
  }

  if (admin && currentUser.role !== "admin") {
    redirect("/triage");
  }

  return currentUser;
};
