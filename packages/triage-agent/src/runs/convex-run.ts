import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { ConvexHttpClient } from "convex/browser";

import type { TriageRunSink } from "../agent/tools.ts";
import type { ExecutionHarnessProvider } from "../harness/index.ts";
import type { VerifierRunSink } from "../verifier/tools.ts";

export interface TicketSnapshot {
  affectedVersions: string[];
  comments: Array<{ author: string; body: string }>;
  description: string;
  summary: string;
}

export function createConvexClient(url: string, authToken?: string) {
  const client = new ConvexHttpClient(url);
  if (authToken) {
    client.setAuth(authToken);
  }
  return client;
}

export async function createRun(
  client: ConvexHttpClient,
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
): Promise<{ ticketId: Id<"tickets">; runId: Id<"triageRuns"> }> {
  const ticketId = await client.mutation(api.tickets.importFromJira, {
    ...ticket,
  });
  const runId = await client.mutation(api.runs.start, {
    harness,
    ...options,
    ticketId,
    ticketSnapshot: snapshot,
    workflowCapabilityHash,
  });
  return { runId, ticketId };
}

export function createConvexRunSink(
  client: ConvexHttpClient,
  runId: Id<"triageRuns">,
  workflowToken: string,
  stage: "verifier" | "triage" = "triage"
): TriageRunSink {
  return {
    reportFailure: async (error) => {
      await client.mutation(api.runs.reportFailure, {
        error,
        runId,
        stage,
        workflowToken,
      });
    },
    reportHarnessFeedback: async (feedback) => {
      await client.mutation(api.runs.reportHarnessFeedback, {
        runId,
        stage,
        ...feedback,
        workflowToken,
      });
    },
    reportResult: async (result) => {
      await client.mutation(api.runs.reportResult, {
        result,
        runId,
        workflowToken,
      });
    },
    uploadArtifact: async ({ displayName, fileName, fileType, data }) => {
      const uploadUrl = await client.mutation(api.runs.generateUploadUrl, {
        runId,
        workflowToken,
      });
      const response = await fetch(uploadUrl, {
        body: new Uint8Array(data),
        headers: { "Content-Type": fileType },
        method: "POST",
      });
      if (!response.ok) {
        throw new Error(
          `Artifact upload failed with status ${response.status}`
        );
      }
      const { storageId } = (await response.json()) as {
        storageId: Id<"_storage">;
      };
      const artifactId = await client.mutation(api.runs.addArtifact, {
        displayName,
        fileName,
        fileType,
        runId,
        storageId,
        workflowToken,
      });
      return artifactId;
    },
  };
}

export function createConvexVerifierRunSink(
  client: ConvexHttpClient,
  runId: Id<"triageRuns">,
  workflowToken: string
): VerifierRunSink {
  return {
    reportHarnessFeedback: async (feedback) => {
      await client.mutation(api.runs.reportHarnessFeedback, {
        runId,
        stage: "verifier",
        ...feedback,
        workflowToken,
      });
    },
    reportVerdict: async (verdict) => {
      await client.mutation(api.runs.reportVerifierVerdict, {
        runId,
        verdict,
        workflowToken,
      });
    },
  };
}
