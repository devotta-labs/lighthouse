"use client";

import { useChat } from "@ai-sdk/react";
import { CheckCircleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import type { TriageUIMessage } from "@workspace/triage-agent";
import {
  Marker,
  MarkerContent,
  MarkerIcon,
} from "@workspace/ui/components/marker";
import { PixelLoader } from "@workspace/ui/components/pixel-loader";
import { Response } from "@workspace/ui/components/response";
import { useEffect, useMemo, useState } from "react";

import {
  createTranscriptStreamConnection,
  findFinalResponse,
  TranscriptMessage,
  UserPrompt,
  WorkedForHeader,
} from "@/components/run-transcript";
import { formatDuration } from "@/lib/format-duration";

export function WorkbenchTurnTranscript({
  error,
  finishedAt,
  prompt,
  startedAt,
  status,
  turnId,
  workflowRunId,
}: {
  error?: string;
  finishedAt?: number;
  prompt: string;
  startedAt: number;
  status: "running" | "finished" | "cancelled" | "failed";
  turnId: Id<"workbenchTurns">;
  workflowRunId?: string;
}) {
  return (
    <div className="wrap-anywhere flex min-w-0 flex-col gap-6">
      <UserPrompt text={prompt} />
      {workflowRunId ? (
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
  const [connection] = useState(() =>
    createTranscriptStreamConnection(`/api/workbench/turns/${turnId}`)
  );
  const [workOpen, setWorkOpen] = useState(false);

  useEffect(() => connection.connect(), [connection]);

  const { messages, status, error } = useChat<TriageUIMessage>({
    id: workflowRunId,
    resume: true,
    throttle: 100,
    transport: connection.transport,
  });
  const streaming = status === "submitted" || status === "streaming";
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
