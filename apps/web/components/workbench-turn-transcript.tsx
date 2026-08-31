"use client";

import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow";
import {
  CheckCircleIcon,
  CircleNotchIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import type { TriageUIMessage } from "@workspace/triage-agent";
import { Bubble, BubbleContent } from "@workspace/ui/components/bubble";
import {
  Marker,
  MarkerContent,
  MarkerIcon,
} from "@workspace/ui/components/marker";
import { Message, MessageContent } from "@workspace/ui/components/message";
import { Response } from "@workspace/ui/components/response";
import type { ChatTransport } from "ai";
import { useMemo } from "react";

interface TranscriptPart {
  state?: string;
  text?: string;
  type: string;
}

const labelForToolPart = (part: TranscriptPart): string => {
  const toolName = part.type.replace(/^tool-/, "").replace(/-/g, " ");
  if (part.state === "output-available") {
    return `Completed ${toolName}`;
  }
  if (part.state === "output-error") {
    return `${toolName} failed`;
  }
  return `Using ${toolName}`;
};

const createTransport = (turnIndex: number): ChatTransport<TriageUIMessage> =>
  new WorkflowChatTransport<TriageUIMessage>({
    api: `/api/workbench/turns/${turnIndex}`,
  });

export function WorkbenchTurnTranscript({
  error,
  prompt,
  status,
  turnIndex,
  workflowRunId,
}: {
  error?: string;
  prompt: string;
  status: "running" | "finished" | "cancelled" | "failed";
  turnIndex: number;
  workflowRunId?: string;
}) {
  return (
    <div className="flex flex-col gap-6">
      <Message align="end">
        <MessageContent>
          <Bubble align="end" variant="muted">
            <BubbleContent className="whitespace-pre-wrap text-sm">
              {prompt}
            </BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
      {workflowRunId ? (
        <StreamedTurn
          status={status}
          turnIndex={turnIndex}
          workflowRunId={workflowRunId}
        />
      ) : status === "running" ? (
        <Marker>
          <MarkerContent>Waiting for the workflow to attach…</MarkerContent>
        </Marker>
      ) : null}
      {status === "cancelled" && (
        <Marker>
          <MarkerContent>This turn was cancelled.</MarkerContent>
        </Marker>
      )}
      {status === "failed" && (
        <Marker className="text-red-600">
          <MarkerIcon>
            <WarningCircleIcon />
          </MarkerIcon>
          <MarkerContent>{error ?? "This turn failed."}</MarkerContent>
        </Marker>
      )}
    </div>
  );
}

function StreamedTurn({
  status: turnStatus,
  turnIndex,
  workflowRunId,
}: {
  status: "running" | "finished" | "cancelled" | "failed";
  turnIndex: number;
  workflowRunId: string;
}) {
  const transport = useMemo(() => createTransport(turnIndex), [turnIndex]);
  const { messages, status, error } = useChat<TriageUIMessage>({
    id: workflowRunId,
    resume: true,
    throttle: 100,
    transport,
  });
  const streaming = status === "submitted" || status === "streaming";
  const agentMessages = useMemo(() => {
    const byId = new Map<string, TriageUIMessage>();
    for (const message of messages) {
      if (message.role !== "user") {
        byId.set(message.id, message);
      }
    }
    return [...byId.values()];
  }, [messages]);

  return (
    <div className="flex flex-col gap-4">
      {agentMessages.map((message) => (
        <div className="flex flex-col gap-3" key={message.id}>
          {message.parts.map((rawPart, index) => {
            const part = rawPart as TranscriptPart;
            const key = `${message.id}-${part.type}-${index}`;
            if (part.type === "text" && part.text) {
              return <Response key={key}>{part.text}</Response>;
            }
            if (part.type === "reasoning" && part.text) {
              return (
                <details className="text-muted-foreground text-xs" key={key}>
                  <summary className="cursor-pointer">Agent reasoning</summary>
                  <p className="mt-2 whitespace-pre-wrap">{part.text}</p>
                </details>
              );
            }
            if (part.type.startsWith("tool-")) {
              return (
                <Marker key={key}>
                  <MarkerContent>{labelForToolPart(part)}</MarkerContent>
                </Marker>
              );
            }
            return null;
          })}
        </div>
      ))}
      {agentMessages.length === 0 && turnStatus === "running" && !error && (
        <Marker>
          <MarkerContent>
            Waiting for the first output from the agent…
          </MarkerContent>
        </Marker>
      )}
      {streaming && turnStatus === "running" && (
        <Marker>
          <MarkerIcon>
            <CircleNotchIcon className="animate-spin" />
          </MarkerIcon>
          <MarkerContent>Working…</MarkerContent>
        </Marker>
      )}
      {error && (
        <Marker className="text-red-600">
          <MarkerIcon>
            <WarningCircleIcon />
          </MarkerIcon>
          <MarkerContent>{error.message}</MarkerContent>
        </Marker>
      )}
      {turnStatus === "finished" && !streaming && (
        <Marker>
          <MarkerIcon>
            <CheckCircleIcon className="text-emerald-600" />
          </MarkerIcon>
          <MarkerContent>Turn finished</MarkerContent>
        </Marker>
      )}
    </div>
  );
}
