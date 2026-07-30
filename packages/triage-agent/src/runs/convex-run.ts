import { ConvexHttpClient } from "convex/browser"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Id } from "@workspace/backend/convex/_generated/dataModel"

import type { TriageRunSink } from "../agent/tools.ts"
import type { ExecutionHarnessProvider } from "../harness/index.ts"

export type TicketSnapshot = {
  summary: string
  description: string
  comments: Array<{ author: string; body: string }>
  affectedVersions: string[]
}

export function createConvexClient(url: string, authToken?: string) {
  const client = new ConvexHttpClient(url)
  if (authToken) client.setAuth(authToken)
  return client
}

export async function createRun(
  client: ConvexHttpClient,
  ticket: {
    jiraKey: string
    summary: string
    jiraUrl: string
    issueType?: string
  },
  snapshot: TicketSnapshot,
  harness: ExecutionHarnessProvider,
  workflowCapabilityHash: string
): Promise<{ ticketId: Id<"tickets">; runId: Id<"triageRuns"> }> {
  const ticketId = await client.mutation(api.tickets.importFromJira, {
    ...ticket,
  })
  const runId = await client.mutation(api.runs.start, {
    ticketId,
    harness,
    ticketSnapshot: snapshot,
    workflowCapabilityHash,
  })
  return { ticketId, runId }
}

export function createConvexRunSink(
  client: ConvexHttpClient,
  runId: Id<"triageRuns">,
  workflowToken: string
): TriageRunSink {
  return {
    reportResult: async (result) => {
      await client.mutation(api.runs.reportResult, {
        runId,
        result,
        workflowToken,
      })
    },
    uploadArtifact: async ({ displayName, fileName, fileType, data }) => {
      const uploadUrl = await client.mutation(api.runs.generateUploadUrl, {
        runId,
        workflowToken,
      })
      const response = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": fileType },
        body: new Uint8Array(data),
      })
      if (!response.ok) {
        throw new Error(`Artifact upload failed with status ${response.status}`)
      }
      const { storageId } = (await response.json()) as {
        storageId: Id<"_storage">
      }
      const artifactId = await client.mutation(api.runs.addArtifact, {
        runId,
        displayName,
        fileName,
        fileType,
        storageId,
        workflowToken,
      })
      return artifactId
    },
    reportFailure: async (error) => {
      await client.mutation(api.runs.reportFailure, {
        runId,
        error,
        workflowToken,
      })
    },
    reportHarnessFeedback: async (feedback) => {
      await client.mutation(api.runs.reportHarnessFeedback, {
        runId,
        ...feedback,
        workflowToken,
      })
    },
  }
}
