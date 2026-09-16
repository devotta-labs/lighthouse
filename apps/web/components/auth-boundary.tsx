"use client";

import { usePreloadedAuthQuery } from "@convex-dev/better-auth/nextjs/client";
import { AuthBoundary as ConvexAuthBoundary } from "@convex-dev/better-auth/react";
import { WarningCircleIcon } from "@phosphor-icons/react";
import { api } from "@workspace/backend/convex/_generated/api";
import { Button } from "@workspace/ui/components/button";
import { type Preloaded, useConvexAuth } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect } from "react";

import { authClient, convexBetterAuthClient } from "@/lib/auth-client";
import { isAuthError } from "@/lib/auth-error";
import { loginUrl } from "@/lib/auth-redirect";

type CurrentUser = NonNullable<
  FunctionReturnType<typeof api.users.currentUser>
>;
const CurrentUserContext = createContext<CurrentUser | null>(null);

export function useCurrentUser(): CurrentUser {
  const currentUser = useContext(CurrentUserContext);
  if (!currentUser) {
    throw new Error("useCurrentUser requires an authenticated layout");
  }
  return currentUser;
}

interface AuthBoundaryProps {
  admin: boolean;
  children: React.ReactNode;
  preloadedCurrentUser: Preloaded<typeof api.users.currentUser>;
}

function CurrentUserBoundary({
  admin,
  children,
  preloadedCurrentUser,
}: AuthBoundaryProps) {
  const currentUser = usePreloadedAuthQuery(preloadedCurrentUser);
  const { isAuthenticated, isLoading } = useConvexAuth();
  const router = useRouter();
  const needsLogin = !((isLoading || isAuthenticated) && currentUser);
  let redirectTo: string | undefined;
  if (needsLogin) {
    redirectTo = loginUrl(
      `${window.location.pathname}${window.location.search}`
    );
  } else if (!currentUser.onboardingCompleted) {
    redirectTo = "/onboarding";
  } else if (admin && currentUser.role !== "admin") {
    redirectTo = "/triage";
  }

  useEffect(() => {
    if (redirectTo) {
      if (needsLogin) {
        window.location.replace(redirectTo);
      } else {
        router.replace(redirectTo);
      }
    }
  }, [needsLogin, redirectTo, router]);

  if (redirectTo || !currentUser) {
    return null;
  }

  // Render verified SSR data while the websocket authenticates. New queries
  // must wait for useConvexAuth().isAuthenticated or usePreloadedAuthQuery.
  return (
    <CurrentUserContext value={currentUser}>{children}</CurrentUserContext>
  );
}

export function AuthBoundary(props: AuthBoundaryProps) {
  const { data: session, error, isPending } = authClient.useSession();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const sessionUnavailable =
    !(isPending || session) && Boolean(error) && error?.status !== 401;
  const tokenUnavailable = Boolean(session) && !isLoading && !isAuthenticated;

  if (sessionUnavailable || tokenUnavailable) {
    return (
      <main
        className="flex min-h-svh flex-col items-center justify-center gap-3 p-6 text-center"
        role="alert"
      >
        <WarningCircleIcon className="size-8 text-muted-foreground" />
        <h1 className="font-semibold text-lg">
          We couldn’t verify your session
        </h1>
        <p className="text-muted-foreground text-sm">
          Please try again in a moment.
        </p>
        <Button onClick={() => window.location.reload()} variant="outline">
          Try again
        </Button>
      </main>
    );
  }

  return (
    <ConvexAuthBoundary
      authClient={convexBetterAuthClient}
      getAuthUserFn={api.users.currentUser}
      isAuthError={isAuthError}
      onUnauth={() =>
        window.location.replace(
          loginUrl(`${window.location.pathname}${window.location.search}`)
        )
      }
    >
      <CurrentUserBoundary {...props} />
    </ConvexAuthBoundary>
  );
}
