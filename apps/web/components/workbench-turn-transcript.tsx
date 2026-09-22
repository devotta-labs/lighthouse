"use client";

import { convexQuery } from "@convex-dev/react-query";
import {
  CheckCircleIcon,
  PaperclipIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import {
  Marker,
  MarkerContent,
  MarkerIcon,
} from "@workspace/ui/components/marker";
import { PixelLoader } from "@workspace/ui/components/pixel-loader";
import { Response } from "@workspace/ui/components/response";
import { useConvexAuth } from "convex/react";
import { useMemo, useState } from "react";

import {
  TranscriptMessage,
  UserPrompt,
  WorkedForHeader,
} from "@/components/transcript/message";
import { findFinalResponse } from "@/components/transcript/parts";
import { useTranscript } from "@/components/transcript/use-transcript";
import { formatDuration } from "@/lib/format-duration";

const SnapshotTranscript = ({ turnId }: { turnId: Id<"workbenchTurns"> }) => {
  const { isAuthenticated } = useConvexAuth();

  const { data, isError, isPending } = useQuery(
    convexQuery(
      api.workbenchRuns.transcript,
      isAuthenticated ? { turnId } : "skip"
    )
  );

  if (isPending) {
    return (
      <Marker>
        <MarkerContent>Loading transcript…</MarkerContent>
      </Marker>
    );
  }

  if (isError) {
    return (
      <Marker appearance="destructive">
        <MarkerIcon>
          <WarningCircleIcon />
        </MarkerIcon>
        <MarkerContent>Could not load the transcript.</MarkerContent>
      </Marker>
    );
  }

  if (!data) {
    return null;
  }

  const messages = data;

  return (
    <>
      {messages.flatMap((message) =>
        message.role === "user"
          ? []
          : [
              <TranscriptMessage
                key={message.id}
                message={message}
                streaming={false}
              />,
            ]
      )}
    </>
  );
};

const EmptyTurnOutput = () => (
  <Marker>
    <MarkerContent>No output was recorded for this turn.</MarkerContent>
  </Marker>
);

const ExpandedLegacyTurn = ({
  turnId,
  workflowRunId,
}: {
  turnId: Id<"workbenchTurns">;
  workflowRunId: string;
}) => {
  const { messages, error, isStreaming } = useTranscript(
    workflowRunId,
    `/api/workbench/turns/${turnId}`
  );

  const agentMessages = messages.filter((message) => message.role !== "user");

  return (
    <>
      {agentMessages.map((message) => (
        <TranscriptMessage
          key={message.id}
          message={message}
          streaming={false}
        />
      ))}
      {!(isStreaming || error) && agentMessages.length === 0 && (
        <EmptyTurnOutput />
      )}
      {error && (
        <Marker appearance="destructive">
          <MarkerIcon>
            <WarningCircleIcon />
          </MarkerIcon>
          <MarkerContent>{error.message}</MarkerContent>
        </Marker>
      )}
    </>
  );
};

const SnapshotTurn = ({
  finalResponse,
  finishedAt,
  hasTranscript,
  startedAt,
  turnId,
  workflowRunId,
}: {
  finalResponse: string;
  finishedAt?: number;
  hasTranscript: boolean;
  startedAt: number;
  turnId: Id<"workbenchTurns">;
  workflowRunId?: string;
}) => {
  const [workOpen, setWorkOpen] = useState(false);
  const workedForMs = finishedAt === undefined ? null : finishedAt - startedAt;

  const workedLabel =
    workedForMs === null
      ? "Worked"
      : `Worked for ${formatDuration(workedForMs)}`;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <WorkedForHeader
        label={workedLabel}
        onToggle={() => setWorkOpen((value) => !value)}
        open={workOpen}
      />
      {!workOpen && finalResponse.trim().length > 0 && (
        <Response>{finalResponse}</Response>
      )}
      {workOpen && hasTranscript && <SnapshotTranscript turnId={turnId} />}
      {workOpen && !hasTranscript && workflowRunId && (
        <ExpandedLegacyTurn turnId={turnId} workflowRunId={workflowRunId} />
      )}
      {workOpen && !(hasTranscript || workflowRunId) && <EmptyTurnOutput />}
      <Marker variant="separator">
        <MarkerIcon>
          <CheckCircleIcon className="text-success" />
        </MarkerIcon>
        <MarkerContent>Turn finished</MarkerContent>
      </Marker>
    </div>
  );
};

const TurnTranscriptFeedback = ({
  empty,
  turnStatus,
  error,
  streaming,
  startedAt,
  turnError,
}: {
  empty: boolean;
  turnStatus: React.ComponentProps<typeof StreamedTurn>["status"];
  error: Error | undefined;
  streaming: boolean;
  startedAt: number;
  turnError?: string;
}) => (
  <>
    {empty && turnStatus === "running" && !error && (
      <Marker>
        <MarkerContent>
          Waiting for the first output from the agent…
        </MarkerContent>
      </Marker>
    )}
    {streaming && turnStatus === "running" && (
      <Marker>
        <MarkerContent>
          <PixelLoader label="Working" startedAt={startedAt} />
        </MarkerContent>
      </Marker>
    )}
    {error && turnStatus !== "cancelled" && (
      <Marker appearance="destructive">
        <MarkerIcon>
          <WarningCircleIcon />
        </MarkerIcon>
        <MarkerContent>{error.message}</MarkerContent>
      </Marker>
    )}
    {turnStatus === "failed" && (
      <Marker appearance="destructive">
        <MarkerIcon>
          <WarningCircleIcon />
        </MarkerIcon>
        <MarkerContent>
          {turnError ?? "This turn failed without an error message."}
        </MarkerContent>
      </Marker>
    )}
    {turnStatus === "finished" && !streaming && (
      <Marker variant="separator">
        <MarkerIcon>
          <CheckCircleIcon className="text-success" />
        </MarkerIcon>
        <MarkerContent>Turn finished</MarkerContent>
      </Marker>
    )}
  </>
);

