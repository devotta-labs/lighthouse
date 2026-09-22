"use client";

import { usePreloadedAuthQuery } from "@convex-dev/better-auth/nextjs/client";
import { AuthBoundary as ConvexAuthBoundary } from "@convex-dev/better-auth/react";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Preloaded } from "convex/react";
import { useConvexAuth } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect } from "react";

import { convexBetterAuthClient } from "@/lib/auth-client";
import { isAuthError } from "@/lib/auth-error";

type CurrentUser = NonNullable<
  FunctionReturnType<typeof api.users.currentUser>
>;

const CurrentUserContext = createContext<CurrentUser | null>(null);

export const useCurrentUser = (): CurrentUser => {
  const currentUser = useContext(CurrentUserContext);

  if (!currentUser) {
    throw new Error("useCurrentUser requires an authenticated layout");
  }

  return currentUser;
};

interface AuthBoundaryProps {
  admin: boolean;
  children: React.ReactNode;
  preloadedCurrentUser: Preloaded<typeof api.users.currentUser>;
}

const CurrentUserBoundary = ({
  admin,
  children,
  preloadedCurrentUser,
}: AuthBoundaryProps) => {
  const currentUser = usePreloadedAuthQuery(preloadedCurrentUser);
  const { isAuthenticated, isLoading } = useConvexAuth();
  const router = useRouter();
  let redirectTo: string | undefined;

  if (!((isLoading || isAuthenticated) && currentUser)) {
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

  // Render verified SSR data while the websocket authenticates. New queries
  // must wait for useConvexAuth().isAuthenticated or usePreloadedAuthQuery.
  return (
    <CurrentUserContext value={currentUser}>{children}</CurrentUserContext>
  );
};

export const AuthBoundary = (props: AuthBoundaryProps) => {
  const router = useRouter();

  return (
    <ConvexAuthBoundary
      authClient={convexBetterAuthClient}
      getAuthUserFn={api.users.currentUser}
      isAuthError={isAuthError}
      onUnauth={() => router.replace("/login")}
    >
      <CurrentUserBoundary {...props} />
    </ConvexAuthBoundary>
  );
};
