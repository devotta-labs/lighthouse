"use client";

import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import { ConvexQueryClient } from "@convex-dev/react-query";
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { authClient, convexBetterAuthClient } from "@/lib/auth-client";
import { getConvexUrl } from "@/lib/convex-url";
import { captureAppError, captureConvexError } from "@/lib/telemetry/client";
import { ObservedConvexClient } from "@/lib/telemetry/convex-client";

function makeClients() {
  const convex = new ObservedConvexClient(
    getConvexUrl(),
    {
      initialAuthTokenReuse: true,
    },
    captureConvexError
  );
  const convexQueryClient = new ConvexQueryClient(convex);
  const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError: captureAppError }),
    mutationCache: new MutationCache({ onError: captureAppError }),
    defaultOptions: {
      queries: {
        queryFn: convexQueryClient.queryFn(),
        queryKeyHashFn: convexQueryClient.hashFn(),
      },
    },
  });
  convexQueryClient.connect(queryClient);
  return { convex, queryClient };
}

let browserClients: ReturnType<typeof makeClients> | undefined;

function getClients() {
  if (typeof window === "undefined") {
    return makeClients();
  }
  browserClients ??= makeClients();
  return browserClients;
}

function SessionQueryCache({ queryClient }: { queryClient: QueryClient }) {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user.id ?? null;
  const previousUserId = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (isPending) {
      return;
    }
    if (
      previousUserId.current !== undefined &&
      previousUserId.current !== userId
    ) {
      queryClient.clear();
    }
    previousUserId.current = userId;
  }, [isPending, queryClient, userId]);

  return null;
}

export function ConvexClientProvider({
  children,
  initialToken,
}: {
  children: React.ReactNode;
  initialToken?: string | null;
}) {
  const { convex, queryClient } = getClients();
  return (
    <ConvexBetterAuthProvider
      authClient={convexBetterAuthClient}
      client={convex}
      initialToken={initialToken}
    >
      <QueryClientProvider client={queryClient}>
        <SessionQueryCache queryClient={queryClient} />
        {children}
      </QueryClientProvider>
    </ConvexBetterAuthProvider>
  );
}
