import type { TicketSnapshot } from "@workspace/backend/schemas";
import type { createCaller } from "@workspace/backend/trpc";
import { storageUploadResponseSchema } from "@workspace/backend/validation";

import type { TriageRunSink } from "../agent/tools.ts";
import type { ExecutionHarnessProvider } from "../harness/index.ts";
import type { VerifierRunSink } from "../verifier/tools.ts";

export type { TicketSnapshot } from "@workspace/backend/schemas";

type BackendCaller = ReturnType<typeof createCaller>;

export interface TriageRunSinkCaller {
  runs: Pick<
    BackendCaller["runs"],
    | "addArtifact"
    | "generateUploadUrl"
    | "reportFailure"
    | "reportHarnessFeedback"
    | "reportResult"
  >;
}

export interface VerifierRunSinkCaller {
  runs: Pick<
    BackendCaller["runs"],
    "reportHarnessFeedback" | "reportVerifierVerdict"
  >;
}

export interface CreateRunCaller {
  runs: Pick<BackendCaller["runs"], "start">;
  tickets: Pick<BackendCaller["tickets"], "importFromJira">;
}

export const createRun = async (
  caller: CreateRunCaller,
  ticket: {
    jiraKey: string;
    summary: string;
    jiraUrl: string;
    issueType?: string;
  },
  snapshot: TicketSnapshot,
  harness: ExecutionHarnessProvider,
  workflowCapabilityHash: string,
  options: { rerunNote?: string; skipVerifier?: boolean } = {}
): Promise<{ ticketId: string; runId: string }> => {
  const ticketId = await caller.tickets.importFromJira({ ...ticket });

  const runId = await caller.runs.start({
    harness,
    ...options,
    ticketId,
    ticketSnapshot: snapshot,
    workflowCapabilityHash,
  });

  return { runId, ticketId };
};

export const createTriageRunSink = (
  caller: TriageRunSinkCaller,
  runId: string,
  workflowToken: string,
  stage: "verifier" | "triage" = "triage"
): TriageRunSink => ({
  reportFailure: async (error) => {
    await caller.runs.reportFailure({
      error,
      runId,
      stage,
      workflowToken,
    });
  },
  reportHarnessFeedback: async (feedback) => {
    await caller.runs.reportHarnessFeedback({
      runId,
      stage,
      ...feedback,
      workflowToken,
    });
  },
  reportResult: async (result) => {
    await caller.runs.reportResult({
      result,
      runId,
      workflowToken,
    });
  },
  uploadArtifact: async ({ displayName, fileName, fileType, data }) => {
    const uploadUrl = await caller.runs.generateUploadUrl({
      runId,
      workflowToken,
    });

    const response = await fetch(uploadUrl, {
      body: new Uint8Array(data),
      headers: { "Content-Type": fileType },
      method: "POST",
    });

    if (!response.ok) {
      throw new Error(`Artifact upload failed with status ${response.status}`);
    }

    const { storageId } = storageUploadResponseSchema.parse(
      await response.json()
    );

    return await caller.runs.addArtifact({
      displayName,
      fileName,
      fileType,
      runId,
      storageId,
      workflowToken,
    });
  },
});

export const createVerifierRunSink = (
  caller: VerifierRunSinkCaller,
  runId: string,
  workflowToken: string
): VerifierRunSink => ({
  reportHarnessFeedback: async (feedback) => {
    await caller.runs.reportHarnessFeedback({
      runId,
      stage: "verifier",
      ...feedback,
      workflowToken,
    });
  },
  reportVerdict: async (verdict) => {
    await caller.runs.reportVerifierVerdict({
      runId,
      verdict,
      workflowToken,
    });
  },
});
