"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect } from "react";

import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";

type CurrentUser = NonNullable<RouterOutputs["users"]["currentUser"]>;

const CurrentUserContext = createContext<CurrentUser | null>(null);

export const useCurrentUser = (): CurrentUser => {
  const currentUser = useContext(CurrentUserContext);

  if (!currentUser) {
    throw new Error("useCurrentUser requires an authenticated layout");
  }

  return currentUser;
};

export const AuthBoundary = ({
  admin,
  children,
}: {
  admin: boolean;
  children: React.ReactNode;
}) => {
  const trpc = useTRPC();

  const { data: currentUser } = useSuspenseQuery(
    trpc.users.currentUser.queryOptions()
  );

  const router = useRouter();
  let redirectTo: string | undefined;

  if (!currentUser) {
    redirectTo = "/login";
  } else if (!currentUser.onboardingCompleted) {
    redirectTo = "/onboarding";
  } else if (admin && currentUser.role !== "admin") {
    redirectTo = "/triage";
  }

  useEffect(() => {
    if (redirectTo) {
      router.replace(redirectTo);
    }
  }, [redirectTo, router]);

  if (redirectTo || !currentUser) {
    return null;
  }

  return (
    <CurrentUserContext value={currentUser}>{children}</CurrentUserContext>
  );
};
