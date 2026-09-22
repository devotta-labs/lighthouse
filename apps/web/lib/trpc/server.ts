import type { FetchQueryOptions, QueryKey } from "@tanstack/react-query";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { appRouter, createCaller } from "@workspace/backend/trpc";
import { createContext } from "@workspace/backend/trpc/init";
import { headers } from "next/headers";
import { cache } from "react";

import { makeQueryClient } from "@/lib/trpc/query-client";
import "server-only";

const createRequestContext = cache(async () =>
  createContext({ headers: new Headers(await headers()) })
);

export const getQueryClient = cache(makeQueryClient);

export const trpc = createTRPCOptionsProxy({
  ctx: createRequestContext,
  queryClient: getQueryClient,
  router: appRouter,
});

export const serverCaller = cache(async () =>
  createCaller(await createRequestContext())
);

export const prefetch = async <
  TQueryFnData,
  TError,
  TData,
  TQueryKey extends QueryKey,
>(
  queryOptions: FetchQueryOptions<TQueryFnData, TError, TData, TQueryKey>
) => {
  await getQueryClient().prefetchQuery(queryOptions);
};
