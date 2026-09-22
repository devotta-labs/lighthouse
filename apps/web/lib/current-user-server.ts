import { redirect } from "next/navigation";
import { cache } from "react";

import { serverCaller } from "@/lib/trpc/server";
import "server-only";

export const getCurrentUser = cache(async () => {
  const caller = await serverCaller();

  return await caller.users.currentUser();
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
