import { dehydrate, HydrationBoundary } from "@tanstack/react-query";

import { getQueryClient } from "@/lib/trpc/server";
import "server-only";

export const HydrateClient = ({ children }: { children: React.ReactNode }) => (
  <HydrationBoundary state={dehydrate(getQueryClient())}>
    {children}
  </HydrationBoundary>
);