const StreamedTurn = ({
  finishedAt,
  status: turnStatus,
  startedAt,
  turnError,
  turnId,
  workflowRunId,
}: {
  finishedAt?: number;
  status: "running" | "finished" | "cancelled" | "failed";
  startedAt: number;
  turnError?: string;
  turnId: Id<"workbenchTurns">;
  workflowRunId: string;
}) => {
  const [workOpen, setWorkOpen] = useState(false);

  const {
    messages,
    error,
    isStreaming: streaming,
  } = useTranscript(workflowRunId, `/api/workbench/turns/${turnId}`);

  const agentMessages = useMemo(
    () => messages.filter((message) => message.role !== "user"),
    [messages]
  );

  const collapsed =
    turnStatus === "finished" && !streaming && agentMessages.length > 0;

  const finalResponse = useMemo(
    () => (collapsed ? findFinalResponse(agentMessages) : null),
    [agentMessages, collapsed]
  );

  const workedForMs = finishedAt === undefined ? null : finishedAt - startedAt;

  const workedLabel =
    workedForMs === null
      ? "Worked"
      : `Worked for ${formatDuration(workedForMs)}`;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {collapsed && (
        <WorkedForHeader
          label={workedLabel}
          onToggle={() => setWorkOpen((value) => !value)}
          open={workOpen}
        />
      )}
      {(!collapsed || workOpen) &&
        agentMessages.map((message, index) => (
          <TranscriptMessage
            key={message.id}
            message={message}
            streaming={streaming && index === agentMessages.length - 1}
          />
        ))}
      {collapsed && !workOpen && finalResponse && (
        <Response key={finalResponse.key}>{finalResponse.text}</Response>
      )}
      <TurnTranscriptFeedback
        empty={agentMessages.length === 0}
        turnStatus={turnStatus}
        error={error}
        streaming={streaming}
        startedAt={startedAt}
        turnError={turnError}
      />
    </div>
  );
};

interface TurnAttachment {
  fileName: string;
  uploadId?: Id<"workbenchUploads">;
}

const NO_ATTACHMENTS: readonly TurnAttachment[] = [];

export const WorkbenchTurnTranscript = ({
  attachments = NO_ATTACHMENTS,
  error,
  finalResponse,
  finishedAt,
  hasTranscript,
  prompt,
  startedAt,
  status,
  turnId,
  workflowRunId,
}: {
  attachments?: readonly TurnAttachment[];
  error?: string;
  finalResponse?: string;
  finishedAt?: number;
  hasTranscript: boolean;
  prompt: string;
  startedAt: number;
  status: "running" | "finished" | "cancelled" | "failed";
  turnId: Id<"workbenchTurns">;
  workflowRunId?: string;
}) => (
  <div className="flex min-w-0 flex-col gap-6 wrap-anywhere">
    <div className="flex min-w-0 flex-col items-end gap-2">
      {attachments.length > 0 && (
        <ul className="flex flex-wrap justify-end gap-1.5">
          {attachments.map((attachment) => (
            <li
              className="text-muted-foreground inline-flex max-w-full min-w-0 items-center gap-1.5 border px-2 py-1 text-xs"
              key={attachment.uploadId ?? attachment.fileName}
            >
              <PaperclipIcon className="shrink-0" />
              <span className="max-w-40 min-w-0 truncate">
                {attachment.fileName}
              </span>
            </li>
          ))}
        </ul>
      )}
      <UserPrompt text={prompt} />
    </div>
    {status === "finished" && finalResponse !== undefined && (
      <SnapshotTurn
        finalResponse={finalResponse}
        finishedAt={finishedAt}
        hasTranscript={hasTranscript}
        startedAt={startedAt}
        turnId={turnId}
        workflowRunId={workflowRunId}
      />
    )}
    {!(status === "finished" && finalResponse !== undefined) &&
      workflowRunId && (
        <StreamedTurn
          finishedAt={finishedAt}
          startedAt={startedAt}
          status={status}
          turnError={error}
          turnId={turnId}
          workflowRunId={workflowRunId}
        />
      )}
    {!(status === "finished" && finalResponse !== undefined) &&
      !workflowRunId &&
      status === "running" && (
        <Marker>
          <MarkerContent>Waiting for the workflow to attach…</MarkerContent>
        </Marker>
      )}
    {status === "cancelled" && (
      <Marker>
        <MarkerContent>This turn was cancelled.</MarkerContent>
      </Marker>
    )}
    {status === "failed" && !workflowRunId && (
      <Marker appearance="destructive">
        <MarkerIcon>
          <WarningCircleIcon />
        </MarkerIcon>
        <MarkerContent>{error ?? "This turn failed."}</MarkerContent>
      </Marker>
    )}
  </div>
);
