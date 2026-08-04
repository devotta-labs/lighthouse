import { api } from "@workspace/backend/convex/_generated/api";
import { fetchQuery } from "convex/nextjs";
import { redirect } from "next/navigation";

import { getToken } from "@/lib/auth-server";
import { onboardingCompleted } from "@/lib/onboarding-server";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL ?? "http://127.0.0.1:3210";

export async function requireAdminPageAuthentication() {
  const completed = await onboardingCompleted();
  if (completed === null) {
    redirect("/login");
  }
  if (!completed) {
    redirect("/onboarding");
  }

  const token = await getToken();
  if (!token) {
    redirect("/login");
  }
  const role = await fetchQuery(
    api.users.myRole,
    {},
    { token, url: convexUrl }
  );
  if (role !== "admin") {
    redirect("/");
  }
}
