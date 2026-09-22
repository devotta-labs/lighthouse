"use client";

import { CheckCircleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import {
  Marker,
  MarkerContent,
  MarkerIcon,
} from "@workspace/ui/components/marker";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@workspace/ui/components/message-scroller";
import { PixelLoader } from "@workspace/ui/components/pixel-loader";
import { Response } from "@workspace/ui/components/response";
import { useMemo, useState } from "react";

import { formatDuration } from "@/lib/format-duration";

import { TranscriptMessage, WorkedForHeader } from "./transcript/message";
import { findFinalResponse } from "./transcript/parts";
import { useTranscript } from "./transcript/use-transcript";

const LOADER_WORDS = [
  "Cooking",
  "Vibing",
  "Grinding",
  "Working",
  "Focusing",
  "Building",
];

const RunTranscriptFeedback = ({
  isStreaming,
  loaderWord,
  startedAt,
  error,
  runStatus,
  runError,
  footer,
}: {
  isStreaming: boolean;
  loaderWord: string;
  startedAt?: number;
  error: Error | undefined;
  runStatus: React.ComponentProps<typeof RunTranscript>["runStatus"];
  runError?: string;
  footer?: React.ReactNode;
}) => (
  <>
    {isStreaming && (
      <Marker>
        <MarkerContent>
          <PixelLoader label={loaderWord} startedAt={startedAt} />
        </MarkerContent>
      </Marker>
    )}
    {error && (
      <Marker appearance="destructive">
        <MarkerIcon>
          <WarningCircleIcon />
        </MarkerIcon>
        <MarkerContent>{error.message}</MarkerContent>
      </Marker>
    )}
    {runStatus === "failed" && (
      <Marker appearance="destructive">
        <MarkerIcon>
          <WarningCircleIcon />
        </MarkerIcon>
        <MarkerContent>
          {runError ?? "The run failed without an error message."}
        </MarkerContent>
      </Marker>
    )}
    {runStatus === "succeeded" &&
      !isStreaming &&
      (footer ?? (
        <Marker variant="separator">
          <MarkerIcon>
            <CheckCircleIcon className="text-success" />
          </MarkerIcon>
          <MarkerContent>Run finished</MarkerContent>
        </Marker>
      ))}
  </>
);

export const RunTranscript = ({
  workflowRunId,
  runStatus,
  runError,
  startedAt,
  workedForMs,
  footer,
  stage,
}: {
  workflowRunId: string;
  runStatus: "queued" | "running" | "cancelling" | "succeeded" | "failed";
  runError?: string;
  startedAt?: number;
  workedForMs: number | null;
  footer?: React.ReactNode;
  stage: "verifier" | "triage";
}) => {
  const [workOpen, setWorkOpen] = useState(false);

  const loaderWord =
    LOADER_WORDS[workflowRunId.length % LOADER_WORDS.length] ?? "Working";

  const { messages, error, isStreaming } = useTranscript(
    workflowRunId,
    `/api/triage/stages/${stage}`
  );

  const collapsed =
    runStatus === "succeeded" && !isStreaming && messages.length > 0;

  const finalResponse = useMemo(
    () => (collapsed ? findFinalResponse(messages) : null),
    [collapsed, messages]
  );

  const workedLabel =
    workedForMs === null
      ? "Worked"
      : `Worked for ${formatDuration(workedForMs)}`;

  return (
    <MessageScrollerProvider autoScroll defaultScrollPosition="end">
      <MessageScroller className="h-full">
        <MessageScrollerViewport>
          <MessageScrollerContent
            appearance="transcript"
            className="mx-auto w-full max-w-3xl"
          >
            {messages.length === 0 &&
              !error &&
              (runStatus === "queued" || runStatus === "running") && (
                <Marker>
                  <MarkerContent appearance="pending">
                    Waiting for the first output from the agent…
                  </MarkerContent>
                </Marker>
              )}
            {collapsed && (
              <WorkedForHeader
                label={workedLabel}
                onToggle={() => setWorkOpen((value) => !value)}
                open={workOpen}
              />
            )}
            {(!collapsed || workOpen) &&
              messages.map((message, index) => (
                <MessageScrollerItem key={message.id} messageId={message.id}>
                  <TranscriptMessage
                    message={message}
                    streaming={isStreaming && index === messages.length - 1}
                  />
                </MessageScrollerItem>
              ))}
            {collapsed && !workOpen && finalResponse && (
              <Response key={finalResponse.key}>{finalResponse.text}</Response>
            )}
            <RunTranscriptFeedback
              isStreaming={isStreaming}
              loaderWord={loaderWord}
              startedAt={startedAt}
              error={error}
              runStatus={runStatus}
              runError={runError}
              footer={footer}
            />
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton />
      </MessageScroller>
    </MessageScrollerProvider>
  );
};
