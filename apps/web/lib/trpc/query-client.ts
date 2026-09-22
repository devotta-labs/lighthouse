import {
  defaultShouldDehydrateQuery,
  MutationCache,
  QueryClient,
} from "@tanstack/react-query";

const STALE_TIME_MS = 30_000;

export const EXTERNAL_QUERY_META = { autoInvalidate: false } as const;

export const invalidateAppQueries = async (queryClient: QueryClient) => {
  await queryClient.invalidateQueries({
    predicate: (query) => query.meta?.autoInvalidate !== false,
  });
};

export const makeQueryClient = () => {
  const queryClient: QueryClient = new QueryClient({
    defaultOptions: {
      dehydrate: {
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) ||
          query.state.status === "pending",
      },
      queries: {
        staleTime: STALE_TIME_MS,
      },
    },
    mutationCache: new MutationCache({
      onSettled: async () => {
        await invalidateAppQueries(queryClient);
      },
    }),
  });

  return queryClient;
};
