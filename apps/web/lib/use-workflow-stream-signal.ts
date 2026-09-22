"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { invalidateAppQueries } from "@/lib/trpc/query-client";

const drainStream = async (
  body: ReadableStream<Uint8Array>,
  onFirstChunk: () => void
): Promise<void> => {
  let seenChunk = false;

  await body.pipeTo(
    new WritableStream({
      write: () => {
        if (!seenChunk) {
          seenChunk = true;
          onFirstChunk();
        }
      },
    })
  );
};

export const useWorkflowStreamSignal = (api: string | null) => {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (api === null) {
      return;
    }

    const controller = new AbortController();

    const refresh = () => {
      void invalidateAppQueries(queryClient);
    };

    const watch = async () => {
      try {
        const response = await fetch(api, { signal: controller.signal });

        if (!(response.ok && response.body)) {
          return;
        }

        await drainStream(response.body, refresh);
        refresh();
      } catch {
        controller.abort();
      }
    };

    void watch();

    return () => controller.abort();
  }, [api, queryClient]);
};
