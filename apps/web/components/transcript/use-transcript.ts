"use client";

import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow";
import type { TriageUIMessage } from "@workspace/triage-agent";
import type { ChatTransport } from "ai";
import { useEffect, useMemo } from "react";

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

  return {
    error,
    isStreaming: status === "submitted" || status === "streaming",
    messages,
  };
};
