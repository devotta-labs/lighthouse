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
import type { TriageUIMessage } from "@workspace/triage-agent";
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

export function WorkbenchTurnTranscript({
  attachments = [],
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
  attachments?: readonly {
    fileName: string;
    uploadId?: Id<"workbenchUploads">;
  }[];
  error?: string;
  finalResponse?: string;
  finishedAt?: number;
  hasTranscript: boolean;
  prompt: string;
  startedAt: number;
  status: "running" | "finished" | "cancelled" | "failed";
  turnId: Id<"workbenchTurns">;
  workflowRunId?: string;
}) {
  return (
    <div className="wrap-anywhere flex min-w-0 flex-col gap-6">
      <div className="flex min-w-0 flex-col items-end gap-2">
        {attachments.length > 0 && (
          <ul className="flex flex-wrap justify-end gap-1.5">
            {attachments.map((attachment, index) => (
              <li
                className="inline-flex min-w-0 max-w-full items-center gap-1.5 border px-2 py-1 text-muted-foreground text-xs"
                key={attachment.uploadId ?? `${index}-${attachment.fileName}`}
              >
                <PaperclipIcon className="shrink-0" />
                <span className="min-w-0 max-w-40 truncate">
                  {attachment.fileName}
                </span>
              </li>
            ))}
          </ul>
        )}
        <UserPrompt text={prompt} />
      </div>
      {status === "finished" && finalResponse !== undefined ? (
        <SnapshotTurn
          finalResponse={finalResponse}
          finishedAt={finishedAt}
          hasTranscript={hasTranscript}
          startedAt={startedAt}
          turnId={turnId}
          workflowRunId={workflowRunId}
        />
      ) : workflowRunId ? (
        <StreamedTurn
          finishedAt={finishedAt}
          startedAt={startedAt}
          status={status}
          turnError={error}
          turnId={turnId}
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
      {status === "failed" && !workflowRunId && (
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

function SnapshotTurn({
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
}) {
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
          <CheckCircleIcon className="text-emerald-600" />
        </MarkerIcon>
        <MarkerContent>Turn finished</MarkerContent>
      </Marker>
    </div>
  );
}

function SnapshotTranscript({ turnId }: { turnId: Id<"workbenchTurns"> }) {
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
      <Marker className="text-red-600">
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
  const messages = data as TriageUIMessage[];
  return (
    <>
      {messages
        .filter((message) => message.role !== "user")
        .map((message, index) => (
          <TranscriptMessage
            key={`${message.id}-${index}`}
            message={message}
            streaming={false}
          />
        ))}
    </>
  );
}

function ExpandedLegacyTurn({
  turnId,
  workflowRunId,
}: {
  turnId: Id<"workbenchTurns">;
  workflowRunId: string;
}) {
  const { messages, error, isStreaming } = useTranscript(
    workflowRunId,
    `/api/workbench/turns/${turnId}`
  );
  const agentMessages = messages.filter((message) => message.role !== "user");
  return (
    <>
      {agentMessages.map((message, index) => (
        <TranscriptMessage
          key={`${message.id}-${index}`}
          message={message}
          streaming={false}
        />
      ))}
      {!(isStreaming || error) && agentMessages.length === 0 && (
        <EmptyTurnOutput />
      )}
      {error && (
        <Marker className="text-red-600">
          <MarkerIcon>
            <WarningCircleIcon />
          </MarkerIcon>
          <MarkerContent>{error.message}</MarkerContent>
        </Marker>
      )}
    </>
  );
}

function EmptyTurnOutput() {
  return (
    <Marker>
      <MarkerContent>No output was recorded for this turn.</MarkerContent>
    </Marker>
  );
}

function StreamedTurn({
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
}) {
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
            key={`${message.id}-${index}`}
            message={message}
            streaming={streaming && index === agentMessages.length - 1}
          />
        ))}
      {collapsed && !workOpen && finalResponse && (
        <Response key={finalResponse.key}>{finalResponse.text}</Response>
      )}
      {agentMessages.length === 0 && turnStatus === "running" && !error && (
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
        <Marker className="text-red-600">
          <MarkerIcon>
            <WarningCircleIcon />
          </MarkerIcon>
          <MarkerContent>{error.message}</MarkerContent>
        </Marker>
      )}
      {turnStatus === "failed" && (
        <Marker className="text-red-600">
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
            <CheckCircleIcon className="text-emerald-600" />
          </MarkerIcon>
          <MarkerContent>Turn finished</MarkerContent>
        </Marker>
      )}
    </div>
  );
}
