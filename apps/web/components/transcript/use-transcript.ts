"use client";

import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow";
import { useQueryClient } from "@tanstack/react-query";
import type { TriageUIMessage } from "@workspace/triage-agent";
import type { ChatTransport } from "ai";
import { useEffect, useMemo, useRef } from "react";

import { invalidateAppQueries } from "@/lib/trpc/query-client";

export const createTranscriptStreamConnection = (api: string) => {
  let controller: AbortController | null = null;

  const boundTransport = () => {
    const signal = controller?.signal;

    return new WorkflowChatTransport<TriageUIMessage>({
      api,
      fetch: (input, init) => fetch(input, { ...init, signal }),
    });
  };

  const transport: ChatTransport<TriageUIMessage> = {
    reconnectToStream: (options) => boundTransport().reconnectToStream(options),
    sendMessages: (options) => boundTransport().sendMessages(options),
  };

  return {
    connect: () => {
      const current = new AbortController();
      controller = current;

      return () => current.abort();
    },
    transport,
  };
};

export const useTranscript = (workflowRunId: string, api: string) => {
  const connection = useMemo(
    () => createTranscriptStreamConnection(api),
    [api]
  );

  useEffect(() => connection.connect(), [connection]);

  const { messages, status, error } = useChat<TriageUIMessage>({
    id: workflowRunId,
    resume: true,
    throttle: 100,
    transport: connection.transport,
  });

  const queryClient = useQueryClient();
  const previousStatus = useRef(status);

  useEffect(() => {
    const previous = previousStatus.current;
    previousStatus.current = status;

    const started = status === "streaming" && previous !== "streaming";

    const ended =
      (previous === "streaming" || previous === "submitted") &&
      (status === "ready" || status === "error");

    if (started || ended) {
      void invalidateAppQueries(queryClient);
    }
  }, [queryClient, status]);

  return {
    error,
    isStreaming: status === "submitted" || status === "streaming",
    messages,
  };
};
